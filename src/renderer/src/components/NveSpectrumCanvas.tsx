import { useLayoutEffect, useRef } from 'react';
import type { NveSpectrumStyle, UiQualityPreset } from '../../../shared/types/stage5';
import { playerActions, usePlaybackStatus, usePlaybackTrackId } from '../stores/player-store';
import {
  continuousSpectrumState,
  computeFluidWaveContour,
  computeHorizontalBarLayout,
  computeMirroredSpectrumNormRange,
  computeSpectrumRingGeometry,
  sampleInterpolatedSpectrumBar,
  type NveSpectrumRingVariant,
} from '../utils/audio-telemetry';

export type NveSpectrumVariant = NveSpectrumRingVariant;

export interface NveSpectrumCanvasProps {
  variant: NveSpectrumVariant;
  styleMode?: NveSpectrumStyle;
  visible: boolean;
  isPlaying: boolean;
  spectrumEnabled: boolean;
  pureAudioRequested: boolean;
  isHidden: boolean;
  reducedMotion: boolean;
  qualityPreset: UiQualityPreset;
  intensity: number;
  accentColor: string;
  glowRgb: string;
  /** Viewport-relative disc center & radius for 'arc' and 'orbital' variants */
  centerX?: number;
  centerY?: number;
  radiusPx?: number;
  className?: string;
  testId?: string;
}

export interface NveSpectrumRuntimeDiagnostics {
  variant: NveSpectrumVariant;
  styleMode: NveSpectrumStyle;
  active: boolean;
  frameCount: number;
  readOkCount: number;
  lastBinCount: number;
  lastRawBinCount: number;
  lastNonZeroBins: number;
  lastMaxVal: number;
  lastAvgVal: number;
  lastMinNorm: number;
  lastMaxNorm: number;
  lastFluidMaxNorm: number;
  lastVariance: number;
  saturatedBins: number;
  lastReason: string | null;
  canvasWidth: number;
  canvasHeight: number;
  baseRadiusPx: number;
  renderedBarCount?: number;
  lastBarRightEdgePx?: number;
  rightQuarterNonZeroBins?: number;
}

/**
 * Bounded, read-only Canvas spectrum visualizer supporting 3 styles ('bars', 'fluid', 'hybrid')
 * across Mode A (horizontal), Mode B (continuous outer Focus arc), and Mode C (complete 360° Orbital ring).
 * Sound Wave ('bars') and Sound Fluid ('fluid') maintain independent temporal & spatial motion
 * characteristics calibrated to NỐT v1.2.0 Stable.
 */
export function NveSpectrumCanvas({
  variant,
  styleMode = 'bars',
  visible,
  isPlaying,
  spectrumEnabled,
  pureAudioRequested,
  isHidden,
  reducedMotion,
  qualityPreset,
  intensity,
  accentColor,
  glowRgb,
  centerX = 0,
  centerY = 0,
  radiusPx = 200,
  className = '',
  testId = 'nve-spectrum-canvas',
}: NveSpectrumCanvasProps) {
  const trackId = usePlaybackTrackId();
  const status = usePlaybackStatus();
  const stopped = status === 'idle' || status === 'ended' || status === 'error';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef(new Float32Array(0));
  const fluidSmoothedRef = useRef(new Float32Array(0));

  const barCount =
    variant === 'horizontal'
      ? qualityPreset === 'power-saver'
        ? 72
        : 160
      : variant === 'orbital-horizontal'
        ? qualityPreset === 'power-saver'
          ? 180
          : 360
        : variant === 'arc'
          ? qualityPreset === 'power-saver'
            ? 136
            : 260
          : qualityPreset === 'power-saver'
            ? 160
            : 360;

  const latestRef = useRef({
    styleMode,
    isPlaying,
    spectrumEnabled,
    pureAudioRequested,
    isHidden,
    reducedMotion,
    intensity,
    accentColor,
    glowRgb,
    centerX,
    centerY,
    radiusPx,
    barCount,
  });
  latestRef.current = {
    styleMode,
    isPlaying,
    spectrumEnabled,
    pureAudioRequested,
    isHidden,
    reducedMotion,
    intensity,
    accentColor,
    glowRgb,
    centerX,
    centerY,
    radiusPx,
    barCount,
  };

  useLayoutEffect(() => {
    continuousSpectrumState.syncPlayback(trackId, stopped);
    const canvas = canvasRef.current;
    if (!canvas || !visible) {
      return;
    }

    const { session, release } = continuousSpectrumState.acquire();
    const seed = continuousSpectrumState.seed(barCount, variant);
    smoothedRef.current = seed.bands;
    fluidSmoothedRef.current = seed.fluid;

    let rafId = 0;
    let active = true;
    let frameCount = 0;
    let readOkCount = 0;

    const drawFrame = () => {
      if (!active) return;

      const props = latestRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const sample = session.sample(playerActions, {
        isPlaying: props.isPlaying,
        spectrumEnabled: props.spectrumEnabled,
        pureAudioRequested: props.pureAudioRequested,
        isHidden: props.isHidden,
        reducedMotion: props.reducedMotion,
      });

      const raw = session.getBuffer();
      const clampedIntensity = Math.max(0.15, Math.min(1, props.intensity));
      const smoothed = smoothedRef.current;
      const fluidSmoothed = fluidSmoothedRef.current;
      let hasResidual = false;
      let nonZeroBins = 0;
      let maxVal = 0;
      let sumVal = 0;
      let minNorm = 1;
      let maxNorm = 0;
      let fluidMaxNorm = 0;
      let sumSqNorm = 0;
      let sumNorm = 0;
      let saturatedBins = 0;

      // A layout handoff can precede the next FFT read. Paint the saved envelope at full level.
      const keepSeed = frameCount === 0 && props.isPlaying && !sample.available;
      for (let i = 0; i < props.barCount; i += 1) {
        let targetVal = 0;
        if (sample.available && sample.binCount > 0) {
          let t0: number;
          let t1: number;
          if (variant === 'orbital-horizontal') {
            const mirrored = computeMirroredSpectrumNormRange(i, props.barCount);
            t0 = mirrored.t0;
            t1 = mirrored.t1;
          } else {
            // For 360° Orbital, fold spectrum symmetrically so 12 o'clock has zero seam
            const half = Math.max(1, props.barCount / 2);
            const normPos =
              variant === 'orbital'
                ? i <= half
                  ? i / half
                  : (props.barCount - i) / half
                : i / Math.max(1, props.barCount - 1);
            const span = 1 / Math.max(1, variant === 'orbital' ? half : props.barCount);
            t0 = Math.max(0, normPos);
            t1 = Math.min(1, normPos + span);
          }

          const sampled = sampleInterpolatedSpectrumBar(
            raw,
            sample.binCount,
            t0,
            t1,
            clampedIntensity,
          );
          if (sampled.rawPeak > 0) nonZeroBins += 1;
          if (sampled.rawPeak > maxVal) maxVal = sampled.rawPeak;
          sumVal += sampled.rawPeak;
          targetVal =
            variant === 'orbital-horizontal'
              ? Math.min(1, sampled.normalized * (1 + t0 * 0.42))
              : variant === 'arc'
                ? sampled.normalized < 0.025
                  ? 0
                  : Math.min(1, Math.pow(sampled.normalized, 0.80))
                : sampled.normalized;
          if (targetVal < minNorm) minNorm = targetVal;
          if (targetVal > maxNorm) maxNorm = targetVal;
          if (targetVal >= 0.96) saturatedBins += 1;
        }

        // Sound Wave (bars): crisp rhythmic v1.2.0 attack/release
        const prev = smoothed[i] ?? 0;
        const coeff =
          variant === 'orbital' || variant === 'orbital-horizontal'
            ? targetVal > prev
              ? 0.68
              : 0.24
            : variant === 'arc'
              ? targetVal > prev
                ? 0.68
                : 0.20
              : targetVal > prev
                ? 0.56
                : 0.18;
        const next = keepSeed ? prev : prev + (targetVal - prev) * coeff;
        smoothed[i] = next < 0.004 ? 0 : next;
        sumNorm += smoothed[i];
        sumSqNorm += smoothed[i] * smoothed[i];

        // Sound Fluid (fluid): organic, continuous temporal envelope
        const prevFluid = fluidSmoothed[i] ?? 0;
        const fluidCoeff =
          variant === 'horizontal'
            ? targetVal > prevFluid
              ? 0.34
              : 0.12
            : targetVal > prevFluid
              ? 0.38
              : 0.13;
        const nextFluid = keepSeed ? prevFluid : prevFluid + (targetVal - prevFluid) * fluidCoeff;
        fluidSmoothed[i] = nextFluid < 0.004 ? 0 : nextFluid;
        if (fluidSmoothed[i] > fluidMaxNorm) fluidMaxNorm = fluidSmoothed[i];

        if (smoothed[i] > 0 || fluidSmoothed[i] > 0) hasResidual = true;
      }

      if (props.spectrumEnabled && !props.pureAudioRequested && !props.reducedMotion && !props.isHidden) {
        continuousSpectrumState.publish(variant, smoothed, fluidSmoothed, maxVal, performance.now());
      }
      const ringGeom = computeSpectrumRingGeometry(variant, props.radiusPx);
      frameCount += 1;
      if (sample.available) readOkCount += 1;

      const horizLayout =
        variant === 'orbital-horizontal'
          ? computeHorizontalBarLayout(width, props.barCount, 1.6, 1.8, 48)
          : variant === 'horizontal'
            ? computeHorizontalBarLayout(width, props.barCount, 1.5, 2.2, 36)
            : null;
      const rightStartIdx = Math.floor(props.barCount * 0.75);
      let rightQuarterNonZeroBins = 0;
      for (let idx = rightStartIdx; idx < props.barCount; idx += 1) {
        if ((smoothed[idx] ?? 0) > 0) rightQuarterNonZeroBins += 1;
      }

      if (typeof window !== 'undefined' && frameCount % 15 === 1) {
        const meanNorm = props.barCount > 0 ? sumNorm / props.barCount : 0;
        const variance =
          props.barCount > 0 ? Math.max(0, sumSqNorm / props.barCount - meanNorm * meanNorm) : 0;
        const diagMap = ((window as unknown as Record<string, unknown>).__NVE_SPECTRUM_DIAG__ ??=
          {}) as Record<string, NveSpectrumRuntimeDiagnostics>;
        diagMap[variant] = {
          variant,
          styleMode: props.styleMode,
          active: true,
          frameCount,
          readOkCount,
          lastBinCount: sample.binCount,
          lastRawBinCount: sample.rawBinCount,
          lastNonZeroBins: nonZeroBins,
          lastMaxVal: maxVal,
          lastAvgVal: props.barCount > 0 ? Math.round(sumVal / props.barCount) : 0,
          lastMinNorm: Number((nonZeroBins > 0 ? minNorm : 0).toFixed(3)),
          lastMaxNorm: Number(maxNorm.toFixed(3)),
          lastFluidMaxNorm: Number(fluidMaxNorm.toFixed(3)),
          lastVariance: Number(variance.toFixed(4)),
          saturatedBins,
          lastReason: sample.reason,
          canvasWidth: width,
          canvasHeight: height,
          baseRadiusPx: ringGeom.baseRadiusPx,
          renderedBarCount: horizLayout?.renderBars ?? props.barCount,
          lastBarRightEdgePx: horizLayout ? Number(horizLayout.lastBarRightEdgePx.toFixed(2)) : width,
          rightQuarterNonZeroBins,
        };
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!props.spectrumEnabled || props.pureAudioRequested || props.reducedMotion) {
        return;
      }
      if (!sample.available && !hasResidual) {
        if (variant === 'orbital' && props.spectrumEnabled && !props.pureAudioRequested) {
          ctx.save();
          ctx.strokeStyle = `rgba(${props.glowRgb}, 0.24)`;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(props.centerX, props.centerY, ringGeom.baseRadiusPx, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Suspend RAF loop cleanly when idle/hidden/paused and residual energy has decayed
        if (props.isPlaying && !props.isHidden && props.spectrumEnabled && !props.pureAudioRequested && !props.reducedMotion) {
          rafId = requestAnimationFrame(drawFrame);
        }
        return;
      }
      if (!props.isHidden && props.spectrumEnabled && !props.pureAudioRequested && !props.reducedMotion && (props.isPlaying || hasResidual)) {
        rafId = requestAnimationFrame(drawFrame);
      }

      const drawBars = props.styleMode === 'bars' || props.styleMode === 'hybrid';
      const drawFluid = props.styleMode === 'fluid' || props.styleMode === 'hybrid';

      ctx.save();
      ctx.strokeStyle = props.accentColor;
      ctx.fillStyle = `rgba(${props.glowRgb}, 0.86)`;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (variant === 'orbital-horizontal') {
        const axisY = props.centerY > 0 ? props.centerY : height * 0.43;
        const maxExtend = Math.min(Math.round(height * 0.17), 136) * clampedIntensity;
        const { renderBars, barWidth, gap } = horizLayout!;

        // Crisp, distinct mirrored vertical energy bars spanning full width symmetrically
        for (let i = 0; i < renderBars; i += 1) {
          const exactIdx = (i / Math.max(1, renderBars - 1)) * (props.barCount - 1);
          const lo = Math.floor(exactIdx);
          const hi = Math.min(props.barCount - 1, lo + 1);
          const frac = exactIdx - lo;
          const mag = (smoothed[lo] ?? 0) * (1 - frac) + (smoothed[hi] ?? 0) * frac;
          const halfH = Math.max(1.5, mag * maxExtend);
          const x = i * (barWidth + gap);
          ctx.globalAlpha = 0.28 + mag * 0.66;
          ctx.fillRect(x, axisY - halfH, barWidth, halfH * 2);
        }
      } else if (variant === 'horizontal') {
        const { renderBars, barWidth, gap } = horizLayout!;
        const maxBarH = Math.max(12, height - 4);

        if (drawBars) {
          const barAlphaScale = props.styleMode === 'hybrid' ? 0.55 : 1;
          for (let i = 0; i < renderBars; i += 1) {
            const exactIdx = (i / Math.max(1, renderBars - 1)) * (props.barCount - 1);
            const lo = Math.floor(exactIdx);
            const hi = Math.min(props.barCount - 1, lo + 1);
            const frac = exactIdx - lo;
            const mag = (smoothed[lo] ?? 0) * (1 - frac) + (smoothed[hi] ?? 0) * frac;
            const barH = Math.max(3, mag * maxBarH);
            const x = i * (barWidth + gap);
            const y = height - barH;
            ctx.globalAlpha = (0.42 + mag * 0.58) * barAlphaScale;
            ctx.fillRect(x, y, barWidth, barH);
          }
        }
        if (drawFluid) {
          const knots = computeFluidWaveContour(fluidSmoothed, 48, false);
          ctx.beginPath();
          for (let i = 0; i < knots.length; i += 1) {
            const mag = knots[i] ?? 0;
            const t = i / Math.max(1, knots.length - 1);
            const x = t * width;
            const y = height - Math.max(3, mag * maxBarH);
            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              const prevMag = knots[i - 1] ?? 0;
              const prevX = ((i - 1) / Math.max(1, knots.length - 1)) * width;
              const prevY = height - Math.max(3, prevMag * maxBarH);
              const mx = (prevX + x) * 0.5;
              const my = (prevY + y) * 0.5;
              ctx.quadraticCurveTo(prevX, prevY, mx, my);
            }
          }
          ctx.globalAlpha = 0.9;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      } else {
        const isOrbital = variant === 'orbital';
        const baseR = ringGeom.baseRadiusPx;
        const maxExtend = ringGeom.maxExtendPx * clampedIntensity;

        if (isOrbital) {
          ctx.globalAlpha = 0.28;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(props.centerX, props.centerY, baseR - 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (drawBars) {
          const barAlphaScale = props.styleMode === 'hybrid' ? 0.52 : 1;
          ctx.lineWidth = isOrbital ? 2.4 : 2.8;
          for (let i = 0; i < props.barCount; i += 1) {
            const t = isOrbital ? i / props.barCount : i / Math.max(1, props.barCount - 1);
            const angle = ringGeom.startAngle + t * (ringGeom.endAngle - ringGeom.startAngle);
            const mag = smoothed[i] ?? 0;
            const len = 3 + mag * maxExtend;
            const x1 = props.centerX + Math.cos(angle) * baseR;
            const y1 = props.centerY + Math.sin(angle) * baseR;
            const x2 = props.centerX + Math.cos(angle) * (baseR + len);
            const y2 = props.centerY + Math.sin(angle) * (baseR + len);
            ctx.globalAlpha = (0.38 + mag * 0.6) * barAlphaScale;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }
        }

        if (drawFluid) {
          const fluidKnots = computeFluidWaveContour(
            fluidSmoothed,
            isOrbital ? 64 : 48,
            isOrbital,
          );
          const pts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i < fluidKnots.length; i += 1) {
            const t = isOrbital
              ? i / fluidKnots.length
              : i / Math.max(1, fluidKnots.length - 1);
            const angle = ringGeom.startAngle + t * (ringGeom.endAngle - ringGeom.startAngle);
            const mag = fluidKnots[i] ?? 0;
            const r = baseR + 4 + mag * maxExtend;
            pts.push({
              x: props.centerX + Math.cos(angle) * r,
              y: props.centerY + Math.sin(angle) * r,
            });
          }
          if (pts.length > 2) {
            ctx.beginPath();
            if (isOrbital) {
              const firstMidX = (pts[pts.length - 1].x + pts[0].x) * 0.5;
              const firstMidY = (pts[pts.length - 1].y + pts[0].y) * 0.5;
              ctx.moveTo(firstMidX, firstMidY);
              for (let i = 0; i < pts.length; i += 1) {
                const curr = pts[i];
                const next = pts[(i + 1) % pts.length];
                ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
              }
              ctx.closePath();
              ctx.globalAlpha = 0.14;
              ctx.fill();
            } else {
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let i = 1; i < pts.length; i += 1) {
                const prev = pts[i - 1];
                const curr = pts[i];
                ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
              }
            }
            ctx.globalAlpha = 0.92;
            ctx.lineWidth = isOrbital ? 3.0 : 2.6;
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    };

    drawFrame();

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!active) return;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      });
      resizeObserver.observe(canvas);
    }

    return () => {
      active = false;
      resizeObserver?.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      release();
    };
  }, [trackId, stopped, visible, variant, styleMode, barCount, isPlaying, isHidden, spectrumEnabled, pureAudioRequested, reducedMotion]);

  if (!visible) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      data-testid={testId}
      data-variant={variant}
      data-style-mode={styleMode}
      data-telemetry-allowed={
        spectrumEnabled && !pureAudioRequested && !reducedMotion ? 'true' : 'false'
      }
      aria-hidden="true"
      className={`pointer-events-none ${className}`}
    />
  );
}
