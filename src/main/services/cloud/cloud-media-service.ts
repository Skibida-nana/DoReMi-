import fs from 'node:fs';
import { Readable } from 'node:stream';
import type Database from 'better-sqlite3';
import type { CloudProviderAdapter } from '../../../shared/contracts/cloud-drive';
import type { CloudCacheService } from './cloud-cache-service';
import type { CloudLibraryService } from './cloud-library-service';
import { getAlacStreamManager } from '../alac-decoder';
import {
  RemoteAlacStreamManager,
  type RemoteByteFetchResult,
  type RemoteByteRangeFetcher,
} from '../connect/remote-alac-decoder';

const RETRYABLE_HTTP = new Set([429, 500, 502, 503, 504]);

function parseSingleByteRange(
  rangeHeader: string,
  totalSize: number,
): { start: number; end: number } | 'unsatisfiable' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
  if (!match) return null;
  let start = match[1] ? Number(match[1]) : 0;
  let end = match[2] ? Number(match[2]) : totalSize - 1;
  if (!match[1] && match[2]) {
    const suffix = Number(match[2]);
    if (suffix <= 0) return 'unsatisfiable';
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= totalSize || end < start) {
    return 'unsatisfiable';
  }
  end = Math.min(end, totalSize - 1);
  return { start, end };
}

export interface CloudPlaybackDiagnosticEntry {
  timestamp: string;
  trackId: string;
  sourceKind: 'gdrive';
  transport: 'offline_cache' | 'temp_cache' | 'gdrive_https';
  route: string;
  httpStatus: number;
  requestedRange: string | null;
  contentType: string | null;
  contentLength: string | null;
  contentRange: string | null;
  cacheHit: boolean;
  failureCategory:
    | null
    | 'auth_required'
    | 'permission_denied'
    | 'file_unavailable'
    | 'invalid_range'
    | 'network_failure';
}

export class CloudMediaService {
  private readonly db: Database.Database;
  private readonly provider: CloudProviderAdapter;
  private readonly cache: CloudCacheService;
  private readonly library?: CloudLibraryService;
  private readonly diagnostics: CloudPlaybackDiagnosticEntry[] = [];
  private readonly remoteAlac = new RemoteAlacStreamManager();

  constructor(options: {
    db: Database.Database;
    provider: CloudProviderAdapter;
    cache: CloudCacheService;
    library?: CloudLibraryService;
  }) {
    this.db = options.db;
    this.provider = options.provider;
    this.cache = options.cache;
    this.library = options.library;
  }

  async resolveArtworkHttpResponse(request: Request): Promise<Response> {
    if (!this.library) return new Response('Not found', { status: 404 });
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length !== 2) return new Response('Invalid artwork path', { status: 400 });
    const accountId = decodeURIComponent(parts[0]);
    const fileId = decodeURIComponent(parts[1]);
    if (!accountId || !fileId || accountId.includes('..') || fileId.includes('..')) {
      return new Response('Forbidden', { status: 403 });
    }
    const art = await this.library.getCloudArtworkData(accountId, fileId);
    if (!art) return new Response('Artwork not found', { status: 404 });
    return new Response(new Uint8Array(art.buffer), {
      status: 200,
      headers: {
        'Content-Type': art.mimeType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  async resolveMediaHttpResponse(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length !== 2) {
      return new Response('Invalid cloud media path', { status: 400 });
    }
    const accountId = decodeURIComponent(parts[0]);
    const fileId = decodeURIComponent(parts[1]);
    if (
      !accountId ||
      !fileId ||
      accountId.includes('..') ||
      fileId.includes('..') ||
      fileId.includes('/')
    ) {
      return new Response('Forbidden path', { status: 403 });
    }

    // Enforce account boundary: explicitly disconnected accounts cannot stream even cached copies
    const accountRow = this.db
      .prepare('SELECT status FROM cloud_accounts WHERE account_id = ?')
      .get(accountId) as { status: string } | undefined;
    if (!accountRow || accountRow.status === 'disconnected') {
      return new Response('Cloud account disconnected', { status: 401 });
    }

    const trackRow = this.db
      .prepare(
        'SELECT revision_id, mime_type, codec, container, file_size_bytes, status FROM cloud_tracks WHERE account_id = ? AND file_id = ?',
      )
      .get(accountId, fileId) as
      | {
          revision_id: string | null;
          mime_type: string | null;
          codec: string | null;
          container: string | null;
          file_size_bytes: number | null;
          status: string;
        }
      | undefined;
    if (!trackRow || trackRow.status === 'trashed') {
      return new Response('Cloud track not found', { status: 404 });
    }

    const rangeHeader = request.headers.get('range') || undefined;
    const contentType = trackRow.mime_type || 'application/octet-stream';
    const isM4aOrAlacCandidate =
      trackRow.codec?.toLowerCase() === 'alac' ||
      trackRow.container?.toLowerCase() === 'm4a' ||
      trackRow.container?.toLowerCase() === 'mp4' ||
      trackRow.container?.toLowerCase() === 'alac' ||
      /mp4|m4a|alac/i.test(contentType);

    // 1. Check complete cached / offline file first
    const cached = this.cache.getCompleteCachedFile(accountId, fileId, trackRow.revision_id);
    if (cached) {
      if (isM4aOrAlacCandidate) {
        const alacResp = await getAlacStreamManager().resolveAlacWavResponse(
          request,
          cached.localPath,
          { 'X-NOT-Cloud-Source': cached.isPinnedOffline ? 'offline-alac-wav' : 'cache-alac-wav' },
        );
        if (alacResp) {
          this.recordDiagnostic({
            trackId: `gdrive:${accountId}:${fileId}`,
            transport: cached.isPinnedOffline ? 'offline_cache' : 'temp_cache',
            httpStatus: alacResp.status,
            requestedRange: rangeHeader ?? null,
            contentType: alacResp.headers.get('Content-Type'),
            contentLength: alacResp.headers.get('Content-Length'),
            contentRange: alacResp.headers.get('Content-Range'),
            cacheHit: true,
            failureCategory: null,
          });
          return alacResp;
        }
      }
      const total = cached.sizeBytes;
      if (rangeHeader) {
        const parsed = parseSingleByteRange(rangeHeader, total);
        if (parsed === 'unsatisfiable') {
          this.recordDiagnostic({
            trackId: `gdrive:${accountId}:${fileId}`,
            transport: cached.isPinnedOffline ? 'offline_cache' : 'temp_cache',
            httpStatus: 416,
            requestedRange: rangeHeader,
            contentType,
            contentLength: null,
            contentRange: `bytes */${total}`,
            cacheHit: true,
            failureCategory: 'invalid_range',
          });
          return new Response(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          });
        }
        if (parsed) {
          const length = parsed.end - parsed.start + 1;
          const nodeStream = fs.createReadStream(cached.localPath, {
            start: parsed.start,
            end: parsed.end,
          });
          const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>;
          this.recordDiagnostic({
            trackId: `gdrive:${accountId}:${fileId}`,
            transport: cached.isPinnedOffline ? 'offline_cache' : 'temp_cache',
            httpStatus: 206,
            requestedRange: rangeHeader,
            contentType,
            contentLength: String(length),
            contentRange: `bytes ${parsed.start}-${parsed.end}/${total}`,
            cacheHit: true,
            failureCategory: null,
          });
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': contentType,
              'Content-Length': String(length),
              'Content-Range': `bytes ${parsed.start}-${parsed.end}/${total}`,
              'Accept-Ranges': 'bytes',
              'X-NOT-Cloud-Source': cached.isPinnedOffline ? 'offline' : 'cache',
            },
          });
        }
      }
      const nodeStream = fs.createReadStream(cached.localPath);
      const webStream = Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>;
      this.recordDiagnostic({
        trackId: `gdrive:${accountId}:${fileId}`,
        transport: cached.isPinnedOffline ? 'offline_cache' : 'temp_cache',
        httpStatus: 200,
        requestedRange: rangeHeader ?? null,
        contentType,
        contentLength: String(total),
        contentRange: null,
        cacheHit: true,
        failureCategory: null,
      });
      return new Response(webStream, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(total),
          'Accept-Ranges': 'bytes',
          'X-NOT-Cloud-Source': cached.isPinnedOffline ? 'offline' : 'cache',
        },
      });
    }

    // 2. For M4A/ALAC candidates, probe via RemoteAlacStreamManager so ALAC streams as seekable WAV PCM
    if (isM4aOrAlacCandidate) {
      const rangeFetcher: RemoteByteRangeFetcher = async (start, end, sig) => {
        const rangeStr = `bytes=${start}-${end}`;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          if (sig?.aborted) throw new Error('Aborted');
          const upstream = await this.provider.fetchMediaRange(accountId, fileId, rangeStr, sig);
          if (RETRYABLE_HTTP.has(upstream.status) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
            continue;
          }
          if (upstream.status !== 200 && upstream.status !== 206) {
            throw new Error(`Cloud ALAC fetch failed (HTTP ${upstream.status})`);
          }
          let buf: Buffer;
          if (Buffer.isBuffer(upstream.body)) {
            buf = upstream.body;
          } else {
            const reader = upstream.body.getReader();
            const chunks: Buffer[] = [];
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) chunks.push(Buffer.from(value));
            }
            buf = Buffer.concat(chunks);
          }
          let totalSize: number | null = trackRow.file_size_bytes ?? null;
          const cr = upstream.headers['content-range'];
          if (cr) {
            const slash = cr.lastIndexOf('/');
            if (slash >= 0) {
              const parsedTotal = Number(cr.slice(slash + 1));
              if (Number.isFinite(parsedTotal) && parsedTotal > 0) totalSize = parsedTotal;
            }
          } else if (upstream.status === 200) {
            totalSize = buf.length;
          }
          return {
            status: upstream.status,
            totalSize,
            buffer: upstream.status === 200 && start > 0 ? buf.subarray(start, end + 1) : buf,
            revision: trackRow.revision_id ?? 'v1',
            etag: trackRow.revision_id ?? 'v1',
          } satisfies RemoteByteFetchResult;
        }
        throw new Error('Cloud ALAC fetch exhausted retries');
      };

      try {
        const alacKey = `gdrive:${accountId}:${fileId}:${trackRow.revision_id ?? 'v1'}`;
        const entry = await this.remoteAlac.resolveEntry(alacKey, rangeFetcher, request.signal);
        if (entry.codec === 'alac') {
          const alacResp = await this.remoteAlac.createWavMediaResponse({
            entry,
            method: request.method,
            rangeHeader: rangeHeader ?? null,
            corsHeaders: { 'X-NOT-Cloud-Source': 'stream-alac-wav' },
            fetcher: rangeFetcher,
            signal: request.signal,
          });
          this.recordDiagnostic({
            trackId: `gdrive:${accountId}:${fileId}`,
            transport: 'gdrive_https',
            httpStatus: alacResp.status,
            requestedRange: rangeHeader ?? null,
            contentType: alacResp.headers.get('Content-Type'),
            contentLength: alacResp.headers.get('Content-Length'),
            contentRange: alacResp.headers.get('Content-Range'),
            cacheHit: false,
            failureCategory: null,
          });
          return alacResp;
        }
      } catch {
        // Fall through to standard HTTP range streaming if probe fails or track is non-ALAC
      }
    }

    // 3. Stream via Google Drive provider with bounded backoff & strict Range validation
    let lastStatus = 502;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (request.signal?.aborted) {
        return new Response('Aborted', { status: 499 });
      }
      let upstream: Awaited<ReturnType<CloudProviderAdapter['fetchMediaRange']>>;
      try {
        upstream = await this.provider.fetchMediaRange(
          accountId,
          fileId,
          rangeHeader,
          request.signal,
        );
      } catch {
        lastStatus = 503;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
          continue;
        }
        this.recordDiagnostic({
          trackId: `gdrive:${accountId}:${fileId}`,
          transport: 'gdrive_https',
          httpStatus: 503,
          requestedRange: rangeHeader ?? null,
          contentType,
          contentLength: null,
          contentRange: null,
          cacheHit: false,
          failureCategory: 'network_failure',
        });
        return new Response('Cloud network error', { status: 503 });
      }
      lastStatus = upstream.status;

      if (RETRYABLE_HTTP.has(upstream.status) && attempt < 2) {
        const retryAfterSec = Number(upstream.headers['retry-after'] || '0');
        const backoffMs = retryAfterSec > 0 ? Math.min(5000, retryAfterSec * 1000) : 200 * 2 ** attempt;
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }

      if (upstream.status === 416) {
        this.recordDiagnostic({
          trackId: `gdrive:${accountId}:${fileId}`,
          transport: 'gdrive_https',
          httpStatus: 416,
          requestedRange: rangeHeader ?? null,
          contentType,
          contentLength: null,
          contentRange: upstream.headers['content-range'] ?? null,
          cacheHit: false,
          failureCategory: 'invalid_range',
        });
        return new Response(null, {
          status: 416,
          headers: upstream.headers['content-range']
            ? { 'Content-Range': upstream.headers['content-range'] }
            : undefined,
        });
      }

      if (upstream.status !== 200 && upstream.status !== 206) {
        const failureCategory =
          upstream.status === 401
            ? 'auth_required'
            : upstream.status === 403
              ? 'permission_denied'
              : upstream.status === 404
                ? 'file_unavailable'
                : 'network_failure';
        this.recordDiagnostic({
          trackId: `gdrive:${accountId}:${fileId}`,
          transport: 'gdrive_https',
          httpStatus: upstream.status,
          requestedRange: rangeHeader ?? null,
          contentType,
          contentLength: null,
          contentRange: null,
          cacheHit: false,
          failureCategory,
        });
        return new Response(`Cloud upstream error (${upstream.status})`, {
          status: upstream.status,
        });
      }

      // Never fabricate HTTP 206 if upstream returned 200 without Content-Range
      const respHeaders: Record<string, string> = {
        'Content-Type': upstream.headers['content-type'] || contentType,
        'Accept-Ranges': 'bytes',
        'X-NOT-Cloud-Source': 'stream',
      };
      if (upstream.headers['content-length']) {
        respHeaders['Content-Length'] = upstream.headers['content-length'];
      }
      if (upstream.status === 206 && upstream.headers['content-range']) {
        respHeaders['Content-Range'] = upstream.headers['content-range'];
      }

      this.recordDiagnostic({
        trackId: `gdrive:${accountId}:${fileId}`,
        transport: 'gdrive_https',
        httpStatus: upstream.status,
        requestedRange: rangeHeader ?? null,
        contentType: respHeaders['Content-Type'],
        contentLength: respHeaders['Content-Length'] ?? null,
        contentRange: respHeaders['Content-Range'] ?? null,
        cacheHit: false,
        failureCategory: null,
      });

      const bodyInit: BodyInit = Buffer.isBuffer(upstream.body)
        ? new Uint8Array(upstream.body)
        : upstream.body;
      return new Response(bodyInit, {
        status: upstream.status,
        headers: respHeaders,
      });
    }

    return new Response(`Cloud stream failed (${lastStatus})`, { status: lastStatus });
  }

  getDiagnostics(): CloudPlaybackDiagnosticEntry[] {
    return [...this.diagnostics];
  }

  private recordDiagnostic(
    entry: Omit<CloudPlaybackDiagnosticEntry, 'timestamp' | 'sourceKind' | 'route'>,
  ): void {
    this.diagnostics.push({
      timestamp: new Date().toISOString(),
      sourceKind: 'gdrive',
      route: 'lossless-media://gdrive-track',
      ...entry,
    });
    if (this.diagnostics.length > 80) {
      this.diagnostics.shift();
    }
  }
}
