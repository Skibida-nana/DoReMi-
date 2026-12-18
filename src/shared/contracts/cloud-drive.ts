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

export type CloudDownloadMode = 'offline' | 'export';
export type CloudDownloadCollisionPolicy = 'rename' | 'skip' | 'replace';
export type CloudDownloadJobStatus =
  | 'queued'
  | 'resolving'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'removing'
  | 'removed';

export interface CloudDownloadJobRecord {
  jobId: string;
  trackId: string;
  sourceId: string;
  accountId: string;
  fileId: string;
  mode: CloudDownloadMode;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  destinationDir: string | null;
  finalPath: string | null;
  expectedSizeBytes: number | null;
  downloadedBytes: number;
  speedBytesPerSec: number | null;
  status: CloudDownloadJobStatus;
  collisionPolicy: CloudDownloadCollisionPolicy;
  importToLocal: boolean;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CloudDownloadPreferences {
  defaultMode: CloudDownloadMode;
  offlineStorageDir: string;
  defaultExportDir: string;
  askForDestination: boolean;
  autoImportExportedToLocal: boolean;
}

export interface CloudStorageBreakdown {
  offlineMusicBytes: number;
  tempCacheBytes: number;
  artworkBytes: number;
  metadataLyricsBytes: number;
  waveformBytes: number;
  offlineStorageDir: string;
  defaultExportDir: string;
  freeSpaceBytes: number | null;
}

export interface StartCloudDownloadInput {
  trackId: string;
  mode: CloudDownloadMode;
  destinationDir?: string | null;
  collisionPolicy?: CloudDownloadCollisionPolicy;
  importToLocal?: boolean;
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

export function sanitizeExportFilename(rawName: string, fallbackExt = '.flac'): string {
  const cleaned = rawName
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  const base = cleaned || `track${fallbackExt}`;
  const dotIdx = base.lastIndexOf('.');
  const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
  const ext = dotIdx > 0 ? base.slice(dotIdx) : fallbackExt;
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  const safeStem = reserved.test(stem) ? `${stem}_file` : stem;
  return `${safeStem}${ext}`;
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
  downloadJobs?: CloudDownloadJobRecord[];
  downloadPreferences?: CloudDownloadPreferences;
  storageBreakdown?: CloudStorageBreakdown;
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

export function parseGoogleDriveFolderInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase() === 'root') return 'root';
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch?.[1]) return idParamMatch[1];
  return trimmed;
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
