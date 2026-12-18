import type {
  ExportPlaybackDiagnosticsInput,
  ExportPlaybackDiagnosticsResult,
  RuntimeDiagnosticsIdentity,
} from './diagnostics';
import type {
  AppRuntimeInfo,
  ClearLibraryResult,
  ImportSummary,
  LibraryExclusionRecord,
  LibraryRootRecord,
  LibrarySnapshot,
  OptionalCodecStatusReport,
  ReimportExcludedResult,
  RelinkSingleFileResult,
  RemoveTracksResult,
  RemoveWatchedFolderMode,
  RemoveWatchedFolderResult,
  ScanProgressEvent,
  TrackStatusChangedEvent,
  TrashTrackFilesResult,
  VerifyTrackResult,
  WatchedFolderSummary,
} from './library';
import type {
  AddTracksToPlaylistOptions,
  AddTracksToPlaylistResult,
  CreatePlaylistInput,
  LegacyCollectionsMigrationInput,
  PlaylistArtworkActionResult,
  PlaylistRecord,
  PlaylistSnapshot,
  UpdatePlaylistInput,
} from './playlist';
import type {
  CustomEditorialFontRecord,
  ListeningSessionInput,
  LocalUserProfile,
  LyricsEncodingOption,
  PersonalizationPreferences,
  StatisticsDashboardData,
  StatisticsQuery,
} from './stage5';
import type {
  LibraryDeltaEvent,
  LibraryIdsQuery,
  LibraryIdsResult,
  LibraryPageQuery,
  LibraryPageResult,
  LibrarySummaryDto,
} from './nali-library';
import type {
  ResolvedTrackLyrics,
  TrackMetadataOverrideInput,
  TrackRecord,
} from './track';

export interface CustomArtworkActionResult {
  canceled: boolean;
  track: TrackRecord | null;
  error?: string;
}

export interface CustomLyricsImportResult {
  canceled: boolean;
  lyrics: ResolvedTrackLyrics | null;
  detectedEncoding?: string;
  error?: string;
}

export interface ProfileMediaActionResult {
  canceled: boolean;
  profile?: LocalUserProfile;
  preferences?: PersonalizationPreferences;
  font?: CustomEditorialFontRecord;
  error?: string;
}

export interface AppVisibilityState {
  mainVisible: boolean;
  minimized: boolean;
  miniPlayerVisible: boolean;
  onBattery: boolean | null;
  policyMode: string;
  allowNonessentialVisuals?: boolean;
  pressure?: 'normal' | 'elevated' | 'critical';
}

export interface LosslessDesktopApi {
  getAppInfo(): Promise<AppRuntimeInfo>;
  getRuntimeDiagnosticsIdentity?(): Promise<RuntimeDiagnosticsIdentity>;
  exportPlaybackDiagnosticsJson?(input: ExportPlaybackDiagnosticsInput): Promise<ExportPlaybackDiagnosticsResult>;
  probeOptionalCodecs?(forceRefresh?: boolean): Promise<OptionalCodecStatusReport>;
  getAdpoPolicyState?(): Promise<AppVisibilityState | null>;
  onAppVisibilityChanged?(callback: (state: AppVisibilityState) => void): () => void;
  getLibrarySnapshot(): Promise<LibrarySnapshot>;
  getLibrarySummary?(): Promise<LibrarySummaryDto>;
  queryLibraryPage?(query: LibraryPageQuery): Promise<LibraryPageResult>;
  queryLibraryIds?(query: LibraryIdsQuery): Promise<LibraryIdsResult>;
  onLibraryDelta?(callback: (event: LibraryDeltaEvent) => void): () => void;
  importFiles(): Promise<ImportSummary>;
  importFolder(): Promise<ImportSummary>;
  rescanLibrary(): Promise<ImportSummary>;
  verifyTrack(trackId: string): Promise<VerifyTrackResult>;
  onScanProgress(callback: (event: ScanProgressEvent) => void): () => void;
  onTrackStatusChanged(callback: (event: TrackStatusChangedEvent) => void): () => void;

  // Stage 3: Artwork
  importCustomArtwork(trackId: string): Promise<CustomArtworkActionResult>;
  removeCustomArtwork(trackId: string): Promise<CustomArtworkActionResult>;

  // Stage 3 + Stage 5: Lyrics (Multilingual & Encoding-Safe)
  getTrackLyrics(trackId: string): Promise<ResolvedTrackLyrics>;
  importTrackLyricsFile(
    trackId: string,
    encoding?: LyricsEncodingOption,
  ): Promise<CustomLyricsImportResult>;
  saveCustomLyrics(
    trackId: string,
    format: 'lrc' | 'txt',
    content: string,
  ): Promise<ResolvedTrackLyrics>;
  removeCustomLyrics(trackId: string): Promise<ResolvedTrackLyrics>;

  // Stage 3: In-app Metadata Overrides (SQLite only)
  updateTrackMetadataOverride(
    trackId: string,
    input: TrackMetadataOverrideInput,
  ): Promise<TrackRecord>;
  restoreTrackMetadataOriginal(trackId: string): Promise<TrackRecord>;

  // Stage 5: Local Profile, Avatar (JPG/PNG/WEBP/GIF) & Personalization Hub
  getProfile(): Promise<LocalUserProfile>;
  updateProfileDisplayName(displayName: string): Promise<LocalUserProfile>;
  importProfileAvatar(): Promise<ProfileMediaActionResult>;
  removeProfileAvatar(): Promise<LocalUserProfile>;

  getPreferences(): Promise<PersonalizationPreferences>;
  updatePreferences(
    partial: Partial<PersonalizationPreferences>,
  ): Promise<PersonalizationPreferences>;
  importCustomBackground(): Promise<ProfileMediaActionResult>;
  removeCustomBackground(): Promise<PersonalizationPreferences>;
  importEditorialFont(): Promise<ProfileMediaActionResult>;
  deleteEditorialFont(fontId: string): Promise<PersonalizationPreferences>;
  getSystemAppearance?(): Promise<import('./stage5').SystemAppearanceSnapshot>;
  onSystemAppearanceChanged?(
    callback: (snapshot: import('./stage5').SystemAppearanceSnapshot) => void,
  ): () => void;

  // Stage 5: Real SQLite Listening Statistics
  recordListeningSession(input: ListeningSessionInput): Promise<{ qualifiedPlay: boolean }>;
  getListeningStatistics(query: StatisticsQuery): Promise<StatisticsDashboardData>;

  // ECU-02: Listening History Foundation
  recordListeningEvent?(
    input: import('./listening-history').ListeningEventInput,
  ): Promise<import('./listening-history').ListeningEventRecordResult>;
  getListeningPrivacy?(): Promise<import('./listening-history').ListeningPrivacyState>;
  setListeningPrivacy?(
    enabled: boolean,
  ): Promise<import('./listening-history').ListeningPrivacyState>;
  getListeningHistoryDiagnostics?(
    limit?: number,
  ): Promise<import('./listening-history').ListeningHistoryDiagnosticsSnapshot>;
  clearListeningHistory?(
    scope: 'all' | { startMs: number; endMs: number },
  ): Promise<{ deletedEvents: number; invalidatedArchives: number }>;

  // ECU-08..11: NỐT Recap Engine, Archive, Smart Playlists & Export
  getRecapSnapshot?(
    query: import('../contracts/recap').RecapPeriodQuery,
  ): Promise<import('../contracts/recap').RecapSnapshot>;
  listRecapArchives?(): Promise<import('../contracts/recap').RecapArchiveSummary[]>;
  saveRecapArchive?(
    snapshot: import('../contracts/recap').RecapSnapshot,
  ): Promise<import('../contracts/recap').RecapArchiveSummary>;
  getRecapArchive?(
    id: string,
  ): Promise<import('../contracts/recap').RecapSnapshot | null>;
  deleteRecapArchive?(id: string): Promise<{ deleted: boolean }>;
  createRecapSmartPlaylist?(input: {
    snapshot: import('../contracts/recap').RecapSnapshot;
    kind: import('../contracts/recap').RecapSmartPlaylistKind;
    customName?: string;
  }): Promise<{
    playlist: import('./playlist').PlaylistRecord;
    unavailableSkippedCount: number;
  }>;
  exportRecapImage?(input: {
    snapshot: import('../contracts/recap').RecapSnapshot;
    storyId: string;
    format: import('../contracts/recap').RecapExportImageFormat;
    targetPath?: string;
  }): Promise<{ canceled: boolean; filePath?: string; width: number; height: number }>;
  exportRecapData?(input: {
    snapshot: import('../contracts/recap').RecapSnapshot;
    format: import('../contracts/recap').RecapExportDataFormat;
    targetPath?: string;
  }): Promise<{ canceled: boolean; filePath?: string }>;

  // ECU-13..17: Google Drive Cloud Music
  getCloudDriveSnapshot?(): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  importCloudOAuthClientFromDialog?(): Promise<{ canceled: boolean; configured?: boolean; clientIdPreview?: string }>;
  connectGoogleDrive?(): Promise<import('../contracts/cloud-drive').CloudAccountSummary>;
  cancelGoogleDriveAuth?(): Promise<{ canceled: boolean }>;
  disconnectGoogleDrive?(accountId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  addCloudFolder?(input: { accountId: string; folderId: string; folderName: string }): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  removeCloudFolder?(input: { accountId: string; folderId: string }): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  scanCloudFolders?(accountId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  syncCloudChanges?(accountId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  downloadCloudTrackOffline?(trackId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  removeCloudOfflineTrack?(trackId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  clearCloudTempCache?(accountId?: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  setCloudCacheLimitBytes?(bytes: number): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  getCloudTrackLyrics?(trackId: string): Promise<ResolvedTrackLyrics>;
  getCloudPlaybackDiagnostics?(): Promise<import('../contracts/cloud-drive').CloudPlaybackDiagnosticEntry[]>;
  startCloudDownload?(input: import('../contracts/cloud-drive').StartCloudDownloadInput): Promise<import('../contracts/cloud-drive').CloudDownloadJobRecord>;
  cancelCloudDownload?(jobId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  retryCloudDownload?(jobId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  removeCloudDownloadJob?(jobId: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  openCloudExportFolder?(filePath: string): Promise<{ ok: boolean }>;
  pickCloudDestinationFolder?(title?: string): Promise<{ canceled: boolean; folderPath?: string }>;
  updateCloudDownloadPreferences?(patch: Partial<import('../contracts/cloud-drive').CloudDownloadPreferences>): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  migrateCloudOfflineStorage?(targetDir: string): Promise<import('../contracts/cloud-drive').CloudDriveSnapshot>;
  onCloudDownloadProgress?(callback: (job: import('../contracts/cloud-drive').CloudDownloadJobRecord) => void): () => void;

  // Stage 6: Watched Folders, Collections Sync, Backup/Restore, Relink, Explorer & Diagnostics
  removeLibraryRoot?(rootId: string): Promise<{ removed: boolean }>;
  getFolderWatcherStatus?(): Promise<import('./stage6').FolderWatcherStatus>;
  onLibraryAutoUpdated?(
    callback: (event: import('./stage6').LibraryAutoUpdateEvent) => void,
  ): () => void;

  getPersistedCollections?(): Promise<import('./stage6').PersistedUserCollections | null>;
  savePersistedCollections?(
    collections: import('./stage6').PersistedUserCollections,
  ): Promise<{ saved: boolean }>;

  createBackup?(): Promise<import('./stage6').BackupCreateResult>;
  restoreBackup?(): Promise<import('./stage6').BackupRestoreResult>;
  scanRelinkFolder?(): Promise<import('./stage6').RelinkScanResult>;
  applyRelink?(
    selections: readonly import('./stage6').RelinkApplySelection[],
  ): Promise<import('./stage6').RelinkApplyResult>;

  consumePendingExternalFiles?(): Promise<import('./stage6').ExternalFilesOpenEvent | null>;
  onOpenExternalFiles?(
    callback: (event: import('./stage6').ExternalFilesOpenEvent) => void,
  ): () => void;
  getDiagnosticLogs?(): Promise<import('./stage6').DiagnosticLogEntry[]>;
  recordDiagnosticLog?(
    entry: import('./stage6').DiagnosticRecordInput,
  ): Promise<{ recorded: boolean }>;

  // Phase 8: Library Track Removal, Exclusions, Watched Folders & Optional Recycle Bin (Not yet wired in preload/IPC)
  removeTracksFromLibrary?(
    trackIds: readonly string[],
    options?: { addExclusion?: boolean },
  ): Promise<RemoveTracksResult>;
  trashOriginalTrackFiles?(trackIds: readonly string[]): Promise<TrashTrackFilesResult>;
  showTrackInFolder?(trackId: string): Promise<{ shown: boolean; error?: string }>;
  listWatchedFolders?(): Promise<WatchedFolderSummary[]>;
  rescanWatchedFolder?(rootId: string): Promise<ImportSummary>;
  removeWatchedFolder?(
    rootId: string,
    mode: RemoveWatchedFolderMode,
  ): Promise<RemoveWatchedFolderResult>;
  clearAllImportedMusic?(): Promise<ClearLibraryResult>;
  listExcludedTracks?(): Promise<LibraryExclusionRecord[]>;
  reimportExcludedTracks?(exclusionIds?: readonly string[]): Promise<ReimportExcludedResult>;
  clearExclusions?(exclusionIds?: readonly string[]): Promise<{ clearedCount: number }>;

  // Phase 3: Cancel Rescan, Root Settings, Single File Relink, SQLite Playlists & Favorites
  cancelRescan?(): Promise<{ canceled: boolean }>;
  updateLibraryRootSettings?(
    rootId: string,
    patch: { recursive?: boolean; enabled?: boolean; auto_watch?: boolean },
  ): Promise<LibraryRootRecord | null>;
  relinkSingleTrackDialog?(trackId: string): Promise<RelinkSingleFileResult>;
  getPlaylistSnapshot?(): Promise<PlaylistSnapshot>;
  createPlaylist?(input: CreatePlaylistInput): Promise<PlaylistRecord>;
  updatePlaylist?(playlistId: string, input: UpdatePlaylistInput): Promise<PlaylistRecord>;
  deletePlaylist?(playlistId: string): Promise<{ deleted: boolean }>;
  addTracksToPlaylist?(
    playlistId: string,
    trackIds: readonly string[],
    options?: AddTracksToPlaylistOptions,
  ): Promise<AddTracksToPlaylistResult>;
  removeEntriesFromPlaylist?(
    playlistId: string,
    entryIds: readonly string[],
  ): Promise<PlaylistRecord>;
  reorderPlaylistEntries?(
    playlistId: string,
    orderedEntryIds: readonly string[],
  ): Promise<PlaylistRecord>;
  importPlaylistArtwork?(playlistId: string): Promise<PlaylistArtworkActionResult>;
  removePlaylistArtwork?(playlistId: string): Promise<PlaylistArtworkActionResult>;
  migrateLegacyCollectionsToSqlite?(
    legacy: LegacyCollectionsMigrationInput,
  ): Promise<PlaylistSnapshot>;
  toggleFavoriteTrack?(trackId: string): Promise<{ isFavorite: boolean; favoriteTrackIds: string[] }>;
  setFavoriteTracks?(
    trackIds: readonly string[],
    favorite: boolean,
  ): Promise<{ favoriteTrackIds: string[] }>;

  // Native Audio Codec Engine, Default Encoder Pack, Converter, Analyzer & Update Manager (Isolated in Phase 01; wired in Phase 04/05)
  getCodecInventory?(): Promise<import('./codec-engine').CodecInventorySnapshot>;
  rescanCodecs?(): Promise<import('./codec-engine').CodecInventorySnapshot>;
  importEncoderPackFolder?(): Promise<import('./codec-engine').CodecImportPackResult>;
  importCustomCodecBinary?(
    codecId: import('./codec-engine').CodecId,
  ): Promise<import('./codec-engine').CodecImportBinaryResult>;
  removeCustomCodecBinary?(
    codecId: import('./codec-engine').CodecId,
  ): Promise<import('./codec-engine').CodecInventorySnapshot>;
  openCodecsDirectory?(): Promise<{ opened: boolean; path: string }>;
  checkCodecUpdates?(manifestUrl?: string): Promise<import('./codec-engine').CodecUpdateCheckResult>;
  rollbackCodecPack?(): Promise<{ rolledBack: boolean; message: string; inventory: import('./codec-engine').CodecInventorySnapshot }>;
  analyzeTrackAudio?(trackId: string): Promise<import('./codec-engine').AudioAnalysisReport>;
  analyzeAudioFileDialog?(): Promise<{ canceled: boolean; report: import('./codec-engine').AudioAnalysisReport | null; error?: string }>;
  selectConvertOutputDirectory?(): Promise<{ canceled: boolean; directoryPath: string | null }>;
  selectConvertInputFiles?(): Promise<{ canceled: boolean; items: import('./codec-engine').ConversionJobInputItem[] }>;
  getConversionQueue?(): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  enqueueAudioConversion?(
    items: readonly import('./codec-engine').ConversionJobInputItem[],
    options: Partial<import('./codec-engine').AudioConvertOptions>,
  ): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  cancelConversionJob?(jobId: string): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  cancelAllConversionJobs?(): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  retryFailedConversionJobs?(): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  clearFinishedConversionJobs?(): Promise<import('./codec-engine').ConversionQueueSnapshot>;
  onConversionQueueUpdated?(
    callback: (snapshot: import('./codec-engine').ConversionQueueSnapshot) => void,
  ): () => void;
  onConversionJobProgress?(
    callback: (event: import('./codec-engine').ConversionProgressEvent) => void,
  ): () => void;
  getStreamingTranscodingPlans?(
    trackId?: string,
  ): Promise<import('./codec-engine').StreamingTranscodePlan[]>;

  // Phase 6.1: DoReMi Connect (Personal Hybrid Server Host + LAN Direct Client)
  connectGetHostSnapshot?(): Promise<import('./connect').HostSnapshot>;
  connectStartHost?(): Promise<import('./connect').HostSnapshot>;
  connectStopHost?(): Promise<import('./connect').HostSnapshot>;
  connectUpdateHostConfig?(patch: {
    displayName?: string;
    port?: number;
    bindAddress?: string;
    autoStart?: boolean;
    maxActiveClients?: number;
    powerPolicy?: import('./connect').HostPowerPolicy;
  }): Promise<import('./connect').HostSnapshot>;
  connectSetHostPowerPolicy?(
    policy: import('./connect').HostPowerPolicy,
  ): Promise<import('./connect').HostSnapshot>;
  connectGetHostResourceBreakdown?(options?: {
    includeTailscaleProcesses?: boolean;
  }): Promise<import('./connect').ScopedHostResourceBreakdown>;
  connectAddSharedSource?(rootId: string): Promise<import('./connect').HostSnapshot>;
  connectRemoveSharedSource?(rootId: string): Promise<import('./connect').HostSnapshot>;
  connectCreateInvitation?(options?: {
    autoApproveSingleUse?: boolean;
  }): Promise<import('./connect').EnrollmentInvitationSummary>;
  connectRevokeInvitation?(): Promise<import('./connect').HostSnapshot>;
  connectApproveEnrollment?(requestId: string): Promise<import('./connect').HostSnapshot>;
  connectRejectEnrollment?(requestId: string): Promise<import('./connect').HostSnapshot>;
  connectRenameDevice?(deviceId: string, displayName: string): Promise<import('./connect').HostSnapshot>;
  connectDisconnectDevice?(deviceId: string): Promise<import('./connect').HostSnapshot>;
  connectRevokeDevice?(deviceId: string): Promise<import('./connect').HostSnapshot>;
  connectRemoveDevice?(deviceId: string): Promise<import('./connect').HostSnapshot>;
  connectSetDeviceRemoteAccess?(deviceId: string, enabled: boolean): Promise<import('./connect').HostSnapshot>;
  connectCheckRemoteProvider?(): Promise<import('./connect').HostSnapshot>;
  connectEnableRemoteAccess?(options?: {
    confirmPublicExposure?: boolean;
    preferredPublicPort?: 443 | 8443 | 10000;
  }): Promise<import('./connect').HostSnapshot>;
  connectDisableRemoteAccess?(): Promise<import('./connect').HostSnapshot>;
  connectRotateHostIdentity?(): Promise<import('./connect').HostSnapshot>;
  onConnectHostStateChanged?(
    callback: (snapshot: import('./connect').HostSnapshot) => void,
  ): () => void;

  connectGetClientSnapshot?(): Promise<import('./connect').ConnectClientSnapshot>;
  connectDiscoverHosts?(timeoutMs?: number): Promise<import('./connect').DiscoveredHostRecord[]>;
  connectProbeHost?(address: string, port: number): Promise<import('./connect').HostProbeResult>;
  connectEnrollWithHost?(input: {
    address: string;
    port: number;
    expectedFingerprintSha256: string;
    inviteCode: string;
    deviceName: string;
  }): Promise<import('./connect').ConnectClientSnapshot>;
  connectEnrollFromPairingPayload?(input: {
    rawPayload: string;
    deviceName: string;
  }): Promise<import('./connect').ConnectClientSnapshot>;
  connectToRememberedHost?(
    hostId: string,
    overrideAddress?: string,
    overridePort?: number,
    explicitMode?: import('./connect').ConnectTransportMode,
  ): Promise<import('./connect').ConnectClientSnapshot>;
  connectSyncRemoteAccess?(hostId: string): Promise<import('./connect').ConnectClientSnapshot>;
  connectSetPreferredTransport?(
    hostId: string,
    mode: import('./connect').ConnectTransportMode,
  ): Promise<import('./connect').ConnectClientSnapshot>;
  connectSetConnectionMode?(
    hostId: string,
    mode: import('./connect').ConnectionSelectionMode,
  ): Promise<import('./connect').ConnectClientSnapshot>;
  connectManualReconnect?(): Promise<import('./connect').ConnectClientSnapshot>;
  connectNotifyNetworkHint?(hint: 'online' | 'offline' | 'recheck'): Promise<{ ok: boolean }>;
  connectVerifyTrackSource?(params: {
    hostId: string;
    trackId: string;
    expectedFileSize?: number | null;
    expectedSourceRevision?: string | null;
  }): Promise<{
    ok: boolean;
    sourceConsistent: boolean;
    missingOrUnshared: boolean;
    updatedTrack: import('./connect').RemoteTrackDto | null;
  }>;
  connectRecordHandoverOutcome?(params: {
    handoverSeq: number;
    positionBeforeSec: number | null;
    positionAfterSec: number | null;
  }): Promise<{ ok: boolean }>;
  connectRotateHostToken?(): Promise<import('./connect').ConnectClientSnapshot>;
  connectDisconnectClient?(): Promise<import('./connect').ConnectClientSnapshot>;
  connectRemoveRememberedHost?(hostId: string): Promise<import('./connect').ConnectClientSnapshot>;
  connectListRemoteTracks?(options?: import('./connect').RemoteBrowseTrackOptions): Promise<import('./connect').RemoteLibraryPage<import('./connect').RemoteTrackDto>>;
  connectGetCachedCatalog?(hostId: string): Promise<{ summaryUpdatedAt: string | null; savedAtMs: number; tracks: import('./connect').RemoteTrackDto[] } | null>;
  connectSaveCachedCatalog?(hostId: string, summaryUpdatedAt: string | null, tracks: readonly import('./connect').RemoteTrackDto[]): Promise<boolean>;
  clientExclusionsList?(): Promise<import('./connect').ClientRemoteExclusionRecord[]>;
  clientExclusionsAdd?(record: import('./connect').ClientRemoteExclusionRecord): Promise<import('./connect').ClientRemoteExclusionRecord[]>;
  clientExclusionsRemove?(trackId: string): Promise<import('./connect').ClientRemoteExclusionRecord[]>;
  clientExclusionsClear?(): Promise<import('./connect').ClientRemoteExclusionRecord[]>;
  connectListRemoteAlbums?(options?: import('./connect').RemoteBrowsePageOptions): Promise<import('./connect').RemoteLibraryPage<import('./connect').RemoteAlbumDto>>;
  connectListRemoteArtists?(options?: import('./connect').RemoteBrowsePageOptions): Promise<import('./connect').RemoteLibraryPage<import('./connect').RemoteArtistDto>>;
  connectGetRemoteLyrics?(hostId: string, trackId: string): Promise<ResolvedTrackLyrics>;
  connectGetClientDiagnostics?(): Promise<import('./connect').ClientDiagnosticsSnapshot>;
  connectSetPlaybackContext?(context: import('./connect').ConnectPlaybackContext): Promise<void>;
  onConnectClientStateChanged?(
    callback: (snapshot: import('./connect').ConnectClientSnapshot) => void,
  ): () => void;

  // Phase 7.5: Durable Session Restore
  sessionRestoreLoad?(): Promise<import('./session-restore').SessionRestoreLoadResult>;
  sessionRestoreSave?(snapshot: unknown): Promise<{ ok: boolean; reason?: string }>;
  sessionRestoreClear?(): Promise<void>;

  // Phase 7.10: NỐT Mini (Independent Desktop Floating Mini Player)
  miniPlayerGetState?(): Promise<import('./mini-player').MiniPlayerSnapshot>;
  miniPlayerPublishState?(snapshot: import('./mini-player').MiniPlayerSnapshot): Promise<void>;
  onMiniPlayerState?(
    callback: (snapshot: import('./mini-player').MiniPlayerSnapshot) => void,
  ): () => void;
  miniPlayerDispatchAction?(
    action: import('./mini-player').MiniPlayerActionPayload,
  ): Promise<{ ok: boolean }>;
  onMiniPlayerAction?(
    callback: (action: import('./mini-player').MiniPlayerActionPayload) => void,
  ): () => void;
  miniPlayerEnter?(options?: {
    mode?: import('./mini-player').MiniPlayerDisplayMode;
    minimizeMain?: boolean;
  }): Promise<import('./mini-player').MiniPlayerWindowState>;
  miniPlayerRestore?(): Promise<import('./mini-player').MiniPlayerWindowState>;
  miniPlayerHide?(): Promise<import('./mini-player').MiniPlayerWindowState>;
  miniPlayerSetMode?(
    mode: import('./mini-player').MiniPlayerDisplayMode,
  ): Promise<import('./mini-player').MiniPlayerWindowState>;
  miniPlayerSetPin?(
    alwaysOnTop: boolean,
  ): Promise<import('./mini-player').MiniPlayerWindowState>;

  // NRC-03/04: Experimental Native Audio Engine & WASAPI Output
  nativeAudioRequest?<C extends import('./native-audio').NativeAudioCommand>(
    request: import('./native-audio').NativeAudioRequest<C>,
  ): Promise<import('./native-audio').NativeAudioResponse<C>>;
  onNativeAudioEvent?(
    callback: (event: import('./native-audio').NativeAudioEvent) => void,
  ): () => void;

  // NRC-14 FIX5 (D13_AMENDMENT_ANALYZER_EXPERIMENTAL_INTEGRATION_APPROVED):
  getTrackSourceDetails?(trackId: string): Promise<{
    trackId: string;
    originalPath: string;
    fileName: string;
    directory: string;
    extension: string;
    exists: boolean;
    isFile: boolean;
    status: string;
    fileSizeBytes: number | null;
    modifiedAtMs: number | null;
    error: string | null;
  } | null>;
  analyzeTrackSpectrum?(
    trackId: string,
    options?: { fftSize?: number; channelMode?: 'combined' | 'left' | 'right' },
  ): Promise<FullSpectrumAnalysisReport>;
  cancelTrackSpectrumAnalysis?(): Promise<{ canceled: boolean }>;
  onAudioAnalyzeProgress?(
    callback: (ev: { trackId: string; stage: string; percent: number }) => void,
  ): () => void;

  // IUR-01..15: Intelligent Update & Release Management
  updateGetState?(): Promise<import('./update').UpdateStateSnapshot>;
  updateCheckForUpdates?(): Promise<import('./update').UpdateActionResult>;
  updateSetChannel?(
    channel: import('./update').UpdateChannel,
  ): Promise<import('./update').UpdateActionResult>;
  updateStartDownload?(
    options?: import('./update').UpdateStartDownloadOptions,
  ): Promise<import('./update').UpdateActionResult>;
  updateCancelDownload?(): Promise<import('./update').UpdateActionResult>;
  updateDefer?(): Promise<import('./update').UpdateActionResult>;
  updateInstallNow?(): Promise<import('./update').UpdateActionResult>;
  updateSetPlaybackActive?(playing: boolean): Promise<{ ok: boolean }>;
  updateDismissWhatsNew?(version?: string): Promise<import('./update').UpdateActionResult>;
  updateOpenWhatsNew?(): Promise<import('./update').UpdateActionResult>;
  onUpdateStateChanged?(
    callback: (snapshot: import('./update').UpdateStateSnapshot) => void,
  ): () => void;
}

export interface FullSpectrumAnalysisReport {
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
  channelMode: 'combined' | 'left' | 'right';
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
  waveformBins: Array<{ min: number; max: number; rms: number }>;
  spectrumBinsDb: number[];
  peakSpectrumBinsDb: number[];
  spectrogramFrames: number;
  spectrogramBins: number;
  spectrogramMatrixDb: number[][];
  cached: boolean;
}
