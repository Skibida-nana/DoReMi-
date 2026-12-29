import type {
  FocusModeDisplayPreferences,
  NveListeningPreferences,
  NveSpectrumStyle,
  OrbitalModeDisplayPreferences,
  StandardModeDisplayPreferences,
} from '../../../shared/types/stage5';
import type { AppRoute, NowPlayingDisplayMode, NowPlayingRightTab } from '../stores/ui-store';

export const SESSION_PRESENTATION_STORAGE_KEY = 'doremi_session_presentation_v1';

export const DEFAULT_STANDARD_MODE_PREFS: StandardModeDisplayPreferences = {
  lyricsVisible: true,
  artworkVisible: true,
  spectrumVisible: true,
  spectrumStyle: 'bars',
  waveformVisible: true,
  backgroundEffects: true,
  controlsVisible: true,
};

export const DEFAULT_FOCUS_MODE_PREFS: FocusModeDisplayPreferences = {
  vinylRotation: true,
  spectrumVisible: true,
  spectrumStyle: 'bars',
  tonearmVisible: true,
  radialLyricsVisible: true,
  artworkVisible: true,
  waveformVisible: true,
  backgroundEffects: true,
  controlsVisible: true,
};

export const DEFAULT_ORBITAL_MODE_PREFS: OrbitalModeDisplayPreferences = {
  discRotation: true,
  circularWaveformVisible: true,
  horizontalVisualizerVisible: true,
  spectrumStyle: 'fluid',
  lyricsVisible: true,
  tonearmVisible: true,
  waveformVisible: true,
  backgroundEffects: true,
  controlsVisible: true,
};

export const DEFAULT_NVE_PREFERENCES: NveListeningPreferences = {
  lastListeningMode: 'standard',
  orbitalEnabled: true,
  lyricsVisible: true,
  controlsVisible: true,
  spectrumVisible: true,
  spectrumIntensity: 0.75,
  spectrumStyle: 'bars',
  standard: { ...DEFAULT_STANDARD_MODE_PREFS },
  focus: { ...DEFAULT_FOCUS_MODE_PREFS },
  orbital: { ...DEFAULT_ORBITAL_MODE_PREFS },
};

function coerceBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function coerceStyle(val: unknown, fallback: NveSpectrumStyle): NveSpectrumStyle {
  return val === 'fluid' || val === 'hybrid' || val === 'bars' ? val : fallback;
}

export function normalizeNvePreferences(raw: unknown): NveListeningPreferences {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_NVE_PREFERENCES,
      standard: { ...DEFAULT_STANDARD_MODE_PREFS },
      focus: { ...DEFAULT_FOCUS_MODE_PREFS },
      orbital: { ...DEFAULT_ORBITAL_MODE_PREFS },
    };
  }
  const candidate = raw as Partial<NveListeningPreferences>;
  // Orbital Vinyl is now enabled in production; migrate any legacy orbitalEnabled: false safely
  const orbitalEnabled = true;
  const lastListeningMode = normalizeNowPlayingDisplayMode(candidate.lastListeningMode, {
    allowOrbital: true,
  });
  const rawIntensity =
    typeof candidate.spectrumIntensity === 'number' && Number.isFinite(candidate.spectrumIntensity)
      ? candidate.spectrumIntensity
      : DEFAULT_NVE_PREFERENCES.spectrumIntensity;
  const legacyLyrics = coerceBool(candidate.lyricsVisible, DEFAULT_NVE_PREFERENCES.lyricsVisible);
  const legacyControls = coerceBool(candidate.controlsVisible, true);
  const legacySpectrum = coerceBool(candidate.spectrumVisible, DEFAULT_NVE_PREFERENCES.spectrumVisible);
  const legacyStyle = coerceStyle(candidate.spectrumStyle, 'bars');

  const rawStd = (candidate.standard ?? {}) as Partial<StandardModeDisplayPreferences>;
  const standard: StandardModeDisplayPreferences = {
    lyricsVisible: coerceBool(rawStd.lyricsVisible, legacyLyrics),
    artworkVisible: coerceBool(rawStd.artworkVisible, DEFAULT_STANDARD_MODE_PREFS.artworkVisible),
    spectrumVisible: coerceBool(rawStd.spectrumVisible, legacySpectrum),
    spectrumStyle: coerceStyle(rawStd.spectrumStyle, legacyStyle),
    waveformVisible: coerceBool(rawStd.waveformVisible, DEFAULT_STANDARD_MODE_PREFS.waveformVisible),
    backgroundEffects: coerceBool(rawStd.backgroundEffects, DEFAULT_STANDARD_MODE_PREFS.backgroundEffects),
    controlsVisible: coerceBool(rawStd.controlsVisible, legacyControls),
  };

  const rawFocus = (candidate.focus ?? {}) as Partial<FocusModeDisplayPreferences>;
  const focus: FocusModeDisplayPreferences = {
    vinylRotation: coerceBool(rawFocus.vinylRotation, DEFAULT_FOCUS_MODE_PREFS.vinylRotation),
    spectrumVisible: coerceBool(rawFocus.spectrumVisible, legacySpectrum),
    spectrumStyle: coerceStyle(rawFocus.spectrumStyle, legacyStyle),
    tonearmVisible: coerceBool(rawFocus.tonearmVisible, DEFAULT_FOCUS_MODE_PREFS.tonearmVisible),
    radialLyricsVisible: coerceBool(rawFocus.radialLyricsVisible, DEFAULT_FOCUS_MODE_PREFS.radialLyricsVisible),
    artworkVisible: coerceBool(rawFocus.artworkVisible, DEFAULT_FOCUS_MODE_PREFS.artworkVisible),
    waveformVisible: coerceBool(rawFocus.waveformVisible, DEFAULT_FOCUS_MODE_PREFS.waveformVisible),
    backgroundEffects: coerceBool(rawFocus.backgroundEffects, DEFAULT_FOCUS_MODE_PREFS.backgroundEffects),
    controlsVisible: coerceBool(rawFocus.controlsVisible, legacyControls),
  };

  const rawOrb = (candidate.orbital ?? {}) as Partial<OrbitalModeDisplayPreferences>;
  const orbital: OrbitalModeDisplayPreferences = {
    discRotation: coerceBool(rawOrb.discRotation, DEFAULT_ORBITAL_MODE_PREFS.discRotation),
    circularWaveformVisible: coerceBool(rawOrb.circularWaveformVisible, legacySpectrum),
    horizontalVisualizerVisible: coerceBool(rawOrb.horizontalVisualizerVisible, legacySpectrum),
    spectrumStyle: coerceStyle(rawOrb.spectrumStyle, candidate.orbital ? DEFAULT_ORBITAL_MODE_PREFS.spectrumStyle : 'fluid'),
    lyricsVisible: coerceBool(rawOrb.lyricsVisible, legacyLyrics),
    tonearmVisible: coerceBool(rawOrb.tonearmVisible, DEFAULT_ORBITAL_MODE_PREFS.tonearmVisible),
    waveformVisible: coerceBool(rawOrb.waveformVisible, DEFAULT_ORBITAL_MODE_PREFS.waveformVisible),
    backgroundEffects: coerceBool(rawOrb.backgroundEffects, DEFAULT_ORBITAL_MODE_PREFS.backgroundEffects),
    controlsVisible: coerceBool(rawOrb.controlsVisible, legacyControls),
  };

  return {
    lastListeningMode,
    orbitalEnabled,
    lyricsVisible: legacyLyrics,
    controlsVisible: legacyControls,
    spectrumVisible: legacySpectrum,
    spectrumIntensity: Math.max(0.1, Math.min(1, rawIntensity)),
    spectrumStyle: legacyStyle,
    standard,
    focus,
    orbital,
  };
}

export function updateModeNvePreferences(
  current: NveListeningPreferences | undefined,
  mode: 'standard' | 'focus' | 'orbital',
  patch: Partial<StandardModeDisplayPreferences> | Partial<FocusModeDisplayPreferences> | Partial<OrbitalModeDisplayPreferences>,
): NveListeningPreferences {
  const base = normalizeNvePreferences(current);
  if (mode === 'focus') {
    return {
      ...base,
      lastListeningMode: mode,
      focus: { ...base.focus!, ...(patch as Partial<FocusModeDisplayPreferences>) },
    };
  }
  if (mode === 'orbital') {
    return {
      ...base,
      lastListeningMode: mode,
      orbital: { ...base.orbital!, ...(patch as Partial<OrbitalModeDisplayPreferences>) },
    };
  }
  return {
    ...base,
    lastListeningMode: mode,
    standard: { ...base.standard!, ...(patch as Partial<StandardModeDisplayPreferences>) },
  };
}

/**
 * Safely validates and migrates stored listening modes.
 * Invalid, legacy, or gated modes fall back to `'standard'` without losing unrelated state.
 */
export function normalizeNowPlayingDisplayMode(
  rawMode: unknown,
  options?: { allowOrbital?: boolean },
): NowPlayingDisplayMode {
  if (rawMode === 'focus') {
    return 'focus';
  }
  if (rawMode === 'orbital') {
    return options?.allowOrbital ? 'orbital' : 'standard';
  }
  return 'standard';
}

export interface SessionPresentationSnapshot {
  route: AppRoute;
  previousRoute: AppRoute;
  nowPlayingMode: NowPlayingDisplayMode;
  nowPlayingRightTab: NowPlayingRightTab;
  /** Preserved Focus Browse Mode state scoped strictly to the same active track */
  focusLyricsBrowse?: {
    trackId: string;
    viewedIndex: number;
  } | null;
}

export interface AuthoritativePresentationState {
  targetMode: NowPlayingDisplayMode;
  committedMode: NowPlayingDisplayMode;
  isTransitioning: boolean;
  modeGeneration: number;
}

export interface BrowseModeRecoveryState {
  trackId: string;
  isBrowseMode: boolean;
  viewedIndex: number;
}

export interface ForegroundResumeState {
  isHidden: boolean;
  hiddenCycleCount: number;
  resumeGeneration: number;
  shouldSnapNextPaint: boolean;
}

export interface VisibilityTransitionResult {
  nextState: ForegroundResumeState;
  didLeaveHidden: boolean;
  didEnterHidden: boolean;
}

/**
 * Creates initial authoritative mode state matching Store presentation truth.
 */
export function createAuthoritativePresentationState(
  initialMode: NowPlayingDisplayMode = 'standard',
): AuthoritativePresentationState {
  return {
    targetMode: initialMode,
    committedMode: initialMode,
    isTransitioning: false,
    modeGeneration: 0,
  };
}

/**
 * Explicit user mode transition: ONLY explicit user triggers or intentional navigation
 * can alter targetMode. Window blur / visibilitychange / minimize / restore MUST NEVER reset it.
 */
export function applyExplicitModeSelection(
  state: AuthoritativePresentationState,
  nextMode: NowPlayingDisplayMode,
  animateDurationMs: number,
): AuthoritativePresentationState {
  if (state.targetMode === nextMode && !state.isTransitioning && state.committedMode === nextMode) {
    return state;
  }
  const nextGen = state.modeGeneration + 1;
  if (animateDurationMs <= 0) {
    return {
      targetMode: nextMode,
      committedMode: nextMode,
      isTransitioning: false,
      modeGeneration: nextGen,
    };
  }
  return {
    targetMode: nextMode,
    committedMode: state.committedMode,
    isTransitioning: true,
    modeGeneration: nextGen,
  };
}

/**
 * Completes an ongoing mode transition ONLY if generation matches the latest user choice.
 * Stale callbacks from older interrupted transitions are strictly ignored.
 */
export function completeModeTransitionIfCurrent(
  state: AuthoritativePresentationState,
  callbackGeneration: number,
): AuthoritativePresentationState {
  if (callbackGeneration !== state.modeGeneration) {
    return state;
  }
  return {
    targetMode: state.targetMode,
    committedMode: state.targetMode,
    isTransitioning: false,
    modeGeneration: state.modeGeneration,
  };
}

/**
 * Called when window enters background or returns to foreground while a mode transition
 * may be in-flight: settles directly onto `targetMode` (the user's latest explicit choice),
 * never reverting back to `'standard'` on interruption.
 */
export function resolveModeAfterBackgroundInterruption(
  state: AuthoritativePresentationState,
): AuthoritativePresentationState {
  return {
    targetMode: state.targetMode,
    committedMode: state.targetMode,
    isTransitioning: false,
    modeGeneration: state.modeGeneration + 1,
  };
}

/**
 * Deduplicates window visibility & focus/restore lifecycle transitions (`Phase 4.3A–C`):
 * - `window.blur` or regaining focus while NEVER hidden triggers ZERO snap/reset work.
 * - Entering hidden increments `hiddenCycleCount`, cancels stale transitions cleanly.
 * - Leaving hidden (`hidden -> visible`) emits `didLeaveHidden: true` ONCE per cycle with
 *   a monotonic `resumeGeneration` so rapid Alt+Tab / focus / visibility bursts never race.
 */
export function stepForegroundResumeLifecycle(
  prev: ForegroundResumeState,
  event: 'hide' | 'show' | 'window-focus' | 'window-blur' | 'snap-complete',
  generationToken?: number,
): VisibilityTransitionResult {
  if (event === 'window-blur') {
    // Losing focus while remaining visible MUST NOT exit Focus Vinyl, hide UI, or snap visuals
    return { nextState: prev, didLeaveHidden: false, didEnterHidden: false };
  }

  if (event === 'hide') {
    if (prev.isHidden) {
      return { nextState: prev, didLeaveHidden: false, didEnterHidden: false };
    }
    return {
      nextState: {
        isHidden: true,
        hiddenCycleCount: prev.hiddenCycleCount + 1,
        resumeGeneration: prev.resumeGeneration + 1,
        shouldSnapNextPaint: false,
      },
      didLeaveHidden: false,
      didEnterHidden: true,
    };
  }

  if (event === 'show' || event === 'window-focus') {
    if (!prev.isHidden) {
      // Window was never hidden (e.g. simple focus switch between visible side-by-side windows)
      return { nextState: prev, didLeaveHidden: false, didEnterHidden: false };
    }
    return {
      nextState: {
        isHidden: false,
        hiddenCycleCount: prev.hiddenCycleCount,
        resumeGeneration: prev.resumeGeneration + 1,
        shouldSnapNextPaint: true,
      },
      didLeaveHidden: true,
      didEnterHidden: false,
    };
  }

  // 'snap-complete': clear single-frame resume snap ONLY if generation token still matches
  if (
    event === 'snap-complete' &&
    prev.shouldSnapNextPaint &&
    (generationToken === undefined || generationToken === prev.resumeGeneration)
  ) {
    return {
      nextState: { ...prev, shouldSnapNextPaint: false },
      didLeaveHidden: false,
      didEnterHidden: false,
    };
  }

  return { nextState: prev, didLeaveHidden: false, didEnterHidden: false };
}

/**
 * Pure Browse Mode preservation resolver (`Phase 4.3B §16 & §26`):
 * - Same track + valid lyrics -> preserves Browse Mode & viewedIndex unconditionally across
 *   background hide/show, blur/focus, and active playback lyric progression (even after 10s+).
 * - Track change OR empty lyrics -> resets cleanly to Follow Mode.
 */
export function resolveBrowseModeAcrossTrackOrResume(input: {
  currentState: BrowseModeRecoveryState;
  nextTrackId: string;
  totalLyricGroups: number;
  isFocusActive: boolean;
}): BrowseModeRecoveryState {
  const { currentState, nextTrackId, totalLyricGroups, isFocusActive } = input;
  if (!isFocusActive || totalLyricGroups <= 0) {
    return {
      trackId: nextTrackId,
      isBrowseMode: false,
      viewedIndex: 0,
    };
  }
  if (currentState.trackId !== nextTrackId) {
    return {
      trackId: nextTrackId,
      isBrowseMode: false,
      viewedIndex: 0,
    };
  }
  const clampedIdx = Math.max(0, Math.min(totalLyricGroups - 1, currentState.viewedIndex));
  return {
    trackId: nextTrackId,
    isBrowseMode: currentState.isBrowseMode,
    viewedIndex: clampedIdx,
  };
}

/**
 * Computes monotonic clamped visual delta / rotation rebasing when restoring a paused rotor,
 * avoiding any multi-revolution jump if an explicit frame delta is accumulated.
 * Does NOT affect audio playback timing.
 */
export function rebaseRotationAngleAfterPause(
  angleAtPauseDeg: number,
  maxAllowedStepDeg = 12,
  deltaDegSinceLastFrame = 0,
): number {
  const normBase = ((angleAtPauseDeg % 360) + 360) % 360;
  if (!Number.isFinite(deltaDegSinceLastFrame)) {
    return normBase;
  }
  const clampedDelta = Math.max(0, Math.min(maxAllowedStepDeg, deltaDegSinceLastFrame));
  return (normBase + clampedDelta) % 360;
}

/**
 * Safely reads in-session presentation snapshot from `window.sessionStorage`.
 * Strictly session-scoped: clears naturally when app window closes, while surviving
 * soft renderer reloads / HMR / context restores inside the running session.
 */
export function readSessionPresentation(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.sessionStorage
    : undefined,
): Partial<SessionPresentationSnapshot> | null {
  if (!storage) {
    return null;
  }
  try {
    const raw = storage.getItem(SESSION_PRESENTATION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<SessionPresentationSnapshot>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const result: Partial<SessionPresentationSnapshot> = {};
    if (typeof parsed.route === 'string') {
      result.route = parsed.route as AppRoute;
    }
    if (typeof parsed.previousRoute === 'string') {
      result.previousRoute = parsed.previousRoute as AppRoute;
    }
    if (parsed.nowPlayingMode !== undefined) {
      result.nowPlayingMode = normalizeNowPlayingDisplayMode(parsed.nowPlayingMode, {
        allowOrbital: true,
      });
    }
    if (
      parsed.nowPlayingRightTab === 'lyrics' ||
      parsed.nowPlayingRightTab === 'queue' ||
      parsed.nowPlayingRightTab === 'info'
    ) {
      result.nowPlayingRightTab = parsed.nowPlayingRightTab;
    }
    if (
      parsed.focusLyricsBrowse &&
      typeof parsed.focusLyricsBrowse.trackId === 'string' &&
      typeof parsed.focusLyricsBrowse.viewedIndex === 'number' &&
      Number.isFinite(parsed.focusLyricsBrowse.viewedIndex)
    ) {
      result.focusLyricsBrowse = {
        trackId: parsed.focusLyricsBrowse.trackId,
        viewedIndex: Math.max(0, Math.round(parsed.focusLyricsBrowse.viewedIndex)),
      };
    } else if (parsed.focusLyricsBrowse === null) {
      result.focusLyricsBrowse = null;
    }
    return result;
  } catch {
    return null;
  }
}

export function writeSessionPresentation(
  snapshot: SessionPresentationSnapshot,
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.sessionStorage
    : undefined,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(SESSION_PRESENTATION_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore restricted/sandboxed storage errors
  }
}
