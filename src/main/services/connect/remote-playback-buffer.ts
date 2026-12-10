import type { IncomingHttpHeaders } from 'node:http';
import { parseByteRangeHeader } from '../audio-stream-handler';

export const REMOTE_BUFFER_BLOCK_BYTES = 256 * 1024;
const RAW_TARGET_BYTES = 4 * 1024 * 1024;
const WORK_LIMIT_BYTES = 2 * 1024 * 1024;
const ENTRY_LIMIT = 128;
// Budget metadata separately from buffers, including pending closures and range descriptors.
const BOOKKEEPING_BYTES = 128 * 1024;
const IDLE_MS = 30_000;

interface ValidatedRange {
  start: number;
  end: number;
  total: number;
  revision: string;
  etag: string;
  contentType: string;
}

interface Entry extends ValidatedRange {
  key: string;
  bytes: Buffer;
}

export function validateCacheableAudioRange(
  status: number, headers: IncomingHttpHeaders, requested: string,
): ValidatedRange | null {
  const range = typeof headers['content-range'] === 'string'
    ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers['content-range']) : null;
  const revision = headers['x-doremi-source-revision'];
  const etag = headers.etag;
  const contentType = headers['content-type'];
  if (status !== 206 || !range || typeof revision !== 'string' || !/^\d{1,16}:\d{1,16}$/.test(revision)
      || typeof etag !== 'string' || !/^"[\x21\x23-\x7e]{1,160}"$/.test(etag)
      || typeof contentType !== 'string' || contentType.length > 128
      || !/^(audio\/[a-z0-9.+-]+|application\/ogg)(?:\s*;|$)/i.test(contentType)
      || headers['x-doremi-transfer-mode'] !== 'direct-original'
      || (headers['content-encoding'] && headers['content-encoding'] !== 'identity')) return null;

  const [start, end, total] = range.slice(1).map(Number);
  if (![start, end, total].every(Number.isSafeInteger) || end < start || end >= total
      || Number(revision.split(':')[0]) !== total) return null;
  const expected = parseByteRangeHeader(requested, total);
  const length = end - start + 1;
  if (!expected.ok || !expected.isPartial || start !== expected.start || end !== expected.end
      || headers['content-length'] !== String(length) || length > REMOTE_BUFFER_BLOCK_BYTES) return null;
  return { start, end, total, revision, etag, contentType };
}

export class RemotePlaybackBuffer {
  private readonly entries = new Set<Entry>();
  private readonly pending = new Map<() => void, { key: string; range: ValidatedRange }>();
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private bytes = 0;
  private workBytes = 0;
  private peakBytes = 0;
  private peakWorkBytes = 0;
  private rawBudgetBytes = RAW_TARGET_BYTES;
  private workBudgetBytes = WORK_LIMIT_BYTES;
  private epoch = 0;
  private hits = 0;
  private misses = 0;
  private reusedBytes = 0;
  private duplicateBytes = 0;
  private samples = 0;
  private throughput: number | null = null;
  private firstByteMs: number | null = null;
  private fastWindows = 0;
  private ample = false;
  private lastIncreaseMs = Number.NEGATIVE_INFINITY;

  get generation(): number { return this.epoch; }

  setByteBudgets(rawBudgetBytes: number, workBudgetBytes: number): void {
    const nextRaw = Math.max(1024 * 1024, Math.min(RAW_TARGET_BYTES, Math.floor(rawBudgetBytes)));
    const nextWork = Math.max(1024 * 1024, Math.min(WORK_LIMIT_BYTES, Math.floor(workBudgetBytes)));
    this.rawBudgetBytes = nextRaw;
    this.workBudgetBytes = nextWork;
    if (this.bytes > this.rawBudgetBytes) {
      this.reclaimToBudget(this.rawBudgetBytes);
    }
  }

  reclaimToBudget(targetBytes: number): number {
    const limit = Math.max(0, Math.floor(targetBytes));
    while (this.bytes > limit && this.entries.size > 0) {
      const oldest = this.entries.values().next().value!;
      this.entries.delete(oldest);
      this.bytes -= oldest.bytes.byteLength;
    }
    return this.bytes;
  }

  clear(): void {
    this.epoch++;
    for (const cancel of this.pending.keys()) cancel();
    this.entries.clear();
    this.bytes = 0;
    this.samples = 0;
    this.throughput = null;
    this.firstByteMs = null;
    this.fastWindows = 0;
    this.ample = false;
    this.lastIncreaseMs = Number.NEGATIVE_INFINITY;
    clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
  }

  private refreshIdle(): void {
    if (this.idleTimer) {
      this.idleTimer.refresh();
    } else {
      this.idleTimer = setTimeout(() => this.clear(), IDLE_MS);
      this.idleTimer.unref();
    }
  }

  private covering(key: string, range: ValidatedRange): Entry[] | null {
    const pieces = [...this.entries].filter((entry) =>
      entry.key === key && entry.revision === range.revision && entry.etag === range.etag
      && entry.contentType === range.contentType && entry.total === range.total
      && entry.end >= range.start && entry.start <= range.end,
    ).sort((a, b) => a.start - b.start || b.end - a.end);
    let next = range.start;
    for (const entry of pieces) {
      if (entry.start > next) return null;
      next = Math.max(next, entry.end + 1);
    }
    return next > range.end ? pieces : null;
  }

  mayReuse(key: string, header: string): boolean {
    const sample = [...this.entries].reverse().find((entry) => entry.key === key);
    if (!sample) return false;
    const request = parseByteRangeHeader(header, sample.total);
    return request.ok && request.isPartial && request.end - request.start + 1 <= REMOTE_BUFFER_BLOCK_BYTES
      && this.covering(key, { ...sample, start: request.start, end: request.end }) !== null;
  }

  read(key: string, range: ValidatedRange, signal?: AbortSignal): ReadableStream<Uint8Array> | null {
    this.removeOtherRevisions(key, range);
    const pieces = this.covering(key, range);
    const length = range.end - range.start + 1;
    if (signal?.aborted || !pieces || !this.canReserve(length)) return null;
    this.workBytes += length;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let bytes: Buffer | null;
    try {
      bytes = Buffer.allocUnsafeSlow(length);
    } catch {
      this.workBytes -= length;
      return null;
    }
    let next = range.start;
    for (const entry of pieces) {
      if (entry.end < next) continue;
      const end = Math.min(entry.end, range.end) + 1;
      entry.bytes.copy(bytes, next - range.start, next - entry.start, end - entry.start);
      next = end;
      this.entries.delete(entry);
      this.entries.add(entry);
    }
    let controller: ReadableStreamDefaultController<Uint8Array>;
    const release = () => {
      if (!bytes) return;
      bytes = null;
      this.workBytes -= length;
      this.pending.delete(abort);
      signal?.removeEventListener('abort', abort);
    };
    const abort = () => {
      controller.error(new DOMException('Cached media response was invalidated.', 'AbortError'));
      release();
    };
    // Keep the exact backing allocation reserved until the consumer accepts it.
    const stream = new ReadableStream<Uint8Array>({
      start: (target) => { controller = target; },
      pull: (target) => {
        if (!bytes) return;
        target.enqueue(bytes);
        target.close();
        release();
        this.hits++;
        this.reusedBytes += length;
        this.refreshIdle();
      },
      cancel: release,
    }, { highWaterMark: 0 });
    this.pending.set(abort, { key, range });
    signal?.addEventListener('abort', abort, { once: true });
    this.refreshIdle();
    return stream;
  }

  private canReserve(bytes: number): boolean {
    return this.pending.size < ENTRY_LIMIT && this.workBytes + bytes + BOOKKEEPING_BYTES <= WORK_LIMIT_BYTES;
  }

  reserveTemporary(bytes: number): (() => void) | null {
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || !this.canReserve(bytes)) return null;
    this.workBytes += bytes;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.workBytes -= bytes;
    };
  }

  private removeOtherRevisions(key: string, range: ValidatedRange): void {
    const differs = (previous: ValidatedRange) => previous.revision !== range.revision
      || previous.etag !== range.etag || previous.contentType !== range.contentType || previous.total !== range.total;
    for (const work of this.pending.values()) {
      if (work.key === key && differs(work.range)) {
        this.clear();
        return;
      }
    }
    for (const entry of this.entries) {
      if (entry.key === key && differs(entry)) {
        this.clear();
        return;
      }
    }
  }

  capture(key: string, range: ValidatedRange, signal?: AbortSignal): {
    append(bytes: Uint8Array): void;
    finish(complete: boolean): void;
  } | null {
    this.misses++;
    const length = range.end - range.start + 1;
    if (signal?.aborted || !this.canReserve(length)) return null;
    this.removeOtherRevisions(key, range);
    this.workBytes += length;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let data: Buffer | null;
    try {
      // An unpooled exact allocation keeps small blocks from retaining slabs.
      data = Buffer.allocUnsafeSlow(length);
    } catch {
      this.workBytes -= length;
      return null;
    }
    let offset = 0;
    const cancel = () => {
      if (!data) return;
      data = null;
      this.workBytes -= length;
      this.pending.delete(cancel);
      signal?.removeEventListener('abort', cancel);
    };
    this.pending.set(cancel, { key, range });
    signal?.addEventListener('abort', cancel, { once: true });
    this.refreshIdle();
    return {
      append: (chunk) => {
        if (!data) return;
        if (offset + chunk.byteLength > length) {
          cancel();
          return;
        }
        data.set(chunk, offset);
        offset += chunk.byteLength;
        this.refreshIdle();
      },
      finish: (complete) => {
        if (!data) return;
        const finished = data;
        cancel();
        if (!complete || offset !== length || signal?.aborted) return;
        let covered = 0;
        let cursor = range.start;
        const overlaps = [...this.entries].filter((entry) => entry.key === key
          && entry.revision === range.revision && entry.etag === range.etag
          && entry.start <= range.end && entry.end >= range.start).sort((a, b) => a.start - b.start);
        for (const entry of overlaps) {
          const start = Math.max(entry.start, range.start);
          const end = Math.min(entry.end, range.end) + 1;
          if (!entry.bytes.subarray(start - entry.start, end - entry.start)
              .equals(finished.subarray(start - range.start, end - range.start))) {
            this.clear();
            return;
          }
          covered += Math.max(0, end - Math.max(cursor, start));
          cursor = Math.max(cursor, end);
        }
        this.duplicateBytes += covered;
        if (covered === length) return;
        while (this.bytes + length > this.rawBudgetBytes || this.entries.size >= ENTRY_LIMIT) {
          const oldest = this.entries.values().next().value!;
          this.entries.delete(oldest);
          this.bytes -= oldest.bytes.byteLength;
        }
        this.entries.add({ ...range, key, bytes: finished });
        this.bytes += length;
        this.peakBytes = Math.max(this.peakBytes, this.bytes);
        this.refreshIdle();
      },
    };
  }

  observeNetwork(bytes: number, elapsedMs: number, firstByteMs: number, bitrateBps: number | null): void {
    if (bytes <= 0 || elapsedMs <= 0 || firstByteMs < 0) return;
    const rate = bytes * 8_000 / elapsedMs;
    this.samples++;
    this.throughput = this.throughput === null ? rate : 0.75 * this.throughput + 0.25 * rate;
    this.firstByteMs = this.firstByteMs === null ? firstByteMs : 0.75 * this.firstByteMs + 0.25 * firstByteMs;
    const ratio = bitrateBps && bitrateBps > 0 ? this.throughput / bitrateBps : 0;
    this.fastWindows = this.samples >= 4 && ratio > 1.5 ? this.fastWindows + 1 : 0;
    if (ratio < 1.1) this.ample = false;
    const now = performance.now();
    if (this.fastWindows >= 2 && !this.ample && now - this.lastIncreaseMs >= 5_000) {
      this.ample = true;
      this.lastIncreaseMs = now;
    }
  }

  computeAdaptiveBufferTargetBytes(
    bitrateBps: number | null,
    transport: 'remote-https' | 'lan-direct' | undefined,
  ): number {
    if (transport !== 'remote-https') {
      return 0;
    }
    let target = 3 * 1024 * 1024;
    if (bitrateBps !== null && bitrateBps > 0 && bitrateBps <= 384_000) {
      target = 1536 * 1024;
    } else if (
      (bitrateBps !== null && bitrateBps >= 1_500_000) ||
      (this.firstByteMs !== null && this.firstByteMs >= 120)
    ) {
      target = 4 * 1024 * 1024;
    }
    return Math.max(512 * 1024, Math.min(this.rawBudgetBytes, target));
  }

  snapshot() {
    return {
      managedBytes: this.bytes,
      reservedBytes: this.workBytes,
      peakManagedBytes: this.peakBytes,
      peakReservedBytes: this.peakWorkBytes,
      cacheHitCount: this.hits,
      cacheMissCount: this.misses,
      reusedBytes: this.reusedBytes,
      duplicateDownloadedBytes: this.duplicateBytes,
      networkSamples: this.samples,
      estimatedThroughputBps: this.throughput,
      estimatedFirstByteMs: this.firstByteMs,
      networkHeadroom: this.ample,
      rawBudgetBytes: this.rawBudgetBytes,
      workBudgetBytes: this.workBudgetBytes,
      policyState: 'SPECULATIVE_NETWORK_DISABLED' as const,
    };
  }
}
