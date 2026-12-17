export type CloudProviderId = 'gdrive';

export type CloudAuthStatus =
  | 'not_configured'
  | 'disconnected'
  | 'authorizing'
  | 'connected'
  | 'refreshing'
  | 'reauth_required'
  | 'network_unavailable'
  | 'permission_denied';

export interface CloudOAuthClientConfig {
  clientId: string;
  clientSecret?: string;
  projectId?: string;
}

export interface CloudAccountSummary {
  accountId: string;
  provider: CloudProviderId;
  email: string | null;
  displayName: string | null;
  status: CloudAuthStatus;
  lastError: string | null;
  updatedAt: string;
}

export interface CloudFolderRecord {
  id: string;
  accountId: string;
  folderId: string;
  folderName: string;
  lastSyncToken: string | null;
  lastScannedAt: string | null;
  status: 'active' | 'unavailable';
}

export interface CloudTrackRecord {
  trackId: string; // gdrive:<accountId>:<fileId>
  accountId: string;
  fileId: string;
  folderId: string;
  revisionId: string | null;
  title: string;
  artist: string | null;
  album: string | null;
  albumArtist: string | null;
  trackNumber: number | null;
  discNumber: number | null;
  genre: string | null;
  releaseYear: number | null;
  durationMs: number | null;
  codec: string | null;
  container: string | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  channels: number | null;
  fileSizeBytes: number | null;
  md5Checksum: string | null;
  mimeType: string | null;
  status: 'available' | 'unavailable' | 'trashed';
  isPinnedOffline: boolean;
  isCachedComplete: boolean;
  updatedAt: string;
}

export interface CloudCacheConfig {
  maxTempCacheBytes: number;
}

export interface CloudCacheStats {
  tempCacheBytes: number;
  offlinePinnedBytes: number;
  maxTempCacheBytes: number;
  cachedTrackCount: number;
  pinnedTrackCount: number;
}

export interface CloudOfflineDownloadProgress {
  trackId: string;
  accountId: string;
  fileId: string;
  downloadedBytes: number;
  totalBytes: number | null;
  status: 'queued' | 'downloading' | 'completed' | 'canceled' | 'error';
  errorMessage?: string;
}

export interface CloudDriveSnapshot {
  configured: boolean;
  clientIdPreview: string | null;
  accounts: CloudAccountSummary[];
  activeAccountId: string | null;
  folders: CloudFolderRecord[];
  tracks: CloudTrackRecord[];
  cacheStats: CloudCacheStats;
  isScanning: boolean;
  lastScanSummary: string | null;
}

export const GDRIVE_TRACK_PREFIX = 'gdrive:';

export function makeGdriveTrackId(accountId: string, fileId: string): string {
  return `${GDRIVE_TRACK_PREFIX}${accountId}:${fileId}`;
}

export function parseGdriveTrackId(
  trackId: string,
): { accountId: string; fileId: string } | null {
  if (!trackId.startsWith(GDRIVE_TRACK_PREFIX)) {
    return null;
  }
  const rest = trackId.slice(GDRIVE_TRACK_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep <= 0 || sep >= rest.length - 1) {
    return null;
  }
  const accountId = rest.slice(0, sep);
  const fileId = rest.slice(sep + 1);
  if (!accountId || !fileId || fileId.includes('/') || fileId.includes('..')) {
    return null;
  }
  return { accountId, fileId };
}

export function isGdriveTrackId(trackId: string): boolean {
  return parseGdriveTrackId(trackId) !== null;
}

export interface CloudDriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  parents?: string[];
  sizeBytes?: number | null;
  md5Checksum?: string | null;
  headRevisionId?: string | null;
  trashed?: boolean;
  shortcutTargetId?: string | null;
  shortcutTargetMimeType?: string | null;
}

export interface CloudDriveChangesPage {
  changes: Array<{
    fileId: string;
    removed: boolean;
    file?: CloudDriveFileItem | null;
  }>;
  nextPageToken?: string;
  newStartPageToken?: string;
}

export interface CloudProviderAdapter {
  listFolderChildren(
    accountId: string,
    folderId: string,
    pageToken?: string,
  ): Promise<{ files: CloudDriveFileItem[]; nextPageToken?: string }>;
  getFileMetadata(accountId: string, fileId: string): Promise<CloudDriveFileItem>;
  getChangesStartPageToken(accountId: string): Promise<string>;
  listChanges(accountId: string, pageToken: string): Promise<CloudDriveChangesPage>;
  fetchMediaRange(
    accountId: string,
    fileId: string,
    rangeHeader?: string,
    signal?: AbortSignal,
  ): Promise<{
    status: number;
    headers: Record<string, string>;
    body: ReadableStream<Uint8Array> | Buffer;
  }>;
}
