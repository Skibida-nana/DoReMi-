import { Channel, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AlbumSummaryDto,
  AnalyzeProgressDto,
  ArtistSummaryDto,
  AudioEndpointInfo,
  BackupManifest,
  EqPresetDefinition,
  EqSlotId,
  FeatureDomainStatusDto,
  LibraryRootDto,
  LibrarySummaryDto,
  LibraryTrackDto,
  ListeningHistoryDto,
  ListeningSessionInput,
  MetadataOverrideInput,
  MigrationVerificationReport,
  MiniPlayerStateDto,
  PersistentDspState,
  PlaylistDto,
  QueueContextDto,
  QueueStateDto,
  RepeatMode,
  ResolvedSourceContract,
  ScanProgressDto,
  ScanSummaryDto,
  SessionLoadResult,
  SessionSnapshotDto,
  ShellPreferencesDto,
  SignalPathReport,
  SleepTimerMode,
  SpectrumAnalysisReportDto,
  SystemAppearanceDto,
  TrackPageQuery,
  TrackPageResult,
  PlaybackEvent,
  PlaybackSnapshot,
  ReferenceDecodeReport,
  ShellInfoDto,
  TelemetryFrame,
  WindowStateDto,
} from './contracts';

/**
 * Shared Platform API Adapter for Tauri 2 (Windows).
 * Zero Electron / Node / N-API references; mirrors the shared React UI domain contract
 * used alongside Android's Kotlin/Media3 bridge.
 */
export const notTauriApi = {
  // Shell & Window
  getShellInfo: () => invoke<ShellInfoDto>('get_shell_info'),
  windowAction: (action: string, width?: number, height?: number) =>
    invoke<WindowStateDto>('window_action', { action, width, height }),
  shutdownApp: () => invoke<void>('shutdown_app'),
  listFixtureFiles: (dirPath?: string) => invoke<string[]>('list_fixture_files', { dirPath }),
  pickAudioFile: () => invoke<string | null>('pick_audio_path', { directory: false }),
  pickFolder: () => invoke<string | null>('pick_audio_path', { directory: true }),
  probeIsolationGuard: (candidatePath: string) =>
    invoke<string>('security_probe_isolation_guard', { candidatePath }),

  // Native Rust WASAPI Audio Engine
  listDevices: () => invoke<AudioEndpointInfo[]>('audio_list_devices'),
  getPlaybackSnapshot: () => invoke<PlaybackSnapshot>('audio_get_snapshot'),
  transport: (action: 'play' | 'pause' | 'resume' | 'stop' | 'previous' | 'next' | 'seek', requestId?: number, seconds?: number) =>
    invoke<PlaybackSnapshot>('audio_transport', { action, requestId, seconds }),
  listEqPresets: () => invoke<EqPresetDefinition[]>('audio_list_eq_presets'),
  setEqEnabled: (enabled: boolean) => invoke<PlaybackSnapshot>('audio_set_eq_enabled', { enabled }),
  setEqSlot: (slot: EqSlotId) => invoke<PlaybackSnapshot>('audio_set_eq_slot', { slot }),
  applyEqPreset: (presetId: string) => invoke<PlaybackSnapshot>('audio_apply_eq_preset', { presetId }),
  setDspState: (dsp: PersistentDspState) => invoke<PlaybackSnapshot>('audio_set_dsp_state', { dsp }),
  setFade: (fadeSeconds: number) => invoke<PlaybackSnapshot>('audio_set_fade', { fadeSeconds }),
  setReplayGain: (mode: 'off' | 'track' | 'album', preventClipping: boolean,
    gains: Pick<PersistentDspState, 'trackGainDb' | 'trackPeak' | 'albumGainDb' | 'albumPeak'>) =>
    invoke<PlaybackSnapshot>('audio_set_replay_gain', { mode, preventClipping, ...gains }),
  setRepeatMode: (mode: RepeatMode) => invoke<PlaybackSnapshot>('audio_set_repeat_mode', { mode }),
  setSleepTimer: (mode: SleepTimerMode, durationSeconds?: number) =>
    invoke<PlaybackSnapshot>('audio_set_sleep_timer', { mode, durationSeconds }),
  setResourceMode: (mode: 'conservative' | 'balanced' | 'expanded' | 'pressure-recovery') =>
    invoke<PlaybackSnapshot>('audio_set_resource_mode', { mode }),
  getSignalPath: () => invoke<SignalPathReport | null>('audio_get_signal_path'),
  loadQueue: (paths: string[], startIndex: number, autoplay: boolean) =>
    invoke<PlaybackSnapshot>('audio_load_queue', { paths, startIndex, autoplay }),
  play: () => invoke<PlaybackSnapshot>('audio_play'),
  pause: () => invoke<PlaybackSnapshot>('audio_pause'),
  resume: () => invoke<PlaybackSnapshot>('audio_resume'),
  stop: () => invoke<PlaybackSnapshot>('audio_stop'),
  seek: (seconds: number) => invoke<PlaybackSnapshot>('audio_seek', { seconds }),
  next: () => invoke<PlaybackSnapshot>('audio_next'),
  previous: () => invoke<PlaybackSnapshot>('audio_previous'),
  setVolume: (volume: number, muted: boolean) =>
    invoke<PlaybackSnapshot>('audio_set_volume', { volume, muted }),
  setOutputConfig: (
    mode: 'shared' | 'exclusive',
    deviceId: string | null,
    allowFallback: boolean,
    pureAudio: boolean,
  ) =>
    invoke<PlaybackSnapshot>('audio_set_output_config', {
      mode,
      deviceId,
      allowFallback,
      pureAudio,
    }),
  setTelemetryEnabled: (enabled: boolean) =>
    invoke<PlaybackSnapshot>('audio_set_telemetry_enabled', { enabled }),
  verifyReferencePcm: (path: string) =>
    invoke<ReferenceDecodeReport>('audio_verify_reference', { path }),
  getWaveformPeaks: async (path: string, bins = 128) => {
    const result = await invoke<{ path: string; bins: number[] }>('audio_get_waveform_cancellable', { path, bins });
    return result.bins;
  },
  cancelWaveform: () => invoke<boolean>('audio_cancel_waveform'),

  // ACRA Native Spectrum Analyzer
  analyzeSpectrum: async (
    path: string,
    options?: { fftSize?: number; channelMode?: 'combined' | 'left' | 'right' },
    onProgress?: (progress: AnalyzeProgressDto) => void,
  ): Promise<SpectrumAnalysisReportDto> => {
    const channel = new Channel<AnalyzeProgressDto>();
    channel.onmessage = (msg) => onProgress?.(msg);
    return invoke<SpectrumAnalysisReportDto>('audio_analyze_spectrum', {
      path,
      fftSize: options?.fftSize,
      channelMode: options?.channelMode,
      onProgress: channel,
    });
  },
  cancelAnalyzeSpectrum: () => invoke<boolean>('audio_cancel_analyze'),

  // NỐT Mini Secondary Window (shares single Rust PlaybackEngine)
  miniPlayerGetState: () => invoke<MiniPlayerStateDto>('mini_player_get_state'),
  miniPlayerOpen: (mode?: 'standard' | 'compact', alwaysOnTop?: boolean) =>
    invoke<MiniPlayerStateDto>('mini_player_open', { mode, alwaysOnTop }),
  miniPlayerClose: () => invoke<MiniPlayerStateDto>('mini_player_close'),
  miniPlayerSetMode: (mode: 'standard' | 'compact') =>
    invoke<MiniPlayerStateDto>('mini_player_set_mode', { mode }),
  miniPlayerSetAlwaysOnTop: (alwaysOnTop: boolean) =>
    invoke<MiniPlayerStateDto>('mini_player_set_always_on_top', { alwaysOnTop }),
  miniPlayerFocusMain: () => invoke<MiniPlayerStateDto>('mini_player_focus_main'),

  // System Appearance, Preferences, External Files & Feature Freeze
  getSystemAppearance: () => invoke<SystemAppearanceDto>('system_get_appearance'),
  getShellPreferences: () => invoke<ShellPreferencesDto>('shell_get_preferences'),
  saveShellPreferences: (prefs: ShellPreferencesDto) =>
    invoke<ShellPreferencesDto>('shell_save_preferences', { prefs }),
  consumeExternalFiles: () => invoke<string[]>('shell_consume_external_files'),
  getFeatureDomainStatus: () => invoke<FeatureDomainStatusDto[]>('feature_get_domain_status'),
  assertFeatureNotFrozen: (featureId: string) =>
    invoke<string>('feature_assert_not_frozen', { featureId }),
  reportRenderReady: (report: Record<string, unknown>) =>
    invoke<void>('shell_report_render_ready', { report }),
  probeAudioPath: (path: string) => invoke<string>('security_probe_audio_path', { path }),

  // Bounded Realtime Telemetry Channel with explicit cleanup
  subscribeTelemetry: async (onFrame: (frame: TelemetryFrame) => void): Promise<() => Promise<void>> => {
    const channel = new Channel<TelemetryFrame>();
    let active = true;
    let highestGen = 0;
    channel.onmessage = (frame) => {
      if (!active) return;
      if (frame.generation < highestGen) return; // Stale generation guard
      highestGen = frame.generation;
      onFrame(frame);
    };
    await invoke<number>('audio_subscribe_telemetry', { onEvent: channel });
    return async () => {
      active = false;
      await invoke<number>('audio_unsubscribe_telemetry', { channelId: channel.id });
    };
  },

  // Typed Event Subscriptions
  onPlaybackEvent: (handler: (ev: PlaybackEvent) => void): Promise<UnlistenFn> =>
    listen<PlaybackEvent>('playback:event', (e) => handler(e.payload)),
  onSingleInstance: (handler: (payload: { argv: string[]; cwd: string }) => void): Promise<UnlistenFn> =>
    listen<{ argv: string[]; cwd: string }>('shell:single-instance', (e) => handler(e.payload)),
  onTrayAction: (handler: (action: string) => void): Promise<UnlistenFn> =>
    listen<string>('shell:tray-action', (e) => handler(e.payload)),
  onMediaShortcut: (handler: (shortcut: string) => void): Promise<UnlistenFn> =>
    listen<string>('shell:media-shortcut', (e) => handler(e.payload)),
  onExternalFiles: (handler: (paths: string[]) => void): Promise<UnlistenFn> =>
    listen<string[]>('shell:external-files', (e) => handler(e.payload)),
  onSmtcButton: (handler: (button: string) => void): Promise<UnlistenFn> =>
    listen<string>('shell:smtc-button', (e) => handler(e.payload)),

  // M04 Rust Storage, Library, Collections, Queue Authority, Session & Backup
  migrateM00Clone: () => invoke<MigrationVerificationReport>('library_migrate_m00_clone'),
  getLibrarySummary: () => invoke<LibrarySummaryDto>('library_get_summary'),
  queryTracks: (query: TrackPageQuery) => invoke<TrackPageResult>('library_query_tracks', { query }),
  queryAlbums: () => invoke<AlbumSummaryDto[]>('library_query_albums'),
  getAlbumTracks: (album: string) => invoke<LibraryTrackDto[]>('library_get_album_tracks', { album }),
  queryArtists: () => invoke<ArtistSummaryDto[]>('library_query_artists'),
  getArtistTracks: (artist: string) => invoke<LibraryTrackDto[]>('library_get_artist_tracks', { artist }),
  listRoots: () => invoke<LibraryRootDto[]>('library_list_roots'),
  addRoot: (dirPath: string) => invoke<LibraryRootDto>('library_add_root', { dirPath }),
  scanRoot: async (rootId: string, onProgress?: (p: ScanProgressDto) => void): Promise<ScanSummaryDto> => {
    const channel = new Channel<ScanProgressDto>();
    channel.onmessage = (msg) => onProgress?.(msg);
    return invoke<ScanSummaryDto>('library_scan_root', { rootId, onProgress: channel });
  },
  cancelScan: () => invoke<boolean>('library_cancel_scan'),
  removeRoot: (rootId: string) => invoke<boolean>('library_remove_root', { rootId }),
  removeTracks: (trackIds: string[]) => invoke<number>('library_remove_tracks', { trackIds }),
  relinkTrack: (trackId: string, newPath: string) =>
    invoke<ResolvedSourceContract>('library_relink_track', { trackId, newPath }),
  updateMetadataOverride: (trackId: string, input: MetadataOverrideInput) =>
    invoke<void>('library_update_metadata_override', { trackId, input }),
  restoreMetadataOriginal: (trackId: string) =>
    invoke<void>('library_restore_metadata_original', { trackId }),
  resolveSource: (trackId: string) => invoke<ResolvedSourceContract>('library_resolve_source', { trackId }),
  findExactCopies: (trackId: string) => invoke<string[]>('library_find_exact_copies', { trackId }),

  listPlaylists: () => invoke<PlaylistDto[]>('playlists_list'),
  createPlaylist: (name: string, description?: string) =>
    invoke<PlaylistDto>('playlists_create', { name, description }),
  renamePlaylist: (playlistId: string, name: string) =>
    invoke<void>('playlists_rename', { playlistId, name }),
  deletePlaylist: (playlistId: string) => invoke<boolean>('playlists_delete', { playlistId }),
  addTracksToPlaylist: (playlistId: string, trackIds: string[]) =>
    invoke<number>('playlists_add_tracks', { playlistId, trackIds }),
  reorderPlaylist: (playlistId: string, orderedTrackIds: string[]) =>
    invoke<void>('playlists_reorder', { playlistId, orderedTrackIds }),

  listFavorites: () => invoke<string[]>('favorites_list'),
  toggleFavorite: (trackId: string) => invoke<boolean>('favorites_toggle', { trackId }),
  recordListeningSession: (input: ListeningSessionInput) =>
    invoke<void>('history_record_session', { input }),
  listRecentHistory: (limit?: number) => invoke<ListeningHistoryDto[]>('history_list_recent', { limit }),

  getQueueState: () => invoke<QueueStateDto>('queue_get_state'),
  playQueueContext: (context: QueueContextDto, trackIds: string[], startIndex: number, autoplay = true) =>
    invoke<QueueStateDto>('queue_play_context', { context, trackIds, startIndex, autoplay }),
  enqueuePlayNext: (trackId: string) => invoke<QueueStateDto>('queue_enqueue_play_next', { trackId }),
  enqueueManual: (trackId: string) => invoke<QueueStateDto>('queue_enqueue_manual', { trackId }),
  removeUpcoming: (queueEntryId: string) => invoke<QueueStateDto>('queue_remove_upcoming', { queueEntryId }),
  reorderUpcoming: (fromIndex: number, toIndex: number) =>
    invoke<QueueStateDto>('queue_reorder_upcoming', { fromIndex, toIndex }),
  clearUpcoming: () => invoke<QueueStateDto>('queue_clear_upcoming'),
  setQueueShuffle: (shuffle: boolean) => invoke<QueueStateDto>('queue_set_shuffle', { shuffle }),
  setQueueRepeatMode: (mode: RepeatMode) => invoke<QueueStateDto>('queue_set_repeat_mode', { mode }),
  queueNext: () => invoke<QueueStateDto>('queue_next'),
  queuePrevious: () => invoke<QueueStateDto>('queue_previous'),
  onQueueState: (handler: (q: QueueStateDto) => void): Promise<UnlistenFn> =>
    listen<QueueStateDto>('queue:state', (e) => handler(e.payload)),

  loadSession: () => invoke<SessionLoadResult>('session_load'),
  saveSession: (snapshot: SessionSnapshotDto) => invoke<boolean>('session_save', { snapshot }),

  createIsolatedBackup: (destDir?: string) => invoke<BackupManifest>('backup_create_isolated', { destDir }),
  verifyBackup: (backupDir: string) => invoke<BackupManifest>('backup_verify', { backupDir }),
  restoreIsolatedBackup: (backupDir: string) => invoke<BackupManifest>('backup_restore_isolated', { backupDir }),

  connectHostGetStatus: () => invoke<unknown>('connect_host_get_status'),
  connectHostStart: (args?: { port?: number; displayName?: string; enableMdns?: boolean }) =>
    invoke<unknown>('connect_host_start', args ?? {}),
  connectHostStop: () => invoke<unknown>('connect_host_stop'),
  connectHostRegenerateInvite: (ttlMs?: number) =>
    invoke<unknown>('connect_host_regenerate_invite', { ttlMs }),
  connectHostSetPairingMode: (mode: 'oneTimeInvite' | 'manualApproval') =>
    invoke<unknown>('connect_host_set_pairing_mode', { mode }),
  connectHostApproveEnrollment: (requestId: string) =>
    invoke<unknown>('connect_host_approve_enrollment', { requestId }),
  connectHostRejectEnrollment: (requestId: string) =>
    invoke<unknown>('connect_host_reject_enrollment', { requestId }),
  connectHostRevokeDevice: (deviceId: string) =>
    invoke<unknown>('connect_host_revoke_device', { deviceId }),
  connectHostGetAudit: () => invoke<unknown[]>('connect_host_get_audit'),
};
