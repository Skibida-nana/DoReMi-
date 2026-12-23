export const PHYSICAL_33_RPM_DURATION_SEC = 1.8;
export const BASE_VINYL_SPIN_DURATION_SEC = PHYSICAL_33_RPM_DURATION_SEC;

export interface AdaptiveRotationInput {
  bpm?: number | null;
  durationSec?: number | null;
  mode?: 'standard' | 'focus' | 'orbital';
}

/**
 * Resolves physical 33⅓ RPM turntable rotation duration (1.8 seconds per revolution)
 * for Focus Vinyl and Orbital modes, while keeping motion continuity helpers intact.
 */
export function resolveAdaptiveSpinDurationSec(_input: AdaptiveRotationInput): number {
  return PHYSICAL_33_RPM_DURATION_SEC;
}

/**
 * Converts target spin duration (sec/rev) into a Web Animations API playbackRate
 * relative to PHYSICAL_33_RPM_DURATION_SEC so speed changes never reset angle.
 */
export function computeSpinPlaybackRate(targetDurationSec: number): number {
  if (!Number.isFinite(targetDurationSec) || targetDurationSec <= 0) {
    return 1;
  }
  return Math.max(0.4, Math.min(2.0, PHYSICAL_33_RPM_DURATION_SEC / targetDurationSec));
}
