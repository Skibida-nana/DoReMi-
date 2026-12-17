import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { playerActions, usePlaybackTimeSeconds } from '../stores/player-store';
import { BoundedAudioTelemetrySession, sampleInterpolatedSpectrumBar } from '../utils/audio-telemetry';
import { formatDurationSeconds } from '../utils/formatters';
import {
  buildWaveformCacheKey,
  computeAdaptiveWaveformBarCount,
  computeSeekTimeFromPointer,
  downsampleWaveformBins,
  sharedWaveformCache,
} from '../utils/waveform-seek';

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
}

const SOURCE_ANALYSIS_BINS = 256;

export const HybridWaveformSeekBar = memo(function HybridWaveformSeekBar({
  trackId,
  modifiedAtMs,
  fileSizeBytes,
  isRemoteTrack,
  hasTrack,
  duration,
  accentColor,
  isPlaying,
  spectrumEnabled,
  pureAudioRequested,
  reducedMotion,
  isLight,
  onSeek,
}: HybridWaveformSeekBarProps) {
  const rawTime = usePlaybackTimeSeconds();
  const currentTime = hasTrack ? rawTime : 0;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [widthPx, setWidthPx] = useState(360);
  const [dragTimeSec, setDragTimeSec] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ ratio: number; timeSec: number } | null>(null);
  const [wholeTrackRaw, setWholeTrackRaw] = useState<number[] | null>(null);

  const cacheKey = useMemo(
    () => (hasTrack && trackId ? buildWaveformCacheKey(trackId, modifiedAtMs, fileSizeBytes) : ''),
    [hasTrack, trackId, modifiedAtMs, fileSizeBytes],
  );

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
    if (!hasTrack || !trackId || !cacheKey) {
      setWholeTrackRaw(null);
      return;
    }
    const cached = sharedWaveformCache.get(cacheKey);
    if (cached) {
      setWholeTrackRaw(cached);
      return;
    }
    setWholeTrackRaw(null);
    if (isRemoteTrack || typeof window === 'undefined' || !window.losslessApi?.analyzeTrackSpectrum) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      void window.losslessApi
        ?.analyzeTrackSpectrum?.(trackId, { fftSize: 2048, channelMode: 'combined' })
        .then((report) => {
          if (cancelled || !report?.waveformBins || report.waveformBins.length === 0) return;
          const downsampled = downsampleWaveformBins(report.waveformBins, SOURCE_ANALYSIS_BINS);
          if (downsampled.length > 0) {
            sharedWaveformCache.set(cacheKey, downsampled);
            setWholeTrackRaw(downsampled);
          }
        })
        .catch(() => {});
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasTrack, trackId, cacheKey, isRemoteTrack]);

  const barCount = useMemo(() => computeAdaptiveWaveformBarCount(widthPx), [widthPx]);

  const displayBars = useMemo(() => {
    if (!wholeTrackRaw || wholeTrackRaw.length === 0) return null;
    const out = new Array<number>(barCount);
    const ratio = wholeTrackRaw.length / barCount;
    for (let i = 0; i < barCount; i += 1) {
      const idx = Math.min(wholeTrackRaw.length - 1, Math.floor(i * ratio));
      out[i] = wholeTrackRaw[idx] ?? 0.2;
    }
    return out;
  }, [wholeTrackRaw, barCount]);

  const effectiveTime = dragTimeSec ?? currentTime;
  const effectiveRatio =
    duration > 0 ? Math.max(0, Math.min(1, effectiveTime / duration)) : 0;

  const latestRef = useRef({
    effectiveRatio,
    hoverRatio: hoverInfo?.ratio ?? null,
    accentColor,
    displayBars,
    barCount,
    hasTrack,
    isPlaying,
    spectrumEnabled,
    pureAudioRequested,
    reducedMotion,
    isLight,
  });
  latestRef.current = {
    effectiveRatio,
    hoverRatio: hoverInfo?.ratio ?? null,
    accentColor,
    displayBars,
    barCount,
    hasTrack,
    isPlaying,
    spectrumEnabled,
    pureAudioRequested,
    reducedMotion,
    isLight,
  };

  // Render waveform canvas + restrained live reactive layer near playhead (or live fallback when whole-track unavailable)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const session = new BoundedAudioTelemetrySession(128);
    const smoothed = new Float32Array(barCount);
    let rafId = 0;
    let active = true;

    const draw = () => {
      if (!active) return;
      const props = latestRef.current;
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

      const sample = session.sample(playerActions, {
        isPlaying: props.isPlaying,
        spectrumEnabled: props.spectrumEnabled,
        pureAudioRequested: props.pureAudioRequested,
        isHidden: typeof document !== 'undefined' ? document.hidden : false,
        reducedMotion: props.reducedMotion,
      });
      const raw = session.getBuffer();

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const n = props.barCount;
      const gap = 1.5;
      const barW = Math.max(1.5, (w - gap * (n - 1)) / n);
      const maxBarH = Math.max(8, h - 2);
      const unplayedColor = props.isLight
        ? 'rgba(18, 21, 32, 0.22)'
        : 'rgba(255, 255, 255, 0.24)';
      const previewColor = props.isLight
        ? 'rgba(18, 21, 32, 0.42)'
        : 'rgba(255, 255, 255, 0.44)';

      for (let i = 0; i < n; i += 1) {
        const barRatio = n > 1 ? i / (n - 1) : 0;
        let liveMag = 0;
        if (sample.available && sample.binCount > 0) {
          const t0 = i / n;
          const t1 = (i + 1) / n;
          liveMag = sampleInterpolatedSpectrumBar(raw, sample.binCount, t0, t1, 0.72).normalized;
        }
        const prev = smoothed[i] ?? 0;
        const next = prev + (liveMag - prev) * (liveMag > prev ? 0.55 : 0.22);
        smoothed[i] = next < 0.004 ? 0 : next;

        let heightNorm: number;
        if (props.displayBars) {
          const base = props.displayBars[i] ?? 0.2;
          const distFromPlayhead = Math.abs(barRatio - props.effectiveRatio);
          const reactiveBoost =
            sample.available && distFromPlayhead < 0.075
              ? smoothed[i] * 0.2 * (1 - distFromPlayhead / 0.075)
              : 0;
          heightNorm = Math.min(1, base + reactiveBoost);
        } else if (sample.available) {
          // Honest live-spectrum fallback when whole-track waveform is unavailable (e.g., remote/Drive)
          heightNorm = Math.max(0.14, Math.min(0.95, 0.14 + smoothed[i] * 0.8));
        } else {
          // Honest resting baseline when paused / Pure Audio / unavailable
          heightNorm = 0.22;
        }

        const barH = Math.max(3, Math.round(heightNorm * maxBarH));
        const x = i * (barW + gap);
        const y = Math.round((h - barH) * 0.5);

        const isPlayed = props.hasTrack && barRatio <= props.effectiveRatio;
        const isPreviewed =
          props.hasTrack &&
          props.hoverRatio !== null &&
          !isPlayed &&
          barRatio <= props.hoverRatio;

        ctx.fillStyle = isPlayed ? props.accentColor : isPreviewed ? previewColor : unplayedColor;
        ctx.globalAlpha = isPlayed ? 0.96 : 1;
        ctx.fillRect(x, y, barW, barH);
      }

      // Crisp thin vertical playhead marker (no oversized circular knob)
      if (props.hasTrack) {
        const playheadX = Math.max(1, Math.min(w - 2, Math.round(props.effectiveRatio * w)));
        ctx.globalAlpha = 1;
        ctx.fillStyle = props.accentColor;
        ctx.fillRect(playheadX - 1, 0, 2, h);
      }

      if (props.isPlaying && sample.available) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    if (isPlaying && spectrumEnabled && !pureAudioRequested && !reducedMotion) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      session.dispose();
    };
  }, [
    barCount,
    isPlaying,
    spectrumEnabled,
    pureAudioRequested,
    reducedMotion,
    effectiveRatio,
    hoverInfo,
    accentColor,
    displayBars,
    hasTrack,
    isLight,
  ]);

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
    e.currentTarget.setPointerCapture(e.pointerId);
    const { timeSec, ratio } = computeFromEvent(e.clientX);
    setDragTimeSec(timeSec);
    setHoverInfo({ ratio, timeSec });
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasTrack || duration <= 0) return;
    const { timeSec, ratio } = computeFromEvent(e.clientX);
    setHoverInfo({ ratio, timeSec });
    if (dragTimeSec !== null) {
      setDragTimeSec(timeSec);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (dragTimeSec === null) return;
    const { timeSec } = computeFromEvent(e.clientX);
    setDragTimeSec(null);
    onSeek(timeSec);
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
      data-waveform-source={displayBars ? 'whole-track' : 'live-fallback'}
      aria-label="Tua tiến độ phát nhạc"
      aria-valuemin={0}
      aria-valuemax={Math.max(1, Math.round(duration))}
      aria-valuenow={Math.round(effectiveTime)}
      aria-disabled={!hasTrack}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => setDragTimeSec(null)}
      onPointerLeave={() => setHoverInfo(null)}
      onKeyDown={handleKeyDown}
      className={`relative mt-1 flex h-6 w-full touch-none select-none items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 ${
        hasTrack ? 'cursor-pointer' : 'cursor-default opacity-60'
      }`}
    >
      <canvas ref={canvasRef} className="pointer-events-none h-[18px] w-full" />
      {hasTrack && hoverInfo && (
        <span
          aria-hidden="true"
          className="font-mono-tabular pointer-events-none absolute -top-5 -translate-x-1/2 rounded bg-[var(--surface-glass-strong)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] shadow-sm backdrop-blur-md"
          style={{ left: `${Math.round(hoverInfo.ratio * 100)}%` }}
        >
          {formatDurationSeconds(hoverInfo.timeSec)}
        </span>
      )}
    </div>
  );
});
