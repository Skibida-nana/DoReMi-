import type { AudioLabSettings, EqSlotConfig } from './audio-dsp';
import type { PlaybackTransitionSettings } from './stage5';
import type { ReplayGainSettings, TrackReplayGainMetadata } from './stage6';

export const NALI_DSP_VERSION = 1 as const;
export const NALI_SPECTRUM_BINS = 32;

/** Project the active Audio Lab slot before sending. Presets and inactive slots stay in the UI. */
export interface NaliDspSettings {
  version: typeof NALI_DSP_VERSION;
  revision: number;
  audioLab: Pick<AudioLabSettings, 'enabled' | 'spectrumEnabled'> & { slot: EqSlotConfig };
  replayGain: ReplayGainSettings;
  trackReplayGain: TrackReplayGainMetadata | null;
  volume: number;
  muted: boolean;
  transition: PlaybackTransitionSettings;
}

export interface NaliDspState {
  version: typeof NALI_DSP_VERSION;
  generation: number;
  revision: number;
  /** Target scalar gain, before EQ and the frame-based fade envelope. */
  digitalGain: number;
  dspBypassed: boolean;
  pureAudio: boolean;
}

export interface VisualizationFrame {
  version: typeof NALI_DSP_VERSION;
  generation: number;
  sequence: number;
  sampleRateHz: number;
  peak: number;
  rms: number;
  /** Linear magnitudes, ascending in frequency, with DC excluded. */
  spectrum: number[];
}
