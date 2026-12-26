// 1:1 TypeScript Contracts synchronized with Rust serde models in `tauri-poc/src-tauri/src/`

export interface IsolatedProfilePaths {
  appIdentifier: string;
  rootDir: string;
  dataDir: string;
  dbDir: string;
  cacheDir: string;
  logsDir: string;
  configDir: string;
  artifactsDir: string;
  preflightPassed: boolean;
  forbiddenRootsChecked: string[];
}

export interface ShellInfoDto {
  appName: string;
  version: string;
  identifier: string;
  runtime: string;
  electronPresent: boolean;
  nodeRuntimePresent: boolean;
  napiPresent: boolean;
  profile: IsolatedProfilePaths;
  trayReady: boolean;
  shortcutsRegistered: string[];
  defaultFixturesDir: string;
  defaultM00CloneDb: string;
  activeTelemetrySubscribers: number;
}

export interface WindowStateDto {
  maximized: boolean;
  fullscreen: boolean;
  width: number;
  height: number;
}

export interface AudioError {
  code: string;
  message: string;
}

export interface AudioEndpointInfo {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface AudioTrackInfo {
  codec: string;
  sampleRateHz: number;
  channels: number;
  channelMask: number;
  sampleType: string;
  validBits: number;
  containerBits: number;
  durationSeconds: number | null;
  totalFrames: number | null;
}

export interface AudioOutputInfo {
  deviceId: string;
  mode: 'shared' | 'exclusive';
  fallbackReason: string | null;
}

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'ended' | 'error';

export interface PlaybackSnapshot {
  generation: number;
  state: PlaybackState;
  trackPath: string | null;
  queue: string[];
  queueIndex: number | null;
  trackInfo: AudioTrackInfo | null;
  outputInfo: AudioOutputInfo | null;
  requestedMode: 'shared' | 'exclusive';
  selectedDeviceId: string | null;
  allowFallback: boolean;
  pureAudio: boolean;
  dspBypassed: boolean;
  positionSeconds: number;
  durationSeconds: number | null;
  volume: number;
  muted: boolean;
  telemetryEnabled: boolean;
  buffering: boolean;
  underruns: number;
  lastError: AudioError | null;
}

export interface TelemetryFrame {
  generation: number;
  sequence: number;
  positionSeconds: number;
  durationSeconds: number | null;
  codec: string;
  sampleRateHz: number;
  validBits: number;
  channels: number;
  outputMode: string;
  peak: number;
  rms: number;
  spectrum: number[];
  buffering: boolean;
}

export type PlaybackEvent =
  | { type: 'stateChanged'; snapshot: PlaybackSnapshot }
  | { type: 'trackEnded'; generation: number; trackPath: string }
  | { type: 'deviceChanged'; devices: AudioEndpointInfo[] }
  | { type: 'error'; generation: number; error: AudioError };

export interface ReferenceDecodeReport {
  codec: string;
  sampleRateHz: number;
  channels: number;
  sampleType: string;
  validBits: number;
  containerBits: number;
  totalFrames: number | null;
  decodedFrames: number;
  decodedBytes: number;
  pcmSha256: string;
  dspBypassSha256: string;
  dspBypassBitExact: boolean;
}

export interface SqliteInspectReport {
  dbPath: string;
  readOnly: boolean;
  integrityOk: boolean;
  integrityMessages: string[];
  foreignKeyViolations: number;
  journalMode: string;
  schemaMigrationsMax: number;
  schemaMigrationsCount: number;
  tables: { name: string; rowCount: number }[];
  indexesCount: number;
  counts: {
    tracks: number;
    distinctAlbums: number;
    distinctArtists: number;
    playlists: number;
    playlistTracks: number;
    favorites: number;
    libraryRoots: number;
    listeningSessions: number;
    listeningEvents: number;
    trackArtwork: number;
    trackLyrics: number;
    appPreferences: number;
  };
  sampleSessionKeys: string[];
}

export interface SqliteTrackQuery {
  search?: string;
  sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'sampleRate';
  descending?: boolean;
  offset?: number;
  limit?: number;
  favoritesOnly?: boolean;
}

export interface SqliteTrackRow {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  codec: string;
  sampleRateHz: number;
  bitDepth: number | null;
  channels: number;
  trackNumber: number | null;
  isFavorite: boolean;
}

export interface SqliteTracksPage {
  items: SqliteTrackRow[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface SqlitePlaylistSummary {
  id: string;
  name: string;
  trackCount: number;
  orderedTrackIds: string[];
}

export interface SqliteWritableTxReport {
  cloneDbPath: string;
  backupApiOk: boolean;
  walModeEnabled: boolean;
  transactionCommitOk: boolean;
  rollbackOnErrorOk: boolean;
  corruptDbRejected: boolean;
  corruptErrorMessage: string;
  integrityAfterTxOk: boolean;
  foreignKeyViolationsAfterTx: number;
}

export interface DeviceSummaryDto {
  deviceId: string;
  deviceName: string;
  platform: string;
  authState: string;
  clientInstallationId: string | null;
  enrolledAt: string;
  revokedAt: string | null;
}

export interface HostStatusDto {
  running: boolean;
  hostId: string;
  displayName: string;
  port: number;
  listenAddresses: string[];
  fingerprintSha256: string;
  shortFingerprint: string;
  mdnsActive: boolean;
  sharedTracksCount: number;
  authorizedDevices: DeviceSummaryDto[];
  activeInviteCode: string | null;
  pairingPayloadJson: string | null;
}

export interface RequestAuditEntry {
  timestamp: string;
  method: string;
  path: string;
  status: number;
  deviceId: string | null;
  rangeHeader: string | null;
}
