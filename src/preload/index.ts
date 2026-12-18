import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC_CHANNELS } from '../shared/contracts/channels';
import type { AppVisibilityState, LosslessDesktopApi } from '../shared/types/ipc';
import type {
  LibraryDeltaEvent,
  LibraryIdsQuery,
  LibraryPageQuery,
} from '../shared/types/nali-library';
import type {
  RemoveWatchedFolderMode,
  ScanProgressEvent,
  TrackStatusChangedEvent,
} from '../shared/types/library';
import type {
  AddTracksToPlaylistOptions,
  CreatePlaylistInput,
  LegacyCollectionsMigrationInput,
  UpdatePlaylistInput,
} from '../shared/types/playlist';
import type {
  ListeningSessionInput,
  LyricsEncodingOption,
  PersonalizationPreferences,
  StatisticsQuery,
} from '../shared/types/stage5';
import type { DiagnosticRecordInput, RelinkApplySelection } from '../shared/types/stage6';
import type { TrackMetadataOverrideInput } from '../shared/types/track';
import type { ConnectClientSnapshot, HostSnapshot } from '../shared/types/connect';

/**
 * Exposes a strictly typed, minimal API surface to the sandboxed Renderer.
 * Never exposes raw ipcRenderer, Node fs, or arbitrary filesystem commands.
 */
const losslessApi: LosslessDesktopApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO),
  getRuntimeDiagnosticsIdentity: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_RUNTIME_DIAGNOSTICS_IDENTITY),
  exportPlaybackDiagnosticsJson: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.APP_EXPORT_PLAYBACK_DIAGNOSTICS_JSON, input),

  probeOptionalCodecs: (forceRefresh = false) =>
    ipcRenderer.invoke(IPC_CHANNELS.APP_PROBE_CODECS, forceRefresh),
  getAdpoPolicyState: () => ipcRenderer.invoke(IPC_CHANNELS.ADPO_GET_STATE),
  onAppVisibilityChanged: (callback: (state: AppVisibilityState) => void) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: AppVisibilityState) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.APP_VISIBILITY_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.APP_VISIBILITY_CHANGED, listener);
    };
  },

  getLibrarySnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_GET_SNAPSHOT),
  getLibrarySummary: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_GET_SUMMARY),
  queryLibraryPage: (query: LibraryPageQuery) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_QUERY_PAGE, query),
  queryLibraryIds: (query: LibraryIdsQuery) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_QUERY_IDS, query),
  onLibraryDelta: (callback: (event: LibraryDeltaEvent) => void) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: LibraryDeltaEvent) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.LIBRARY_DELTA, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.LIBRARY_DELTA, listener);
    };
  },

  importFiles: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FILES),

  importFolder: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_IMPORT_FOLDER),

  rescanLibrary: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_RESCAN),

  verifyTrack: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_VERIFY_TRACK, trackId),

  onScanProgress: (callback: (event: ScanProgressEvent) => void) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: ScanProgressEvent) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.LIBRARY_SCAN_PROGRESS, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.LIBRARY_SCAN_PROGRESS, listener);
    };
  },

  onTrackStatusChanged: (callback: (event: TrackStatusChangedEvent) => void) => {
    const listener = (
      _ipcEvent: IpcRendererEvent,
      payload: TrackStatusChangedEvent,
    ) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.LIBRARY_TRACK_STATUS_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.LIBRARY_TRACK_STATUS_CHANGED, listener);
    };
  },

  // Stage 3: Custom Artwork
  importCustomArtwork: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.ARTWORK_IMPORT_CUSTOM, trackId),

  removeCustomArtwork: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.ARTWORK_REMOVE_CUSTOM, trackId),

  // Stage 3 + Stage 5: Multilingual Lyrics
  getTrackLyrics: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_GET, trackId),

  importTrackLyricsFile: (trackId: string, encoding?: LyricsEncodingOption) =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_IMPORT_FILE, trackId, encoding),

  saveCustomLyrics: (trackId: string, format: 'lrc' | 'txt', content: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_SAVE_CUSTOM, trackId, format, content),

  removeCustomLyrics: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LYRICS_REMOVE_CUSTOM, trackId),

  // Stage 3: Metadata Overrides (SQLite only)
  updateTrackMetadataOverride: (trackId: string, input: TrackMetadataOverrideInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.METADATA_UPDATE_OVERRIDE, trackId, input),

  restoreTrackMetadataOriginal: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.METADATA_RESTORE_ORIGINAL, trackId),

  // Stage 5: Local Profile & Personalization Hub
  getProfile: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_GET),

  updateProfileDisplayName: (displayName: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PROFILE_UPDATE_NAME, displayName),

  importProfileAvatar: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_IMPORT_AVATAR),

  removeProfileAvatar: () => ipcRenderer.invoke(IPC_CHANNELS.PROFILE_REMOVE_AVATAR),

  getPreferences: () => ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_GET),

  updatePreferences: (partial: Partial<PersonalizationPreferences>) =>
    ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_UPDATE, partial),

  importCustomBackground: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_IMPORT_BACKGROUND),

  removeCustomBackground: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_REMOVE_BACKGROUND),

  importEditorialFont: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_IMPORT_EDITORIAL_FONT),

  deleteEditorialFont: (fontId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PREFERENCES_DELETE_EDITORIAL_FONT, fontId),

  getSystemAppearance: () =>
    ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_APPEARANCE),

  onSystemAppearanceChanged: (
    callback: (snapshot: import('../shared/types/stage5').SystemAppearanceSnapshot) => void,
  ) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      snapshot: import('../shared/types/stage5').SystemAppearanceSnapshot,
    ) => {
      callback(snapshot);
    };
    ipcRenderer.on(IPC_CHANNELS.SYSTEM_APPEARANCE_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.SYSTEM_APPEARANCE_CHANGED, listener);
  },

  // Stage 5: Real SQLite Listening Statistics
  recordListeningSession: (input: ListeningSessionInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.STATISTICS_RECORD_SESSION, input),

  getListeningStatistics: (query: StatisticsQuery) =>
    ipcRenderer.invoke(IPC_CHANNELS.STATISTICS_GET_DASHBOARD, query),

  // ECU-02: Listening History Foundation
  recordListeningEvent: (input: import('../shared/types/listening-history').ListeningEventInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.LISTENING_RECORD_EVENT, input),

  getListeningPrivacy: () => ipcRenderer.invoke(IPC_CHANNELS.LISTENING_GET_PRIVACY),

  setListeningPrivacy: (enabled: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.LISTENING_SET_PRIVACY, enabled),

  getListeningHistoryDiagnostics: (limit?: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.LISTENING_GET_DIAGNOSTICS, limit),

  clearListeningHistory: (scope: 'all' | { startMs: number; endMs: number }) =>
    ipcRenderer.invoke(IPC_CHANNELS.LISTENING_CLEAR_HISTORY, scope),

  getRecapSnapshot: (query: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_GET_SNAPSHOT, query),

  listRecapArchives: () =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_LIST_ARCHIVES),

  saveRecapArchive: (snapshot: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_SAVE_ARCHIVE, snapshot),

  getRecapArchive: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_GET_ARCHIVE, id),

  deleteRecapArchive: (id: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_DELETE_ARCHIVE, id),

  createRecapSmartPlaylist: (input: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_CREATE_PLAYLIST, input),

  exportRecapImage: (input: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_EXPORT_IMAGE, input),

  exportRecapData: (input: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.RECAP_EXPORT_DATA, input),

  getCloudDriveSnapshot: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_GET_SNAPSHOT),

  importCloudOAuthClientFromDialog: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_IMPORT_OAUTH_CLIENT),

  connectGoogleDrive: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_CONNECT),

  cancelGoogleDriveAuth: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_CANCEL_AUTH),

  disconnectGoogleDrive: (accountId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_DISCONNECT, accountId),

  addCloudFolder: (input: { accountId: string; folderId: string; folderName: string }) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_ADD_FOLDER, input),

  removeCloudFolder: (input: { accountId: string; folderId: string }) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_REMOVE_FOLDER, input),

  scanCloudFolders: (accountId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_SCAN_FOLDERS, accountId),

  syncCloudChanges: (accountId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_SYNC_CHANGES, accountId),

  downloadCloudTrackOffline: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_DOWNLOAD_OFFLINE, trackId),

  removeCloudOfflineTrack: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_REMOVE_OFFLINE, trackId),

  clearCloudTempCache: (accountId?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_CLEAR_TEMP_CACHE, accountId),

  setCloudCacheLimitBytes: (bytes: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_SET_CACHE_LIMIT, bytes),

  getCloudTrackLyrics: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_GET_TRACK_LYRICS, trackId),

  getCloudPlaybackDiagnostics: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_GET_DIAGNOSTICS),

  startCloudDownload: (input: import('../shared/contracts/cloud-drive').StartCloudDownloadInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_START_DOWNLOAD, input),

  cancelCloudDownload: (jobId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_CANCEL_DOWNLOAD, jobId),

  retryCloudDownload: (jobId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_RETRY_DOWNLOAD, jobId),

  removeCloudDownloadJob: (jobId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_REMOVE_DOWNLOAD_JOB, jobId),

  openCloudExportFolder: (filePath: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_OPEN_EXPORT_FOLDER, filePath),

  pickCloudDestinationFolder: (title?: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_PICK_FOLDER, title),

  updateCloudDownloadPreferences: (patch: Partial<import('../shared/contracts/cloud-drive').CloudDownloadPreferences>) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_UPDATE_DOWNLOAD_PREFS, patch),

  migrateCloudOfflineStorage: (targetDir: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLOUD_MIGRATE_OFFLINE_STORAGE, targetDir),

  onCloudDownloadProgress: (
    callback: (job: import('../shared/contracts/cloud-drive').CloudDownloadJobRecord) => void,
  ) => {
    const listener = (
      _ipcEvent: IpcRendererEvent,
      payload: import('../shared/contracts/cloud-drive').CloudDownloadJobRecord,
    ) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.CLOUD_ON_DOWNLOAD_PROGRESS, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CLOUD_ON_DOWNLOAD_PROGRESS, listener);
    };
  },

  getDiagnosticLogs: () => ipcRenderer.invoke(IPC_CHANNELS.APP_GET_DIAGNOSTICS),

  recordDiagnosticLog: (entry: DiagnosticRecordInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.APP_RECORD_DIAGNOSTIC, entry),

  // Phase 3 / Phase 8: Track Removal, Exclusions, Sources, Relink, Playlists & Favorites
  removeLibraryRoot: (rootId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REMOVE_ROOT, rootId),

  scanRelinkFolder: () => ipcRenderer.invoke(IPC_CHANNELS.RELINK_SCAN_FOLDER),

  applyRelink: (selections: readonly RelinkApplySelection[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.RELINK_APPLY, selections),

  removeTracksFromLibrary: (trackIds: readonly string[], options?: { addExclusion?: boolean }) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REMOVE_TRACKS, trackIds, options),

  showTrackInFolder: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_SHOW_IN_FOLDER, trackId),

  listWatchedFolders: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_LIST_FOLDERS),

  rescanWatchedFolder: (rootId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_RESCAN_FOLDER, rootId),

  removeWatchedFolder: (rootId: string, mode: RemoveWatchedFolderMode) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REMOVE_FOLDER, rootId, mode),

  clearAllImportedMusic: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_CLEAR_ALL),

  listExcludedTracks: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_LIST_EXCLUSIONS),

  reimportExcludedTracks: (exclusionIds?: readonly string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_REIMPORT_EXCLUSIONS, exclusionIds),

  clearExclusions: (exclusionIds?: readonly string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_CLEAR_EXCLUSIONS, exclusionIds),

  cancelRescan: () => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_CANCEL_RESCAN),

  updateLibraryRootSettings: (
    rootId: string,
    patch: { recursive?: boolean; enabled?: boolean; auto_watch?: boolean },
  ) => ipcRenderer.invoke(IPC_CHANNELS.LIBRARY_UPDATE_ROOT_SETTINGS, rootId, patch),

  relinkSingleTrackDialog: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.RELINK_SINGLE_TRACK_DIALOG, trackId),

  getPlaylistSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_GET_SNAPSHOT),

  createPlaylist: (input: CreatePlaylistInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_CREATE, input),

  updatePlaylist: (playlistId: string, input: UpdatePlaylistInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_UPDATE, playlistId, input),

  deletePlaylist: (playlistId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_DELETE, playlistId),

  addTracksToPlaylist: (
    playlistId: string,
    trackIds: readonly string[],
    options?: AddTracksToPlaylistOptions,
  ) => ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_ADD_TRACKS, playlistId, trackIds, options),

  removeEntriesFromPlaylist: (playlistId: string, entryIds: readonly string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_REMOVE_ENTRIES, playlistId, entryIds),

  reorderPlaylistEntries: (playlistId: string, orderedEntryIds: readonly string[]) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_REORDER_ENTRIES, playlistId, orderedEntryIds),

  importPlaylistArtwork: (playlistId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_IMPORT_ARTWORK, playlistId),

  removePlaylistArtwork: (playlistId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_REMOVE_ARTWORK, playlistId),

  migrateLegacyCollectionsToSqlite: (legacy: LegacyCollectionsMigrationInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.PLAYLIST_MIGRATE_LEGACY, legacy),

  toggleFavoriteTrack: (trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.FAVORITE_TOGGLE, trackId),

  setFavoriteTracks: (trackIds: readonly string[], favorite: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.FAVORITE_SET_MANY, trackIds, favorite),

  // Phase 6.1: DoReMi Connect
  connectGetHostSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_GET_SNAPSHOT),
  connectStartHost: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_START),
  connectStopHost: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_STOP),
  connectUpdateHostConfig: (patch) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_UPDATE_CONFIG, patch),
  connectAddSharedSource: (rootId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_ADD_SHARED_SOURCE, rootId),
  connectRemoveSharedSource: (rootId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_REMOVE_SHARED_SOURCE, rootId),
  connectCreateInvitation: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_CREATE_INVITATION, options),
  connectRevokeInvitation: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_REVOKE_INVITATION),
  connectApproveEnrollment: (requestId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_APPROVE_ENROLLMENT, requestId),
  connectRejectEnrollment: (requestId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_REJECT_ENROLLMENT, requestId),
  connectRenameDevice: (deviceId: string, displayName: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_RENAME_DEVICE, deviceId, displayName),
  connectDisconnectDevice: (deviceId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_DISCONNECT_DEVICE, deviceId),
  connectRevokeDevice: (deviceId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_REVOKE_DEVICE, deviceId),
  connectRemoveDevice: (deviceId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_REMOVE_DEVICE, deviceId),
  connectSetDeviceRemoteAccess: (deviceId: string, enabled: boolean) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_SET_DEVICE_REMOTE_ACCESS, deviceId, enabled),
  connectCheckRemoteProvider: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_CHECK_REMOTE_PROVIDER),
  connectEnableRemoteAccess: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_ENABLE_REMOTE_ACCESS, options),
  connectDisableRemoteAccess: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_DISABLE_REMOTE_ACCESS),
  connectRotateHostIdentity: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_ROTATE_IDENTITY),
  connectSetHostPowerPolicy: (
    policy: 'follow-system' | 'keep-awake-streaming' | 'keep-awake-host-on',
  ) => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_SET_POWER_POLICY, policy),
  connectGetHostResourceBreakdown: (options?: { includeTailscaleProcesses?: boolean }) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_HOST_GET_RESOURCE_BREAKDOWN, options),
  onConnectHostStateChanged: (callback: (snapshot: HostSnapshot) => void) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: HostSnapshot) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.CONNECT_HOST_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CONNECT_HOST_STATE_CHANGED, listener);
    };
  },

  connectGetClientSnapshot: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_GET_SNAPSHOT),
  connectDiscoverHosts: (timeoutMs?: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_DISCOVER, timeoutMs),
  connectProbeHost: (address: string, port: number) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_PROBE_HOST, address, port),
  connectEnrollWithHost: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_ENROLL, input),
  connectEnrollFromPairingPayload: (input) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_ENROLL_PAYLOAD, input),
  connectToRememberedHost: (
    hostId: string,
    overrideAddress?: string,
    overridePort?: number,
    explicitMode?: 'lan-direct' | 'remote-https',
  ) =>
    ipcRenderer.invoke(
      IPC_CHANNELS.CONNECT_CLIENT_CONNECT,
      hostId,
      overrideAddress,
      overridePort,
      explicitMode,
    ),
  connectSyncRemoteAccess: (hostId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_SYNC_REMOTE_ACCESS, hostId),
  connectSetPreferredTransport: (hostId: string, mode: 'lan-direct' | 'remote-https') =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_SET_PREFERRED_TRANSPORT, hostId, mode),
  connectSetConnectionMode: (
    hostId: string,
    mode: 'automatic' | 'lan-only' | 'remote-only',
  ) => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_SET_CONNECTION_MODE, hostId, mode),
  connectManualReconnect: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_MANUAL_RECONNECT),
  connectNotifyNetworkHint: (hint: 'online' | 'offline' | 'recheck') =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_NOTIFY_NETWORK_HINT, hint),
  connectVerifyTrackSource: (params) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_VERIFY_TRACK_SOURCE, params),
  connectRecordHandoverOutcome: (params) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_RECORD_HANDOVER_OUTCOME, params),
  connectRotateHostToken: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_ROTATE_TOKEN),
  connectDisconnectClient: () => ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_DISCONNECT),
  connectRemoveRememberedHost: (hostId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_REMOVE_REMEMBERED, hostId),
  connectListRemoteTracks: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_LIST_TRACKS, options),
  connectGetCachedCatalog: (hostId) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_GET_CACHED_CATALOG, hostId),
  connectSaveCachedCatalog: (hostId, summaryUpdatedAt, tracks) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_SAVE_CACHED_CATALOG, hostId, summaryUpdatedAt, tracks),
  clientExclusionsList: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_EXCLUSIONS_LIST),
  clientExclusionsAdd: (record) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_EXCLUSIONS_ADD, record),
  clientExclusionsRemove: (trackId) =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_EXCLUSIONS_REMOVE, trackId),
  clientExclusionsClear: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CLIENT_EXCLUSIONS_CLEAR),
  connectListRemoteAlbums: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_LIST_ALBUMS, options),
  connectListRemoteArtists: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_LIST_ARTISTS, options),
  connectGetRemoteLyrics: (hostId: string, trackId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_GET_LYRICS, hostId, trackId),
  connectGetClientDiagnostics: () =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_GET_DIAGNOSTICS),
  connectSetPlaybackContext: (context) =>
    ipcRenderer.invoke(IPC_CHANNELS.CONNECT_CLIENT_PLAYBACK_CONTEXT, context),
  onConnectClientStateChanged: (callback: (snapshot: ConnectClientSnapshot) => void) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: ConnectClientSnapshot) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.CONNECT_CLIENT_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.CONNECT_CLIENT_STATE_CHANGED, listener);
    };
  },
  sessionRestoreLoad: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_RESTORE_LOAD),
  sessionRestoreSave: (snapshot: unknown) =>
    ipcRenderer.invoke(IPC_CHANNELS.SESSION_RESTORE_SAVE, snapshot),
  sessionRestoreClear: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_RESTORE_CLEAR),
  miniPlayerGetState: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_GET_STATE),
  miniPlayerPublishState: (snapshot) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_PUBLISH_STATE, snapshot),
  onMiniPlayerState: (callback) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: import('../shared/types/mini-player').MiniPlayerSnapshot) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.MINI_PLAYER_ON_STATE, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.MINI_PLAYER_ON_STATE, listener);
    };
  },
  miniPlayerDispatchAction: (action) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_DISPATCH_ACTION, action),
  onMiniPlayerAction: (callback) => {
    const listener = (_ipcEvent: IpcRendererEvent, payload: import('../shared/types/mini-player').MiniPlayerActionPayload) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.MINI_PLAYER_ON_ACTION, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.MINI_PLAYER_ON_ACTION, listener);
    };
  },
  miniPlayerEnter: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_ENTER, options),
  miniPlayerRestore: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_RESTORE),
  miniPlayerHide: () => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_HIDE),
  miniPlayerSetMode: (mode) => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_SET_MODE, mode),
  miniPlayerSetPin: (alwaysOnTop) => ipcRenderer.invoke(IPC_CHANNELS.MINI_PLAYER_SET_PIN, alwaysOnTop),
  nativeAudioRequest: (request) =>
    ipcRenderer.invoke(IPC_CHANNELS.NATIVE_AUDIO_REQUEST, request),
  onNativeAudioEvent: (callback) => {
    const listener = (
      _ipcEvent: IpcRendererEvent,
      payload: import('../shared/types/native-audio').NativeAudioEvent,
    ) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.NATIVE_AUDIO_EVENT, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.NATIVE_AUDIO_EVENT, listener);
    };
  },
  analyzeTrackSpectrum: (trackId, options) =>
    ipcRenderer.invoke(IPC_CHANNELS.AUDIO_ANALYZE_SPECTRUM, trackId, options),
  cancelTrackSpectrumAnalysis: () =>
    ipcRenderer.invoke(IPC_CHANNELS.AUDIO_ANALYZE_CANCEL),
  onAudioAnalyzeProgress: (callback) => {
    const listener = (
      _ipcEvent: IpcRendererEvent,
      payload: { trackId: string; stage: string; percent: number },
    ) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.AUDIO_ANALYZE_PROGRESS, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.AUDIO_ANALYZE_PROGRESS, listener);
    };
  },
  updateGetState: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_GET_STATE),
  updateCheckForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  updateSetChannel: (channel) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SET_CHANNEL, channel),
  updateStartDownload: (options) => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_START_DOWNLOAD, options),
  updateCancelDownload: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CANCEL_DOWNLOAD),
  updateDefer: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DEFER),
  updateInstallNow: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL_NOW),
  updateSetPlaybackActive: (playing) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SET_PLAYBACK_ACTIVE, playing),
  updateDismissWhatsNew: (version) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DISMISS_WHATS_NEW, version),
  updateOpenWhatsNew: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_OPEN_WHATS_NEW),
  onUpdateStateChanged: (callback) => {
    const listener = (
      _ipcEvent: IpcRendererEvent,
      payload: import('../shared/types/update').UpdateStateSnapshot,
    ) => {
      callback(payload);
    };
    ipcRenderer.on(IPC_CHANNELS.UPDATE_STATE_CHANGED, listener);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.UPDATE_STATE_CHANGED, listener);
    };
  },
};

contextBridge.exposeInMainWorld('losslessApi', losslessApi);
