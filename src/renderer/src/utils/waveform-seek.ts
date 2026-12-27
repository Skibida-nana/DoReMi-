import { buildTrackMediaUrl } from '../../../shared/contracts/media-protocol';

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

const MAX_WEBAUDIO_DECODE_BYTES = 150 * 1024 * 1024;
const inflightWebAudioWaveforms = new Map<string, Promise<number[] | null>>();

export function extractTimeDomainWaveformBins(
  channelData: Float32Array,
  targetBins = 256,
): RawWaveformBin[] {
  const len = channelData.length;
  if (len === 0 || targetBins <= 0) return [];
  const count = Math.min(targetBins, len);
  const step = len / count;
  const bins: RawWaveformBin[] = new Array(count);

  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.min(len, Math.floor((i + 1) * step)));
    const stride = Math.max(1, Math.floor((end - start) / 64));
    let min = 1;
    let max = -1;
    let sumSq = 0;
    let samples = 0;
    for (let j = start; j < end; j += stride) {
      const s = channelData[j] ?? 0;
      if (s < min) min = s;
      if (s > max) max = s;
      sumSq += s * s;
      samples += 1;
    }
    if (samples === 0) {
      bins[i] = { min: 0, max: 0, rms: 0 };
    } else {
      bins[i] = { min, max, rms: Math.sqrt(sumSq / samples) };
    }
  }
  return bins;
}

export async function decodeTrackWaveformViaWebAudio(
  trackId: string,
  fileSizeBytes?: number | null,
): Promise<number[] | null> {
  if (!trackId || typeof window === 'undefined' || typeof fetch === 'undefined') {
    return null;
  }
  if (fileSizeBytes && fileSizeBytes > MAX_WEBAUDIO_DECODE_BYTES) {
    return null;
  }
  const existing = inflightWebAudioWaveforms.get(trackId);
  if (existing) return existing;

  const task = (async (): Promise<number[] | null> => {
    const tauriPeakApi = (
      window as unknown as {
        losslessApi?: { getTrackWaveformPeaks?: (id: string, bins: number) => Promise<number[]> };
      }
    ).losslessApi?.getTrackWaveformPeaks;
    if (tauriPeakApi) {
      try {
        const peaks = await tauriPeakApi(trackId, 256);
        return Array.isArray(peaks) && peaks.length > 0 ? peaks : null;
      } catch {
        return null;
      }
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    let ctx: AudioContext | null = null;
    try {
      const url = buildTrackMediaUrl(trackId);
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > MAX_WEBAUDIO_DECODE_BYTES) {
        return null;
      }
      ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arr);
      const channel = decoded.getChannelData(0);
      const rawBins = extractTimeDomainWaveformBins(channel, 256);
      if (rawBins.length === 0) return null;
      return downsampleWaveformBins(rawBins, 256);
    } catch {
      return null;
    } finally {
      if (ctx) {
        void ctx.close().catch(() => {});
      }
      inflightWebAudioWaveforms.delete(trackId);
    }
  })();

  inflightWebAudioWaveforms.set(trackId, task);
  return task;
}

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
