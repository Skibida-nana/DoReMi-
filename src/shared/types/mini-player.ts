export type MiniPlayerDisplayMode = 'standard' | 'compact';

export interface MiniPlayerBounds {
  x: number;
  y: number;
}

export interface MiniPlayerPreferences {
  enabled: boolean;
  autoOnMinimize: boolean;
  alwaysOnTop: boolean;
  snapToEdges: boolean;
  preferredMode: MiniPlayerDisplayMode;
  bounds?: MiniPlayerBounds | null;
}

export const DEFAULT_MINI_PLAYER_PREFERENCES: MiniPlayerPreferences = {
  enabled: true,
  autoOnMinimize: false,
  alwaysOnTop: true,
  snapToEdges: true,
  preferredMode: 'standard',
  bounds: null,
};

export interface MiniPlayerSnapshot {
  trackId: string | null;
  title: string;
  artist: string;
  artworkUrl: string | null;
  positionSec: number;
  durationSec: number;
  isPlaying: boolean;
  activity: 'idle' | 'loading' | 'playing' | 'paused' | 'error';
  intendsToPlay: boolean;
  volume: number;
  isMuted: boolean;
  repeatMode: 'off' | 'once' | 'twice' | 'one' | 'all';
  isShuffled: boolean;
  sleepTimerRemainingSec: number | null;
  sleepTimerMode: 'off' | 'duration' | 'end-of-track';
  sourceType: 'local' | 'lan' | 'remote' | 'unknown';
  sourceAvailable: boolean;
  theme: 'dark' | 'light';
  accentHex: string;
  secondaryHex: string;
  glowRgb: string;
  dynamicColorsEnabled: boolean;
  mode: MiniPlayerDisplayMode;
  alwaysOnTop: boolean;
  visible: boolean;
  generation: number;
  waveformBars?: number[] | null;
  liveEnergy?: number;
  liveBands?: number[] | null;
  pureAudioRequested?: boolean;
}

export type MiniPlayerActionType =
  | 'play'
  | 'pause'
  | 'toggle-play'
  | 'next'
  | 'previous'
  | 'seek'
  | 'set-volume'
  | 'toggle-mute'
  | 'toggle-repeat'
  | 'toggle-shuffle';

export interface MiniPlayerActionPayload {
  type: MiniPlayerActionType;
  value?: number;
}

export interface MiniPlayerWindowState {
  visible: boolean;
  mode: MiniPlayerDisplayMode;
  alwaysOnTop: boolean;
}

export const MINI_PLAYER_DIMENSIONS: Record<
  MiniPlayerDisplayMode,
  { width: number; height: number }
> = {
  standard: { width: 364, height: 136 },
  compact: { width: 260, height: 60 },
};

export const INITIAL_MINI_PLAYER_SNAPSHOT: MiniPlayerSnapshot = {
  trackId: null,
  title: 'Chưa phát bài hát',
  artist: 'Chọn nhạc từ Thư viện',
  artworkUrl: null,
  positionSec: 0,
  durationSec: 0,
  isPlaying: false,
  activity: 'idle',
  intendsToPlay: false,
  volume: 0.85,
  isMuted: false,
  repeatMode: 'off',
  isShuffled: false,
  sleepTimerRemainingSec: null,
  sleepTimerMode: 'off',
  sourceType: 'local',
  sourceAvailable: true,
  theme: 'dark',
  accentHex: '#8B5CF6',
  secondaryHex: '#6D28D9',
  glowRgb: '139, 92, 246',
  dynamicColorsEnabled: true,
  mode: 'standard',
  alwaysOnTop: true,
  visible: false,
  generation: 0,
  waveformBars: null,
  liveEnergy: 0,
  liveBands: null,
  pureAudioRequested: false,
};

/**
 * Pure waveform-geometry preservation helper:
 * - Clears geometry when no track is active or trackId changes without incoming bars.
 * - Preserves valid cached geometry for the same trackId across partial 180ms liveEnergy
 *   updates (`waveformBars === undefined`) or transient `null` snapshots.
 */
export function resolvePreservedMiniPlayerWaveform(
  prevTrackId: string | null,
  prevBars: number[] | null | undefined,
  nextTrackId: string | null,
  nextBars: number[] | null | undefined,
): number[] | null {
  if (!nextTrackId) {
    return null;
  }
  if (Array.isArray(nextBars) && nextBars.length > 0) {
    return nextBars;
  }
  if (nextTrackId === prevTrackId && Array.isArray(prevBars) && prevBars.length > 0) {
    return prevBars;
  }
  return nextBars ?? null;
}

export function validateMiniPlayerAction(payload: unknown): MiniPlayerActionPayload | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const candidate = payload as { type?: unknown; value?: unknown };
  switch (candidate.type) {
    case 'play':
    case 'pause':
    case 'toggle-play':
    case 'next':
    case 'previous':
    case 'toggle-mute':
    case 'toggle-repeat':
    case 'toggle-shuffle':
      return { type: candidate.type };
    case 'seek': {
      if (typeof candidate.value !== 'number' || !Number.isFinite(candidate.value) || candidate.value < 0) {
        return null;
      }
      return { type: 'seek', value: candidate.value };
    }
    case 'set-volume': {
      if (typeof candidate.value !== 'number' || !Number.isFinite(candidate.value)) {
        return null;
      }
      return { type: 'set-volume', value: Math.max(0, Math.min(1, candidate.value)) };
    }
    default:
      return null;
  }
}
