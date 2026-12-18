import { useSyncExternalStore } from 'react';
import { parseGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import { cloudStore } from './cloud-store';
import type {
  AudioDspRuntimeSnapshot,
  AudioLabSettings,
} from '../../../shared/types/audio-dsp';
import type {
  PlaybackContextDescriptor,
  PlaybackControlState,
  PlaybackQueueEntry,
  PlaybackQueueState,
  PlaybackState,
  RepeatMode,
} from '../../../shared/types/player';
import type {
  ListeningSessionInput,
  PlaybackTransitionSettings,
} from '../../../shared/types/stage5';
import type { ReplayGainSettings } from '../../../shared/types/stage6';
import type { TrackRecord } from '../../../shared/types/track';
import {
  findActiveLyricGroupIndex,
  type TimedLyricGroup,
} from '../../../shared/utils/lyrics-parser';
import {
  getAudioEngine,
  type AutoContinueResolver,
  type ExternalTrackResolver,
} from '../player/audio-engine';
import type { NativeAudioRuntimeSnapshot, PlaybackEngineMode } from '../player/native-audio-adapter';
import type { FallbackPolicy, OutputMode } from '../../../shared/types/native-audio';
import {
  SessionRestoreCoordinator,
  type SessionRestoreHostBridge,
} from '../player/session-restore-coordinator';

let externalSessionListener: ((session: ListeningSessionInput) => void) | null = null;
let externalEntryActivatedListener:
  | ((entry: PlaybackQueueEntry) => Promise<void> | void)
  | null = null;

export function setLocalSessionCheckpointListener(
  listener: ((session: ListeningSessionInput) => void) | null,
): void {
  externalSessionListener = listener;
}

export function setExternalQueueEntryListener(
  listener: ((entry: PlaybackQueueEntry) => Promise<void> | void) | null,
): void {
  externalEntryActivatedListener = listener;
}

const engine = getAudioEngine({
  verifyTrack: async (trackId) => {
    const gdriveParsed = parseGdriveTrackId(trackId);
    if (gdriveParsed) {
      const check = cloudStore.isTrackPlayable(trackId);
      if (!check.playable) {
        return {
          trackId,
          exists: false,
          status: 'missing',
          reason: check.reason ?? 'Bản nhạc Google Drive hiện không khả dụng.',
        };
      }
      return {
        trackId,
        exists: true,
        status: 'available',
      };
    }
    if (!window.losslessApi) {
      return {
        trackId,
        exists: false,
        status: 'missing',
        reason: 'Chức năng phát file cục bộ yêu cầu chạy trong ứng dụng desktop Electron.',
      };
    }
    return window.losslessApi.verifyTrack(trackId);
  },
  onSessionCheckpoint: (session) => {
    if (window.losslessApi) {
      void window.losslessApi.recordListeningSession(session).catch(() => {});
    }
    externalSessionListener?.(session);
  },
  onListeningEvent: (event) => {
    if (window.losslessApi?.recordListeningEvent) {
      void window.losslessApi.recordListeningEvent(event).catch(() => {});
    }
  },
  onDiagnostic: (entry) => {
    void window.losslessApi?.recordDiagnosticLog?.(entry).catch(() => {});
  },
  onExternalEntryActivated: (entry) => externalEntryActivatedListener?.(entry),
});

export const playbackQueueController = engine.queueController;

let sessionCoordinator: SessionRestoreCoordinator | null = null;

export async function initializeDurableSessionRestore(
  bridge: SessionRestoreHostBridge,
): Promise<{ restored: boolean; message: string | null }> {
  if (!sessionCoordinator) {
    sessionCoordinator = new SessionRestoreCoordinator(engine, bridge);
    engine.subscribe(() => {
      sessionCoordinator?.scheduleSave(false);
    });
    engine.queueController.subscribe(() => {
      sessionCoordinator?.scheduleSave(false);
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        sessionCoordinator?.scheduleSave(true);
      });
    }
  }
  return sessionCoordinator.restoreOnStartup();
}

let latestLocalTracks: TrackRecord[] = [];

function mergeAndSyncTrackCatalog(): void {
  const cloudTracks = cloudStore.getTrackRecords();
  if (cloudTracks.length === 0) {
    engine.syncTrackCatalog(latestLocalTracks);
    return;
  }
  const seen = new Set(latestLocalTracks.map((t) => t.id));
  const merged = [...latestLocalTracks];
  for (const ct of cloudTracks) {
    if (!seen.has(ct.id)) {
      merged.push(ct);
      seen.add(ct.id);
    }
  }
  engine.syncTrackCatalog(merged);
}

cloudStore.subscribe(() => {
  mergeAndSyncTrackCatalog();
});

export function syncEngineQueue(tracks: TrackRecord[]): void {
  latestLocalTracks = tracks;
  mergeAndSyncTrackCatalog();
}

export const playerActions = {
  setExternalTrackResolver: (resolver: ExternalTrackResolver | undefined) =>
    engine.setExternalTrackResolver(resolver),
  setAutoContinueResolver: (resolver: AutoContinueResolver | undefined) =>
    engine.setAutoContinueResolver(resolver),
  setAutoContinueBlocker: (fn: (() => boolean) | undefined) =>
    engine.setAutoContinueBlocker(fn),
  setRemoteHandoverPendingPredicate: (fn: ((trackId: string) => boolean) | undefined) =>
    engine.setRemoteHandoverPendingPredicate(fn),
  recoverCurrentTrackTransport: (options: {
    expectedTrackId: string;
    targetTimeSeconds?: number;
    shouldPlay?: boolean;
    handoverSeq: number;
  }) => engine.recoverCurrentTrackTransport(options),
  setAutoContinueEnabled: (enabled: boolean) => engine.setAutoContinueEnabled(enabled),
  stopPlayback: (reason: 'user-stop' | 'sleep-timer' = 'user-stop') => engine.stop(reason),
  getPlaybackState: () => engine.getPlaybackState(),
  play: (trackId: string) => engine.play(trackId),
  playQueueEntry: (entry: PlaybackQueueEntry) =>
    engine.playQueueEntry(entry, { fromAutoAdvance: false }),
  playFromContext: (
    context: PlaybackContextDescriptor,
    startTrackId?: string,
    shuffle?: boolean,
  ) => engine.playFromContext(context, startTrackId, shuffle),
  pause: () => engine.pause(),
  pauseSilently: (preservePlayIntent?: boolean) => engine.pauseSilently(preservePlayIntent),
  resume: () => engine.resume(),
  togglePlayPause: async () => {
    const state = engine.getPlaybackState();
    if (state.intendsToPlay || state.status === 'playing' || state.status === 'loading') {
      engine.pause();
    } else {
      await engine.resume();
    }
  },
  seek: (seconds: number) => engine.seek(seconds),
  next: () => engine.next(),
  previous: () => engine.previous(),
  setVolume: (value: number) => engine.setVolume(value),
  toggleMute: () => engine.toggleMute(),
  setShuffle: (enabled: boolean) => engine.setShuffle(enabled),
  toggleShuffle: () => engine.toggleShuffle(),
  setRepeatMode: (mode: RepeatMode) => engine.setRepeatMode(mode),
  cycleRepeatMode: () => engine.cycleRepeatMode(),
  setAutoNext: (enabled: boolean) => engine.setAutoNext(enabled),
  toggleAutoNext: () => engine.toggleAutoNext(),
  setPlaybackControls: (partial: Partial<PlaybackControlState>) =>
    engine.queueController.setControls(partial),
  setTransitionConfig: (partial: Partial<PlaybackTransitionSettings>) =>
    engine.setTransitionConfig(partial),
  getTransitionConfig: () => engine.getTransitionConfig(),
  setAudioLabSettings: (settings: AudioLabSettings) => engine.setAudioLabSettings(settings),
  getAudioLabSettings: () => engine.getAudioLabSettings(),
  setReplayGainSettings: (partial: Partial<ReplayGainSettings>) =>
    engine.setReplayGainSettings(partial),
  getReplayGainSettings: () => engine.getReplayGainSettings(),
  ensureDspReady: () => engine.ensureDspReady(),
  readSpectrumData: (target: Uint8Array) => engine.readSpectrumData(target),
  getAnalyserBinCount: () => engine.getAnalyserBinCount(),
  initializeNativeAudio: () => engine.initializeNativeAudio(),
  setPlaybackEngineMode: (mode: PlaybackEngineMode) => engine.setPlaybackEngineMode(mode),
  setNativeOutputMode: (mode: OutputMode, fallbackPolicy?: FallbackPolicy) =>
    engine.setNativeOutputMode(mode, fallbackPolicy),
  selectNativeOutputDevice: (deviceId: string | null) =>
    engine.selectNativeOutputDevice(deviceId),
  setNativePureAudio: (enabled: boolean) => engine.setNativePureAudio(enabled),
  refreshNativeOutputDevices: () => engine.refreshNativeOutputDevices(),
};

export function usePlaybackState(): PlaybackState {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribe(() => onStoreChange()),
    () => engine.getPlaybackState(),
  );
}

/**
 * Primitive playback status hook — skips re-renders on currentTimeSeconds ticks.
 */
export function usePlaybackStatus(): PlaybackState['status'] {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribeCore(() => onStoreChange()),
    () => engine.getCorePlaybackState().status,
  );
}

/**
 * Primitive active track ID hook — skips re-renders on timeupdate, volume, and pause ticks.
 */
export function usePlaybackTrackId(): PlaybackState['currentTrackId'] {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribeCore(() => onStoreChange()),
    () => engine.getCorePlaybackState().currentTrackId,
  );
}

/**
 * Core playback snapshot hook — retains stable reference across pure timeupdate ticks
 * unless track/status/volume/duration/error/controls or 3s canPrevious threshold changes.
 */
export function usePlaybackCoreState(): PlaybackState {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribeCore(() => onStoreChange()),
    () => engine.getCorePlaybackState(),
  );
}

/**
 * High-frequency playback position selector (seconds) for leaf progress/time components only.
 */
export function usePlaybackTimeSeconds(): number {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribe(() => onStoreChange()),
    () => engine.getPlaybackState().currentTimeSeconds,
  );
}

/**
 * Active synced-lyric group index selector: re-renders host ONLY when the active
 * lyric line actually advances (or returns -1 immediately when timed lyrics are inactive).
 */
export function useActiveLyricGroupIndex(
  lyricGroups: readonly TimedLyricGroup[],
  trackId: string,
): number {
  return useSyncExternalStore(
    (onStoreChange) => (trackId ? engine.subscribe(() => onStoreChange()) : () => {}),
    () => {
      if (!trackId || lyricGroups.length === 0) {
        return -1;
      }
      const state = engine.getPlaybackState();
      if (state.currentTrackId !== trackId) {
        return -1;
      }
      return findActiveLyricGroupIndex(lyricGroups, state.currentTimeSeconds);
    },
  );
}

/**
 * Subscribes ONLY to Queue / History / Playback Controls changes (NEVER fires on timeupdate progress ticks!).
 */
export function usePlaybackQueueState(): PlaybackQueueState {
  return useSyncExternalStore(
    (onStoreChange) => engine.queueController.subscribe(() => onStoreChange()),
    () => engine.queueController.getState(),
  );
}

export function useAudioDspState(): AudioDspRuntimeSnapshot {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribeDsp(() => onStoreChange()),
    () => engine.getDspRuntimeSnapshot(),
  );
}

export function useNativeAudioState(): NativeAudioRuntimeSnapshot {
  return useSyncExternalStore(
    (onStoreChange) => engine.subscribeNativeAudio(() => onStoreChange()),
    () => engine.getNativeAudioSnapshot(),
  );
}
