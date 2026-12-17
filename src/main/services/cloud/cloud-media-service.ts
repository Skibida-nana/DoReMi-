import fs from 'node:fs';
import { Readable } from 'node:stream';
import type Database from 'better-sqlite3';
import type { CloudProviderAdapter } from '../../../shared/contracts/cloud-drive';
import type { CloudCacheService } from './cloud-cache-service';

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

export class CloudMediaService {
  private readonly db: Database.Database;
  private readonly provider: CloudProviderAdapter;
  private readonly cache: CloudCacheService;

  constructor(options: {
    db: Database.Database;
    provider: CloudProviderAdapter;
    cache: CloudCacheService;
  }) {
    this.db = options.db;
    this.provider = options.provider;
    this.cache = options.cache;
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
        'SELECT revision_id, mime_type, file_size_bytes, status FROM cloud_tracks WHERE account_id = ? AND file_id = ?',
      )
      .get(accountId, fileId) as
      | {
          revision_id: string | null;
          mime_type: string | null;
          file_size_bytes: number | null;
          status: string;
        }
      | undefined;
    if (!trackRow || trackRow.status === 'trashed') {
      return new Response('Cloud track not found', { status: 404 });
    }

    const rangeHeader = request.headers.get('range') || undefined;
    const contentType = trackRow.mime_type || 'application/octet-stream';

    // 1. Check complete cached / offline file first
    const cached = this.cache.getCompleteCachedFile(accountId, fileId, trackRow.revision_id);
    if (cached) {
      const total = cached.sizeBytes;
      if (rangeHeader) {
        const parsed = parseSingleByteRange(rangeHeader, total);
        if (parsed === 'unsatisfiable') {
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

    // 2. Stream via Google Drive provider with bounded backoff & strict Range validation
    let lastStatus = 502;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (request.signal?.aborted) {
        return new Response('Aborted', { status: 499 });
      }
      const upstream = await this.provider.fetchMediaRange(
        accountId,
        fileId,
        rangeHeader,
        request.signal,
      );
      lastStatus = upstream.status;

      if (RETRYABLE_HTTP.has(upstream.status) && attempt < 2) {
        const retryAfterSec = Number(upstream.headers['retry-after'] || '0');
        const backoffMs = retryAfterSec > 0 ? Math.min(5000, retryAfterSec * 1000) : 200 * 2 ** attempt;
        await new Promise((r) => setTimeout(r, backoffMs));
        continue;
      }

      if (upstream.status === 416) {
        return new Response(null, {
          status: 416,
          headers: upstream.headers['content-range']
            ? { 'Content-Range': upstream.headers['content-range'] }
            : undefined,
        });
      }

      if (upstream.status !== 200 && upstream.status !== 206) {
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
}
