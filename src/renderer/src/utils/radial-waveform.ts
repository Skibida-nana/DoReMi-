import { clampUnit } from './circular-progress';

export interface RadialWaveformBarSegment {
  index: number;
  ratio: number;
  angleDeg: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  amplitude: number;
}

/**
 * Computes radial waveform bar segments distributed evenly along an SVG arc
 * `[startAngleDeg, endAngleDeg]` centered at `(centerX, centerY)` with base radius `radiusSvg`.
 * Pure math, zero DOM dependency, safe for Node unit tests and SVG rendering.
 */
export function computeRadialWaveformSegments(input: {
  bars: readonly number[];
  centerX: number;
  centerY: number;
  radiusSvg: number;
  startAngleDeg: number;
  endAngleDeg: number;
  targetBarCount?: number;
  minBarLengthSvg?: number;
  maxBarLengthSvg?: number;
}): RadialWaveformBarSegment[] {
  const { bars, centerX, centerY, radiusSvg, startAngleDeg, endAngleDeg } = input;
  if (!bars || bars.length === 0 || !Number.isFinite(radiusSvg) || radiusSvg <= 0) {
    return [];
  }

  const count = Math.max(16, Math.min(96, Math.round(input.targetBarCount ?? 64)));
  const minLen = Math.max(1.5, input.minBarLengthSvg ?? 3.5);
  const maxLen = Math.max(minLen + 2, input.maxBarLengthSvg ?? 18);
  const sweepDeg = endAngleDeg - startAngleDeg;
  const segments: RadialWaveformBarSegment[] = new Array(count);

  for (let i = 0; i < count; i += 1) {
    const ratio = count > 1 ? i / (count - 1) : 0;
    const srcIdx = Math.min(bars.length - 1, Math.floor(ratio * bars.length));
    const amp = clampUnit(bars[srcIdx] ?? 0.2);
    const barLen = minLen + amp * (maxLen - minLen);
    const angleDeg = startAngleDeg + ratio * sweepDeg;
    const angleRad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    // Extend symmetrically slightly inward and predominantly outward from the arc rim
    const rInner = radiusSvg - barLen * 0.25;
    const rOuter = radiusSvg + barLen * 0.75;

    segments[i] = {
      index: i,
      ratio,
      angleDeg,
      x1: centerX + rInner * cos,
      y1: centerY + rInner * sin,
      x2: centerX + rOuter * cos,
      y2: centerY + rOuter * sin,
      amplitude: amp,
    };
  }

  return segments;
}

/**
 * Computes next seek time from keyboard navigation on a circular/radial seekbar.
 */
export function computeKeyboardSeekTime(input: {
  key: string;
  shiftKey?: boolean;
  currentTimeSec: number;
  durationSec: number;
}): number | null {
  const { key, shiftKey = false, currentTimeSec, durationSec } = input;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return null;
  const safeCur = Math.max(0, Math.min(durationSec, Number.isFinite(currentTimeSec) ? currentTimeSec : 0));
  const step = shiftKey ? 15 : 5;

  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return Math.min(durationSec, safeCur + step);
    case 'ArrowLeft':
    case 'ArrowDown':
      return Math.max(0, safeCur - step);
    case 'Home':
      return 0;
    case 'End':
      return durationSec;
    case 'PageUp':
      return Math.min(durationSec, safeCur + 15);
    case 'PageDown':
      return Math.max(0, safeCur - 15);
    default:
      return null;
  }
}
