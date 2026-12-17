import { useEffect, useState, useSyncExternalStore } from 'react';
import type {
  AdpoPressureLevel,
  EffectiveMotionMode,
  MotionMode,
} from '../../../shared/contracts/motion-tokens';
import type { PersonalizationPreferences, UiQualityPreset } from '../../../shared/types/stage5';
import {
  stepForegroundResumeLifecycle,
  type ForegroundResumeState,
} from './presentation-lifecycle';

export type EffectiveMotionLevel = 'full' | 'reduced' | 'none';
export type SidebarAutoHideMode = 'none' | 'standard-idle' | 'focus-immediate';

export const NVE_MOTION_TARGETS_MS = {
  instantFeedback: 80,
  microInteraction: 120,
  glassPopover: 220,
  floatingPanel: 280,
  typographyReveal: 350,
  miniPlayerExpansion: 420,
  listeningModeTransition: 550,
  atmosphereTransition: 850,
  physicalDiscSwap: 1100,
  radialLyricsTransition: 320,
} as const;

export const NVE_MOTION_EASINGS = {
  linear: 'linear',
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  entrance: 'cubic-bezier(0.16, 1, 0.3, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  physical: 'cubic-bezier(0.25, 0.9, 0.3, 1)',
} as const;

export interface NveMotionTokenSet {
  instantFeedbackMs: number;
  microInteractionMs: number;
  glassPopoverMs: number;
  floatingPanelMs: number;
  typographyRevealMs: number;
  miniPlayerExpansionMs: number;
  listeningModeTransitionMs: number;
  atmosphereTransitionMs: number;
  physicalDiscSwapMs: number;
  radialLyricsTransitionMs: number;
  easings: typeof NVE_MOTION_EASINGS;
}

export function resolveNveMotionTokens(effectiveMotion: EffectiveMotionLevel): NveMotionTokenSet {
  if (effectiveMotion === 'none') {
    return {
      instantFeedbackMs: 0,
      microInteractionMs: 0,
      glassPopoverMs: 0,
      floatingPanelMs: 0,
      typographyRevealMs: 0,
      miniPlayerExpansionMs: 0,
      listeningModeTransitionMs: 0,
      atmosphereTransitionMs: 0,
      physicalDiscSwapMs: 0,
      radialLyricsTransitionMs: 0,
      easings: NVE_MOTION_EASINGS,
    };
  }
  const scale = effectiveMotion === 'reduced' ? 0.45 : 1;
  return {
    instantFeedbackMs: Math.round(NVE_MOTION_TARGETS_MS.instantFeedback * scale),
    microInteractionMs: Math.round(NVE_MOTION_TARGETS_MS.microInteraction * scale),
    glassPopoverMs: Math.round(NVE_MOTION_TARGETS_MS.glassPopover * scale),
    floatingPanelMs: Math.round(NVE_MOTION_TARGETS_MS.floatingPanel * scale),
    typographyRevealMs: Math.round(NVE_MOTION_TARGETS_MS.typographyReveal * scale),
    miniPlayerExpansionMs: Math.round(NVE_MOTION_TARGETS_MS.miniPlayerExpansion * scale),
    listeningModeTransitionMs: Math.round(NVE_MOTION_TARGETS_MS.listeningModeTransition * scale),
    atmosphereTransitionMs: Math.round(NVE_MOTION_TARGETS_MS.atmosphereTransition * scale),
    physicalDiscSwapMs: Math.round(NVE_MOTION_TARGETS_MS.physicalDiscSwap * scale),
    radialLyricsTransitionMs: Math.round(NVE_MOTION_TARGETS_MS.radialLyricsTransition * scale),
    easings: NVE_MOTION_EASINGS,
  };
}

export const STANDARD_ENTRY_IDLE_HIDE_MS = 3000;
export const OVERLAY_LEAVE_HIDE_DELAY_MS = 950;
export const AUTO_MOTION_UPGRADE_COOLDOWN_MS = 5000;

export type MotionAdaptationReason =
  | 'user-reduced'
  | 'os-reduced'
  | 'adpo-critical'
  | 'power-saver'
  | 'battery-or-elevated'
  | 'explicit'
  | 'auto-full';

const MOTION_RANK: Record<EffectiveMotionMode, number> = {
  reduced: 0,
  lite: 1,
  balanced: 2,
  full: 3,
};

export interface AutoMotionHysteresisState {
  stableMode: EffectiveMotionMode;
  lastDowngradeAtMs: number;
}

/**
 * ECU-07.2: Hysteresis & cooldown for Auto Motion mode.
 * - Downgrades immediately (audio protection first).
 * - Upgrades only after `cooldownMs` (default 5000ms) has elapsed since the last downgrade.
 */
export function stepAutoMotionHysteresis(
  prev: AutoMotionHysteresisState,
  candidateMode: EffectiveMotionMode,
  nowMs: number,
  cooldownMs = AUTO_MOTION_UPGRADE_COOLDOWN_MS,
): AutoMotionHysteresisState {
  if (candidateMode === prev.stableMode) {
    return prev;
  }
  const prevRank = MOTION_RANK[prev.stableMode];
  const nextRank = MOTION_RANK[candidateMode];
  if (nextRank < prevRank) {
    return { stableMode: candidateMode, lastDowngradeAtMs: nowMs };
  }
  if (nowMs - prev.lastDowngradeAtMs >= cooldownMs) {
    return { stableMode: candidateMode, lastDowngradeAtMs: prev.lastDowngradeAtMs };
  }
  return prev;
}

/**
 * Resolves mode-specific Sidebar presentation policy (`Phase 4.2J`):
 * - `'focus-immediate'`: Focus Vinyl MUST hide Sidebar immediately upon entry (0ms delay),
 *   revealing strictly on left-edge hover or `Alt+M` as an overlay drawer.
 * - `'standard-idle'`: Standard Now Playing shows Sidebar briefly for ~3s orientation,
 *   then hides smoothly as an overlay with ZERO layout shift on Queue/Vinyl/Lyrics.
 * - `'none'`: All other app pages (Home, Library, Playlists, Settings, Profile) keep fixed normal Sidebar.
 */
export function resolveSidebarAutoHideMode(
  route: string,
  nowPlayingMode: string,
): SidebarAutoHideMode {
  if (route !== 'now-playing') {
    return 'none';
  }
  return nowPlayingMode === 'focus' || nowPlayingMode === 'orbital'
    ? 'focus-immediate'
    : 'standard-idle';
}

export interface SidebarTransitionResolution {
  revealed: boolean;
  scheduleHideMs: number | null;
}

/**
 * Resolves unified Sidebar visibility on route/mode transitions (`Phase 6.1.1 IMP-05`):
 * - Leaving Now Playing / Focus Player restores docked Sidebar (`revealed: true`).
 * - Entering Now Playing (Standard, Lyrics, or Focus Vinyl) hides Sidebar IMMEDIATELY (`0ms` delay,
 *   zero 3s flash), revealing strictly on left-edge hover or `Alt+M` as a zero-shift overlay drawer.
 * - Switching between Focus Vinyl (`focus-immediate`) and Standard Now Playing / Lyrics
 *   (`standard-idle`) keeps Sidebar uniformly hidden.
 */
export function resolveSidebarRevealedOnTransition(
  prevMode: SidebarAutoHideMode,
  nextMode: SidebarAutoHideMode,
  prevRevealed = false,
): SidebarTransitionResolution {
  if (nextMode === 'none') {
    return { revealed: true, scheduleHideMs: null };
  }
  if (prevMode !== nextMode) {
    return { revealed: false, scheduleHideMs: null };
  }
  return {
    revealed: prevRevealed,
    scheduleHideMs: null,
  };
}

export function resolveNextNowPlayingModePatch(
  route: string,
  currentMode: 'standard' | 'focus' | 'orbital',
  nextMode: 'standard' | 'focus' | 'orbital',
): { nowPlayingMode: 'standard' | 'focus' | 'orbital'; nowPlayingSidebarRevealed: boolean } | null {
  if (nextMode === currentMode) {
    return null;
  }
  const stayingInNowPlaying = route === 'now-playing';
  return {
    nowPlayingMode: nextMode,
    nowPlayingSidebarRevealed: stayingInNowPlaying ? false : nextMode === 'standard',
  };
}

export interface UiAnimationPolicy {
  qualityPreset: UiQualityPreset;
  motionMode: MotionMode;
  effectiveMotionMode: EffectiveMotionMode;
  adaptationReason: MotionAdaptationReason;
  adpoPressure: AdpoPressureLevel;
  effectiveMotion: EffectiveMotionLevel;
  reducedMotionEffective: boolean;
  /** Shared element transition between Now Playing and Focus Vinyl (ms) */
  modeTransitionMs: number;
  /** Ambient/dual-tone background crossfade on track or artwork changes (ms) */
  backgroundCrossfadeMs: number;
  /** Focus Vinyl auto-hide sidebar reveal/hide duration (ms) */
  sidebarTransitionMs: number;
  /** Synchronized lyrics emphasis / scroll transition (ms) */
  lyricsTransitionMs: number;
  /** Whether continuous vinyl disc spin is permitted */
  vinylSpinAllowed: boolean;
  /** Whether subtle artwork blur background processing is permitted */
  artworkBlurEnabled: boolean;
  /** Whether multi-layer color diffusion backdrop effects are active */
  diffuseBackdropEnabled: boolean;
  /** User preference for dynamic palette extraction */
  dynamicAlbumColors: boolean;
  /** Resolved NVE motion durations & easings */
  motionTokens: NveMotionTokenSet;
}

/**
 * Single Unified Animation & Rendering Policy (Phase 4J).
 * Reads exclusively from existing PersonalizationPreferences (`uiQualityPreset`,
 * `reducedMotion`, `vinylAnimation`, `backgroundEffects`, `dynamicAlbumColors`)
 * and OS `prefers-reduced-motion` without introducing duplicate per-screen settings.
 */
export function resolveUiAnimationPolicy(
  preferences: Pick<
    PersonalizationPreferences,
    | 'uiQualityPreset'
    | 'motionMode'
    | 'reducedMotion'
    | 'vinylAnimation'
    | 'backgroundEffects'
    | 'dynamicAlbumColors'
  >,
  options?: {
    osReducedMotion?: boolean;
    isWindowHidden?: boolean;
    allowNonessentialVisuals?: boolean;
    adpoPressure?: AdpoPressureLevel;
    onBattery?: boolean | null;
  },
): UiAnimationPolicy {
  const qualityPreset: UiQualityPreset = preferences.uiQualityPreset ?? 'balanced';
  const motionMode: MotionMode = preferences.motionMode ?? 'auto';
  const adpoPressure: AdpoPressureLevel = options?.adpoPressure ?? 'normal';
  const onBattery = options?.onBattery ?? null;
  const reducedMotionEffective = Boolean(
    preferences.reducedMotion || options?.osReducedMotion || motionMode === 'reduced',
  );
  const isWindowHidden = Boolean(options?.isWindowHidden);
  const allowNonessentialVisuals = options?.allowNonessentialVisuals !== false;

  let effectiveMotionMode: EffectiveMotionMode;
  let adaptationReason: MotionAdaptationReason;
  if (reducedMotionEffective) {
    effectiveMotionMode = 'reduced';
    adaptationReason = options?.osReducedMotion && !preferences.reducedMotion && motionMode !== 'reduced'
      ? 'os-reduced'
      : 'user-reduced';
  } else if (adpoPressure === 'critical' || !allowNonessentialVisuals) {
    // Critical audio resource protection overrides even explicit Full mode
    effectiveMotionMode = 'lite';
    adaptationReason = 'adpo-critical';
  } else if (motionMode === 'lite' || (motionMode === 'auto' && qualityPreset === 'power-saver')) {
    effectiveMotionMode = 'lite';
    adaptationReason = motionMode === 'lite' ? 'explicit' : 'power-saver';
  } else if (motionMode === 'balanced') {
    effectiveMotionMode = 'balanced';
    adaptationReason = 'explicit';
  } else if (motionMode === 'full') {
    effectiveMotionMode = 'full';
    adaptationReason = 'explicit';
  } else {
    // Auto mode: adapt to battery / elevated pressure / qualityPreset
    const constrained = onBattery === true || adpoPressure === 'elevated' || qualityPreset === 'balanced';
    effectiveMotionMode = constrained ? 'balanced' : 'full';
    adaptationReason = constrained ? 'battery-or-elevated' : 'auto-full';
  }

  const effectiveMotion: EffectiveMotionLevel =
    effectiveMotionMode === 'reduced'
      ? 'none'
      : effectiveMotionMode === 'lite' || effectiveMotionMode === 'balanced'
        ? effectiveMotionMode === 'lite'
          ? 'reduced'
          : 'full'
        : 'full';

  const modeTransitionMs =
    effectiveMotionMode === 'reduced'
      ? 0
      : effectiveMotionMode === 'lite'
        ? 160
        : effectiveMotionMode === 'balanced'
          ? 240
          : 900;
  const backgroundCrossfadeMs =
    effectiveMotionMode === 'reduced'
      ? 0
      : effectiveMotionMode === 'lite'
        ? 0
        : effectiveMotionMode === 'balanced'
          ? 280
          : 820;
  const sidebarTransitionMs =
    effectiveMotionMode === 'reduced'
      ? 0
      : effectiveMotionMode === 'lite'
        ? 120
        : effectiveMotionMode === 'balanced'
          ? 160
          : 220;
  const lyricsTransitionMs =
    effectiveMotionMode === 'reduced'
      ? 0
      : effectiveMotionMode === 'lite'
        ? 140
        : effectiveMotionMode === 'balanced'
          ? 220
          : 400;

  return {
    qualityPreset,
    motionMode,
    effectiveMotionMode,
    adaptationReason,
    adpoPressure,
    effectiveMotion,
    reducedMotionEffective,
    modeTransitionMs,
    backgroundCrossfadeMs,
    sidebarTransitionMs,
    lyricsTransitionMs,
    vinylSpinAllowed:
      Boolean(preferences.vinylAnimation) && !reducedMotionEffective && !isWindowHidden,
    artworkBlurEnabled:
      effectiveMotionMode !== 'lite' &&
      effectiveMotionMode !== 'reduced' &&
      qualityPreset !== 'power-saver' &&
      allowNonessentialVisuals,
    diffuseBackdropEnabled:
      Boolean(preferences.backgroundEffects) &&
      effectiveMotionMode !== 'lite' &&
      effectiveMotionMode !== 'reduced' &&
      qualityPreset !== 'power-saver' &&
      allowNonessentialVisuals,
    dynamicAlbumColors: Boolean(preferences.dynamicAlbumColors),
    motionTokens: resolveNveMotionTokens(effectiveMotion),
  };
}

// ============================================================================
// Singleton Window Visibility & Foreground Resume Coordinator (Phase 4.3A/C/I)
// ============================================================================

let sharedResumeState: ForegroundResumeState = {
  isHidden: typeof document !== 'undefined' ? Boolean(document.hidden) : false,
  hiddenCycleCount: 0,
  resumeGeneration: 0,
  shouldSnapNextPaint: false,
};

const resumeListeners = new Set<() => void>();
let adpoVisualsAllowed = true;
let adpoPressureLevel: AdpoPressureLevel = 'normal';
let adpoOnBattery: boolean | null = null;
let visibilityAttached = false;
let snapRafId1 = 0;
let snapRafId2 = 0;

function cancelSnapFrames(): void {
  if (typeof cancelAnimationFrame === 'function') {
    if (snapRafId1) cancelAnimationFrame(snapRafId1);
    if (snapRafId2) cancelAnimationFrame(snapRafId2);
  }
  snapRafId1 = 0;
  snapRafId2 = 0;
}

function syncRootLifecycleDatasets(state: ForegroundResumeState): void {
  if (typeof document === 'undefined' || !document.documentElement) {
    return;
  }
  document.documentElement.dataset.appHidden = state.isHidden ? 'true' : 'false';
  document.documentElement.dataset.resumeSync = state.shouldSnapNextPaint ? 'true' : 'false';
}

function dispatchLifecycleEvent(
  event: 'hide' | 'show' | 'window-focus' | 'window-blur' | 'snap-complete',
  genToken?: number,
): void {
  const { nextState, didLeaveHidden, didEnterHidden } = stepForegroundResumeLifecycle(
    sharedResumeState,
    event,
    genToken,
  );
  if (nextState === sharedResumeState) {
    return;
  }
  sharedResumeState = nextState;
  syncRootLifecycleDatasets(nextState);

  if (didEnterHidden) {
    cancelSnapFrames();
  }

  for (const listener of resumeListeners) {
    listener();
  }

  if (didLeaveHidden) {
    cancelSnapFrames();
    const token = nextState.resumeGeneration;
    if (typeof requestAnimationFrame === 'function') {
      snapRafId1 = requestAnimationFrame(() => {
        snapRafId2 = requestAnimationFrame(() => {
          dispatchLifecycleEvent('snap-complete', token);
        });
      });
    } else {
      dispatchLifecycleEvent('snap-complete', token);
    }
  }
}

function ensureSingletonVisibilityListeners(): void {
  if (visibilityAttached || typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }
  visibilityAttached = true;
  sharedResumeState = {
    isHidden: Boolean(document.hidden),
    hiddenCycleCount: 0,
    resumeGeneration: 0,
    shouldSnapNextPaint: false,
  };
  syncRootLifecycleDatasets(sharedResumeState);

  const onVisibilityChange = () => {
    dispatchLifecycleEvent(document.hidden ? 'hide' : 'show');
  };
  const onFocus = () => {
    if (!document.hidden && sharedResumeState.isHidden) {
      dispatchLifecycleEvent('show');
    }
  };
  const onPageShow = () => {
    if (!document.hidden && sharedResumeState.isHidden) {
      dispatchLifecycleEvent('show');
    }
  };
  const onUserActive = () => {
    if (!document.hidden && sharedResumeState.isHidden) {
      dispatchLifecycleEvent('show');
    }
  };
  const onBlur = () => {
    dispatchLifecycleEvent('window-blur');
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', onFocus);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('pointerdown', onUserActive, { passive: true });
  window.addEventListener('keydown', onUserActive, { passive: true });
  window.addEventListener('blur', onBlur);
  window.losslessApi?.onAppVisibilityChanged?.((vis) => {
    const nextPressure: AdpoPressureLevel =
      vis.pressure === 'critical' || vis.pressure === 'elevated' ? vis.pressure : 'normal';
    const nextBattery = typeof vis.onBattery === 'boolean' ? vis.onBattery : null;
    const nextVisuals = vis.allowNonessentialVisuals !== false && nextPressure !== 'critical';
    const changed =
      nextVisuals !== adpoVisualsAllowed ||
      nextPressure !== adpoPressureLevel ||
      nextBattery !== adpoOnBattery;
    adpoVisualsAllowed = nextVisuals;
    adpoPressureLevel = nextPressure;
    adpoOnBattery = nextBattery;
    dispatchLifecycleEvent(vis.mainVisible && !vis.minimized ? 'show' : 'hide');
    if (changed) {
      for (const listener of resumeListeners) {
        listener();
      }
    }
  });
}

export function getForegroundResumeSnapshot(): ForegroundResumeState {
  ensureSingletonVisibilityListeners();
  return sharedResumeState;
}

export function subscribeForegroundResume(listener: () => void): () => void {
  ensureSingletonVisibilityListeners();
  resumeListeners.add(listener);
  return () => {
    resumeListeners.delete(listener);
  };
}

export function useForegroundResumeState(): ForegroundResumeState {
  return useSyncExternalStore(
    subscribeForegroundResume,
    getForegroundResumeSnapshot,
    () => sharedResumeState,
  );
}

/**
 * React hook wrapping resolveUiAnimationPolicy with reactive OS reduced-motion
 * and single shared window visibility tracking (zero listener stacking on Alt+Tab).
 */
export function useUiAnimationPolicy(
  preferences: Pick<
    PersonalizationPreferences,
    | 'uiQualityPreset'
    | 'motionMode'
    | 'reducedMotion'
    | 'vinylAnimation'
    | 'backgroundEffects'
    | 'dynamicAlbumColors'
  >,
): UiAnimationPolicy {
  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const foregroundResume = useForegroundResumeState();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    if (typeof document !== 'undefined' && !document.hidden && sharedResumeState.isHidden) {
      dispatchLifecycleEvent('show');
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setOsReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return resolveUiAnimationPolicy(preferences, {
    osReducedMotion,
    isWindowHidden: foregroundResume.isHidden,
    allowNonessentialVisuals: adpoVisualsAllowed,
    adpoPressure: adpoPressureLevel,
    onBattery: adpoOnBattery,
  });
}
