import { useSyncExternalStore } from 'react';
import type { TelemetryFrame } from './contracts';

let currentTimeSec = 0;
let currentFrame: TelemetryFrame | null = null;
let spectrumAllowed = false;
const listeners = new Set<() => void>();

export function updateTauriTelemetryState(
  frame: TelemetryFrame | null,
  timeSec: number,
  isPlaying: boolean,
  pureAudio: boolean,
): void {
  currentFrame = frame;
  currentTimeSec = Number.isFinite(timeSec) ? timeSec : 0;
  spectrumAllowed = isPlaying && !pureAudio && frame !== null && frame.spectrum64.length > 0;
  listeners.forEach((fn) => fn());
}

export function usePlaybackTimeSeconds(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentTimeSec,
    () => currentTimeSec,
  );
}

export const playerActions = {
  readSpectrumData(target: Uint8Array): boolean {
    if (!spectrumAllowed || !currentFrame) {
      target.fill(0);
      return false;
    }
    const src = currentFrame.spectrum64;
    if (!src || src.length === 0) {
      target.fill(0);
      return false;
    }
    // Check strict silence
    let maxVal = 0;
    for (let i = 0; i < src.length; i += 1) {
      if (src[i] > maxVal) maxVal = src[i];
    }
    if (maxVal <= 1e-6) {
      target.fill(0);
      return false;
    }
    // Map 64 perceptual FFT bands smoothly onto target length (up to 256)
    const dstLen = target.length;
    for (let i = 0; i < dstLen; i += 1) {
      const pos = dstLen > 1 ? (i / (dstLen - 1)) * (src.length - 1) : 0;
      const lo = Math.floor(pos);
      const hi = Math.min(src.length - 1, lo + 1);
      const frac = pos - lo;
      const val = src[lo] * (1 - frac) + src[hi] * frac;
      target[i] = Math.min(255, Math.max(0, Math.round(val * 255)));
    }
    return true;
  },
  getAnalyserBinCount(): number {
    return spectrumAllowed ? 64 : 0;
  },
};
