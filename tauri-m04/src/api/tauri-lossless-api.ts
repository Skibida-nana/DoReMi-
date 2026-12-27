import type {
  MiniPlayerActionPayload,
  MiniPlayerSnapshot,
} from '../../../src/shared/types/mini-player';
import type { PlaybackSnapshot, TelemetryFrame } from './contracts';
import { notTauriApi } from './tauri-adapter';

type MiniListener = (snap: MiniPlayerSnapshot) => void;
type AnalyzeProgressListener = (ev: { trackId: string; stage: string; percent: number }) => void;

const analyzeProgressListeners = new Set<AnalyzeProgressListener>();

export interface TauriMiniBridgeOptions {
  getTheme: () => 'dark' | 'light';
  getAccent: () => { accentHex: string; secondaryHex: string; glowRgb: string };
}

function baseName(p: string | null): string {
  if (!p) return 'Chưa phát bài hát';
  const parts = p.split(/[\\/]/);
  return (parts[parts.length - 1] || p).replace(/\.[^.]+$/, '');
}

export function mapPlaybackToMiniSnapshot(
  snap: PlaybackSnapshot | null,
  frame: TelemetryFrame | null,
  opts: {
    mode: 'standard' | 'compact';
    alwaysOnTop: boolean;
    visible: boolean;
    theme: 'dark' | 'light';
    accentHex: string;
    secondaryHex: string;
    glowRgb: string;
    waveformBars?: number[] | null;
  },
): MiniPlayerSnapshot {
  const isPlaying = snap?.state === 'playing';
  return {
    trackId: snap?.trackId ?? snap?.trackPath ?? null,
    title: snap?.currentItem?.title ?? baseName(snap?.trackPath ?? null),
    artist:
      snap?.currentItem?.artist ??
      (snap?.trackInfo
        ? `${snap.trackInfo.codec.toUpperCase()} · ${Math.round(snap.trackInfo.sampleRateHz / 1000)} kHz`
        : 'NỐT 2.0 Native Rust Audio'),
    artworkUrl: snap?.currentItem?.artworkUrl ?? null,
    positionSec: frame?.positionSeconds ?? snap?.positionSeconds ?? 0,
    durationSec: frame?.durationSeconds ?? snap?.durationSeconds ?? 0,
    isPlaying,
    activity:
      snap?.state === 'playing'
        ? 'playing'
        : snap?.state === 'paused'
          ? 'paused'
          : snap?.state === 'error'
            ? 'error'
            : 'idle',
    intendsToPlay: isPlaying,
    volume: snap?.volume ?? 0.85,
    isMuted: snap?.muted ?? false,
    repeatMode: snap?.repeatMode ?? 'off',
    isShuffled: false,
    sleepTimerRemainingSec: snap?.sleepTimer.remainingSeconds ?? null,
    sleepTimerMode: snap?.sleepTimer.mode ?? 'off',
    sourceType: 'local',
    sourceAvailable: Boolean(snap?.trackPath),
    theme: opts.theme,
    accentHex: opts.accentHex,
    secondaryHex: opts.secondaryHex,
    glowRgb: opts.glowRgb,
    dynamicColorsEnabled: true,
    mode: opts.mode,
    alwaysOnTop: opts.alwaysOnTop,
    visible: opts.visible,
    generation: snap?.generation ?? 0,
    waveformBars: opts.waveformBars ?? null,
    liveEnergy: frame?.rms ?? 0,
    liveBands: frame?.liveWaveform ?? null,
    pureAudioRequested: snap?.pureAudio ?? false,
  };
}

let installed = false;

export function installTauriLosslessApi(opts?: TauriMiniBridgeOptions): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  let cachedTheme: 'dark' | 'light' = opts?.getTheme() ?? 'dark';
  let cachedAccent = opts?.getAccent() ?? {
    accentHex: '#8B5CF6',
    secondaryHex: '#6D4AFF',
    glowRgb: '139, 92, 246',
  };
  let cachedWaveform: { path: string; bars: number[] } | null = null;
  let latestPlayback: PlaybackSnapshot | null = null;
  let latestFrame: TelemetryFrame | null = null;
  let latestMiniState = { visible: true, mode: 'standard' as 'standard' | 'compact', alwaysOnTop: true };
  const miniListeners = new Set<MiniListener>();

  const emitMini = () => {
    const mapped = mapPlaybackToMiniSnapshot(latestPlayback, latestFrame, {
      ...latestMiniState,
      theme: opts?.getTheme() ?? cachedTheme,
      ...(opts?.getAccent() ?? cachedAccent),
      waveformBars:
        latestPlayback?.trackPath && cachedWaveform?.path === latestPlayback.trackPath
          ? cachedWaveform.bars
          : null,
    });
    miniListeners.forEach((cb) => cb(mapped));
  };

  const ensureWaveform = (path: string | null) => {
    if (!path || cachedWaveform?.path === path) return;
    void notTauriApi
      .getWaveformPeaks(path, 128)
      .then((bars) => {
        cachedWaveform = { path, bars };
        emitMini();
      })
      .catch(() => {});
  };

  const api = {
    analyzeTrackSpectrum: async (
      trackId: string,
      options?: { fftSize?: number; channelMode?: 'combined' | 'left' | 'right' },
    ) => {
      const report = await notTauriApi.analyzeSpectrum(trackId, options, (p) => {
        analyzeProgressListeners.forEach((cb) =>
          cb({ trackId, stage: p.stage, percent: p.percent }),
        );
      });
      return {
        ...report,
        nyquistHz: report.nyquistHz,
      };
    },
    cancelTrackSpectrumAnalysis: async () => notTauriApi.cancelAnalyzeSpectrum(),
    onAudioAnalyzeProgress: (cb: AnalyzeProgressListener) => {
      analyzeProgressListeners.add(cb);
      return () => analyzeProgressListeners.delete(cb);
    },
    miniPlayerGetState: async (): Promise<MiniPlayerSnapshot> => {
      const [pb, mini] = await Promise.all([
        notTauriApi.getPlaybackSnapshot(),
        notTauriApi.miniPlayerGetState(),
      ]);
      latestPlayback = pb;
      latestMiniState = {
        visible: mini.visible,
        mode: mini.mode,
        alwaysOnTop: mini.alwaysOnTop,
      };
      ensureWaveform(pb.trackPath);
      return mapPlaybackToMiniSnapshot(pb, latestFrame, {
        ...latestMiniState,
        theme: cachedTheme,
        ...cachedAccent,
        waveformBars:
          pb.trackPath && cachedWaveform?.path === pb.trackPath ? cachedWaveform.bars : null,
      });
    },
    onMiniPlayerState: (cb: MiniListener) => {
      miniListeners.add(cb);
      let unlistenPb: (() => void) | null = null;
      let stopTelemetry: (() => Promise<void>) | null = null;
      let active = true;
      void (async () => {
        unlistenPb = await notTauriApi.onPlaybackEvent((ev) => {
          if (!active) return;
          if (ev.type === 'stateChanged') {
            latestPlayback = ev.snapshot;
            ensureWaveform(ev.snapshot.trackPath);
            emitMini();
          }
        });
        stopTelemetry = await notTauriApi.subscribeTelemetry((frame) => {
          if (!active) return;
          latestFrame = frame;
          emitMini();
        });
      })();
      return () => {
        active = false;
        miniListeners.delete(cb);
        unlistenPb?.();
        void stopTelemetry?.();
      };
    },
    miniPlayerDispatchAction: async (action: MiniPlayerActionPayload) => {
      const snap = latestPlayback ?? (await notTauriApi.getPlaybackSnapshot());
      switch (action.type) {
        case 'play':
          latestPlayback = await notTauriApi.play();
          break;
        case 'pause':
          latestPlayback = await notTauriApi.pause();
          break;
        case 'toggle-play':
          latestPlayback =
            snap.state === 'playing' ? await notTauriApi.pause() : await notTauriApi.resume();
          break;
        case 'next': {
          const q = await notTauriApi.getQueueState();
          if (q.current) {
            await notTauriApi.queueNext();
            latestPlayback = await notTauriApi.getPlaybackSnapshot();
          } else {
            latestPlayback = await notTauriApi.next();
          }
          break;
        }
        case 'previous': {
          const q = await notTauriApi.getQueueState();
          if (q.current) {
            await notTauriApi.queuePrevious();
            latestPlayback = await notTauriApi.getPlaybackSnapshot();
          } else {
            latestPlayback = await notTauriApi.previous();
          }
          break;
        }
        case 'seek':
          if (typeof action.value === 'number') {
            latestPlayback = await notTauriApi.seek(action.value);
          }
          break;
        case 'set-volume':
          if (typeof action.value === 'number') {
            latestPlayback = await notTauriApi.setVolume(action.value, snap.muted);
          }
          break;
        case 'toggle-mute':
          latestPlayback = await notTauriApi.setVolume(snap.volume, !snap.muted);
          break;
        case 'toggle-repeat': {
          const order = ['off', 'all', 'one', 'once', 'twice'] as const;
          const idx = order.indexOf(snap.repeatMode);
          const nextMode = order[(idx + 1) % order.length];
          latestPlayback = await notTauriApi.setRepeatMode(nextMode);
          break;
        }
        default:
          break;
      }
      emitMini();
      return { ok: true };
    },
    miniPlayerSetMode: async (mode: 'standard' | 'compact') => {
      const s = await notTauriApi.miniPlayerSetMode(mode);
      latestMiniState = { visible: s.visible, mode: s.mode, alwaysOnTop: s.alwaysOnTop };
      emitMini();
      return s;
    },
    miniPlayerSetPin: async (alwaysOnTop: boolean) => {
      const s = await notTauriApi.miniPlayerSetAlwaysOnTop(alwaysOnTop);
      latestMiniState = { visible: s.visible, mode: s.mode, alwaysOnTop: s.alwaysOnTop };
      emitMini();
      return s;
    },
    miniPlayerRestore: async () => notTauriApi.miniPlayerFocusMain(),
    miniPlayerHide: async () => notTauriApi.miniPlayerClose(),
  };

  (window as unknown as { losslessApi: typeof api }).losslessApi = api;
}
