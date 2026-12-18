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
import { Pencil, RotateCcw, Upload } from 'lucide-react';
import type { ResolvedTrackLyrics } from '../../../shared/types/track';
import type { TimedLyricGroup } from '../../../shared/utils/lyrics-parser';
import {
  computeAdaptiveMultilineLyricLayout,
  quantizeLyricSlotWidthPx,
  type OrbitalLyricsRegionLayout,
} from '../utils/focus-radial-layout';
import {
  buildFocusWindowSlotItems,
  clampLyricGroupIndex,
  resolveFocusLyricTransitionDirection,
} from './FocusMinimalLyrics';

export interface OrbitalMinimalLyricsProps {
  lyricGroups: readonly TimedLyricGroup[];
  activeGroupIndex: number;
  trackKey: string;
  isLrcLyrics: boolean;
  isTxtLyrics: boolean;
  isLoadingLyrics: boolean;
  resolvedLyrics: ResolvedTrackLyrics;
  region: OrbitalLyricsRegionLayout;
  accentColor: string;
  buttonBg: string;
  buttonFg: string;
  buttonBorder: string;
  transitionMs: number;
  suppressResumeTransitions?: boolean;
  onSeekToLine: (timeSec: number) => void;
  onOpenLyricsEditor: () => void;
  onImportLyricsFile: () => void;
}

const BROWSE_TIMEOUT_MS = 3800;
const LYRIC_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Orbital Vinyl lyrics presenter: reuses Focus Vinyl's 5/7/9-line adaptive window,
 * active-line hierarchy, multiline measurement, and manual browse rules inside
 * Orbital's protected right-side safe region (straight column, zero footer/wave collision).
 */
export const OrbitalMinimalLyrics = memo(function OrbitalMinimalLyrics({
  lyricGroups,
  activeGroupIndex,
  trackKey,
  isLrcLyrics,
  isTxtLyrics,
  isLoadingLyrics,
  resolvedLyrics,
  region,
  accentColor: _accentColor,
  buttonBg,
  buttonFg,
  buttonBorder,
  transitionMs,
  suppressResumeTransitions = false,
  onSeekToLine,
  onOpenLyricsEditor,
  onImportLyricsFile,
}: OrbitalMinimalLyricsProps) {
  const safeActiveIndex = clampLyricGroupIndex(activeGroupIndex, lyricGroups.length);
  const [browsedIndex, setBrowsedIndex] = useState<number | null>(null);
  const [measuredHeights, setMeasuredHeights] = useState<Map<string, number>>(() => new Map());
  const browseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelAccumRef = useRef(0);
  const rowRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const prevTrackRef = useRef(trackKey);

  useEffect(() => {
    if (prevTrackRef.current !== trackKey) {
      prevTrackRef.current = trackKey;
      setBrowsedIndex(null);
      setMeasuredHeights(new Map());
      if (browseTimerRef.current) {
        clearTimeout(browseTimerRef.current);
        browseTimerRef.current = null;
      }
    }
  }, [trackKey]);

  useEffect(() => {
    return () => {
      if (browseTimerRef.current) clearTimeout(browseTimerRef.current);
    };
  }, []);

  const isBrowsing = browsedIndex !== null && browsedIndex !== safeActiveIndex;
  const displayCenterIndex = clampLyricGroupIndex(
    browsedIndex ?? safeActiveIndex,
    lyricGroups.length,
  );

  const scheduleBrowseAutoReturn = useCallback(() => {
    if (browseTimerRef.current) clearTimeout(browseTimerRef.current);
    browseTimerRef.current = setTimeout(() => {
      setBrowsedIndex(null);
      browseTimerRef.current = null;
    }, BROWSE_TIMEOUT_MS);
  }, []);

  const stepBrowse = useCallback(
    (delta: number) => {
      if (lyricGroups.length === 0) return;
      setBrowsedIndex((prev) => {
        const base = prev ?? safeActiveIndex;
        const next = clampLyricGroupIndex(base + delta, lyricGroups.length);
        return next;
      });
      scheduleBrowseAutoReturn();
    },
    [lyricGroups.length, safeActiveIndex, scheduleBrowseAutoReturn],
  );

  const handleWheel = useCallback(
    (e: ReactWheelEvent<HTMLDivElement>) => {
      if (!isLrcLyrics || lyricGroups.length <= 1) return;
      wheelAccumRef.current += e.deltaY;
      if (Math.abs(wheelAccumRef.current) >= 42) {
        const step = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        stepBrowse(step);
      }
    },
    [isLrcLyrics, lyricGroups.length, stepBrowse],
  );

  const handleKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLDivElement>) => {
      if (!isLrcLyrics || lyricGroups.length <= 1) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        stepBrowse(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepBrowse(-1);
      } else if (e.key === 'Escape' && isBrowsing) {
        e.preventDefault();
        setBrowsedIndex(null);
      }
    },
    [isLrcLyrics, lyricGroups.length, stepBrowse, isBrowsing],
  );

  const prevCenterRef = useRef<number | null>(null);
  const direction = resolveFocusLyricTransitionDirection(
    prevCenterRef.current,
    displayCenterIndex,
    !suppressResumeTransitions && transitionMs > 0,
  );
  useEffect(() => {
    prevCenterRef.current = displayCenterIndex;
  }, [displayCenterIndex]);

  const multilineLayout = useMemo(() => {
    if (!isLrcLyrics || lyricGroups.length === 0) return null;
    // Use a large virtual guideRadius so dxPx === 0 (clean straight column inside Orbital right region)
    return computeAdaptiveMultilineLyricLayout({
      lyricGroups,
      centerIndex: displayCenterIndex,
      preferredVisibleCount: region.visibleSlotCount,
      groupTopPx: region.topPx,
      maxWindowHeightPx: region.maxHeightPx,
      maxWidthPx: quantizeLyricSlotWidthPx(region.maxWidthPx),
      baseLeftPx: region.leftPx,
      guideCenterX: -1_000_000,
      guideCenterY: region.topPx + region.maxHeightPx * 0.5,
      guideRadius: 1_000_000,
      focusArcRadiusPx: 0,
      minGapPx: 0,
      centerFontPx: region.centerFontPx,
      adjFontPx: region.adjFontPx,
      outerFontPx: region.outerFontPx,
      adj3FontPx: region.adj3FontPx,
      farFontPx: region.farFontPx,
      getMeasuredHeight: (groupIndex: number, fontSizePx: number, widthPx: number) =>
        measuredHeights.get(`${trackKey}:${groupIndex}:${fontSizePx}:${quantizeLyricSlotWidthPx(widthPx)}`),
    });
  }, [isLrcLyrics, lyricGroups, displayCenterIndex, region, measuredHeights, trackKey]);

  const slotItems = useMemo(() => {
    if (!isLrcLyrics || !multilineLayout || lyricGroups.length === 0) return [];
    return buildFocusWindowSlotItems({
      lyricGroups,
      centerIndex: displayCenterIndex,
      visibleSlotCount: multilineLayout.visibleSlotCount,
      trackKey,
      prevCenterIndex: prevCenterRef.current,
      direction,
    });
  }, [isLrcLyrics, multilineLayout, lyricGroups, displayCenterIndex, trackKey, direction]);

  useLayoutEffect(() => {
    if (!isLrcLyrics || slotItems.length === 0) return;
    const updates: Array<[string, number]> = [];
    for (const item of slotItems) {
      if (Math.abs(item.slotDelta) > Math.floor((multilineLayout?.visibleSlotCount ?? 5) / 2)) continue;
      const el = rowRefs.current.get(item.groupIndex);
      if (!el) continue;
      const h = Math.ceil(el.getBoundingClientRect().height);
      const fontPx = item.slotDelta === 0 ? region.centerFontPx : region.adjFontPx;
      const key = `${trackKey}:${item.groupIndex}:${fontPx}:${quantizeLyricSlotWidthPx(region.maxWidthPx)}`;
      if (h > 0 && measuredHeights.get(key) !== h) {
        updates.push([key, h]);
      }
    }
    if (updates.length > 0) {
      setMeasuredHeights((prev) => {
        const next = new Map(prev);
        for (const [k, v] of updates) next.set(k, v);
        return next;
      });
    }
  }, [isLrcLyrics, slotItems, multilineLayout, region, trackKey, measuredHeights]);

  if (isLoadingLyrics) {
    return (
      <div className="flex h-full items-center justify-start text-[13px] text-[var(--text-muted)]">
        Đang tải lời bài hát...
      </div>
    );
  }

  if (!isLrcLyrics) {
    const plainLines = isTxtLyrics
      ? resolvedLyrics.plainLines
          .map((l: string) => l.trim())
          .filter(Boolean)
          .slice(0, 14)
      : [];
    return (
      <div className="flex h-full flex-col justify-center gap-3">
        {plainLines.length > 0 ? (
          <div className="max-h-full space-y-2 overflow-y-auto pr-2">
            {plainLines.map((line, idx) => (
              <p
                key={`${idx}-${line.slice(0, 12)}`}
                className="text-[16px] leading-relaxed font-medium text-[var(--text-secondary)]"
              >
                {line}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-[15px] font-medium text-[var(--text-muted)]">
            Chưa có lời bài hát cho bản thu này.
          </p>
        )}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onImportLyricsFile}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Nhập lời (.lrc)</span>
          </button>
          <button
            type="button"
            onClick={onOpenLyricsEditor}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Chỉnh sửa</span>
          </button>
        </div>
      </div>
    );
  }

  const stageH = Math.min(region.maxHeightPx, multilineLayout?.stageHeightPx ?? region.maxHeightPx);
  const verticalCenterOffset = Math.max(0, Math.round((region.maxHeightPx - stageH) * 0.45));
  const half = Math.floor((multilineLayout?.visibleSlotCount ?? 5) / 2);

  return (
    <div
      role="region"
      aria-label="Lời bài hát Orbital"
      tabIndex={0}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      data-visible-slots={multilineLayout?.visibleSlotCount ?? 5}
      className="relative h-full w-full select-none focus:outline-none"
    >
      <div
        className="relative w-full overflow-hidden"
        style={{
          height: `${region.maxHeightPx}px`,
          maskImage:
            'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0%, black 10%, black 90%, transparent 100%)',
        }}
      >
        {slotItems.map((item) => {
          const dist = Math.abs(item.slotDelta);
          const isExiting = dist > half;
          const pos = multilineLayout?.positionsByDelta.get(item.slotDelta);
          const yPx = pos
            ? verticalCenterOffset + pos.yPx
            : verticalCenterOffset +
              (item.slotDelta < 0 ? -36 : stageH + 8);
          const opacity = isExiting ? 0 : (region.slotOpacities[half + item.slotDelta] ?? 0.2);
          const fontSize =
            region.slotFontSizes[Math.max(0, Math.min(region.slotFontSizes.length - 1, half + item.slotDelta))] ??
            region.farFontPx;
          const isCurrent = item.groupIndex === safeActiveIndex;
          const isCenterSlot = item.slotDelta === 0;

          return (
            <button
              key={item.key}
              ref={(el) => {
                if (el) rowRefs.current.set(item.groupIndex, el);
                else rowRefs.current.delete(item.groupIndex);
              }}
              type="button"
              onClick={() => {
                setBrowsedIndex(null);
                onSeekToLine(item.group.timeSec);
              }}
              data-testid={isCenterSlot ? 'orbital-active-lyric-line' : undefined}
              data-slot-delta={item.slotDelta}
              className="absolute top-0 left-0 w-full cursor-pointer text-left focus-visible:outline-none"
              style={{
                transform: `translate3d(0, ${Math.round(yPx)}px, 0)`,
                opacity,
                fontSize: `${fontSize}px`,
                lineHeight: isCenterSlot ? 1.28 : 1.34,
                fontWeight: isCurrent || isCenterSlot ? 700 : dist === 1 ? 500 : 400,
                color: 'var(--text-primary)',
                textShadow: isCurrent
                  ? '0 2px 14px rgba(0, 0, 0, 0.36)'
                  : undefined,
                transition:
                  !suppressResumeTransitions && transitionMs > 0
                    ? `transform ${transitionMs}ms ${LYRIC_EASING}, opacity ${Math.round(transitionMs * 0.85)}ms ease, color 220ms ease`
                    : 'none',
                pointerEvents: isExiting ? 'none' : 'auto',
              }}
            >
              {item.group.lines.map((lineText, lineIdx) => (
                <span key={lineIdx} className="block break-words">
                  {lineText}
                </span>
              ))}
            </button>
          );
        })}
      </div>

      {isBrowsing && (
        <button
          type="button"
          data-testid="orbital-lyrics-return-btn"
          onClick={() => setBrowsedIndex(null)}
          style={{
            backgroundColor: buttonBg,
            color: buttonFg,
            borderColor: buttonBorder,
          }}
          className="absolute right-0 bottom-2 inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium backdrop-blur-md transition hover:opacity-90"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Về câu đang hát</span>
        </button>
      )}
    </div>
  );
});
