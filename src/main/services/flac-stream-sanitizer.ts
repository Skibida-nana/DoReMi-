import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import { Readable } from 'node:stream';

const FLAC_MAGIC = Buffer.from('fLaC', 'ascii');
const MAX_FLAC_METADATA_BLOCKS = 128;
const MAX_NORMALIZED_HEADER_BYTES = 16 * 1024 * 1024;
const MAX_HEADER_CACHE_ENTRIES = 48;
const MAX_HEADER_CACHE_TOTAL_BYTES = 8 * 1024 * 1024;
const MAX_ID3_PADDING_SCAN_BYTES = 4096;

const CHROMIUM_SAFE_PICTURE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

interface ParsedFlacBlock {
  type: number;
  length: number;
  bodyDiskOffset: number;
}

type FlacPlanHint =
  | { normalized: false; verified: boolean }
  | {
      normalized: true;
      verified: true;
      diskAudioOffset: number;
      virtualFileSize: number;
      strippedId3Header: boolean;
      strippedPictureBlocks: number;
    };

export type FlacStreamPlan =
  | {
      normalized: false;
      verified?: true;
      virtualFileSize: number;
    }
  | {
      normalized: true;
      headerBuffer: Buffer;
      diskAudioOffset: number;
      virtualFileSize: number;
      strippedId3Header: boolean;
      strippedPictureBlocks: number;
    };

// Share an upstream operation while each consumer retains its own cancellation.
export class SharedMediaWork<T> {
  readonly controller = new AbortController();
  readonly promise: Promise<T>;
  private waiters = 0;
  private settled = false;

  constructor(run: (signal: AbortSignal) => Promise<T>) {
    this.promise = Promise.resolve().then(() => {
      this.controller.signal.throwIfAborted();
      return run(this.controller.signal);
    }).finally(() => { this.settled = true; });
    void this.promise.catch(() => {});
  }

  async wait(signal?: AbortSignal): Promise<T> {
    signal?.throwIfAborted();
    const combined = signal ? AbortSignal.any([signal, this.controller.signal]) : this.controller.signal;
    combined.throwIfAborted();
    this.waiters++;
    let onAbort: () => void = () => {};
    try {
      return await new Promise<T>((resolve, reject) => {
        onAbort = () => reject(combined.reason);
        combined.addEventListener('abort', onAbort, { once: true });
        this.promise.then(resolve, reject);
      });
    } finally {
      combined.removeEventListener('abort', onAbort);
      if (--this.waiters === 0 && !this.settled) this.controller.abort();
    }
  }
}

const inflightPlans = new Map<string, SharedMediaWork<FlacStreamPlan>>();
const headerPlanCache = new Map<string, FlacStreamPlan>();
let cachedHeaderTotalBytes = 0;

function planHeaderBytes(plan: FlacStreamPlan): number {
  return plan.normalized ? plan.headerBuffer.length : 0;
}

function buildCacheKey(filePath: string, fileSize: number, mtimeMs: number): string {
  return `${filePath}::${fileSize}::${Math.round(mtimeMs)}`;
}

function getCachedPlan(key: string): FlacStreamPlan | undefined {
  const existing = headerPlanCache.get(key);
  if (!existing) {
    return undefined;
  }
  // Refresh insertion order for simple bounded LRU behavior
  headerPlanCache.delete(key);
  headerPlanCache.set(key, existing);
  return existing;
}

function setCachedPlan(key: string, plan: FlacStreamPlan): void {
  const existing = headerPlanCache.get(key);
  if (existing) {
    cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(existing));
    headerPlanCache.delete(key);
  }
  const incomingBytes = planHeaderBytes(plan);
  if (incomingBytes > MAX_HEADER_CACHE_TOTAL_BYTES) {
    return;
  }
  while (
    headerPlanCache.size > 0 &&
    (headerPlanCache.size >= MAX_HEADER_CACHE_ENTRIES ||
      cachedHeaderTotalBytes + incomingBytes > MAX_HEADER_CACHE_TOTAL_BYTES)
  ) {
    const oldestKey = headerPlanCache.keys().next().value;
    if (oldestKey === undefined) {
      break;
    }
    const oldestPlan = headerPlanCache.get(oldestKey);
    headerPlanCache.delete(oldestKey);
    if (oldestPlan) {
      cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(oldestPlan));
    }
  }
  headerPlanCache.set(key, plan);
  cachedHeaderTotalBytes += incomingBytes;
}

export function clearFlacSanitizerCache(): void {
  for (const work of inflightPlans.values()) work.controller.abort();
  inflightPlans.clear();
  headerPlanCache.clear();
  cachedHeaderTotalBytes = 0;
}

export function invalidateFlacPlansByPrefix(prefix: string): number {
  for (const [key, work] of inflightPlans) {
    if (key.startsWith(prefix)) {
      inflightPlans.delete(key);
      work.controller.abort();
    }
  }
  let removed = 0;
  for (const [key, plan] of headerPlanCache.entries()) {
    if (key.startsWith(prefix)) {
      headerPlanCache.delete(key);
      cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(plan));
      removed += 1;
    }
  }
  return removed;
}

export function hasCachedFlacStreamPlan(cacheKey: string): boolean {
  return headerPlanCache.has(cacheKey);
}

export function getFlacSanitizerCacheStats(): { entries: number; headerBytes: number } {
  return {
    entries: headerPlanCache.size,
    headerBytes: cachedHeaderTotalBytes,
  };
}

export interface FlacByteSource {
  readonly fileSize: number;
  readAt(offset: number, length: number, signal?: AbortSignal): Promise<Buffer>;
  release?(): void;
  cacheIfRoom?: boolean;
}

async function readExactFromHandle(
  handle: fsPromises.FileHandle,
  offset: number,
  length: number,
): Promise<Buffer> {
  const buf = Buffer.allocUnsafe(length);
  let totalRead = 0;
  while (totalRead < length) {
    const { bytesRead } = await handle.read(buf, totalRead, length - totalRead, offset + totalRead);
    if (bytesRead <= 0) {
      return buf.subarray(0, totalRead);
    }
    totalRead += bytesRead;
  }
  return buf;
}

async function findFlacStreamOffset(
  source: FlacByteSource,
): Promise<{ flacOffset: number; hasPrependedId3: boolean } | null> {
  if (source.fileSize < 42) {
    return null;
  }

  const head = await source.readAt(0, 10);
  if (head.length < 10) {
    return null;
  }

  if (head.subarray(0, 4).equals(FLAC_MAGIC)) {
    return { flacOffset: 0, hasPrependedId3: false };
  }

  // Some taggers prepend an ID3v2 header before `fLaC`, which can break strict demuxers.
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
    const majorVer = head[3];
    const minorVer = head[4];
    const flags = head[5];
    const s0 = head[6];
    const s1 = head[7];
    const s2 = head[8];
    const s3 = head[9];

    if (majorVer <= 4 && minorVer < 0xff && (s0 | s1 | s2 | s3) < 0x80) {
      const id3BodySize = (s0 << 21) | (s1 << 14) | (s2 << 7) | s3;
      const footerBytes = (flags & 0x10) !== 0 ? 10 : 0;
      const id3End = 10 + id3BodySize + footerBytes;

      if (id3End + 42 <= source.fileSize) {
        const scanLen = Math.min(MAX_ID3_PADDING_SCAN_BYTES, source.fileSize - id3End);
        const probeBuf = await source.readAt(id3End, scanLen);
        const relIndex = probeBuf.indexOf(FLAC_MAGIC);
        if (relIndex >= 0) {
          const candidateOffset = id3End + relIndex;
          if (candidateOffset + 42 <= source.fileSize) {
            const siHeader = await source.readAt(candidateOffset + 4, 4);
            if (siHeader.length === 4) {
              const blockType = siHeader[0] & 0x7f;
              const blockLen = (siHeader[1] << 16) | (siHeader[2] << 8) | siHeader[3];
              if (blockType === 0 && blockLen === 34) {
                return { flacOffset: candidateOffset, hasPrependedId3: true };
              }
            }
          }
        }
      }
    }
  }

  return null;
}

/**
 * Validates whether a FLAC METADATA_BLOCK_PICTURE block (`type === 6`) has a valid,
 * Chromium FFmpegDemuxer-compatible MIME string and internal byte boundaries.
 * Real-world FLAC releases (such as `libFLAC 1.3.3` rips with `mimeLen = 0`) can leave
 * the picture MIME field empty, causing Chromium's FFmpegDemuxer to abort with
 * `DEMUXER_ERROR_COULD_NOT_OPEN` even though all lossless FLAC audio frames are valid.
 */
async function isPictureBlockDemuxerSafe(
  source: FlacByteSource,
  bodyOffset: number,
  blockLength: number,
): Promise<boolean> {
  if (blockLength < 32) {
    return false;
  }

  // Read MIME length first
  const headerSlice = await source.readAt(bodyOffset, Math.min(blockLength, 128));
  if (headerSlice.length < 32) {
    return false;
  }

  const mimeLength = headerSlice.readUInt32BE(4);
  if (mimeLength === 0 || mimeLength > 96 || 8 + mimeLength + 24 > blockLength) {
    return false;
  }

  const mimeString = headerSlice
    .subarray(8, 8 + mimeLength)
    .toString('latin1')
    .trim()
    .toLowerCase();

  if (!CHROMIUM_SAFE_PICTURE_MIMES.has(mimeString)) {
    return false;
  }

  // Ensure description + dimensions + picture payload length fit strictly inside blockLength
  const descOffset = 8 + mimeLength;
  const descSlice =
    descOffset + 4 <= headerSlice.length
      ? headerSlice
      : await source.readAt(bodyOffset + descOffset, 4);
  if (descSlice.length < 4) {
    return false;
  }

  const descLength =
    descOffset + 4 <= headerSlice.length
      ? headerSlice.readUInt32BE(descOffset)
      : descSlice.readUInt32BE(0);
  const dataLenOffset = descOffset + 4 + descLength + 16;
  if (dataLenOffset + 4 > blockLength) {
    return false;
  }

  const dataLenBuf = await source.readAt(bodyOffset + dataLenOffset, 4);
  if (dataLenBuf.length < 4) {
    return false;
  }

  const pictureDataLen = dataLenBuf.readUInt32BE(0);
  if (pictureDataLen === 0 || dataLenOffset + 4 + pictureDataLen > blockLength) {
    return false;
  }

  return true;
}

async function scanFlacMetadata(source: FlacByteSource): Promise<
  | { normalized: false; verified: true }
  | (Extract<FlacPlanHint, { normalized: true }> & { keptBlocks: ParsedFlacBlock[] })
  | null
> {
  const located = await findFlacStreamOffset(source);
  if (!located) return null;

  const { flacOffset, hasPrependedId3 } = located;
  let pos = flacOffset + 4;
  let isLast = false;
  const keptBlocks: ParsedFlacBlock[] = [];
  let strippedPictureBlocks = 0;
  let normalizedHeaderBytes = FLAC_MAGIC.length;

  for (let index = 0; !isLast && index < MAX_FLAC_METADATA_BLOCKS; index += 1) {
    if (pos + 4 > source.fileSize) return null;
    const hdr = await source.readAt(pos, 4);
    if (hdr.length < 4) return null;

    isLast = (hdr[0] & 0x80) !== 0;
    const type = hdr[0] & 0x7f;
    const length = (hdr[1] << 16) | (hdr[2] << 8) | hdr[3];
    const bodyDiskOffset = pos + 4;
    pos = bodyDiskOffset + length;
    if (pos > source.fileSize) return null;

    // STREAMINFO must be the first metadata block.
    if (index === 0 && (type !== 0 || length !== 34)) return null;
    if (type === 6 && !(await isPictureBlockDemuxerSafe(source, bodyDiskOffset, length))) {
      strippedPictureBlocks += 1;
    } else {
      keptBlocks.push({ type, length, bodyDiskOffset });
      normalizedHeaderBytes += 4 + length;
    }
  }

  if (!isLast) return null;
  if (!hasPrependedId3 && strippedPictureBlocks === 0) return { normalized: false, verified: true };
  if (normalizedHeaderBytes > MAX_NORMALIZED_HEADER_BYTES) return null;

  return {
    normalized: true,
    verified: true,
    keptBlocks,
    diskAudioOffset: pos,
    virtualFileSize: normalizedHeaderBytes + (source.fileSize - pos),
    strippedId3Header: hasPrependedId3,
    strippedPictureBlocks,
  };
}

/** Inspect metadata headers and compatibility fields without building or caching a playback plan. */
export async function inspectFlacPlanHintFromSource(source: FlacByteSource): Promise<FlacPlanHint> {
  const scan = await scanFlacMetadata(source);
  if (!scan) return { normalized: false, verified: false };
  if (!scan.normalized) return scan;
  const { keptBlocks, ...hint } = scan;
  return hint;
}

/**
 * Inspects a FLAC byte source (read-only, local file handle or remote Range source)
 * and builds a cached virtual sanitized header plan ONLY when container metadata contains
 * Chromium FFmpegDemuxer breakers (empty/unsupported PICTURE MIME or prepended ID3v2 tags).
 */
export async function resolveFlacStreamPlanFromSource(
  cacheKey: string,
  source: FlacByteSource,
  signal?: AbortSignal,
): Promise<FlacStreamPlan> {
  signal?.throwIfAborted();
  const cached = getCachedPlan(cacheKey);
  if (cached) return cached;
  const pending = inflightPlans.get(cacheKey);
  if (pending && !pending.controller.signal.aborted) return pending.wait(signal);
  const work = new SharedMediaWork(async (sharedSignal) => {
    try {
      const plan = await inspectFlacStream({
        fileSize: source.fileSize,
        readAt: (offset, length) => {
          sharedSignal.throwIfAborted();
          return source.readAt(offset, length, sharedSignal);
        },
      });
      sharedSignal.throwIfAborted();
      const hasRoom = headerPlanCache.size < MAX_HEADER_CACHE_ENTRIES &&
        cachedHeaderTotalBytes + planHeaderBytes(plan) <= MAX_HEADER_CACHE_TOTAL_BYTES;
      if ((plan.normalized || plan.verified) && (!source.cacheIfRoom || hasRoom)) setCachedPlan(cacheKey, plan);
      return plan;
    } finally {
      source.release?.();
    }
  });
  inflightPlans.set(cacheKey, work);
  void work.promise.finally(() => {
    if (inflightPlans.get(cacheKey) === work) inflightPlans.delete(cacheKey);
  }).catch(() => {});
  return work.wait(signal);
}

async function inspectFlacStream(source: FlacByteSource): Promise<FlacStreamPlan> {
  const passthrough: FlacStreamPlan = {
    normalized: false,
    virtualFileSize: source.fileSize,
  };

  try {
    const scan = await scanFlacMetadata(source);
    if (!scan) return passthrough;
    if (!scan.normalized) return { ...passthrough, verified: true };

    const { keptBlocks, diskAudioOffset, virtualFileSize, strippedId3Header, strippedPictureBlocks } = scan;
    const headerParts: Buffer[] = [FLAC_MAGIC];
    for (let i = 0; i < keptBlocks.length; i += 1) {
      const block = keptBlocks[i];
      const blockHdr = Buffer.allocUnsafe(4);
      const isFinalKept = i === keptBlocks.length - 1;
      blockHdr[0] = (isFinalKept ? 0x80 : 0x00) | (block.type & 0x7f);
      blockHdr[1] = (block.length >> 16) & 0xff;
      blockHdr[2] = (block.length >> 8) & 0xff;
      blockHdr[3] = block.length & 0xff;
      headerParts.push(blockHdr);

      if (block.length > 0) {
        const bodyBuf = await source.readAt(block.bodyDiskOffset, block.length);
        if (bodyBuf.length !== block.length) {
          return passthrough;
        }
        headerParts.push(bodyBuf);
      }
    }

    const headerBuffer = Buffer.concat(headerParts);
    const plan: FlacStreamPlan = {
      normalized: true,
      headerBuffer,
      diskAudioOffset,
      virtualFileSize,
      strippedId3Header,
      strippedPictureBlocks,
    };

    return plan;
  } catch {
    return passthrough;
  }
}

export async function resolveFlacStreamPlan(
  filePath: string,
  fileSize: number,
  mtimeMs: number,
): Promise<FlacStreamPlan> {
  const cacheKey = buildCacheKey(filePath, fileSize, mtimeMs);
  const cached = getCachedPlan(cacheKey);
  if (cached) {
    return cached;
  }

  let handle: fsPromises.FileHandle | null = null;
  try {
    handle = await fsPromises.open(filePath, 'r');
    const source: FlacByteSource = {
      fileSize,
      readAt: (offset, length) => readExactFromHandle(handle!, offset, length),
    };
    return await resolveFlacStreamPlanFromSource(cacheKey, source);
  } catch {
    return {
      normalized: false,
      virtualFileSize: fileSize,
    };
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
}

async function* iterateVirtualFlacRange(
  headerSlice: Buffer,
  filePath: string,
  diskStart: number,
  diskEnd: number,
): AsyncGenerator<Uint8Array, void, void> {
  if (headerSlice.byteLength > 0) {
    yield new Uint8Array(headerSlice);
  }
  const fileStream = fs.createReadStream(filePath, { start: diskStart, end: diskEnd });
  try {
    for await (const chunk of fileStream) {
      yield chunk as Uint8Array;
    }
  } finally {
    fileStream.destroy();
  }
}

/**
 * Streams any valid byte range `[start, end]` of a normalized FLAC virtual view
 * without touching audio frames or buffering the file in memory.
 */
export function createNormalizedFlacByteStream(
  filePath: string,
  plan: Extract<FlacStreamPlan, { normalized: true }>,
  start: number,
  end: number,
): ReadableStream<Uint8Array> {
  const headerLen = plan.headerBuffer.length;

  // Entirely within normalized metadata header
  if (end < headerLen) {
    const slice = Buffer.from(plan.headerBuffer.subarray(start, end + 1));
    return Readable.toWeb(Readable.from([slice])) as ReadableStream<Uint8Array>;
  }

  // Entirely within raw audio payload on disk (direct pass-through with offset translation)
  if (start >= headerLen) {
    const diskStart = plan.diskAudioOffset + (start - headerLen);
    const diskEnd = plan.diskAudioOffset + (end - headerLen);
    const nodeStream = fs.createReadStream(filePath, { start: diskStart, end: diskEnd });
    return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
  }

  // Spans header boundary into raw disk audio frames
  const headerSlice = Buffer.from(plan.headerBuffer.subarray(start, headerLen));
  const diskStart = plan.diskAudioOffset;
  const diskEnd = plan.diskAudioOffset + (end - headerLen);
  const nodeStream = Readable.from(
    iterateVirtualFlacRange(headerSlice, filePath, diskStart, diskEnd),
  );
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}
