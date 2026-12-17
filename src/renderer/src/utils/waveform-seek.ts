export interface RawWaveformBin {
  min: number;
  max: number;
  rms: number;
}

const MAX_WAVEFORM_CACHE_ENTRIES = 48;

export function buildWaveformCacheKey(
  trackId: string,
  modifiedAtMs?: number | null,
  fileSizeBytes?: number | null,
): string {
  return `${trackId}::${modifiedAtMs ?? 'na'}::${fileSizeBytes ?? 'na'}`;
}

export class BoundedWaveformCache {
  private map = new Map<string, number[]>();
  private maxEntries: number;

  constructor(maxEntries = MAX_WAVEFORM_CACHE_ENTRIES) {
    this.maxEntries = Math.max(4, maxEntries);
  }

  get(key: string): number[] | undefined {
    const val = this.map.get(key);
    if (val !== undefined) {
      // Refresh LRU order
      this.map.delete(key);
      this.map.set(key, val);
    }
    return val;
  }

  set(key: string, bars: number[]): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) {
        this.map.delete(oldest);
      }
    }
    this.map.set(key, bars);
  }

  size(): number {
    return this.map.size;
  }
}

export const sharedWaveformCache = new BoundedWaveformCache(MAX_WAVEFORM_CACHE_ENTRIES);

export function computeAdaptiveWaveformBarCount(widthPx: number): number {
  if (!Number.isFinite(widthPx) || widthPx <= 0) return 84;
  return Math.max(48, Math.min(132, Math.floor(widthPx / 4.5)));
}

export function computeSeekTimeFromPointer(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  durationSec: number,
): number {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || !Number.isFinite(rectWidth) || rectWidth <= 0) {
    return 0;
  }
  const ratio = Math.max(0, Math.min(1, (clientX - rectLeft) / rectWidth));
  return ratio * durationSec;
}

/**
 * Downsamples genuine whole-track waveformBins into `targetBars` normalized `[0.12..1.0]` amplitudes,
 * preserving quiet vs energetic musical passages without flattening all peaks.
 */
export function downsampleWaveformBins(
  bins: readonly RawWaveformBin[],
  targetBars: number,
): number[] {
  const count = Math.max(1, Math.round(targetBars));
  if (!bins || bins.length === 0) {
    return [];
  }
  const rawValues = new Float32Array(count);
  let maxVal = 0;
  const ratio = bins.length / count;

  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.min(bins.length, Math.ceil((i + 1) * ratio)));
    let peak = 0;
    let rmsSum = 0;
    let n = 0;
    for (let j = start; j < end; j += 1) {
      const b = bins[j];
      if (!b) continue;
      const p = Math.max(Math.abs(b.min || 0), Math.abs(b.max || 0));
      if (p > peak) peak = p;
      rmsSum += Math.max(0, b.rms || 0);
      n += 1;
    }
    const rmsAvg = n > 0 ? rmsSum / n : 0;
    const blended = 0.68 * peak + 0.32 * rmsAvg;
    rawValues[i] = blended;
    if (blended > maxVal) maxVal = blended;
  }

  const norm = maxVal > 0.001 ? maxVal : 1;
  const result: number[] = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const normalized = Math.pow(Math.min(1, rawValues[i] / norm), 0.78);
    result[i] = Math.max(0.12, Math.min(1, normalized));
  }
  return result;
}
