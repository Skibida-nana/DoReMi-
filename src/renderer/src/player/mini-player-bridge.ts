import {
  DEFAULT_MINI_PLAYER_PREFERENCES,
  type MiniPlayerActionPayload,
  type MiniPlayerSnapshot,
} from '../../../shared/types/mini-player';
import { getAudioEngine } from './audio-engine';
import { libraryStore } from '../stores/library-store';
import { playerActions } from '../stores/player-store';
import { getSleepTimerSnapshot, subscribeSleepTimer } from '../stores/sleep-timer-store';
import { uiStore } from '../stores/ui-store';

function buildMiniPlayerSnapshot(generation: number): MiniPlayerSnapshot {
  const engine = getAudioEngine();
  const player = engine.getPlaybackState();
  const queueState = engine.queueController.getState();
  const ui = uiStore.getSnapshot();
  const sleep = getSleepTimerSnapshot();
  const lib = libraryStore.getSnapshot();
  const track =
    player.currentTrack ??
    (player.currentTrackId ? lib.tracks.find((t) => t.id === player.currentTrackId) ?? null : null);
  const miniPrefs = ui.preferences.miniPlayer ?? DEFAULT_MINI_PLAYER_PREFERENCES;
  const userAccent = uiStore.getUserAccentPalette();
  const activePalette =
    ui.preferences.dynamicAlbumColors && track?.id
      ? uiStore.getPaletteForTrack(track.id)
      : {
          dominant: userAccent.activeHex,
          secondary: userAccent.secondaryHex,
          glowRgb: userAccent.glowRgb,
        };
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
  let scheduledTimer: ReturnType<typeof setTimeout> | null = null;

  const publishNow = () => {
    lastPublishAt = Date.now();
    const snap = buildMiniPlayerSnapshot(generation++);
    lastTrackId = snap.trackId;
    lastIsPlaying = snap.isPlaying;
    void api.miniPlayerPublishState?.(snap);
  };

  const schedulePublish = () => {
    const snap = engine.getPlaybackState();
    const trackChanged = (snap.currentTrackId ?? null) !== lastTrackId;
    const playChanged = (snap.status === 'playing') !== lastIsPlaying;
    const now = Date.now();
    if (trackChanged || playChanged || now - lastPublishAt >= 450) {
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
