// 1:1 TypeScript Contracts synchronized with Rust serde models in `tauri-m03/src-tauri/src/`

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
  activeTelemetrySubscribers: number;
  smtcReady: boolean;
}

export interface MiniPlayerStateDto {
  visible: boolean;
  mode: 'standard' | 'compact';
  alwaysOnTop: boolean;
  windowCount: number;
}

export interface AnalyzeProgressDto {
  stage: string;
  percent: number;
}

export interface WaveformBinDto {
  min: number;
  max: number;
  rms: number;
}

export interface SpectrumAnalysisReportDto {
  trackId: string;
  sourcePath: string;
  sourceFileSizeBytes: number;
  codec: string;
  sampleRateHz: number;
  nyquistHz: number;
  validBitDepth: number;
  channels: number;
  totalFrames: number;
  durationSec: number;
  fftSize: number;
  channelMode: string;
  samplePeakDbfs: number;
  truePeakDbtp: number;
  rmsDbfs: number;
  crestFactorDb: number;
  integratedLoudnessLufs: number | null;
  shortTermMaxLufs: number | null;
  loudnessRangeLu: number | null;
  dcOffsetPerChannel: number[];
  channelBalanceDb: number | null;
  clippedSamples: number;
  clippedSegments: number;
  silenceDurationSec: number;
  bandwidthIndicator: string;
  waveformBins: WaveformBinDto[];
  spectrumBinsDb: number[];
  peakSpectrumBinsDb: number[];
  spectrogramFrames: number;
  spectrogramBins: number;
  spectrogramMatrixDb: number[][];
}

export interface SystemAppearanceDto {
  theme: 'dark' | 'light';
  appsUseLightTheme: boolean;
}

export interface ShellPreferencesDto {
  width: number;
  height: number;
  maximized: boolean;
  themeMode: 'dark' | 'light';
  themeFollowSystem: boolean;
  miniPlayerMode: 'standard' | 'compact';
  miniPlayerAlwaysOnTop: boolean;
}

export interface FeatureDomainStatusDto {
  domain: string;
  status: 'IMPLEMENTED_M03' | 'IMPLEMENTED_M04' | 'DEFERRED_M04' | 'DEFERRED_M05' | 'FEATURE_FROZEN';
  milestone: string;
  note: string;
}

// ---- M04 Rust Storage, Library, Queue Authority, Session & Backup Contracts ----

export interface TableParityEntry {
  table: string;
  sourceRows: number;
  targetRows: number;
  exactMatch: boolean;
}

export interface MigrationVerificationReport {
  sourceDb: string;
  targetDb: string;
  sourceSha256Before: string;
  sourceSha256After: string;
  sourceUntouched: boolean;
  sourceSchemaVersion: number;
  targetSchemaVersion: number;
  integrityOk: boolean;
  foreignKeyViolations: number;
  trackIdsExact: boolean;
  playlistIdsExact: boolean;
  playlistOrderExact: boolean;
  favoritesExact: boolean;
  tableParity: TableParityEntry[];
}

export interface LibrarySummaryDto {
  totalTracks: number;
  availableTracks: number;
  missingTracks: number;
  albumCount: number;
  artistCount: number;
  playlistCount: number;
  favoriteCount: number;
  historyCount: number;
  schemaVersion: number;
}

export interface TrackPageQuery {
  search?: string;
  sourceFilter?: 'all' | 'local' | 'host';
  availability?: 'all' | 'available' | 'missing';
  codec?: string;
  favoritesOnly?: boolean;
  album?: string;
  artist?: string;
  playlistId?: string;
  sortBy?: 'title' | 'artist' | 'album' | 'duration' | 'sampleRate' | 'addedAt';
  descending?: boolean;
  offset?: number;
  limit?: number;
}

export interface LibraryTrackDto {
  id: string;
  originalPath: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string | null;
  genre: string | null;
  year: number | null;
  trackNumber: number | null;
  discNumber: number | null;
  durationMs: number | null;
  codec: string | null;
  container: string | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  bitrateBps: number | null;
  channels: number | null;
  fileSizeBytes: number | null;
  status: string;
  availabilityState: string;
  sourceId: string;
  isFavorite: boolean;
  hasOverride: boolean;
}

export interface TrackPageResult {
  items: LibraryTrackDto[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface AlbumSummaryDto {
  name: string;
  artist: string;
  year: number | null;
  trackCount: number;
  totalDurationMs: number;
}

export interface ArtistSummaryDto {
  name: string;
  trackCount: number;
  albumCount: number;
}

export interface PlaylistDto {
  id: string;
  name: string;
  description: string;
  trackCount: number;
  orderedTrackIds: string[];
  remoteTrackCount: number;
  updatedAt: string;
}

export interface LibraryRootDto {
  id: string;
  originalPath: string;
  normalizedPath: string;
  addedAt: string;
  lastScannedAt: string | null;
  status: string;
  availabilityState: string;
  availabilityReason: string | null;
}

export interface ScanProgressDto {
  rootId: string;
  scannedFiles: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  missingCount: number;
  phase: string;
}

export interface ScanSummaryDto {
  rootId: string;
  scannedFiles: number;
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
  missingCount: number;
  sourceUnavailable: boolean;
  cancelled: boolean;
}

export interface MetadataOverrideInput {
  titleOverride: string | null;
  artistOverride: string | null;
  albumOverride: string | null;
  genreOverride: string | null;
  yearOverride: number | null;
  albumArtistOverride: string | null;
  trackNumberOverride: number | null;
  discNumberOverride: number | null;
}

export interface ResolvedSourceContract {
  trackId: string;
  sourceId: string;
  sourceKind: string;
  availability: string;
  localPath: string | null;
  remoteRef: string | null;
  authState: string;
  contentSha256: string | null;
  exactCopyTrackIds: string[];
}

export interface ListeningSessionInput {
  id: string;
  trackId: string;
  trackTitle: string;
  artist: string | null;
  album: string | null;
  durationMs: number | null;
  startedAtMs: number;
  endedAtMs: number;
  listenedMs: number;
  qualifiedPlay: boolean;
  sourceType: string | null;
}

export interface ListeningHistoryDto {
  id: string;
  trackId: string;
  trackTitle: string;
  artist: string | null;
  album: string | null;
  listenedMs: number;
  qualifiedPlay: boolean;
  startedAtMs: number;
  endedAtMs: number;
}

export type QueueEntryOrigin = 'context' | 'play-next' | 'manual';

export interface QueueEntryDto {
  queueEntryId: string;
  trackId: string;
  sourceId: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  origin: QueueEntryOrigin;
}

export interface QueueContextDto {
  contextId: string;
  kind: string;
  label: string;
}

export interface QueueStateDto {
  generation: number;
  context: QueueContextDto | null;
  current: QueueEntryDto | null;
  upcoming: QueueEntryDto[];
  history: QueueEntryDto[];
  shuffle: boolean;
  repeatMode: RepeatMode;
  remainingReplays: number;
}

export interface SessionSnapshotDto {
  version: number;
  sequence: number;
  savedAtMs: number;
  positionSeconds: number;
  durationSeconds: number;
  volume: number;
  muted: boolean;
  queue: QueueStateDto;
}

export type SessionLoadResult =
  | { status: 'missing' }
  | { status: 'ok'; snapshot: SessionSnapshotDto; recoveredFromBackup: boolean }
  | { status: 'corrupt'; reason: string }
  | { status: 'future-version'; version: number };

export interface BackupFileEntry {
  file: string;
  bytes: number;
  sha256: string;
}

export interface BackupManifest {
  version: number;
  appVersion: string;
  schema: number;
  createdAt: string;
  exclusions: string[];
  files: BackupFileEntry[];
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
  mixSampleRateHz: number | null;
  mixChannels: number | null;
  mixBitsPerSample: number | null;
}

export interface AudioTrackInfo {
  codec: string;
  isLossless: boolean;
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
  deviceName: string | null;
  sampleRateHz: number;
  validBits: number;
  containerBits: number;
  channels: number;
  bufferFrames: number;
  mode: 'shared' | 'exclusive';
  fallbackReason: string | null;
}

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'ended' | 'error';

export type RepeatMode = 'off' | 'once' | 'twice' | 'one' | 'all';

export type SleepTimerMode = 'off' | 'duration' | 'end-of-track';

export type EqSlotId = 'A' | 'B';

export interface TransportQueueItem {
  trackId: string;
  path: string;
  title: string | null;
  artist: string | null;
  album: string | null;
  artworkUrl: string | null;
}

export interface SleepTimerStatus {
  mode: SleepTimerMode;
  remainingSeconds: number | null;
}

export interface SignalPathReport {
  generation: number;
  trackId: string | null;
  sourceStage: SourceSignalStage;
  decoderStage: DecoderSignalStage;
  dspStage: DspSignalStage;
  outputStage: OutputSignalStage;
  hardwareBitPerfectVerified: boolean;
  summaryLabel: string;
}

export interface SourceSignalStage {
  codec: string;
  qualityTier: string;
  sampleRateHz: number;
  channels: number;
  sourceBits: number;
}

export interface DecoderSignalStage {
  engine: string;
  sampleType: string;
  validBits: number;
  containerBits: number;
  losslessPcmPreserved: boolean;
}

export interface DspSignalStage {
  bypassed: boolean;
  pureAudio: boolean;
  eqEnabled: boolean;
  activeSlot: EqSlotId;
  activePresetId: string | null;
  replayGainMode: string;
  digitalGain: number;
  fadeSeconds: number;
}

export interface OutputSignalStage {
  backend: string;
  requestedMode: string;
  actualMode: string;
  deviceId: string;
  deviceName: string | null;
  fallbackReason: string | null;
  sampleRateHz: number;
  containerBits: number;
  channels: number;
}

export interface PersistentDspState {
  eqEnabled: boolean;
  activeSlot: EqSlotId;
  slotA: EqSlotConfig;
  slotB: EqSlotConfig;
  autoHeadroom: boolean;
  replayGainMode: string;
  preventClipping: boolean;
  trackGainDb: number | null;
  trackPeak: number | null;
  albumGainDb: number | null;
  albumPeak: number | null;
  fadeSeconds: number;
}

export interface AudioDspBand {
  enabled: boolean;
  filter: string;
  hz: number;
  db: number;
  q: number;
}

export interface EqSlotConfig {
  mode: string;
  activePresetId: string | null;
  graphic: number[];
  parametric: AudioDspBand[];
  preampDb: number;
}

export interface EqPresetDefinition {
  id: string;
  name: string;
  graphic: number[];
  preampDb: number;
}

export interface PlaybackSnapshot {
  generation: number;
  lastRequestId: number;
  state: PlaybackState;
  trackId: string | null;
  trackPath: string | null;
  currentItem: TransportQueueItem | null;
  queue: string[];
  queueItems: TransportQueueItem[];
  queueIndex: number | null;
  repeatMode: RepeatMode;
  remainingReplays: number;
  sleepTimer: SleepTimerStatus;
  trackInfo: AudioTrackInfo | null;
  outputInfo: AudioOutputInfo | null;
  requestedMode: 'shared' | 'exclusive';
  selectedDeviceId: string | null;
  allowFallback: boolean;
  pureAudio: boolean;
  dspBypassed: boolean;
  digitalGain: number;
  dspState: PersistentDspState;
  signalPath: SignalPathReport | null;
  resourceMode: string;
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
  trackId: string | null;
  sequence: number;
  positionSeconds: number;
  durationSeconds: number | null;
  codec: string;
  sampleRateHz: number;
  validBits: number;
  channels: number;
  outputMode: string;
  dspBypassed: boolean;
  peak: number;
  rms: number;
  spectrum: number[];
  spectrum64: number[];
  liveWaveform: number[];
  buffering: boolean;
}

export type PlaybackEvent =
  | { type: 'stateChanged'; snapshot: PlaybackSnapshot }
  | { type: 'trackEnded'; generation: number; track_id: string; track_path: string }
  | { type: 'sleepTimerTriggered'; mode: SleepTimerMode }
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

