import {
  DEFAULT_MINI_PLAYER_PREFERENCES,
  type MiniPlayerActionPayload,
  type MiniPlayerSnapshot,
} from '../../../shared/types/mini-player';
import { getAudioEngine } from './audio-engine';
import { isGdriveTrackId } from '../../../shared/contracts/cloud-drive';
import { isRemoteTrackId } from '../../../shared/contracts/connect-api';
import { cloudStore } from '../stores/cloud-store';
import { libraryStore } from '../stores/library-store';
import { playerActions } from '../stores/player-store';
import { getSleepTimerSnapshot, subscribeSleepTimer } from '../stores/sleep-timer-store';
import { uiStore } from '../stores/ui-store';
import {
  buildWaveformCacheKey,
  decodeTrackWaveformViaWebAudio,
  downsampleWaveformBins,
  sharedWaveformCache,
} from '../utils/waveform-seek';

function buildMiniPlayerSnapshot(generation: number): MiniPlayerSnapshot {
  const engine = getAudioEngine();
  const player = engine.getPlaybackState();
  const queueState = engine.queueController.getState();
  const ui = uiStore.getSnapshot();
  const sleep = getSleepTimerSnapshot();
  const lib = libraryStore.getSnapshot();
  const cloudTracks = cloudStore.getTrackRecords();
  const track =
    player.currentTrack ??
    (player.currentTrackId
      ? lib.tracks.find((t) => t.id === player.currentTrackId) ??
        cloudTracks.find((t) => t.id === player.currentTrackId) ??
        null
      : null);
  const miniPrefs = ui.preferences.miniPlayer ?? DEFAULT_MINI_PLAYER_PREFERENCES;
  const userAccent = uiStore.getUserAccentPalette();
  const activePalette = {
    dominant: userAccent.activeHex,
    secondary: userAccent.secondaryHex,
    glowRgb: userAccent.glowRgb,
  };
  const cachedBars = track?.id
    ? sharedWaveformCache.get(
        buildWaveformCacheKey(track.id, track.modified_at_ms, track.file_size_bytes),
      )
    : undefined;
  const waveformBars = cachedBars
    ? downsampleWaveformBins(
        cachedBars.map((v) => ({ min: -v, max: v, rms: v * 0.7 })),
        72,
      )
    : null;
  const isDarkTheme =
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : ui.preferences.themeMode !== 'light';

  const currentOrigin = queueState.context?.libraryScope?.source ?? 'local';
  const isRemote = currentOrigin !== 'local';
  const sourceType = track || player.currentTrackId ? (isRemote ? 'remote' : 'local') : 'unknown';

  const activity: MiniPlayerSnapshot['activity'] =
    player.activity === 'buffering'
      ? 'loading'
      : player.activity === 'playing' || player.activity === 'paused' || player.activity === 'error'
        ? player.activity
        : 'idle';

  return {
    trackId: track?.id ?? player.currentTrackId ?? null,
    title: track?.title ?? 'Chưa phát bài hát',
    artist: track?.artist ?? 'Chọn nhạc từ Thư viện',
    artworkUrl: track?.artwork_url ?? null,
    positionSec: player.currentTimeSeconds,
    durationSec: player.durationSeconds,
    isPlaying: player.status === 'playing',
    activity,
    intendsToPlay: player.intendsToPlay,
    volume: player.volume,
    isMuted: player.muted,
    repeatMode: player.repeatMode,
    isShuffled: player.shuffleEnabled,
    sleepTimerRemainingSec: sleep.remainingSeconds,
    sleepTimerMode: !sleep.active
      ? 'off'
      : sleep.preset === 'end-of-track'
        ? 'end-of-track'
        : 'duration',
    sourceType,
    sourceAvailable: track ? track.status === 'available' : true,
    theme: isDarkTheme ? 'dark' : 'light',
    accentHex: activePalette.dominant,
    secondaryHex: activePalette.secondary,
    glowRgb: activePalette.glowRgb,
    dynamicColorsEnabled: Boolean(ui.preferences.dynamicAlbumColors),
    mode: miniPrefs.preferredMode,
    alwaysOnTop: miniPrefs.alwaysOnTop,
    visible: false,
    generation,
    waveformBars,
    liveEnergy: 0,
    liveBands: null,
    pureAudioRequested: Boolean(engine.getNativeAudioSnapshot?.().pureAudioRequested),
  };
}

function handleMiniPlayerAction(action: MiniPlayerActionPayload): void {
  switch (action.type) {
    case 'play':
      void playerActions.togglePlayPause();
      break;
    case 'pause':
      playerActions.pause();
      break;
    case 'toggle-play':
      void playerActions.togglePlayPause();
      break;
    case 'next':
      void playerActions.next();
      break;
    case 'previous':
      void playerActions.previous();
      break;
    case 'seek':
      if (typeof action.value === 'number' && Number.isFinite(action.value)) {
        playerActions.seek(action.value);
      }
      break;
    case 'set-volume':
      if (typeof action.value === 'number' && Number.isFinite(action.value)) {
        playerActions.setVolume(action.value);
      }
      break;
    case 'toggle-mute':
      playerActions.toggleMute();
      break;
    case 'toggle-repeat':
      playerActions.cycleRepeatMode();
      break;
    case 'toggle-shuffle':
      playerActions.toggleShuffle();
      break;
  }
}

/**
 * Mounts the single-source synchronization bridge between the authoritative
 * main renderer (AudioEngine + playerActions + uiStore + sleepTimerStore)
 * and the main-process NỐT Mini window manager.
 */
export function mountMiniPlayerBridge(): () => void {
  const api = typeof window !== 'undefined' ? window.losslessApi : undefined;
  if (!api?.miniPlayerPublishState || !api?.onMiniPlayerAction) {
    return () => {};
  }

  const engine = getAudioEngine();
  let generation = 1;
  let lastPublishAt = 0;
  let lastTrackId: string | null = null;
  let lastIsPlaying = false;
  let lastAccentHex = '';
  let lastTheme = '';
  let lastSentWaveformKey = '';
  let scheduledTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingAnalysisKey = '';
  const failedWaveformKeys = new Set<string>();

  const ensureWaveformAnalyzed = () => {
    const snap = engine.getPlaybackState();
    const lib = libraryStore.getSnapshot();
    const track =
      snap.currentTrack ??
      (snap.currentTrackId ? lib.tracks.find((t) => t.id === snap.currentTrackId) ?? null : null);
    if (!track?.id || isRemoteTrackId(track.id) || isGdriveTrackId(track.id)) {
      return;
    }
    const cacheKey = buildWaveformCacheKey(track.id, track.modified_at_ms, track.file_size_bytes);
    if (
      sharedWaveformCache.get(cacheKey) ||
      pendingAnalysisKey === cacheKey ||
      failedWaveformKeys.has(cacheKey)
    ) {
      return;
    }
    pendingAnalysisKey = cacheKey;
    const requestedTrackId = track.id;
    const requestedFileSize = track.file_size_bytes;

    const finishWithBars = (bars: number[] | null) => {
      if (pendingAnalysisKey === cacheKey) pendingAnalysisKey = '';
      if (bars && bars.length > 0) {
        sharedWaveformCache.set(cacheKey, bars);
        if (engine.getPlaybackState().currentTrackId === requestedTrackId) {
          publishNow();
        }
      } else {
        if (failedWaveformKeys.size >= 64) {
          failedWaveformKeys.clear();
        }
        failedWaveformKeys.add(cacheKey);
      }
    };

    if (api.analyzeTrackSpectrum) {
      void api
        .analyzeTrackSpectrum(requestedTrackId, { fftSize: 2048, channelMode: 'combined' })
        .then(async (report) => {
          if (report?.waveformBins?.length) {
            finishWithBars(downsampleWaveformBins(report.waveformBins, 256));
            return;
          }
          finishWithBars(await decodeTrackWaveformViaWebAudio(requestedTrackId, requestedFileSize));
        })
        .catch(async () => {
          finishWithBars(await decodeTrackWaveformViaWebAudio(requestedTrackId, requestedFileSize));
        });
    } else {
      void decodeTrackWaveformViaWebAudio(requestedTrackId, requestedFileSize).then(finishWithBars);
    }
  };

  const publishNow = (includeWaveform = true) => {
    lastPublishAt = Date.now();
    const snap = buildMiniPlayerSnapshot(generation++);
    const trackChanged = snap.trackId !== lastTrackId;
    if (trackChanged) {
      lastSentWaveformKey = '';
    }
    const currentWaveformKey = snap.trackId && snap.waveformBars ? `${snap.trackId}:${snap.waveformBars.length}` : '';
    const hasWaveform = Boolean(currentWaveformKey);
    const shouldSendWaveform =
      trackChanged ||
      (hasWaveform && (includeWaveform || currentWaveformKey !== lastSentWaveformKey));
    if (shouldSendWaveform) {
      if (hasWaveform) {
        lastSentWaveformKey = currentWaveformKey;
      }
    } else {
      delete snap.waveformBars;
    }
    lastTrackId = snap.trackId;
    lastIsPlaying = snap.isPlaying;
    lastAccentHex = snap.accentHex;
    lastTheme = snap.theme;
    void api.miniPlayerPublishState?.(snap);
    ensureWaveformAnalyzed();
  };

  const schedulePublish = () => {
    const snap = engine.getPlaybackState();
    const userAccent = uiStore.getUserAccentPalette();
    const theme = uiStore.getEffectiveThemeMode();
    const trackChanged = (snap.currentTrackId ?? null) !== lastTrackId;
    const playChanged = (snap.status === 'playing') !== lastIsPlaying;
    const themeChanged = userAccent.activeHex !== lastAccentHex || theme !== lastTheme;
    const now = Date.now();
    if (trackChanged || playChanged || themeChanged || now - lastPublishAt >= 450) {
      if (scheduledTimer) {
        clearTimeout(scheduledTimer);
        scheduledTimer = null;
      }
      publishNow();
      return;
    }
    if (!scheduledTimer) {
      scheduledTimer = setTimeout(() => {
        scheduledTimer = null;
        publishNow();
      }, 450 - (now - lastPublishAt));
    }
  };

  publishNow();

  const unsubEngine = engine.subscribe(schedulePublish);
  const unsubUi = uiStore.subscribe(schedulePublish);
  const unsubSleep = subscribeSleepTimer(schedulePublish);
  const unsubAction = api.onMiniPlayerAction((action) => {
    handleMiniPlayerAction(action);
  });
  return () => {
    if (scheduledTimer) clearTimeout(scheduledTimer);
    unsubEngine();
    unsubUi();
    unsubSleep();
    unsubAction();
  };
}
