import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { usePlaybackTimeSeconds } from '../stores/player-store';
import { formatDurationSeconds } from '../utils/formatters';
import {
  buildWaveformCacheKey,
  computeAdaptiveWaveformBarCount,
  computeSeekTimeFromPointer,
  decodeTrackWaveformViaWebAudio,
  downsampleWaveformBins,
  normalizeWaveformPeaks,
  resampleWaveformPeakPreserving,
  sharedWaveformCache,
} from '../utils/waveform-seek';

export interface WaveformSeekPreview {
  timeSec: number;
  ratio: number;
  deltaRatio: number;
  active: boolean;
}

export interface HybridWaveformSeekBarProps {
  trackId: string;
  modifiedAtMs?: number | null;
  fileSizeBytes?: number | null;
  isRemoteTrack: boolean;
  hasTrack: boolean;
  duration: number;
  accentColor: string;
  isPlaying: boolean;
  spectrumEnabled: boolean;
  pureAudioRequested: boolean;
  reducedMotion: boolean;
  isLight: boolean;
  onSeek: (timeSec: number) => void;
  onSeekPreview?: (preview: WaveformSeekPreview | null) => void;
  /** Optional precomputed normalized bars & external time for standalone BrowserWindow (DesktopMiniPlayerApp) */
  precomputedBars?: number[] | null;
  externalCurrentTimeSec?: number;
  compact?: boolean;
  variant?: 'hero' | 'compact';
  className?: string;
}

const SOURCE_ANALYSIS_BINS = 360;

const inflightNativeWaveforms = new Map<string, Promise<number[] | null>>();

export const HybridWaveformSeekBar = memo(function HybridWaveformSeekBar({
  trackId,
  modifiedAtMs,
  fileSizeBytes,
  isRemoteTrack,
  hasTrack,
  duration,
  accentColor,
  isLight,
  onSeek,
  onSeekPreview,
  precomputedBars,
  externalCurrentTimeSec,
  compact = false,
  variant,
  className = '',
}: HybridWaveformSeekBarProps) {
  const isCompact = variant ? variant === 'compact' : compact;
  const storeTime = usePlaybackTimeSeconds();
  const rawTime = externalCurrentTimeSec !== undefined ? externalCurrentTimeSec : storeTime;
  const currentTime = hasTrack ? rawTime : 0;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRatioRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const onSeekPreviewRef = useRef(onSeekPreview);
  onSeekPreviewRef.current = onSeekPreview;
  const [widthPx, setWidthPx] = useState(360);
  const [dragTimeSec, setDragTimeSec] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ ratio: number; timeSec: number } | null>(null);
  const [wholeTrackState, setWholeTrackState] = useState<{ key: string; bars: number[] } | null>(null);

  useEffect(() => {
    dragStartRatioRef.current = null;
    isDraggingRef.current = false;
    setDragTimeSec(null);
    onSeekPreviewRef.current?.(null);
  }, [trackId, duration]);

  const cacheKey = useMemo(
    () => (hasTrack && trackId ? buildWaveformCacheKey(trackId, modifiedAtMs, fileSizeBytes) : ''),
    [hasTrack, trackId, modifiedAtMs, fileSizeBytes],
  );
  const wholeTrackRaw =
    wholeTrackState && wholeTrackState.key === (cacheKey || trackId) ? wholeTrackState.bars : null;

  // Track container width for adaptive sample density
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const syncWidth = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidthPx(next);
    };
    syncWidth();
    const ro = new ResizeObserver(syncWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Lazy, bounded, cancellable whole-track waveform analysis for local tracks only (never downloads Drive/remote)
  useEffect(() => {
    const activeKey = cacheKey || trackId;
    if (!hasTrack || !trackId || !activeKey) {
      setWholeTrackState(null);
      return;
    }
    if (precomputedBars && precomputedBars.length > 0) {
      setWholeTrackState({ key: activeKey, bars: precomputedBars });
      return;
    }
    if (precomputedBars !== undefined) {
      // Partial snapshot omitted or temporarily lacked precomputed bars:
      // preserve existing valid geometry for the same track instead of flickering flat.
      setWholeTrackState((prev) => (prev && prev.key === activeKey ? prev : null));
      return;
    }
    const cached = sharedWaveformCache.get(cacheKey);
    if (cached) {
      setWholeTrackState({ key: activeKey, bars: cached });
      return;
    }
    setWholeTrackState((prev) => (prev && prev.key === activeKey ? prev : null));
    if (typeof window === 'undefined') {
      return;
    }
    const api = window.losslessApi as unknown as {
      getTrackWaveformPeaks?: (id: string, bins?: number) => Promise<number[]>;
      analyzeTrackSpectrum?: (id: string, opts: { fftSize: number; channelMode: string }) => Promise<{ waveformBins?: Array<{ min: number; max: number; rms: number }> }>;
    } | undefined;
    if (isRemoteTrack || (!api?.getTrackWaveformPeaks && !api?.analyzeTrackSpectrum)) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const applyBars = (downsampled: number[] | null) => {
        if (cancelled || !downsampled || downsampled.length === 0) return;
        sharedWaveformCache.set(cacheKey, downsampled);
        setWholeTrackState({ key: activeKey, bars: downsampled });
      };
      if (api?.getTrackWaveformPeaks) {
        let pending = inflightNativeWaveforms.get(activeKey);
        if (!pending) {
          pending = api
            .getTrackWaveformPeaks(trackId, SOURCE_ANALYSIS_BINS)
            .then(async (peaks) => {
              if (Array.isArray(peaks) && peaks.length > 0) {
                return normalizeWaveformPeaks(peaks, SOURCE_ANALYSIS_BINS);
              }
              return decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes);
            })
            .catch(async () => decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes))
            .finally(() => {
              inflightNativeWaveforms.delete(activeKey);
            });
          inflightNativeWaveforms.set(activeKey, pending);
        }
        void pending.then((bars) => {
          if (!cancelled) applyBars(bars);
        });
      } else if (api?.analyzeTrackSpectrum) {
        void api
          .analyzeTrackSpectrum(trackId, { fftSize: 2048, channelMode: 'combined' })
          .then(async (report) => {
            if (cancelled) return;
            if (report?.waveformBins?.length) {
              applyBars(downsampleWaveformBins(report.waveformBins, SOURCE_ANALYSIS_BINS));
              return;
            }
            if (!cancelled) {
              applyBars(await decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes));
            }
          })
          .catch(async () => {
            if (cancelled) return;
            applyBars(await decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes));
          });
      } else {
        void decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes).then(applyBars);
      }
    }, 20);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasTrack, trackId, cacheKey, isRemoteTrack, precomputedBars, fileSizeBytes]);

  const dpr = typeof window !== 'undefined' ? Math.min(2.5, window.devicePixelRatio || 1) : 1;
  const barCount = useMemo(
    () => computeAdaptiveWaveformBarCount(widthPx, { compact: isCompact, dpr }),
    [widthPx, isCompact, dpr],
  );

  const displayBars = useMemo(() => {
    if (!wholeTrackRaw || wholeTrackRaw.length === 0) return null;
    return resampleWaveformPeakPreserving(wholeTrackRaw, barCount);
  }, [wholeTrackRaw, barCount]);

  const effectiveTime = dragTimeSec ?? currentTime;
  const effectiveRatio =
    duration > 0 ? Math.max(0, Math.min(1, effectiveTime / duration)) : 0;

  // Static Track Waveform Canvas Render: repaints cleanly ONLY on geometry/progress/hover/theme updates (zero rAF loop)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const n = barCount;
    const gap = isCompact ? 0.55 : 0.65;
    const pitch = w / n;
    const barW = Math.max(0.9, pitch - gap);
    const hoverRatio = hoverInfo?.ratio ?? null;
    const unplayedColor = isLight
      ? 'rgba(18, 21, 32, 0.22)'
      : 'rgba(255, 255, 255, 0.26)';
    const previewColor = isLight
      ? 'rgba(18, 21, 32, 0.44)'
      : 'rgba(255, 255, 255, 0.48)';

    if (!displayBars || displayBars.length === 0) {
      // Honest continuous progress track while full-track waveform peaks load asynchronously
      const trackH = isCompact ? 2.5 : 3.5;
      const trackY = Math.round((h - trackH) * 0.5);
      ctx.fillStyle = unplayedColor;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(0, trackY, w, trackH, trackH * 0.5);
      } else {
        ctx.rect(0, trackY, w, trackH);
      }
      ctx.fill();
      if (hasTrack && effectiveRatio > 0) {
        const fillW = Math.max(4, Math.min(w, effectiveRatio * w));
        ctx.fillStyle = accentColor;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(0, trackY, fillW, trackH, trackH * 0.5);
        } else {
          ctx.rect(0, trackY, fillW, trackH);
        }
        ctx.fill();
      }
      return;
    }

    // SoundCloud two-tier mirrored static waveform geometry:
    // Upper primary tier (~64% height) above crisp 1px horizon; lower reflection (~52% of upper) darker.
    const horizonY = Math.round(h * 0.64);
    const upperMaxH = Math.max(4, horizonY - 2);
    const lowerRatio = 0.52;
    const lowerMaxH = Math.max(2, Math.round(upperMaxH * lowerRatio));

    for (let i = 0; i < n; i += 1) {
      const barRatio = n > 1 ? i / (n - 1) : 0;
      const heightNorm = Math.max(0.06, Math.min(1, displayBars[i] ?? 0.14));
      const upperH = Math.max(1.5, Math.round(heightNorm * upperMaxH));
      const lowerH = Math.max(1, Math.round(upperH * lowerRatio));
      const x = i * pitch;

      const isPlayed = hasTrack && barRatio <= effectiveRatio;
      const isPreviewed =
        hasTrack &&
        hoverRatio !== null &&
        !isPlayed &&
        barRatio <= hoverRatio;

      ctx.fillStyle = isPlayed ? accentColor : isPreviewed ? previewColor : unplayedColor;
      ctx.globalAlpha = isPlayed ? 0.96 : 0.88;
      ctx.fillRect(x, horizonY - upperH, barW, upperH);

      ctx.globalAlpha = isPlayed ? 0.42 : 0.34;
      ctx.fillRect(x, horizonY + 1, barW, Math.min(lowerMaxH, lowerH));
    }

    // Crisp vertical playhead hairline
    if (hasTrack) {
      const playheadX = Math.max(1, Math.min(w - 2, Math.round(effectiveRatio * w)));
      ctx.globalAlpha = 1;
      ctx.fillStyle = accentColor;
      ctx.fillRect(playheadX - 0.75, 1, 1.5, h - 2);
    }
  }, [barCount, isCompact, effectiveRatio, hoverInfo, accentColor, displayBars, hasTrack, isLight]);

  const computeFromEvent = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return { timeSec: 0, ratio: 0 };
    const rect = el.getBoundingClientRect();
    const timeSec = computeSeekTimeFromPointer(clientX, rect.left, rect.width, duration);
    const ratio = duration > 0 ? Math.max(0, Math.min(1, timeSec / duration)) : 0;
    return { timeSec, ratio };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasTrack || duration <= 0) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic capture errors
    }
    const { timeSec, ratio } = computeFromEvent(e.clientX);
    dragStartRatioRef.current = ratio;
    isDraggingRef.current = true;
    setDragTimeSec(timeSec);
    setHoverInfo({ ratio, timeSec });
    onSeekPreviewRef.current?.({ timeSec, ratio, deltaRatio: 0, active: true });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasTrack || duration <= 0) return;
    const { timeSec, ratio } = computeFromEvent(e.clientX);
    setHoverInfo({ ratio, timeSec });
    if (isDraggingRef.current || dragTimeSec !== null) {
      e.stopPropagation();
      setDragTimeSec(timeSec);
      const startRatio = dragStartRatioRef.current ?? ratio;
      onSeekPreviewRef.current?.({ timeSec, ratio, deltaRatio: ratio - startRatio, active: true });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current && dragTimeSec === null) return;
    e.stopPropagation();
    const { timeSec } = computeFromEvent(e.clientX);
    dragStartRatioRef.current = null;
    isDraggingRef.current = false;
    setDragTimeSec(null);
    onSeekPreviewRef.current?.(null);
    onSeek(timeSec);
  };

  const handlePointerCancel = () => {
    dragStartRatioRef.current = null;
    isDraggingRef.current = false;
    setDragTimeSec(null);
    onSeekPreviewRef.current?.(null);
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!hasTrack || duration <= 0) return;
    const step = Math.max(2, Math.min(10, duration * 0.04));
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onSeek(Math.min(duration, currentTime + step));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onSeek(Math.max(0, currentTime - step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSeek(duration);
    }
  };

  return (
    <div
      ref={containerRef}
      role="slider"
      tabIndex={hasTrack ? 0 : -1}
      data-testid="mini-player-waveform-seek"
      data-waveform-source={displayBars ? 'whole-track' : 'static-fallback'}
      aria-label="Tua tiến độ phát nhạc"
      aria-valuemin={0}
      aria-valuemax={Math.max(1, Math.round(duration))}
      aria-valuenow={Math.round(effectiveTime)}
      aria-disabled={!hasTrack}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={() => {
        if (dragTimeSec === null) setHoverInfo(null);
      }}
      onKeyDown={handleKeyDown}
      className={`relative flex ${isCompact ? 'h-5' : 'h-8'} w-full touch-none select-none items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 ${
        hasTrack ? 'cursor-pointer' : 'cursor-default opacity-60'
      } ${className || (isCompact ? '' : 'mt-1')}`}
    >
      <canvas ref={canvasRef} className={`pointer-events-none ${isCompact ? 'h-[18px]' : 'h-[30px]'} w-full`} />
      {hasTrack && (hoverInfo || dragTimeSec !== null) && (
        <span
          aria-hidden="true"
          className="font-mono-tabular pointer-events-none absolute -top-5 -translate-x-1/2 rounded bg-[var(--surface-overlay)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] shadow-sm"
          style={{ left: `${Math.round(((dragTimeSec !== null ? effectiveRatio : hoverInfo?.ratio) ?? 0) * 100)}%` }}
        >
          {formatDurationSeconds(dragTimeSec ?? hoverInfo?.timeSec ?? 0)}
        </span>
      )}
    </div>
  );
});
