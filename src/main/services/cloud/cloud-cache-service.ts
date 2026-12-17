import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type {
  CloudCacheStats,
  CloudOfflineDownloadProgress,
  CloudProviderAdapter,
} from '../../../shared/contracts/cloud-drive';
import { makeGdriveTrackId } from '../../../shared/contracts/cloud-drive';

export const DEFAULT_CLOUD_TEMP_CACHE_BYTES = 1024 * 1024 * 1024; // 1 GiB

function makeCacheKey(accountId: string, fileId: string, revisionId: string | null): string {
  return `${accountId}:${fileId}:${revisionId ?? 'default'}`;
}

export class CloudCacheService {
  private readonly db: Database.Database;
  private readonly cacheRoot: string;
  private maxTempCacheBytes: number;
  private readonly activeTrackKeys = new Set<string>();
  private readonly activeDownloads = new Map<string, AbortController>();

  constructor(options: {
    db: Database.Database;
    userDataDir: string;
    maxTempCacheBytes?: number;
  }) {
    this.db = options.db;
    this.cacheRoot = path.resolve(options.userDataDir, 'cloud-cache');
    this.maxTempCacheBytes = options.maxTempCacheBytes ?? DEFAULT_CLOUD_TEMP_CACHE_BYTES;
  }

  getMaxTempCacheBytes(): number {
    return this.maxTempCacheBytes;
  }

  setMaxTempCacheBytes(bytes: number): void {
    this.maxTempCacheBytes = Math.max(64 * 1024 * 1024, Math.round(bytes));
    this.evictTempCacheLru();
  }

  markTrackActive(accountId: string, fileId: string, revisionId: string | null): void {
    this.activeTrackKeys.add(makeCacheKey(accountId, fileId, revisionId));
  }

  unmarkTrackActive(accountId: string, fileId: string, revisionId: string | null): void {
    this.activeTrackKeys.delete(makeCacheKey(accountId, fileId, revisionId));
  }

  private getSafeAccountDir(accountId: string, kind: 'temp' | 'offline'): string {
    const safeAcc = accountId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const target = path.resolve(this.cacheRoot, safeAcc, kind);
    if (!target.startsWith(this.cacheRoot + path.sep)) {
      throw new Error('Đường dẫn cache không hợp lệ.');
    }
    return target;
  }

  private isInsideCacheRoot(candidatePath: string): boolean {
    const resolved = path.resolve(candidatePath);
    return resolved.startsWith(this.cacheRoot + path.sep);
  }

  getCompleteCachedFile(
    accountId: string,
    fileId: string,
    revisionId: string | null,
  ): { localPath: string; sizeBytes: number; isPinnedOffline: boolean } | null {
    const cacheKey = makeCacheKey(accountId, fileId, revisionId);
    const row = this.db
      .prepare(
        'SELECT local_path, size_bytes, is_pinned_offline, is_complete FROM cloud_cache_entries WHERE cache_key = ?',
      )
      .get(cacheKey) as
      | {
          local_path: string;
          size_bytes: number;
          is_pinned_offline: number;
          is_complete: number;
        }
      | undefined;

    if (!row || row.is_complete !== 1 || !this.isInsideCacheRoot(row.local_path)) {
      return null;
    }
    if (!fs.existsSync(row.local_path)) {
      this.db.prepare('DELETE FROM cloud_cache_entries WHERE cache_key = ?').run(cacheKey);
      return null;
    }

    this.db
      .prepare('UPDATE cloud_cache_entries SET last_accessed_at = ? WHERE cache_key = ?')
      .run(new Date().toISOString(), cacheKey);

    return {
      localPath: row.local_path,
      sizeBytes: row.size_bytes,
      isPinnedOffline: row.is_pinned_offline === 1,
    };
  }

  async writeCompleteEntry(input: {
    accountId: string;
    fileId: string;
    revisionId: string | null;
    bytes: Buffer;
    expectedSizeBytes?: number | null;
    md5Checksum?: string | null;
    pinOffline: boolean;
  }): Promise<string> {
    if (
      input.expectedSizeBytes !== null &&
      input.expectedSizeBytes !== undefined &&
      input.bytes.length !== input.expectedSizeBytes
    ) {
      throw new Error(`Kích thước tệp tải xuống không khớp (${input.bytes.length} != ${input.expectedSizeBytes}).`);
    }
    if (input.md5Checksum) {
      const actualMd5 = crypto.createHash('md5').update(input.bytes).digest('hex');
      if (actualMd5.toLowerCase() !== input.md5Checksum.toLowerCase()) {
        throw new Error('Checksum MD5 tệp Google Drive không khớp (nghi ngờ hỏng dữ liệu).');
      }
    }

    const dir = this.getSafeAccountDir(input.accountId, input.pinOffline ? 'offline' : 'temp');
    await fs.promises.mkdir(dir, { recursive: true });
    const safeFile = `${input.fileId.replace(/[^a-zA-Z0-9_-]/g, '_')}-${(input.revisionId ?? 'v1').replace(/[^a-zA-Z0-9_-]/g, '_')}.bin`;
    const finalPath = path.join(dir, safeFile);
    const tmpPath = `${finalPath}.${crypto.randomUUID().slice(0, 8)}.tmp`;

    await fs.promises.writeFile(tmpPath, input.bytes);
    await fs.promises.rename(tmpPath, finalPath);

    const now = new Date().toISOString();
    const cacheKey = makeCacheKey(input.accountId, input.fileId, input.revisionId);

    // Invalidate older revisions for the same (accountId, fileId)
    const oldRows = this.db
      .prepare('SELECT cache_key, local_path FROM cloud_cache_entries WHERE account_id = ? AND file_id = ? AND cache_key != ?')
      .all(input.accountId, input.fileId, cacheKey) as Array<{ cache_key: string; local_path: string }>;
    for (const old of oldRows) {
      if (this.isInsideCacheRoot(old.local_path) && fs.existsSync(old.local_path)) {
        await fs.promises.unlink(old.local_path).catch(() => {});
      }
      this.db.prepare('DELETE FROM cloud_cache_entries WHERE cache_key = ?').run(old.cache_key);
    }

    this.db
      .prepare(
        `INSERT INTO cloud_cache_entries (
           cache_key, account_id, file_id, revision_id, local_path,
           size_bytes, expected_size_bytes, md5_checksum,
           is_pinned_offline, is_complete, last_accessed_at, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET
           local_path = excluded.local_path,
           size_bytes = excluded.size_bytes,
           is_pinned_offline = CASE WHEN cloud_cache_entries.is_pinned_offline = 1 THEN 1 ELSE excluded.is_pinned_offline END,
           is_complete = 1,
           last_accessed_at = excluded.last_accessed_at`,
      )
      .run(
        cacheKey,
        input.accountId,
        input.fileId,
        input.revisionId,
        finalPath,
        input.bytes.length,
        input.expectedSizeBytes ?? input.bytes.length,
        input.md5Checksum ?? null,
        input.pinOffline ? 1 : 0,
        now,
        now,
      );

    if (!input.pinOffline) {
      this.evictTempCacheLru();
    }
    return finalPath;
  }

  async downloadForOffline(input: {
    accountId: string;
    fileId: string;
    revisionId: string | null;
    expectedSizeBytes: number | null;
    md5Checksum: string | null;
    provider: CloudProviderAdapter;
    onProgress?: (p: CloudOfflineDownloadProgress) => void;
  }): Promise<string> {
    const trackId = makeGdriveTrackId(input.accountId, input.fileId);
    const existingController = this.activeDownloads.get(trackId);
    if (existingController) {
      throw new Error('Bài hát này đang được tải xuống.');
    }

    const controller = new AbortController();
    this.activeDownloads.set(trackId, controller);

    try {
      input.onProgress?.({
        trackId,
        accountId: input.accountId,
        fileId: input.fileId,
        downloadedBytes: 0,
        totalBytes: input.expectedSizeBytes,
        status: 'downloading',
      });

      const resp = await input.provider.fetchMediaRange(
        input.accountId,
        input.fileId,
        undefined,
        controller.signal,
      );
      if (resp.status < 200 || resp.status >= 300) {
        throw new Error(`Tải offline thất bại (HTTP ${resp.status}).`);
      }

      let fullBuffer: Buffer;
      if (Buffer.isBuffer(resp.body)) {
        fullBuffer = resp.body;
      } else {
        const reader = resp.body.getReader();
        const chunks: Buffer[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            const buf = Buffer.from(value);
            chunks.push(buf);
            received += buf.length;
            input.onProgress?.({
              trackId,
              accountId: input.accountId,
              fileId: input.fileId,
              downloadedBytes: received,
              totalBytes: input.expectedSizeBytes,
              status: 'downloading',
            });
          }
        }
        fullBuffer = Buffer.concat(chunks);
      }

      const finalPath = await this.writeCompleteEntry({
        accountId: input.accountId,
        fileId: input.fileId,
        revisionId: input.revisionId,
        bytes: fullBuffer,
        expectedSizeBytes: input.expectedSizeBytes,
        md5Checksum: input.md5Checksum,
        pinOffline: true,
      });

      input.onProgress?.({
        trackId,
        accountId: input.accountId,
        fileId: input.fileId,
        downloadedBytes: fullBuffer.length,
        totalBytes: fullBuffer.length,
        status: 'completed',
      });

      return finalPath;
    } catch (err) {
      input.onProgress?.({
        trackId,
        accountId: input.accountId,
        fileId: input.fileId,
        downloadedBytes: 0,
        totalBytes: input.expectedSizeBytes,
        status: controller.signal.aborted ? 'canceled' : 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    } finally {
      this.activeDownloads.delete(trackId);
    }
  }

  cancelDownload(accountId: string, fileId: string): boolean {
    const trackId = makeGdriveTrackId(accountId, fileId);
    const ctrl = this.activeDownloads.get(trackId);
    if (!ctrl) return false;
    ctrl.abort();
    return true;
  }

  evictTempCacheLru(): number {
    const tempRows = this.db
      .prepare(
        `SELECT cache_key, local_path, size_bytes
         FROM cloud_cache_entries
         WHERE is_pinned_offline = 0
         ORDER BY last_accessed_at ASC`,
      )
      .all() as Array<{ cache_key: string; local_path: string; size_bytes: number }>;

    let totalTemp = tempRows.reduce((s, r) => s + r.size_bytes, 0);
    let evicted = 0;
    for (const row of tempRows) {
      if (totalTemp <= this.maxTempCacheBytes) break;
      if (this.activeTrackKeys.has(row.cache_key)) continue;
      if (this.isInsideCacheRoot(row.local_path) && fs.existsSync(row.local_path)) {
        try {
          fs.unlinkSync(row.local_path);
        } catch {
          continue;
        }
      }
      this.db.prepare('DELETE FROM cloud_cache_entries WHERE cache_key = ?').run(row.cache_key);
      totalTemp -= row.size_bytes;
      evicted += 1;
    }
    return evicted;
  }

  clearTempCache(accountId?: string): number {
    const rows = accountId
      ? (this.db
          .prepare('SELECT cache_key, local_path FROM cloud_cache_entries WHERE is_pinned_offline = 0 AND account_id = ?')
          .all(accountId) as Array<{ cache_key: string; local_path: string }>)
      : (this.db
          .prepare('SELECT cache_key, local_path FROM cloud_cache_entries WHERE is_pinned_offline = 0')
          .all() as Array<{ cache_key: string; local_path: string }>);

    let removed = 0;
    for (const row of rows) {
      if (this.activeTrackKeys.has(row.cache_key)) continue;
      if (this.isInsideCacheRoot(row.local_path) && fs.existsSync(row.local_path)) {
        try {
          fs.unlinkSync(row.local_path);
        } catch {
          continue;
        }
      }
      this.db.prepare('DELETE FROM cloud_cache_entries WHERE cache_key = ?').run(row.cache_key);
      removed += 1;
    }
    return removed;
  }

  removeOfflineTrack(accountId: string, fileId: string): boolean {
    const rows = this.db
      .prepare('SELECT cache_key, local_path FROM cloud_cache_entries WHERE account_id = ? AND file_id = ? AND is_pinned_offline = 1')
      .all(accountId, fileId) as Array<{ cache_key: string; local_path: string }>;

    let deleted = false;
    for (const row of rows) {
      if (this.isInsideCacheRoot(row.local_path) && fs.existsSync(row.local_path)) {
        fs.unlinkSync(row.local_path);
      }
      this.db.prepare('DELETE FROM cloud_cache_entries WHERE cache_key = ?').run(row.cache_key);
      deleted = true;
    }
    return deleted;
  }

  purgeAccountCache(accountId: string): void {
    const rows = this.db
      .prepare('SELECT cache_key, local_path FROM cloud_cache_entries WHERE account_id = ?')
      .all(accountId) as Array<{ cache_key: string; local_path: string }>;
    for (const row of rows) {
      if (this.isInsideCacheRoot(row.local_path) && fs.existsSync(row.local_path)) {
        try {
          fs.unlinkSync(row.local_path);
        } catch {
          // ignore
        }
      }
    }
    this.db.prepare('DELETE FROM cloud_cache_entries WHERE account_id = ?').run(accountId);
  }

  getCacheStats(): CloudCacheStats {
    const row = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN is_pinned_offline = 0 THEN size_bytes ELSE 0 END), 0) AS tempBytes,
           COALESCE(SUM(CASE WHEN is_pinned_offline = 1 THEN size_bytes ELSE 0 END), 0) AS pinnedBytes,
           COALESCE(SUM(CASE WHEN is_complete = 1 THEN 1 ELSE 0 END), 0) AS cachedCount,
           COALESCE(SUM(CASE WHEN is_pinned_offline = 1 AND is_complete = 1 THEN 1 ELSE 0 END), 0) AS pinnedCount
         FROM cloud_cache_entries`,
      )
      .get() as {
      tempBytes: number;
      pinnedBytes: number;
      cachedCount: number;
      pinnedCount: number;
    };

    return {
      tempCacheBytes: row.tempBytes,
      offlinePinnedBytes: row.pinnedBytes,
      maxTempCacheBytes: this.maxTempCacheBytes,
      cachedTrackCount: row.cachedCount,
      pinnedTrackCount: row.pinnedCount,
    };
  }
}
