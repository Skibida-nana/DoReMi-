import { Channel, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import type {
  AudioEndpointInfo,
  DeviceSummaryDto,
  HostStatusDto,
  PlaybackEvent,
  PlaybackSnapshot,
  ReferenceDecodeReport,
  RequestAuditEntry,
  ShellInfoDto,
  SqliteInspectReport,
  SqlitePlaylistSummary,
  SqliteTrackQuery,
  SqliteTracksPage,
  SqliteWritableTxReport,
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
  pickAudioFile: () =>
    open({
      multiple: false,
      directory: false,
      filters: [{ name: 'Lossless Audio', extensions: ['flac', 'wav', 'm4a', 'alac'] }],
    }),
  pickFolder: () => open({ multiple: false, directory: true }),
  probeIsolationGuard: (candidatePath: string) =>
    invoke<string>('security_probe_isolation_guard', { candidatePath }),

  // Native Rust WASAPI Audio Engine
  listDevices: () => invoke<AudioEndpointInfo[]>('audio_list_devices'),
  getPlaybackSnapshot: () => invoke<PlaybackSnapshot>('audio_get_snapshot'),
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
  getWaveformPeaks: (path: string, bins = 128) =>
    invoke<number[]>('audio_get_waveform', { path, bins }),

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
      await invoke<number>('audio_unsubscribe_telemetry');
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

  // Rust SQLite Compatibility POC (Read-Only Clone + Isolated Writable Clone)
  sqliteInspect: (dbPath?: string) =>
    invoke<SqliteInspectReport>('sqlite_inspect_readonly', { dbPath }),
  sqliteQueryTracks: (query: SqliteTrackQuery, dbPath?: string) =>
    invoke<SqliteTracksPage>('sqlite_query_tracks', { dbPath, query }),
  sqliteGetPlaylists: (dbPath?: string) =>
    invoke<SqlitePlaylistSummary[]>('sqlite_get_playlists', { dbPath }),
  sqliteRunTxPoc: (sourceDbPath?: string) =>
    invoke<SqliteWritableTxReport>('sqlite_run_tx_poc', { sourceDbPath }),

  // Pure-Rust LAN HTTPS Host POC (Android M01-R11 Wire Compatible)
  hostStart: (port?: number, fixturesDir?: string) =>
    invoke<HostStatusDto>('host_start', { port, fixturesDir }),
  hostStop: () => invoke<boolean>('host_stop'),
  hostStatus: () => invoke<HostStatusDto | null>('host_status'),
  hostCreateInvite: () => invoke<HostStatusDto>('host_create_invite'),
  hostRevokeDevice: (deviceId: string) =>
    invoke<DeviceSummaryDto>('host_revoke_device', { deviceId }),
  hostAuditLog: () => invoke<RequestAuditEntry[]>('host_get_audit_log'),
};
