import { useSyncExternalStore } from 'react';
import {
  parseGdriveTrackId,
  type CloudDownloadJobRecord,
  type CloudDownloadPreferences,
  type CloudDriveSnapshot,
  type CloudPlaybackDiagnosticEntry,
  type CloudTrackRecord,
  type StartCloudDownloadInput,
} from '../../../shared/contracts/cloud-drive';
import { buildGdriveArtworkUrl } from '../../../shared/contracts/media-protocol';
import type { TrackRecord } from '../../../shared/types/track';

const EMPTY_SNAPSHOT: CloudDriveSnapshot = {
  configured: false,
  clientIdPreview: null,
  accounts: [],
  activeAccountId: null,
  folders: [],
  tracks: [],
  cacheStats: {
    tempCacheBytes: 0,
    offlinePinnedBytes: 0,
    maxTempCacheBytes: 1024 * 1024 * 1024,
    cachedTrackCount: 0,
    pinnedTrackCount: 0,
  },
  isScanning: false,
  lastScanSummary: null,
};

function toTrackRecord(t: CloudTrackRecord): TrackRecord {
  return {
    id: t.trackId,
    original_path: `gdrive://${t.accountId}/${t.fileId}`,
    normalized_path: `gdrive://${t.accountId}/${t.fileId}`,
    title: t.title,
    artist: t.artist ?? 'Chưa rõ nghệ sĩ',
    album: t.album,
    album_artist: t.albumArtist,
    track_number: t.trackNumber,
    track_total: null,
    disc_number: t.discNumber,
    disc_total: null,
    year: t.releaseYear,
    genre: t.genre,
    composer: null,
    lyricist: null,
    comment: null,
    duration_ms: t.durationMs,
    codec: t.codec,
    container: t.container,
    sample_rate_hz: t.sampleRateHz,
    bit_depth: t.bitDepth,
    channels: t.channels,
    bitrate_bps: null,
    file_size_bytes: t.fileSizeBytes,
    modified_at_ms: null,
    status: t.status === 'available' ? 'available' : 'missing',
    artwork_url: t.status === 'available' ? buildGdriveArtworkUrl(t.accountId, t.fileId) : null,
    artwork_thumb_url: t.status === 'available' ? buildGdriveArtworkUrl(t.accountId, t.fileId) : null,
    added_at: t.updatedAt,
    updated_at: t.updatedAt,
  };
}

class CloudStore {
  private snapshot: CloudDriveSnapshot = EMPTY_SNAPSHOT;
  private trackRecords: TrackRecord[] = [];
  private listeners = new Set<() => void>();
  private progressUnsub: (() => void) | null = null;

  private setSnapshot(next: CloudDriveSnapshot): void {
    this.snapshot = next;
    this.trackRecords = next.tracks
      .filter((t) => t.status === 'available')
      .map(toTrackRecord);
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): CloudDriveSnapshot => this.snapshot;

  getTrackRecords = (): TrackRecord[] => this.trackRecords;

  isTrackPlayable(trackId: string): { playable: boolean; reason?: string } {
    const parsed = parseGdriveTrackId(trackId);
    if (!parsed) {
      return { playable: false, reason: 'Định danh bài hát Google Drive không hợp lệ.' };
    }
    const track = this.snapshot.tracks.find((item) => item.trackId === trackId);
    const account = this.snapshot.accounts.find((item) => item.accountId === parsed.accountId);
    if (!track || track.status !== 'available') {
      return {
        playable: false,
        reason: 'Bản nhạc Google Drive không còn khả dụng hoặc chưa được đồng bộ.',
      };
    }
    if (!account || account.status === 'disconnected') {
      return {
        playable: false,
        reason: 'Tài khoản Google Drive đang ngắt kết nối.',
      };
    }
    if (track.isPinnedOffline) {
      return { playable: true };
    }
    if (account.status === 'connected' || account.status === 'refreshing') {
      return { playable: true };
    }
    if (account.status === 'reauth_required') {
      return { playable: false, reason: 'Tài khoản Google Drive cần đăng nhập lại.' };
    }
    if (account.status === 'permission_denied') {
      return { playable: false, reason: 'Không có quyền truy cập tệp trên Google Drive.' };
    }
    return {
      playable: false,
      reason: 'Không có kết nối mạng và bài hát chưa được tải offline.',
    };
  }

  async initialize(): Promise<void> {
    if (!this.progressUnsub && typeof window !== 'undefined' && window.losslessApi?.onCloudDownloadProgress) {
      this.progressUnsub = window.losslessApi.onCloudDownloadProgress((job) => {
        this.applyDownloadProgress(job);
      });
    }
    await this.refresh();
  }

  private applyDownloadProgress(job: CloudDownloadJobRecord): void {
    const existing = this.snapshot.downloadJobs ?? [];
    const idx = existing.findIndex((item) => item.jobId === job.jobId);
    const nextJobs =
      idx >= 0
        ? existing.map((item, i) => (i === idx ? job : item))
        : [job, ...existing];
    this.snapshot = {
      ...this.snapshot,
      downloadJobs: nextJobs,
    };
    for (const listener of this.listeners) {
      listener();
    }
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      void this.refresh();
    }
  }

  async refresh(): Promise<void> {
    const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
    if (!api?.getCloudDriveSnapshot) return;
    try {
      const next = await api.getCloudDriveSnapshot();
      this.setSnapshot(next);
    } catch {
      // ignore if unavailable in non-electron test
    }
  }

  async importOAuthClient(): Promise<{ canceled: boolean; configured?: boolean }> {
    const api = window.losslessApi;
    if (!api?.importCloudOAuthClientFromDialog) return { canceled: true };
    const res = await api.importCloudOAuthClientFromDialog();
    if (!res.canceled) await this.refresh();
    return res;
  }

  async connect(): Promise<void> {
    const api = window.losslessApi;
    if (!api?.connectGoogleDrive) return;
    await api.connectGoogleDrive();
    await this.refresh();
  }

  async disconnect(accountId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.disconnectGoogleDrive) return;
    this.setSnapshot(await api.disconnectGoogleDrive(accountId));
  }

  async addFolder(accountId: string, folderId: string, folderName: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.addCloudFolder) return;
    this.setSnapshot(await api.addCloudFolder({ accountId, folderId, folderName }));
  }

  async removeFolder(accountId: string, folderId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.removeCloudFolder) return;
    this.setSnapshot(await api.removeCloudFolder({ accountId, folderId }));
  }

  async scanFolders(accountId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.scanCloudFolders) return;
    this.setSnapshot(await api.scanCloudFolders(accountId));
  }

  async syncChanges(accountId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.syncCloudChanges) return;
    this.setSnapshot(await api.syncCloudChanges(accountId));
  }

  async downloadOffline(trackId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.downloadCloudTrackOffline) return;
    this.setSnapshot(await api.downloadCloudTrackOffline(trackId));
  }

  async removeOffline(trackId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.removeCloudOfflineTrack) return;
    this.setSnapshot(await api.removeCloudOfflineTrack(trackId));
  }

  async clearTempCache(accountId?: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.clearCloudTempCache) return;
    this.setSnapshot(await api.clearCloudTempCache(accountId));
  }

  async setCacheLimitBytes(bytes: number): Promise<void> {
    const api = window.losslessApi;
    if (!api?.setCloudCacheLimitBytes) return;
    this.setSnapshot(await api.setCloudCacheLimitBytes(bytes));
  }

  async startDownload(input: StartCloudDownloadInput): Promise<CloudDownloadJobRecord | null> {
    const api = window.losslessApi;
    if (!api?.startCloudDownload) return null;
    const job = await api.startCloudDownload(input);
    this.applyDownloadProgress(job);
    return job;
  }

  async cancelDownload(jobId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.cancelCloudDownload) return;
    this.setSnapshot(await api.cancelCloudDownload(jobId));
  }

  async retryDownload(jobId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.retryCloudDownload) return;
    this.setSnapshot(await api.retryCloudDownload(jobId));
  }

  async removeDownloadJob(jobId: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.removeCloudDownloadJob) return;
    this.setSnapshot(await api.removeCloudDownloadJob(jobId));
  }

  async openExportFolder(filePath: string): Promise<boolean> {
    const api = window.losslessApi;
    if (!api?.openCloudExportFolder) return false;
    const res = await api.openCloudExportFolder(filePath);
    return res.ok;
  }

  async pickDestinationFolder(title?: string): Promise<{ canceled: boolean; folderPath?: string }> {
    const api = window.losslessApi;
    if (!api?.pickCloudDestinationFolder) return { canceled: true };
    return api.pickCloudDestinationFolder(title);
  }

  async updateDownloadPreferences(patch: Partial<CloudDownloadPreferences>): Promise<void> {
    const api = window.losslessApi;
    if (!api?.updateCloudDownloadPreferences) return;
    this.setSnapshot(await api.updateCloudDownloadPreferences(patch));
  }

  async migrateOfflineStorage(targetDir: string): Promise<void> {
    const api = window.losslessApi;
    if (!api?.migrateCloudOfflineStorage) return;
    this.setSnapshot(await api.migrateCloudOfflineStorage(targetDir));
  }

  async getDiagnostics(): Promise<CloudPlaybackDiagnosticEntry[]> {
    const api = window.losslessApi;
    if (!api?.getCloudPlaybackDiagnostics) return [];
    return api.getCloudPlaybackDiagnostics();
  }
}

export const cloudStore = new CloudStore();

export function useCloudDriveSnapshot(): CloudDriveSnapshot {
  return useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot);
}
