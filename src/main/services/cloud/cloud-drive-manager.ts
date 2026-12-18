import os from 'node:os';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type {
  CloudDriveSnapshot,
  CloudProviderAdapter,
} from '../../../shared/contracts/cloud-drive';
import { parseGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import { CloudAuthService } from './cloud-auth-service';
import { CloudCacheService } from './cloud-cache-service';
import { CloudDownloadService } from './cloud-download-service';
import { CloudLibraryService } from './cloud-library-service';
import { CloudMediaService } from './cloud-media-service';
import { RealGoogleDriveProvider } from './google-drive-provider';

export class CloudDriveManager {
  readonly auth: CloudAuthService;
  readonly provider: CloudProviderAdapter;
  readonly cache: CloudCacheService;
  readonly library: CloudLibraryService;
  readonly media: CloudMediaService;
  readonly downloads: CloudDownloadService;
  private isScanning = false;
  private lastScanSummary: string | null = null;
  private scanAbort: AbortController | null = null;

  constructor(options: {
    db: Database.Database;
    userDataDir: string;
    defaultExportDir?: string;
    provider?: CloudProviderAdapter;
    onExportCompleted?: (job: import('../../../shared/contracts/cloud-drive').CloudDownloadJobRecord) => void;
  }) {
    this.auth = new CloudAuthService({
      db: options.db,
      userDataDir: options.userDataDir,
    });
    this.provider = options.provider ?? new RealGoogleDriveProvider({ auth: this.auth });
    this.cache = new CloudCacheService({
      db: options.db,
      userDataDir: options.userDataDir,
    });
    this.library = new CloudLibraryService({
      db: options.db,
      provider: this.provider,
      userDataDir: options.userDataDir,
    });
    this.media = new CloudMediaService({
      db: options.db,
      provider: this.provider,
      cache: this.cache,
      library: this.library,
    });
    this.downloads = new CloudDownloadService({
      db: options.db,
      userDataDir: options.userDataDir,
      defaultExportDir: options.defaultExportDir ?? path.join(os.homedir(), 'Music', 'NOT Downloads'),
      provider: this.provider,
      cache: this.cache,
      library: this.library,
      onExportCompleted: options.onExportCompleted,
    });
  }

  async getSnapshot(): Promise<CloudDriveSnapshot> {
    const clientCfg = await this.auth.getClientConfig();
    const accounts = this.auth.listAccounts();
    const activeAccount =
      accounts.find((a) => a.status === 'connected' || a.status === 'refreshing') ??
      accounts[0] ??
      null;

    return {
      configured: Boolean(clientCfg),
      clientIdPreview: clientCfg ? `${clientCfg.clientId.slice(0, 12)}...` : null,
      accounts,
      activeAccountId: activeAccount?.accountId ?? null,
      folders: this.library.listFolders(),
      tracks: this.library.listTracks(),
      cacheStats: this.cache.getCacheStats(),
      isScanning: this.isScanning,
      lastScanSummary: this.lastScanSummary,
      downloadJobs: this.downloads.listJobs(),
      downloadPreferences: this.downloads.getPreferences(),
      storageBreakdown: this.cache.getStorageBreakdown(this.downloads.getPreferences().defaultExportDir),
    };
  }

  async scanFolders(accountId: string): Promise<CloudDriveSnapshot> {
    if (this.isScanning) {
      return this.getSnapshot();
    }
    this.isScanning = true;
    this.scanAbort = new AbortController();
    try {
      const res = await this.library.scanAccountFolders(accountId, {
        signal: this.scanAbort.signal,
      });
      this.lastScanSummary = `Đã quét ${res.scannedFolders} thư mục, lập chỉ mục ${res.indexedTracks} bài hát.`;
    } catch (err) {
      this.lastScanSummary = err instanceof Error ? err.message : 'Lỗi khi quét thư mục Google Drive.';
      throw err;
    } finally {
      this.isScanning = false;
      this.scanAbort = null;
    }
    return this.getSnapshot();
  }

  async syncChanges(accountId: string): Promise<CloudDriveSnapshot> {
    if (this.isScanning) return this.getSnapshot();
    this.isScanning = true;
    try {
      const res = await this.library.syncIncrementalChanges(accountId);
      this.lastScanSummary = res.fullRescanFallback
        ? `Đồng bộ toàn bộ: ${res.updated} bài hát.`
        : `Đồng bộ tăng dần: cập nhật ${res.updated}, gỡ ${res.removed}.`;
    } finally {
      this.isScanning = false;
    }
    return this.getSnapshot();
  }

  async downloadTrackOffline(trackId: string): Promise<CloudDriveSnapshot> {
    const parsed = parseGdriveTrackId(trackId);
    if (!parsed) throw new Error('Track ID Google Drive không hợp lệ.');
    const track = this.library.listTracks(parsed.accountId).find((t) => t.trackId === trackId);
    if (!track) throw new Error('Không tìm thấy bài hát Google Drive trong chỉ mục.');

    await this.cache.downloadForOffline({
      accountId: parsed.accountId,
      fileId: parsed.fileId,
      revisionId: track.revisionId,
      expectedSizeBytes: track.fileSizeBytes,
      md5Checksum: track.md5Checksum,
      provider: this.provider,
    });
    return this.getSnapshot();
  }

  async removeOfflineTrack(trackId: string): Promise<CloudDriveSnapshot> {
    const parsed = parseGdriveTrackId(trackId);
    if (!parsed) throw new Error('Track ID Google Drive không hợp lệ.');
    this.cache.removeOfflineTrack(parsed.accountId, parsed.fileId);
    this.downloads.markOfflineRemovedForTrack(trackId);
    return this.getSnapshot();
  }

  async migrateOfflineStorage(targetDir: string): Promise<CloudDriveSnapshot> {
    if (this.downloads.hasActiveJobs()) {
      throw new Error('Vui lòng đợi hoặc hủy các lượt tải đang chạy trước khi di chuyển thư mục offline.');
    }
    const res = await this.cache.migrateOfflineStorage(targetDir);
    this.downloads.updatePreferences({ offlineStorageDir: res.newRoot });
    return this.getSnapshot();
  }

  async disconnectAccount(accountId: string): Promise<CloudDriveSnapshot> {
    this.scanAbort?.abort();
    await this.auth.disconnectAccount(accountId, true);
    this.cache.purgeAccountCache(accountId);
    return this.getSnapshot();
  }
}
