export const NATIVE_AUDIO_PROTOCOL_VERSION = 1 as const;

/** Monotonic, positive safe integer within the owning renderer session. */
export type PlaybackGeneration = number;
export type OutputMode = 'shared' | 'exclusive';
export type FallbackPolicy = 'stop' | 'shared';
export type CapabilityStatus = 'planned' | 'implemented' | 'verified' | 'unsupported';
export type SourceCodec = 'FLAC' | 'ALAC' | 'WAV_PCM';
export type VerificationLevel =
  | 'SOURCE_BYTES_VERIFIED'
  | 'PCM_BIT_EXACT_VERIFIED'
  | 'DSP_BYPASS_VERIFIED'
  | 'NATIVE_FORMAT_MATCH'
  | 'EXCLUSIVE_PATH_ACTIVE'
  | 'HARDWARE_OUTPUT_NOT_VERIFIED'
  | 'HARDWARE_OUTPUT_VERIFIED'
  | 'BIT_PERFECT_UNAVAILABLE'
  | 'UNKNOWN';

export interface NativePcmFormat {
  sampleRateHz: number;
  channels: number;
  channelMask: number;
  sampleType: 'signed-int' | 'float';
  validBits: 16 | 24 | 32;
  containerBits: 16 | 24 | 32;
}

export interface OutputDeviceInfo {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface NativeAudioCapabilities {
  protocolVersion: typeof NATIVE_AUDIO_PROTOCOL_VERSION;
  enabled: boolean;
  codecs: Record<SourceCodec, CapabilityStatus>;
  outputModes: Record<OutputMode, CapabilityStatus>;
  pureAudio: CapabilityStatus;
  dsp?: CapabilityStatus;
}

export type NativeAudioErrorCode =
  | 'DISABLED' | 'PROTOCOL_MISMATCH' | 'INVALID_REQUEST' | 'STALE_GENERATION' | 'BUSY'
  | 'INVALID_STATE' | 'SOURCE_NOT_FOUND' | 'SOURCE_NOT_LOCAL' | 'SOURCE_IO'
  | 'UNSUPPORTED_FORMAT' | 'CORRUPT_SOURCE' | 'SEEK_FAILED' | 'DEVICE_NOT_FOUND'
  | 'DEVICE_IN_USE' | 'DEVICE_INVALIDATED' | 'OUTPUT_FORMAT_UNSUPPORTED' | 'OUTPUT_FAILED'
  | 'PURE_AUDIO_CONFLICT' | 'TIMEOUT' | 'PROCESS_FAILURE';

export interface SignalPathSnapshot {
  generation: PlaybackGeneration;
  codec: SourceCodec | null;
  pcm: NativePcmFormat | null;
  dspBypassed: boolean;
  /** Target scalar gain before EQ and the frame-based fade envelope. */
  digitalGain: number;
  requestedOutputMode: OutputMode;
  activeOutputMode: OutputMode | null;
  outputFormat: NativePcmFormat | null;
  deviceId: string | null;
  pureAudio: boolean;
  verification: VerificationLevel[];
  fallbackReason: NativeAudioErrorCode | null;
}

export interface NativeAudioState {
  generation: PlaybackGeneration | null;
  status: 'idle' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';
  positionSeconds: number;
  durationSeconds: number | null;
}

export interface NativeAudioCommands {
  open: { trackId: string };
  load: { trackId: string };
  play: undefined;
  pause: undefined;
  resume: undefined;
  seek: { positionSeconds: number };
  stop: undefined;
  setOutputMode: { mode: OutputMode; fallbackPolicy: FallbackPolicy };
  selectOutputDevice: { deviceId: string | null };
  setPureAudio: { enabled: boolean };
  setDsp: NaliDspSettings;
  queryDsp: undefined;
  queryVisualization: undefined;
  listOutputDevices: undefined;
  queryState: undefined;
  querySignalPath: undefined;
  queryCapabilities: undefined;
}

export interface NativeAudioResults {
  open: NativeAudioState;
  load: NativeAudioState;
  play: NativeAudioState;
  pause: NativeAudioState;
  resume: NativeAudioState;
  seek: NativeAudioState;
  stop: NativeAudioState;
  setOutputMode: NativeAudioState;
  selectOutputDevice: NativeAudioState;
  setPureAudio: NativeAudioState;
  setDsp: NaliDspState;
  queryDsp: NaliDspState;
  queryVisualization: VisualizationFrame | null;
  listOutputDevices: OutputDeviceInfo[];
  queryState: NativeAudioState;
  querySignalPath: SignalPathSnapshot | null;
  queryCapabilities: NativeAudioCapabilities;
}

export type NativeAudioCommand = keyof NativeAudioCommands;
type DspCommand = 'setDsp' | 'queryDsp' | 'queryVisualization';
type GenerationalCommand = 'open' | 'load' | 'play' | 'pause' | 'resume' | 'seek' | 'stop'
  | DspCommand;
export type NativeAudioRequest<C extends NativeAudioCommand = Exclude<NativeAudioCommand, DspCommand>> = {
  [K in C]: { version: typeof NATIVE_AUDIO_PROTOCOL_VERSION; command: K } &
  (K extends GenerationalCommand ? { generation: PlaybackGeneration } : { generation?: never }) &
  (NativeAudioCommands[K] extends undefined ? { payload?: never } : { payload: NativeAudioCommands[K] });
}[C];
export type ExtendedNativeAudioRequest = NativeAudioRequest<NativeAudioCommand>;

export type NativeAudioResponse<C extends NativeAudioCommand = NativeAudioCommand> =
  | { ok: true; result: NativeAudioResults[C] }
  | { ok: false; code: NativeAudioErrorCode };

interface NativeAudioPlaybackEvents {
  ready: NativeAudioState;
  playing: NativeAudioState;
  paused: NativeAudioState;
  position: NativeAudioState;
  duration: NativeAudioState;
  ended: NativeAudioState;
  buffering: NativeAudioState;
  seekCompleted: NativeAudioState;
  outputModeChanged: SignalPathSnapshot;
  error: { code: NativeAudioErrorCode };
}

export type NativeAudioEvent =
  | { [K in keyof NativeAudioPlaybackEvents]: {
    version: typeof NATIVE_AUDIO_PROTOCOL_VERSION;
    type: K;
    generation: PlaybackGeneration;
    data: NativeAudioPlaybackEvents[K];
  } }[keyof NativeAudioPlaybackEvents]
  | { version: typeof NATIVE_AUDIO_PROTOCOL_VERSION; type: 'deviceChanged'; generation: null; data: OutputDeviceInfo[] }
  | { version: typeof NATIVE_AUDIO_PROTOCOL_VERSION; type: 'processFailure'; generation: PlaybackGeneration | null;
    data: { code: 'PROCESS_FAILURE' | 'TIMEOUT' } };
import type { NaliDspSettings, NaliDspState, VisualizationFrame } from './nali-dsp';

