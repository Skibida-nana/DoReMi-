import { useSyncExternalStore } from 'react';
import type { CloudDriveSnapshot, CloudTrackRecord } from '../../../shared/contracts/cloud-drive';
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
    artwork_url: null,
    artwork_thumb_url: null,
    added_at: t.updatedAt,
    updated_at: t.updatedAt,
  };
}

class CloudStore {
  private snapshot: CloudDriveSnapshot = EMPTY_SNAPSHOT;
  private trackRecords: TrackRecord[] = [];
  private listeners = new Set<() => void>();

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

  async initialize(): Promise<void> {
    await this.refresh();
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
}

export const cloudStore = new CloudStore();

export function useCloudDriveSnapshot(): CloudDriveSnapshot {
  return useSyncExternalStore(cloudStore.subscribe, cloudStore.getSnapshot);
}
