import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import {
  parseGdriveTrackId,
  sanitizeExportFilename,
  type CloudDownloadCollisionPolicy,
  type CloudDownloadJobRecord,
  type CloudDownloadJobStatus,
  type CloudDownloadMode,
  type CloudDownloadPreferences,
  type CloudProviderAdapter,
  type StartCloudDownloadInput,
} from '../../../shared/contracts/cloud-drive';
import { buildGdriveArtworkUrl } from '../../../shared/contracts/media-protocol';
import type { CloudCacheService } from './cloud-cache-service';
import type { CloudLibraryService } from './cloud-library-service';

const MIME_TO_EXT: Record<string, string> = {
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.aac',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/opus': '.opus',
  'audio/aiff': '.aiff',
};

function rowToJob(row: Record<string, unknown>): CloudDownloadJobRecord {
  return {
    jobId: String(row.job_id),
    trackId: String(row.track_id),
    sourceId: String(row.source_id),
    accountId: String(row.account_id),
    fileId: String(row.file_id),
    mode: (row.mode === 'export' ? 'export' : 'offline') as CloudDownloadMode,
    title: String(row.title),
    artist: row.artist ? String(row.artist) : null,
    artworkUrl: row.artwork_url ? String(row.artwork_url) : null,
    destinationDir: row.destination_dir ? String(row.destination_dir) : null,
    finalPath: row.final_path ? String(row.final_path) : null,
    expectedSizeBytes:
      typeof row.expected_size_bytes === 'number' ? row.expected_size_bytes : null,
    downloadedBytes: typeof row.downloaded_bytes === 'number' ? row.downloaded_bytes : 0,
    speedBytesPerSec:
      typeof row.speed_bytes_per_sec === 'number' ? row.speed_bytes_per_sec : null,
    status: String(row.status) as CloudDownloadJobStatus,
    collisionPolicy: (row.collision_policy === 'skip' || row.collision_policy === 'replace'
      ? row.collision_policy
      : 'rename') as CloudDownloadCollisionPolicy,
    importToLocal: Number(row.import_to_local) === 1,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function moveFileSafe(srcPath: string, destPath: string): Promise<void> {
  try {
    await fs.promises.rename(srcPath, destPath);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV') {
      await fs.promises.copyFile(srcPath, destPath);
      await fs.promises.unlink(srcPath).catch(() => {});
      return;
    }
    throw err;
  }
}

export class CloudDownloadService {
  private readonly db: Database.Database;
  private readonly userDataDir: string;
  private readonly prefsPath: string;
  private readonly provider: CloudProviderAdapter;
  private readonly cache: CloudCacheService;
  private readonly library: CloudLibraryService;
  private readonly maxConcurrent = 2;
  private readonly activeControllers = new Map<string, AbortController>();
  private readonly listeners = new Set<(job: CloudDownloadJobRecord) => void>();
  private readonly onExportCompleted?: (job: CloudDownloadJobRecord) => void;
  private prefs: CloudDownloadPreferences;
  private pumping = false;

  constructor(options: {
    db: Database.Database;
    userDataDir: string;
    defaultExportDir: string;
    provider: CloudProviderAdapter;
    cache: CloudCacheService;
    library: CloudLibraryService;
    onExportCompleted?: (job: CloudDownloadJobRecord) => void;
  }) {
    this.db = options.db;
    this.userDataDir = path.resolve(options.userDataDir);
    this.prefsPath = path.join(this.userDataDir, 'cloud-download-prefs.json');
    this.provider = options.provider;
    this.cache = options.cache;
    this.library = options.library;
    this.onExportCompleted = options.onExportCompleted;

    this.prefs = this.loadPreferences(options.defaultExportDir);
    this.cache.setOfflineRoot(this.prefs.offlineStorageDir);
    this.recoverInterruptedJobsOnStartup();
  }

  private loadPreferences(defaultExportDir: string): CloudDownloadPreferences {
    const fallback: CloudDownloadPreferences = {
      defaultMode: 'offline',
      offlineStorageDir: this.cache.getTempCacheRoot(),
      defaultExportDir: path.resolve(defaultExportDir),
      askForDestination: true,
      autoImportExportedToLocal: false,
    };
    try {
      if (fs.existsSync(this.prefsPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.prefsPath, 'utf8')) as Partial<CloudDownloadPreferences>;
        return {
          defaultMode: parsed.defaultMode === 'export' ? 'export' : 'offline',
          offlineStorageDir:
            typeof parsed.offlineStorageDir === 'string' && parsed.offlineStorageDir.trim()
              ? path.resolve(parsed.offlineStorageDir)
              : fallback.offlineStorageDir,
          defaultExportDir:
            typeof parsed.defaultExportDir === 'string' && parsed.defaultExportDir.trim()
              ? path.resolve(parsed.defaultExportDir)
              : fallback.defaultExportDir,
          askForDestination:
            typeof parsed.askForDestination === 'boolean' ? parsed.askForDestination : true,
          autoImportExportedToLocal: Boolean(parsed.autoImportExportedToLocal),
        };
      }
    } catch {
      // use fallback
    }
    return fallback;
  }

  private savePreferences(): void {
    fs.mkdirSync(path.dirname(this.prefsPath), { recursive: true });
    fs.writeFileSync(this.prefsPath, JSON.stringify(this.prefs, null, 2), 'utf8');
  }

  getPreferences(): CloudDownloadPreferences {
    return { ...this.prefs };
  }

  updatePreferences(patch: Partial<CloudDownloadPreferences>): CloudDownloadPreferences {
    this.prefs = {
      ...this.prefs,
      ...patch,
      offlineStorageDir: patch.offlineStorageDir
        ? path.resolve(patch.offlineStorageDir)
        : this.prefs.offlineStorageDir,
      defaultExportDir: patch.defaultExportDir
        ? path.resolve(patch.defaultExportDir)
        : this.prefs.defaultExportDir,
    };
    this.cache.setOfflineRoot(this.prefs.offlineStorageDir);
    this.savePreferences();
    return this.getPreferences();
  }

  private recoverInterruptedJobsOnStartup(): void {
    const now = new Date().toISOString();
    const stale = this.db
      .prepare(
        "SELECT job_id, temp_path FROM cloud_download_jobs WHERE status IN ('queued', 'resolving', 'downloading', 'verifying', 'removing')",
      )
      .all() as Array<{ job_id: string; temp_path: string | null }>;
    for (const row of stale) {
      if (row.temp_path && fs.existsSync(row.temp_path)) {
        try {
          fs.unlinkSync(row.temp_path);
        } catch {
          // ignore
        }
      }
      this.db
        .prepare(
          "UPDATE cloud_download_jobs SET status = 'failed', error_message = ?, temp_path = NULL, updated_at = ? WHERE job_id = ?",
        )
        .run('Ứng dụng đã đóng trước khi hoàn tất tải xuống — nhấn Thử lại để tiếp tục.', now, row.job_id);
    }
  }

  onProgress(listener: (job: CloudDownloadJobRecord) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(job: CloudDownloadJobRecord): void {
    for (const listener of this.listeners) {
      listener(job);
    }
  }

  listJobs(limit = 100): CloudDownloadJobRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM cloud_download_jobs ORDER BY updated_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(rowToJob);
  }

  getJob(jobId: string): CloudDownloadJobRecord | null {
    const row = this.db
      .prepare('SELECT * FROM cloud_download_jobs WHERE job_id = ?')
      .get(jobId) as Record<string, unknown> | undefined;
    return row ? rowToJob(row) : null;
  }

  hasActiveJobs(): boolean {
    const row = this.db
      .prepare("SELECT COUNT(*) AS cnt FROM cloud_download_jobs WHERE status IN ('queued', 'resolving', 'downloading', 'verifying')")
      .get() as { cnt: number };
    return (row?.cnt ?? 0) > 0;
  }

  enqueueDownload(input: StartCloudDownloadInput): CloudDownloadJobRecord {
    const parsed = parseGdriveTrackId(input.trackId);
    if (!parsed) {
      throw new Error('Track ID Google Drive không hợp lệ.');
    }
    const track = this.library.listTracks(parsed.accountId).find((t) => t.trackId === input.trackId);
    if (!track) {
      throw new Error('Không tìm thấy bài hát Google Drive trong chỉ mục.');
    }

    const mode: CloudDownloadMode = input.mode === 'export' ? 'export' : 'offline';
    const destinationDir =
      mode === 'export'
        ? path.resolve(input.destinationDir?.trim() || this.prefs.defaultExportDir)
        : this.prefs.offlineStorageDir;

    // Prevent duplicate concurrent jobs for same track + mode
    const existing = this.db
      .prepare(
        "SELECT * FROM cloud_download_jobs WHERE track_id = ? AND mode = ? AND status IN ('queued', 'resolving', 'downloading', 'verifying') LIMIT 1",
      )
      .get(input.trackId, mode) as Record<string, unknown> | undefined;
    if (existing) {
      return rowToJob(existing);
    }

    const now = new Date().toISOString();
    const jobId = `dl-${crypto.randomUUID()}`;
    const artworkUrl = buildGdriveArtworkUrl(parsed.accountId, parsed.fileId);

    this.db
      .prepare(
        `INSERT INTO cloud_download_jobs (
           job_id, track_id, source_id, account_id, file_id, mode,
           title, artist, artwork_url, destination_dir, final_path, temp_path,
           expected_size_bytes, downloaded_bytes, speed_bytes_per_sec,
           status, collision_policy, import_to_local, error_message, created_at, updated_at
         ) VALUES (?, ?, 'gdrive', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 0, NULL, 'queued', ?, ?, NULL, ?, ?)`,
      )
      .run(
        jobId,
        track.trackId,
        parsed.accountId,
        parsed.fileId,
        mode,
        track.title,
        track.artist,
        artworkUrl,
        destinationDir,
        track.fileSizeBytes,
        input.collisionPolicy ?? 'rename',
        input.importToLocal ? 1 : 0,
        now,
        now,
      );

    const created = this.getJob(jobId)!;
    this.emit(created);
    void this.pumpQueue();
    return created;
  }

  cancelJob(jobId: string): CloudDownloadJobRecord | null {
    const job = this.getJob(jobId);
    if (!job) return null;
    const ctrl = this.activeControllers.get(jobId);
    if (ctrl) {
      ctrl.abort();
    }
    const now = new Date().toISOString();
    this.db
      .prepare("UPDATE cloud_download_jobs SET status = 'cancelled', speed_bytes_per_sec = NULL, updated_at = ? WHERE job_id = ?")
      .run(now, jobId);
    const updated = this.getJob(jobId)!;
    this.emit(updated);
    return updated;
  }

  retryJob(jobId: string): CloudDownloadJobRecord | null {
    const job = this.getJob(jobId);
    if (!job) return null;
    if (this.activeControllers.has(jobId)) return job;
    const now = new Date().toISOString();
    this.db
      .prepare(
        "UPDATE cloud_download_jobs SET status = 'queued', downloaded_bytes = 0, speed_bytes_per_sec = NULL, error_message = NULL, updated_at = ? WHERE job_id = ?",
      )
      .run(now, jobId);
    const updated = this.getJob(jobId)!;
    this.emit(updated);
    void this.pumpQueue();
    return updated;
  }

  removeJobHistory(jobId: string): boolean {
    const job = this.getJob(jobId);
    if (!job) return false;
    if (this.activeControllers.has(jobId)) {
      this.cancelJob(jobId);
    }
    this.db.prepare('DELETE FROM cloud_download_jobs WHERE job_id = ?').run(jobId);
    return true;
  }

  markOfflineRemovedForTrack(trackId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare("UPDATE cloud_download_jobs SET status = 'removed', updated_at = ? WHERE track_id = ? AND mode = 'offline' AND status = 'completed'")
      .run(now, trackId);
  }

  private async pumpQueue(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.activeControllers.size < this.maxConcurrent) {
        const nextRow = this.db
          .prepare("SELECT * FROM cloud_download_jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1")
          .get() as Record<string, unknown> | undefined;
        if (!nextRow) break;
        const job = rowToJob(nextRow);
        void this.runJob(job);
      }
    } finally {
      this.pumping = false;
    }
  }

  private resolveExportPath(
    destDir: string,
    baseFilename: string,
    policy: CloudDownloadCollisionPolicy,
  ): { targetPath: string; skipped: boolean } {
    const resolvedDir = path.resolve(destDir);
    const safeName = sanitizeExportFilename(baseFilename);
    const initial = path.resolve(resolvedDir, safeName);
    if (!initial.startsWith(resolvedDir + path.sep) && initial !== resolvedDir) {
      throw new Error('Đường dẫn tệp xuất không hợp lệ.');
    }
    if (!fs.existsSync(initial)) {
      return { targetPath: initial, skipped: false };
    }
    if (policy === 'skip') {
      return { targetPath: initial, skipped: true };
    }
    if (policy === 'replace') {
      return { targetPath: initial, skipped: false };
    }
    const ext = path.extname(safeName);
    const stem = safeName.slice(0, safeName.length - ext.length);
    for (let i = 1; i < 1000; i += 1) {
      const candidate = path.resolve(resolvedDir, `${stem} (${i})${ext}`);
      if (!fs.existsSync(candidate)) {
        return { targetPath: candidate, skipped: false };
      }
    }
    return { targetPath: path.resolve(resolvedDir, `${stem}-${Date.now()}${ext}`), skipped: false };
  }

  private updateJobRow(
    jobId: string,
    fields: Partial<{
      status: CloudDownloadJobStatus;
      downloadedBytes: number;
      expectedSizeBytes: number | null;
      speedBytesPerSec: number | null;
      finalPath: string | null;
      tempPath: string | null;
      errorMessage: string | null;
    }>,
  ): CloudDownloadJobRecord {
    const current = this.getJob(jobId)!;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE cloud_download_jobs
         SET status = ?, downloaded_bytes = ?, expected_size_bytes = ?,
             speed_bytes_per_sec = ?, final_path = ?, temp_path = ?,
             error_message = ?, updated_at = ?
         WHERE job_id = ?`,
      )
      .run(
        fields.status ?? current.status,
        fields.downloadedBytes ?? current.downloadedBytes,
        fields.expectedSizeBytes !== undefined ? fields.expectedSizeBytes : current.expectedSizeBytes,
        fields.speedBytesPerSec !== undefined ? fields.speedBytesPerSec : current.speedBytesPerSec,
        fields.finalPath !== undefined ? fields.finalPath : current.finalPath,
        fields.tempPath !== undefined ? fields.tempPath : null,
        fields.errorMessage !== undefined ? fields.errorMessage : current.errorMessage,
        now,
        jobId,
      );
    const updated = this.getJob(jobId)!;
    this.emit(updated);
    return updated;
  }

  private async runJob(job: CloudDownloadJobRecord): Promise<void> {
    const ctrl = new AbortController();
    this.activeControllers.set(job.jobId, ctrl);
    let tempPartPath: string | null = null;

    try {
      this.updateJobRow(job.jobId, { status: 'resolving', errorMessage: null });

      const track = this.library.listTracks(job.accountId).find((t) => t.trackId === job.trackId);
      if (!track) {
        throw new Error('Không tìm thấy bài hát Google Drive trong chỉ mục.');
      }

      let targetPath: string;
      if (job.mode === 'offline') {
        targetPath = this.cache.getOfflineTargetPath(job.accountId, job.fileId, track.revisionId);
      } else {
        const destDir = job.destinationDir || this.prefs.defaultExportDir;
        await fs.promises.mkdir(destDir, { recursive: true });
        await fs.promises.access(destDir, fs.constants.R_OK | fs.constants.W_OK);
        const ext = MIME_TO_EXT[track.mimeType?.toLowerCase() ?? ''] ?? '.flac';
        const rawName = `${track.artist ? `${track.artist} - ` : ''}${track.title}${ext}`;
        const resolved = this.resolveExportPath(destDir, rawName, job.collisionPolicy);
        if (resolved.skipped) {
          this.updateJobRow(job.jobId, {
            status: 'completed',
            finalPath: resolved.targetPath,
            speedBytesPerSec: null,
          });
          return;
        }
        targetPath = resolved.targetPath;
      }

      await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });

      if (track.fileSizeBytes && typeof fs.statfsSync === 'function') {
        const statfs = fs.statfsSync(path.dirname(targetPath));
        const free = Number(statfs.bavail) * Number(statfs.bsize);
        if (Number.isFinite(free) && free < track.fileSizeBytes + 8 * 1024 * 1024) {
          throw new Error('Dung lượng trống trên ổ đĩa đích không đủ để tải tệp nhạc này.');
        }
      }

      tempPartPath = `${targetPath}.${job.jobId.slice(0, 8)}.part`;
      this.updateJobRow(job.jobId, { status: 'downloading', tempPath: tempPartPath });

      const resp = await this.provider.fetchMediaRange(
        job.accountId,
        job.fileId,
        undefined,
        ctrl.signal,
      );
      if (resp.status < 200 || resp.status >= 300) {
        if (resp.status === 401) throw new Error('Phiên Google Drive đã hết hạn (HTTP 401).');
        if (resp.status === 403) throw new Error('Không có quyền tải tệp từ Google Drive (HTTP 403).');
        if (resp.status === 404) throw new Error('Tệp không còn tồn tại trên Google Drive (HTTP 404).');
        throw new Error(`Tải xuống thất bại (HTTP ${resp.status}).`);
      }

      const contentLenHeader = Number(resp.headers['content-length'] || '0');
      const expectedTotal =
        track.fileSizeBytes ?? (Number.isFinite(contentLenHeader) && contentLenHeader > 0 ? contentLenHeader : null);

      const md5 = crypto.createHash('md5');
      const writeStream = fs.createWriteStream(tempPartPath);
      let received = 0;
      const startedAt = Date.now();
      let lastEmitAt = 0;

      const writeChunk = (buf: Buffer) =>
        new Promise<void>((resolve, reject) => {
          md5.update(buf);
          if (!writeStream.write(buf)) {
            writeStream.once('drain', resolve);
            writeStream.once('error', reject);
          } else {
            resolve();
          }
        });

      try {
        if (Buffer.isBuffer(resp.body)) {
          await writeChunk(resp.body);
          received = resp.body.length;
        } else {
          const reader = resp.body.getReader();
          while (true) {
            if (ctrl.signal.aborted) {
              throw new Error('Đã hủy tải xuống.');
            }
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length > 0) {
              const buf = Buffer.from(value);
              await writeChunk(buf);
              received += buf.length;
              const nowMs = Date.now();
              if (nowMs - lastEmitAt >= 150) {
                lastEmitAt = nowMs;
                const elapsedSec = Math.max(0.05, (nowMs - startedAt) / 1000);
                this.updateJobRow(job.jobId, {
                  status: 'downloading',
                  downloadedBytes: received,
                  expectedSizeBytes: expectedTotal,
                  speedBytesPerSec: Math.round(received / elapsedSec),
                  tempPath: tempPartPath,
                });
              }
            }
          }
        }
      } finally {
        await new Promise<void>((resolve) => writeStream.end(() => resolve()));
      }

      if (ctrl.signal.aborted) {
        throw new Error('Đã hủy tải xuống.');
      }

      this.updateJobRow(job.jobId, {
        status: 'verifying',
        downloadedBytes: received,
        expectedSizeBytes: expectedTotal ?? received,
        speedBytesPerSec: null,
        tempPath: tempPartPath,
      });

      if (expectedTotal !== null && expectedTotal > 0 && received !== expectedTotal) {
        throw new Error(`Kích thước tệp tải xuống không khớp (${received} != ${expectedTotal}).`);
      }
      if (track.md5Checksum) {
        const digest = md5.digest('hex');
        if (digest.toLowerCase() !== track.md5Checksum.toLowerCase()) {
          throw new Error('Checksum MD5 tệp Google Drive không khớp.');
        }
      }

      await moveFileSafe(tempPartPath, targetPath);
      tempPartPath = null;

      if (job.mode === 'offline') {
        await this.cache.registerOfflineFile({
          accountId: job.accountId,
          fileId: job.fileId,
          revisionId: track.revisionId,
          localPath: targetPath,
          sizeBytes: received,
          expectedSizeBytes: expectedTotal ?? received,
          md5Checksum: track.md5Checksum,
        });
      }

      const completed = this.updateJobRow(job.jobId, {
        status: 'completed',
        downloadedBytes: received,
        expectedSizeBytes: expectedTotal ?? received,
        speedBytesPerSec: null,
        finalPath: targetPath,
        tempPath: null,
        errorMessage: null,
      });

      if (job.mode === 'export' && job.importToLocal && this.onExportCompleted) {
        this.onExportCompleted(completed);
      }
    } catch (err) {
      if (tempPartPath && fs.existsSync(tempPartPath)) {
        await fs.promises.unlink(tempPartPath).catch(() => {});
      }
      const isAborted = ctrl.signal.aborted;
      this.updateJobRow(job.jobId, {
        status: isAborted ? 'cancelled' : 'failed',
        speedBytesPerSec: null,
        tempPath: null,
        errorMessage: isAborted
          ? 'Đã hủy tải xuống.'
          : err instanceof Error
            ? err.message
            : 'Tải xuống thất bại.',
      });
    } finally {
      this.activeControllers.delete(job.jobId);
      void this.pumpQueue();
    }
  }
}
