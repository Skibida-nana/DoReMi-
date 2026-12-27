import { Channel, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import type {
  AnalyzeProgressDto,
  AudioEndpointInfo,
  EqPresetDefinition,
  EqSlotId,
  FeatureDomainStatusDto,
  MiniPlayerStateDto,
  PersistentDspState,
  RepeatMode,
  ShellPreferencesDto,
  SignalPathReport,
  SleepTimerMode,
  SpectrumAnalysisReportDto,
  SystemAppearanceDto,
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

};
