import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { RotateCcw } from 'lucide-react';
import type { TimedLyricGroup } from '../../../shared/utils/lyrics-parser';
import {
  computeAdaptiveMultilineLyricLayout,
  computeVinylRadialChordX,
  quantizeLyricSlotWidthPx,
  type AdaptiveMultilineLyricLayoutResult,
  type AdaptiveMultilineLyricSlotPosition,
  type FocusRadialLayout,
} from '../utils/focus-radial-layout';
import { resolveBrowseModeAcrossTrackOrResume } from '../utils/presentation-lifecycle';

export interface FocusMinimalLyricsProps {
  /** Strictly timed LRC groups; never fabricated from plain text */
  lyricGroups: readonly TimedLyricGroup[];
  activeGroupIndex: number;
  trackKey: string;
  isFocusActive: boolean;
  isWindowHidden?: boolean;
  suppressResumeTransitions?: boolean;
  persistedBrowseState?: { trackId: string; viewedIndex: number } | null;
  onBrowseStateChange?: (next: { trackId: string; viewedIndex: number } | null) => void;
  focusRadial: FocusRadialLayout;
  accentColor: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  buttonBg: string;
  buttonFg: string;
  buttonBorder: string;
  transitionMs: number;
  onSeekToLine: (timeSec: number) => void;
}

export type FocusLyricTransitionDirection = 'forward' | 'backward' | 'jump' | 'idle';

export type FocusLyricSlotRole =
  | 'exiting-top'
  | 'exiting-bottom'
  | 'prev4'
  | 'prev3'
  | 'prev2'
  | 'prev1'
  | 'current'
  | 'next1'
  | 'next2'
  | 'next3'
  | 'next4'
  | 'prev'
  | 'next';

export interface FocusLyricSlotItem {
  groupIndex: number;
  slotDelta: number;
  role: FocusLyricSlotRole;
  group: TimedLyricGroup;
  key: string;
}

export function resolveFocusLyricTransitionDirection(
  prevIndex: number | null,
  nextIndex: number,
  animateAllowed: boolean,
): FocusLyricTransitionDirection {
  if (!animateAllowed || prevIndex === null || prevIndex === nextIndex) {
    return 'idle';
  }
  const delta = nextIndex - prevIndex;
  if (Math.abs(delta) > 3) {
    return 'jump';
  }
  return delta > 0 ? 'forward' : 'backward';
}

export function clampLyricGroupIndex(index: number, totalGroups: number): number {
  if (totalGroups <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(totalGroups - 1, Math.round(index)));
}

function resolveRoleForDelta(delta: number): FocusLyricSlotRole {
  switch (delta) {
    case -4:
      return 'prev4';
    case -3:
      return 'prev3';
    case -2:
      return 'prev2';
    case -1:
      return 'prev1';
    case 0:
      return 'current';
    case 1:
      return 'next1';
    case 2:
      return 'next2';
    case 3:
      return 'next3';
    case 4:
      return 'next4';
    default:
      return delta < 0 ? 'exiting-top' : 'exiting-bottom';
  }
}

/**
 * Generalized odd-size radial lyric window builder (`1 | 3 | 5 | 7 | 9` groups centered at `centerIndex`),
 * plus transient exiting items just beyond outer bounds for continuous X+Y directional slide.
 * Never fabricates placeholder lines at song start/end (`§47`).
 */
export function buildFocusWindowSlotItems(input: {
  lyricGroups: readonly TimedLyricGroup[];
  centerIndex: number;
  visibleSlotCount: 1 | 3 | 5 | 7 | 9;
  trackKey?: string;
  prevCenterIndex?: number | null;
  direction?: FocusLyricTransitionDirection;
}): FocusLyricSlotItem[] {
  const {
    lyricGroups,
    centerIndex,
    visibleSlotCount,
    trackKey = 'track',
    prevCenterIndex = null,
    direction = 'idle',
  } = input;
  if (lyricGroups.length === 0) {
    return [];
  }
  const half = Math.floor(visibleSlotCount / 2); // 0, 1, 2, 3, or 4
  const safeCenter = clampLyricGroupIndex(centerIndex, lyricGroups.length);
  const items: FocusLyricSlotItem[] = [];
  const seen = new Set<number>();

  const makeKey = (idx: number, grp: TimedLyricGroup) =>
    `${trackKey}-fg-${idx}-${Math.round(grp.timeSec * 1000)}`;

  // Transient exiting slots when sliding 1..3 steps forward or backward
  if (
    prevCenterIndex !== null &&
    (direction === 'forward' || direction === 'backward')
  ) {
    const startOld = Math.max(0, prevCenterIndex - half);
    const endOld = Math.min(lyricGroups.length - 1, prevCenterIndex + half);
    for (let idx = startOld; idx <= endOld; idx += 1) {
      if (idx < safeCenter - half || idx > safeCenter + half) {
        const exitDelta = idx - safeCenter; // <= -(half+1) or >= +(half+1)
        const role = exitDelta < 0 ? 'exiting-top' : 'exiting-bottom';
        items.push({
          groupIndex: idx,
          slotDelta: exitDelta,
          role,
          group: lyricGroups[idx],
          key: makeKey(idx, lyricGroups[idx]),
        });
        seen.add(idx);
      }
    }
  }

  for (let d = -half; d <= half; d += 1) {
    const idx = safeCenter + d;
    if (idx < 0 || idx >= lyricGroups.length || seen.has(idx)) {
      continue;
    }
    items.push({
      groupIndex: idx,
      slotDelta: d,
      role: resolveRoleForDelta(d),
      group: lyricGroups[idx],
      key: makeKey(idx, lyricGroups[idx]),
    });
    seen.add(idx);
  }

  return items;
}

/**
 * Pure 5-line radial lyric window builder (`-2..+2`), preserved for backward-compatible callers/tests.
 */
export function buildFocusFiveLineSlotItems(input: {
  lyricGroups: readonly TimedLyricGroup[];
  centerIndex: number;
  trackKey?: string;
  prevCenterIndex?: number | null;
  direction?: FocusLyricTransitionDirection;
}): FocusLyricSlotItem[] {
  return buildFocusWindowSlotItems({
    ...input,
    visibleSlotCount: 5,
  });
}

/**
 * Compatibility export helper preserving legacy callers/tests cleanly alongside generalized window API.
 */
export function buildFocusLyricSlotItems(input: {
  lyricGroups: readonly TimedLyricGroup[];
  activeIndex: number;
  exitingGroupIndex: number | null;
  direction: FocusLyricTransitionDirection;
}): FocusLyricSlotItem[] {
  const { lyricGroups, activeIndex, exitingGroupIndex, direction } = input;
  if (lyricGroups.length === 0) return [];
  const safeIdx = clampLyricGroupIndex(activeIndex, lyricGroups.length);
  const items: FocusLyricSlotItem[] = [];
  if (
    exitingGroupIndex !== null &&
    exitingGroupIndex >= 0 &&
    exitingGroupIndex < lyricGroups.length &&
    Math.abs(exitingGroupIndex - safeIdx) > 1 &&
    (direction === 'forward' || direction === 'backward')
  ) {
    items.push({
      groupIndex: exitingGroupIndex,
      slotDelta: direction === 'forward' ? -2 : 2,
      role: direction === 'forward' ? 'exiting-top' : 'exiting-bottom',
      group: lyricGroups[exitingGroupIndex],
      key: `focus-lyric-grp-${exitingGroupIndex}-${Math.round(lyricGroups[exitingGroupIndex].timeSec * 1000)}`,
    });
  }
  if (safeIdx > 0) {
    items.push({
      groupIndex: safeIdx - 1,
      slotDelta: -1,
      role: 'prev',
      group: lyricGroups[safeIdx - 1],
      key: `focus-lyric-grp-${safeIdx - 1}-${Math.round(lyricGroups[safeIdx - 1].timeSec * 1000)}`,
    });
  }
  items.push({
    groupIndex: safeIdx,
    slotDelta: 0,
    role: 'current',
    group: lyricGroups[safeIdx],
    key: `focus-lyric-grp-${safeIdx}-${Math.round(lyricGroups[safeIdx].timeSec * 1000)}`,
  });
  if (safeIdx + 1 < lyricGroups.length) {
    items.push({
      groupIndex: safeIdx + 1,
      slotDelta: 1,
      role: 'next',
      group: lyricGroups[safeIdx + 1],
      key: `focus-lyric-grp-${safeIdx + 1}-${Math.round(lyricGroups[safeIdx + 1].timeSec * 1000)}`,
    });
  }
  return items;
}

/**
 * Computes wheel delta step increment from raw deltaY across standard mice & smooth trackpads.
 */
export function accumulateLyricsWheelStep(
  prevDeltaPx: number,
  eventDeltaY: number,
  thresholdPx = 36,
): { stepCount: number; remainderPx: number } {
  if (!Number.isFinite(eventDeltaY) || eventDeltaY === 0) {
    return { stepCount: 0, remainderPx: prevDeltaPx };
  }
  const combined = prevDeltaPx + eventDeltaY;
  if (Math.abs(combined) < thresholdPx) {
    return { stepCount: 0, remainderPx: combined };
  }
  const rawSteps = Math.trunc(combined / thresholdPx);
  const clampedSteps = Math.max(-3, Math.min(3, rawSteps));
  const remainderPx = combined - rawSteps * thresholdPx;
  return { stepCount: clampedSteps, remainderPx };
}

function getSlotTestId(role: FocusLyricSlotRole): string | undefined {
  switch (role) {
    case 'prev4':
      return 'focus-lyric-prev4';
    case 'prev3':
      return 'focus-lyric-prev3';
    case 'prev2':
      return 'focus-lyric-prev2';
    case 'prev1':
      return 'focus-lyric-prev';
    case 'current':
      return 'focus-lyric-current';
    case 'next1':
      return 'focus-lyric-next';
    case 'next2':
      return 'focus-lyric-next2';
    case 'next3':
      return 'focus-lyric-next3';
    case 'next4':
      return 'focus-lyric-next4';
    default:
      return undefined;
  }
}

const BROWSE_DOT_INSET_PX = 16; // 6px dot + 10px flex gap
const MAX_MEASUREMENT_PASSES = 6;
const LYRIC_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export function buildFocusLyricHeightCacheKey(
  trackKey: string,
  groupIndex: number,
  fontSizePx: number,
  widthPx: number,
  hasBrowseDot: boolean,
  lines: readonly string[],
): string {
  return JSON.stringify([trackKey, groupIndex, fontSizePx, quantizeLyricSlotWidthPx(widthPx), hasBrowseDot, lines]);
}

export function updateFocusLyricHeightCache(
  cache: Map<string, number>,
  stabilization: { count: number },
  changed: readonly { cacheKey: string; height: number }[],
  observedSizeChange: boolean,
): boolean {
  // The observer's initial delivery repeats the synchronous sample. A later
  // size change (for example a font change) can reopen an exhausted budget.
  if (observedSizeChange && stabilization.count >= MAX_MEASUREMENT_PASSES) {
    stabilization.count = 0;
  }
  if (changed.length === 0 || stabilization.count >= MAX_MEASUREMENT_PASSES) return false;

  for (const { cacheKey, height } of changed) {
    if (cache.size >= 256 && !cache.has(cacheKey)) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(cacheKey, height);
  }
  stabilization.count += 1;
  return true;
}

interface LyricPose {
  dxPx: number;
  yPx: number;
  opacity: number;
}

function lyricTranslation(dxPx: number, yPx: number): Keyframe {
  return { transform: `translate3d(${dxPx}px, ${yPx}px, 0)` };
}

export function computeFocusLyricExitClearanceDx(
  { topPx, guideCenterX, guideCenterY, baseLeftPx }: FocusRadialLayout['groupCLyrics'],
  focusArcRadiusPx: number,
  minRimMargin: number,
  yPx: number,
  heightPx: number,
): number {
  const rowTop = topPx + yPx;
  const closestY = Math.max(rowTop, Math.min(rowTop + heightPx, guideCenterY));
  const rimX = computeVinylRadialChordX(closestY, guideCenterX, guideCenterY, focusArcRadiusPx);
  return Math.ceil(rimX + minRimMargin - baseLeftPx);
}

export function computeFocusLyricExitKeyframes(
  start: LyricPose,
  target: LyricPose,
  heightPx: number,
  getClearanceDx: (yPx: number, heightPx: number) => number,
): Keyframe[] {
  // The chord changes by less than 2px per vertical pixel. Samples at
  // most 12px apart retain rim clearance between keyframes as well.
  const steps = Math.max(1, Math.ceil(Math.abs(target.yPx - start.yPx) / 12));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const offset = index / steps;
    const yPx = start.yPx + (target.yPx - start.yPx) * offset;
    const dxPx = start.dxPx + (target.dxPx - start.dxPx) * offset;
    return { offset, ...lyricTranslation(Math.max(dxPx, getClearanceDx(yPx, heightPx)), yPx) };
  });
}

export function computeFocusLyricTransitionStarts(
  rows: readonly {
    groupIndex: number;
    target: LyricPose;
    heightPx: number;
    previous?: LyricPose;
  }[],
  direction: FocusLyricTransitionDirection,
): Map<number, LyricPose> {
  const starts = new Map<number, LyricPose>();
  if (direction === 'idle') return starts;

  const enterOffset = direction === 'forward' ? 24 : direction === 'backward' ? -24 : 0;
  let nextTop = -Infinity;
  for (const { groupIndex, target, heightPx, previous } of rows) {
    const yPx = Math.max(nextTop, previous?.yPx ?? target.yPx + enterOffset);
    starts.set(groupIndex, { yPx, dxPx: previous?.dxPx ?? target.dxPx, opacity: previous?.opacity ?? 0 });
    nextTop = yPx + heightPx + 4;
  }
  return starts;
}

interface PositionedLyricSlot {
  slot: FocusLyricSlotItem;
  position: AdaptiveMultilineLyricSlotPosition;
  hasBrowseDot: boolean;
  isExiting: boolean;
}

interface VisibleLyricSnapshot {
  trackKey: string;
  centerIndex: number;
  layout: AdaptiveMultilineLyricLayoutResult;
  slots: Map<number, PositionedLyricSlot>;
}

export function cancelSlotAnimations(animations: Map<HTMLButtonElement, Set<Animation>>): void {
  for (const group of animations.values()) {
    for (const animation of group) {
      animation.onfinish = null;
      animation.cancel();
    }
  }
  animations.clear();
}

export function trackSlotAnimations(
  animations: Map<HTMLButtonElement, Set<Animation>>,
  element: HTMLButtonElement,
  effects: Animation[],
  onFinish: (animation: Animation, allFinished: boolean) => void,
): void {
  const handles = new Set(effects);
  animations.set(element, handles);
  for (const animation of handles) {
    animation.onfinish = () => {
      animation.onfinish = null;
      if (animations.get(element) !== handles) return;
      handles.delete(animation);
      if (handles.size === 0) animations.delete(element);
      onFinish(animation, animations.size === 0);
    };
  }
}

/**
 * Interactive 5/7/9-Line Radial Lyrics for Focus Vinyl (`Phase 4.2E–F` -> `Phase 4.3F–G` -> `FIX3`):
 * - Responsive odd slot count: `7` default desktop, `9` spacious desktop, `5` compact fallback (`3/1` extreme multiline).
 * - Center active lyric (`27–32px`, weight `650`) anchored prominently close below playback controls; outer lines
 *   step down gracefully (`20–24 / 18–20 / 16–18 / 14–16px`, decreasing opacity) with hover clarity.
 * - Per-slot curved horizontal offset (`dxPx`, `yPx`) along actual Focus vinyl arc contour via GPU `translate3d`.
 * - Bounded DOM measurement (`ResizeObserver` + `useLayoutEffect` + font/DPI invalidation) aligned to exact
 *   quantized slot widths so 1–4+ wrapped lines never overlap or clip while preserving 100% of the arc curve.
 */
export const FocusMinimalLyrics = memo(function FocusMinimalLyrics({
  lyricGroups,
  activeGroupIndex,
  trackKey,
  isFocusActive,
  isWindowHidden = false,
  suppressResumeTransitions = false,
  persistedBrowseState = null,
  onBrowseStateChange,
  focusRadial,
  accentColor,
  textPrimary,
  textSecondary,
  textMuted,
  buttonBg,
  buttonFg,
  buttonBorder,
  transitionMs,
  onSeekToLine,
}: FocusMinimalLyricsProps) {
  const safeActiveIndex = clampLyricGroupIndex(activeGroupIndex, lyricGroups.length);
  const playingGroupIndex = activeGroupIndex < 0 ? -1 : safeActiveIndex;

  const [isBrowseMode, setIsBrowseMode] = useState<boolean>(() =>
    Boolean(
      persistedBrowseState &&
        persistedBrowseState.trackId === trackKey &&
        lyricGroups.length > 0,
    ),
  );
  const [browseIndex, setBrowseIndex] = useState<number>(() =>
    persistedBrowseState && persistedBrowseState.trackId === trackKey
      ? clampLyricGroupIndex(persistedBrowseState.viewedIndex, lyricGroups.length)
      : safeActiveIndex,
  );
  const lastTrackKeyRef = useRef<string>(trackKey);
  const wheelAccumulatorRef = useRef(0);
  const wheelLastTickMsRef = useRef(0);

  const viewedIndex = isBrowseMode
    ? clampLyricGroupIndex(browseIndex, lyricGroups.length)
    : safeActiveIndex;

  // Reset Browse Mode STRICTLY when active track changes or Focus becomes inactive / lyrics empty.
  useEffect(() => {
    const resolved = resolveBrowseModeAcrossTrackOrResume({
      currentState: {
        trackId: lastTrackKeyRef.current,
        isBrowseMode,
        viewedIndex: browseIndex,
      },
      nextTrackId: trackKey,
      totalLyricGroups: lyricGroups.length,
      isFocusActive,
    });

    if (lastTrackKeyRef.current !== trackKey) {
      lastTrackKeyRef.current = trackKey;
      wheelAccumulatorRef.current = 0;
    }

    if (resolved.isBrowseMode !== isBrowseMode) {
      setIsBrowseMode(resolved.isBrowseMode);
    }
    if (resolved.viewedIndex !== browseIndex) {
      setBrowseIndex(resolved.viewedIndex);
    }
    if (!resolved.isBrowseMode && persistedBrowseState) {
      onBrowseStateChange?.(null);
    }
  }, [
    trackKey,
    lyricGroups.length,
    isFocusActive,
    isBrowseMode,
    browseIndex,
    persistedBrowseState,
    onBrowseStateChange,
  ]);

  const animateAllowed =
    transitionMs > 0 && !isWindowHidden && !suppressResumeTransitions && isFocusActive;
  const slotButtonRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const measuredHeightsRef = useRef<Map<string, number>>(new Map());
  const stabilizeStateRef = useRef({ sig: '', count: 0 });
  const prevVisiblePositionsRef = useRef<VisibleLyricSnapshot | null>(null);
  const slotAnimationsRef = useRef(new Map<HTMLButtonElement, Set<Animation>>());
  const [measureRevision, setMeasureRevision] = useState(0);
  const [animState, setAnimState] = useState<{
    from: VisibleLyricSnapshot;
    toCenter: number;
    direction: FocusLyricTransitionDirection;
    effectiveMs: number;
  } | null>(null);

  // Invalidate cached DOM measurements on font load completion & Electron zoom / Windows DPI change
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let mq: MediaQueryList | null = null;

    const invalidateMetrics = () => {
      if (cancelled) return;
      measuredHeightsRef.current.clear();
      stabilizeStateRef.current = { sig: '', count: 0 };
      setMeasureRevision((r) => r + 1);
    };

    const bindDpiWatcher = () => {
      if (typeof window.matchMedia !== 'function') return;
      if (mq) {
        mq.removeEventListener('change', onDpiChange);
      }
      const dpr = Number.isFinite(window.devicePixelRatio) ? window.devicePixelRatio : 1;
      mq = window.matchMedia(`(resolution: ${dpr}dppx)`);
      mq.addEventListener('change', onDpiChange);
    };

    const onDpiChange = () => {
      bindDpiWatcher();
      invalidateMetrics();
    };

    bindDpiWatcher();

    const fontSet = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fontSet) {
      void fontSet.ready.then(() => {
        if (!cancelled) invalidateMetrics();
      });
      fontSet.addEventListener?.('loadingdone', invalidateMetrics);
    }

    return () => {
      cancelled = true;
      mq?.removeEventListener('change', onDpiChange);
      fontSet?.removeEventListener?.('loadingdone', invalidateMetrics);
    };
  }, []);

  // The layout effect below retargets live animations after sampling their poses.
  // Only the track lifetime owns cleanup of animations across layout revisions.
  useLayoutEffect(() => {
    const animations = slotAnimationsRef.current;
    return () => cancelSlotAnimations(animations);
  }, [trackKey]);

  const stepBrowseBy = useCallback(
    (steps: number) => {
      if (lyricGroups.length === 0 || steps === 0) return;
      const base = isBrowseMode ? browseIndex : safeActiveIndex;
      const nextIdx = clampLyricGroupIndex(base + steps, lyricGroups.length);
      setIsBrowseMode(true);
      setBrowseIndex(nextIdx);
      onBrowseStateChange?.({ trackId: trackKey, viewedIndex: nextIdx });
    },
    [lyricGroups.length, isBrowseMode, browseIndex, safeActiveIndex, trackKey, onBrowseStateChange],
  );

  const handleWheel = useCallback(
    (event: ReactWheelEvent<HTMLDivElement>) => {
      if (lyricGroups.length <= 1) return;
      event.stopPropagation();
      const now = Date.now();
      if (now - wheelLastTickMsRef.current > 240) {
        wheelAccumulatorRef.current = 0;
      }
      wheelLastTickMsRef.current = now;

      const { stepCount, remainderPx } = accumulateLyricsWheelStep(
        wheelAccumulatorRef.current,
        event.deltaY,
        36,
      );
      wheelAccumulatorRef.current = remainderPx;
      if (stepCount !== 0) {
        stepBrowseBy(stepCount);
      }
    },
    [lyricGroups.length, stepBrowseBy],
  );

  const handleContainerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (lyricGroups.length === 0) return;
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        stepBrowseBy(1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        stepBrowseBy(-1);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setIsBrowseMode(true);
        setBrowseIndex(0);
        onBrowseStateChange?.({ trackId: trackKey, viewedIndex: 0 });
      } else if (event.key === 'End') {
        event.preventDefault();
        const endIdx = lyricGroups.length - 1;
        setIsBrowseMode(true);
        setBrowseIndex(endIdx);
        onBrowseStateChange?.({ trackId: trackKey, viewedIndex: endIdx });
      }
    },
    [lyricGroups.length, stepBrowseBy, trackKey, onBrowseStateChange],
  );

  const handleLineClick = useCallback(
    (timeSec: number) => {
      setIsBrowseMode(false);
      onBrowseStateChange?.(null);
      onSeekToLine(timeSec);
    },
    [onSeekToLine, onBrowseStateChange],
  );

  const handleReturnToCurrentWithoutSeek = useCallback(() => {
    setIsBrowseMode(false);
    setBrowseIndex(safeActiveIndex);
    onBrowseStateChange?.(null);
    wheelAccumulatorRef.current = 0;
  }, [safeActiveIndex, onBrowseStateChange]);

  const { groupCLyrics, minGapPx } = focusRadial;
  const focusArcRadiusPx = Math.max(120, groupCLyrics.guideRadius - minGapPx);
  const minRimMargin = Math.max(24, minGapPx - 14);
  const getExitClearanceDx = useCallback(
    (yPx: number, heightPx: number) =>
      computeFocusLyricExitClearanceDx(groupCLyrics, focusArcRadiusPx, minRimMargin, yPx, heightPx),
    [focusArcRadiusPx, groupCLyrics, minRimMargin],
  );
  const availableVerticalPx = Math.max(
    140,
    (groupCLyrics.maxWindowHeightPx || groupCLyrics.windowHeightPx) - (isBrowseMode ? 44 : 0),
  );

  const browseDotIndex = isBrowseMode ? playingGroupIndex : -1;
  const getHeightCacheKey = useCallback(
    (groupIndex: number, fontSizePx: number, widthPx: number) =>
      buildFocusLyricHeightCacheKey(
        trackKey, groupIndex, fontSizePx, widthPx, groupIndex === browseDotIndex, lyricGroups[groupIndex].lines,
      ),
    [trackKey, lyricGroups, browseDotIndex],
  );
  const getCachedMeasuredHeight = useCallback(
    (groupIndex: number, fontSizePx: number, widthPx: number) =>
      measuredHeightsRef.current.get(getHeightCacheKey(groupIndex, fontSizePx, widthPx)),
    [getHeightCacheKey],
  );

  const multilineLayout = useMemo(
    () =>
      computeAdaptiveMultilineLyricLayout({
        lyricGroups,
        centerIndex: viewedIndex,
        preferredVisibleCount: groupCLyrics.visibleSlotCount,
        groupTopPx: groupCLyrics.topPx,
        maxWindowHeightPx: availableVerticalPx,
        maxWidthPx: groupCLyrics.maxWidthPx,
        baseLeftPx: groupCLyrics.baseLeftPx,
        guideCenterX: groupCLyrics.guideCenterX,
        guideCenterY: groupCLyrics.guideCenterY,
        guideRadius: groupCLyrics.guideRadius,
        focusArcRadiusPx,
        minGapPx,
        centerFontPx: groupCLyrics.centerFontPx,
        adjFontPx: groupCLyrics.adjFontPx,
        outerFontPx: groupCLyrics.outerFontPx,
        adj3FontPx: groupCLyrics.adj3FontPx ?? Math.max(15, groupCLyrics.outerFontPx - 2),
        farFontPx: groupCLyrics.farFontPx ?? Math.max(13, groupCLyrics.outerFontPx - 4),
        getTextInsetPx: (groupIndex) => groupIndex === browseDotIndex ? BROWSE_DOT_INSET_PX : 0,
        getMeasuredHeight: getCachedMeasuredHeight,
      }),
    [
      lyricGroups,
      viewedIndex,
      groupCLyrics,
      availableVerticalPx,
      focusArcRadiusPx,
      minGapPx,
      browseDotIndex,
      getCachedMeasuredHeight,
      measureRevision,
    ],
  );

  const effectiveSlotCount = multilineLayout.visibleSlotCount;
  const previous = prevVisiblePositionsRef.current?.trackKey === trackKey
    ? prevVisiblePositionsRef.current
    : null;
  const newDirection = resolveFocusLyricTransitionDirection(
    previous?.centerIndex ?? null, viewedIndex, animateAllowed,
  );
  const continuing = animateAllowed && animState?.from.trackKey === trackKey && animState.toCenter === viewedIndex
    ? animState
    : null;
  const direction = newDirection !== 'idle' ? newDirection : continuing?.direction ?? 'idle';
  const exitFrom = direction === 'forward' || direction === 'backward'
    ? newDirection !== 'idle' ? previous : continuing?.from
    : null;

  const positionedSlots = useMemo(() => {
    const slots = buildFocusWindowSlotItems({
      lyricGroups,
      centerIndex: viewedIndex,
      visibleSlotCount: effectiveSlotCount,
      trackKey,
    }).map((slot): PositionedLyricSlot => ({
      slot,
      position: multilineLayout.positionsByDelta.get(slot.slotDelta)!,
      hasBrowseDot: slot.groupIndex === browseDotIndex,
      isExiting: false,
    }));
    if (!exitFrom || slots.length === 0) return slots;

    // Keep outgoing rows at their measured typography and width during the fade.
    // Stack them outside the new window, including when several rows leave at once.
    const first = slots[0];
    const last = slots[slots.length - 1];
    const center = multilineLayout.positionsByDelta.get(0)!;
    const guideChord = (yPx: number) => computeVinylRadialChordX(
      groupCLyrics.topPx + yPx, groupCLyrics.guideCenterX, groupCLyrics.guideCenterY, groupCLyrics.guideRadius,
    );
    const centerChordX = guideChord(center.yPx + center.heightPx * 0.5);
    let top = first.position.yPx;
    let bottom = last.position.yPx + last.position.heightPx;
    const exiting: PositionedLyricSlot[] = [];
    const addExit = (item: PositionedLyricSlot, above: boolean) => {
      const slotDelta = item.slot.groupIndex - viewedIndex;
      const { heightPx } = item.position;
      const yPx = above ? top - heightPx - 10 : bottom + 10;
      if (above) top = yPx;
      else bottom = yPx + heightPx;
      const rawDx = guideChord(yPx + heightPx * 0.45) - centerChordX;
      const dxPx = Math.max(getExitClearanceDx(yPx, heightPx), Math.round(Math.max(-44, Math.min(34, rawDx))));
      exiting.push({
        ...item,
        isExiting: true,
        slot: { ...item.slot, slotDelta, role: above ? 'exiting-top' : 'exiting-bottom' },
        position: { ...item.position, dxPx, yPx, opacity: 0 },
      });
    };

    const outgoing = Array.from(exitFrom.slots.values());
    for (let i = outgoing.length - 1; i >= 0; i -= 1) {
      if (outgoing[i].slot.groupIndex < first.slot.groupIndex) addExit(outgoing[i], true);
    }
    for (const item of outgoing) {
      if (item.slot.groupIndex > last.slot.groupIndex) addExit(item, false);
    }
    return [...slots, ...exiting].sort((a, b) => a.slot.groupIndex - b.slot.groupIndex);
  }, [
    lyricGroups, viewedIndex, effectiveSlotCount, trackKey, multilineLayout, browseDotIndex,
    exitFrom, groupCLyrics, getExitClearanceDx,
  ]);

  const layoutSig = useMemo(() => JSON.stringify([
    trackKey, viewedIndex, browseDotIndex, availableVerticalPx, groupCLyrics, minGapPx,
    lyricGroups.slice(Math.max(0, viewedIndex - 4), viewedIndex + 5).map((group) => group.lines),
  ]), [trackKey, viewedIndex, browseDotIndex, availableVerticalPx, groupCLyrics, minGapPx, lyricGroups]);

  useLayoutEffect(() => {
    const animations = slotAnimationsRef.current;

    if (!animateAllowed || lyricGroups.length === 0) {
      cancelSlotAnimations(animations);
      if (animState) setAnimState(null);
    }
    if (!isFocusActive || lyricGroups.length === 0) {
      prevVisiblePositionsRef.current = null;
      return;
    }

    if (stabilizeStateRef.current.sig !== layoutSig) {
      stabilizeStateRef.current = { sig: layoutSig, count: 0 };
    }

    const targets = positionedSlots.flatMap((item) => {
      const element = slotButtonRefs.current.get(item.slot.key);
      return element ? [{ ...item, element }] : [];
    });
    const observedTargets = targets.filter((item) => !item.isExiting).map(({ element, slot, position }) => ({
      element,
      content: element.lastElementChild!,
      cacheKey: getHeightCacheKey(slot.groupIndex, position.fontSizePx, position.widthPx),
      lastHeight: 0,
    }));

    const measureElements = (fromResizeObserver: boolean) => {
      let sizeChanged = false;
      const changed = [];
      for (const target of observedTargets) {
        const { element, content, cacheKey, lastHeight } = target;
        // The text keeps its intrinsic height inside an oversized clipped slot.
        const height = Math.ceil(Math.max(element.getBoundingClientRect().height, content.getBoundingClientRect().height));
        if (height !== lastHeight) sizeChanged = true;
        target.lastHeight = height;
        if (height > 8 && measuredHeightsRef.current.get(cacheKey) !== height) {
          changed.push({ cacheKey, height });
        }
      }
      const needsRevision = updateFocusLyricHeightCache(
        measuredHeightsRef.current, stabilizeStateRef.current, changed, fromResizeObserver && sizeChanged,
      );
      if (needsRevision) setMeasureRevision((r) => r + 1);
      return needsRevision;
    };

    const needsLayout = measureElements(false);
    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => measureElements(true))
      : null;
    for (const { content } of observedTargets) observer?.observe(content);

    const committed = prevVisiblePositionsRef.current;
    if (!needsLayout && (committed?.layout !== multilineLayout || committed.trackKey !== trackKey)) {
      let transition = continuing;
      if (newDirection !== 'idle' && previous) {
        let duration = isBrowseMode
          ? Math.min(250, Math.max(180, Math.round(transitionMs * 0.62)))
          : Math.max(320, Math.min(420, transitionMs));
        const previousGroup = lyricGroups[previous.centerIndex];
        if (!isBrowseMode && previousGroup) {
          const timeGapMs = Math.abs(lyricGroups[viewedIndex].timeSec - previousGroup.timeSec) * 1000;
          if (timeGapMs > 120 && timeGapMs < duration) {
            duration = Math.max(160, Math.round(timeGapMs * 0.85));
          }
        }
        transition = { from: previous, toCenter: viewedIndex, direction: newDirection, effectiveMs: duration };
      }

      if (animateAllowed && transition && targets.length > 0) {
        // Capture interrupted motion before cancelling it. All rows then start
        // from an ordered stack sized for their new wrapping and use one easing.
        const growthStartYByGroup = computeFocusLyricTransitionStarts(targets.map(({ slot, position, element }) => {
          const old = previous?.slots.get(slot.groupIndex)?.position;
          const inFlight = [...(animations.get(element) ?? [])].some(
            (animation) => animation.playState === 'running' || animation.playState === 'paused',
          );
          const style = inFlight ? getComputedStyle(element) : null;
          const transform = style ? new DOMMatrixReadOnly(style.transform) : undefined;
          return {
            groupIndex: slot.groupIndex,
            target: position,
            heightPx: Math.max(position.heightPx, element.offsetHeight),
            previous: style && transform
              ? { dxPx: transform.m41, yPx: transform.m42, opacity: Number(style.opacity) }
              : old,
          };
        }), direction);

        cancelSlotAnimations(animations);
        const duration = transition.effectiveMs;
        const startTime = document.timeline.currentTime;
        for (const { slot, position, element, isExiting } of targets) {
          const start = growthStartYByGroup.get(slot.groupIndex)!;
          const keyframes = isExiting
            ? computeFocusLyricExitKeyframes(
              start, position, Math.max(position.heightPx, element.getBoundingClientRect().height), getExitClearanceDx,
            )
            : [lyricTranslation(start.dxPx, start.yPx), lyricTranslation(position.dxPx, position.yPx)];
          const transform = element.animate(keyframes, { duration, easing: LYRIC_EASING, fill: 'backwards' });
          const opacity = element.animate([
            { opacity: start.opacity }, { opacity: position.opacity },
          ], { duration: Math.round(duration * 0.88), easing: LYRIC_EASING, fill: 'backwards' });
          if (startTime !== null) {
            transform.startTime = startTime;
            opacity.startTime = startTime;
          }
          trackSlotAnimations(animations, element, [transform, opacity], (_animation, allFinished) => {
            if (allFinished) setAnimState(null);
          });
        }
        setAnimState(transition);
      } else {
        cancelSlotAnimations(animations);
        if (animState) setAnimState(null);
      }

      prevVisiblePositionsRef.current = {
        trackKey,
        centerIndex: viewedIndex,
        layout: multilineLayout,
        slots: new Map(positionedSlots.filter((item) => !item.isExiting).map((item) => [item.slot.groupIndex, item])),
      };
    }

    return () => observer?.disconnect();
  }, [
    animateAllowed, animState, continuing, direction, getExitClearanceDx, getHeightCacheKey, isBrowseMode, isFocusActive,
    layoutSig, lyricGroups, multilineLayout, newDirection, positionedSlots, previous,
    trackKey, transitionMs, viewedIndex,
  ]);

  if (lyricGroups.length === 0) {
    return null;
  }

  const clipBottom = isBrowseMode && positionedSlots.some(({ slot }) => slot.role === 'exiting-bottom');
  return (
    <div
      data-testid="focus-minimal-lyrics"
      data-lyrics-mode={isBrowseMode ? 'browse' : 'follow'}
      data-visible-slot-count={effectiveSlotCount}
      data-active-index={playingGroupIndex}
      data-viewed-index={viewedIndex}
      data-transition-direction={direction}
      tabIndex={0}
      onWheel={handleWheel}
      onKeyDown={handleContainerKeyDown}
      aria-label={`Lời bài hát ${effectiveSlotCount} dòng đồng bộ (lăn chuột để xem trước/sau, nhấn vào câu hát để tua)`}
      className="relative select-none rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4"
      style={{ outlineColor: accentColor }}
    >
      <div
        className="relative w-full overflow-visible"
        style={{
          height: `${multilineLayout.stageHeightPx}px`,
          // Let lyrics extend above and beside the stage while keeping its bottom clear for the return pill.
          clipPath: clipBottom ? 'inset(-100vmax -100vmax 0)' : undefined,
        }}
      >
        {positionedSlots.map(({ slot, position, hasBrowseDot, isExiting }) => {
          const isCenterSlot = position.slotDelta === 0;
          const isRealPlayingLine = slot.groupIndex === playingGroupIndex;
          const absDist = Math.abs(position.slotDelta);
          const { dxPx: renderDxPx, yPx: renderYPx, opacity, widthPx, fontSizePx } = position;
          const slotWeight = isCenterSlot ? 650 : absDist === 1 ? 500 : 400;
          const slotColor = isCenterSlot
            ? textPrimary
            : absDist <= 1
              ? textSecondary
              : textMuted;

          const testId = getSlotTestId(slot.role);

          return (
            <button
              key={slot.key}
              ref={(el) => {
                if (el) slotButtonRefs.current.set(slot.key, el);
                else slotButtonRefs.current.delete(slot.key);
              }}
              type="button"
              data-testid={testId}
              data-lyric-index={slot.groupIndex}
              data-slot-delta={slot.slotDelta}
              data-slot-dx={renderDxPx}
              data-slot-y={renderYPx}
              data-playing-line={isRealPlayingLine ? 'true' : 'false'}
              aria-current={isRealPlayingLine ? 'true' : undefined}
              aria-hidden={isExiting}
              tabIndex={isExiting ? -1 : 0}
              disabled={isExiting}
              onClick={() => handleLineClick(slot.group.timeSec)}
              title={
                isBrowseMode && isRealPlayingLine
                  ? 'Câu đang phát · Nhấn để tua lại câu này'
                  : 'Nhấn để tua tới đoạn lời này'
              }
              className={`lp-lyrics-text group absolute top-0 left-0 flex origin-left items-baseline gap-2.5 text-left focus-visible:outline-none focus-visible:underline ${
                isExiting
                  ? 'pointer-events-none'
                  : 'pointer-events-auto cursor-pointer hover:!opacity-100 focus-visible:!opacity-100'
              }`}
              style={{
                width: `${widthPx}px`,
                maxWidth: `${widthPx}px`,
                maxHeight: position.clipsOverflow ? `${position.heightPx}px` : undefined,
                overflow: position.clipsOverflow ? 'clip' : undefined,
                maskImage: position.clipsOverflow ? 'linear-gradient(to bottom, black calc(100% - 16px), transparent)' : undefined,
                transform: `translate3d(${renderDxPx}px, ${renderYPx}px, 0)`,
                opacity,
                color: isRealPlayingLine && isBrowseMode && !isCenterSlot ? accentColor : slotColor,
                willChange: animateAllowed ? 'transform, opacity' : 'auto',
              }}
            >
              {hasBrowseDot && (
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: accentColor }}
                />
              )}

              <span className="min-w-0 flex-1">
                {slot.group.lines.map((lineText, subIdx) => (
                  <span
                    key={`${slot.key}-${subIdx}`}
                    className={
                      subIdx === 0
                        ? 'block whitespace-normal leading-[1.28] tracking-[-0.01em]'
                        : 'mt-0.5 block whitespace-normal leading-[1.24] opacity-84'
                    }
                    style={{
                      overflowWrap: 'anywhere',
                      fontSize:
                        subIdx === 0
                          ? `${fontSizePx}px`
                          : `${Math.max(12, fontSizePx - 5)}px`,
                      fontWeight: subIdx === 0 ? slotWeight : 400,
                    }}
                  >
                    {lineText}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Floating "Return to Current Lyric" Pill — strictly outside lyric slots (§58) */}
      {isBrowseMode && (
        <div className="pointer-events-none relative mt-2 flex items-center">
          <button
            type="button"
            data-testid="focus-return-to-active-lyric"
            onClick={handleReturnToCurrentWithoutSeek}
            style={{
              backgroundColor: buttonBg,
              color: buttonFg,
              borderColor: buttonBorder,
            }}
            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[12px] font-medium backdrop-blur-md transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <RotateCcw className="h-3.5 w-3.5" style={{ color: accentColor }} />
            <span>Quay lại lời đang phát</span>
          </button>
        </div>
      )}
    </div>
  );
});
