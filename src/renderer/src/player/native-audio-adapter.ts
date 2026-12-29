import {
  NATIVE_AUDIO_PROTOCOL_VERSION,
  type FallbackPolicy,
  type NativeAudioCapabilities,
  type NativeAudioCommand,
  type NativeAudioErrorCode,
  type NativeAudioEvent,
  type NativeAudioRequest,
  type NativeAudioResponse,
  type NativeAudioState,
  type OutputDeviceInfo,
  type OutputMode,
  type PlaybackGeneration,
  type SignalPathSnapshot,
  type VerificationLevel,
} from '../../../shared/types/native-audio';
import type { PlaybackTransitionSettings } from '../../../shared/types/stage5';
import type { AudioLabSettings } from '../../../shared/types/audio-dsp';
import type { ReplayGainSettings } from '../../../shared/types/stage6';
import {
  NALI_DSP_VERSION,
  type NaliDspSettings,
  type NaliDspState,
  type VisualizationFrame,
} from '../../../shared/types/nali-dsp';

export type PlaybackEngineMode = 'existing' | 'native';

export interface NativeAudioTransport {
  request<C extends NativeAudioCommand>(
    request: NativeAudioRequest<C>,
  ): Promise<NativeAudioResponse<C>>;
  subscribe(listener: (event: NativeAudioEvent) => void): () => void;
}

export interface NativeAudioRuntimeSnapshot {
  capabilities: NativeAudioCapabilities;
  requestedEngine: PlaybackEngineMode;
  activeEngine: PlaybackEngineMode;
  outputDevices: OutputDeviceInfo[];
  selectedDeviceId: string | null;
  requestedOutputMode: OutputMode;
  fallbackPolicy: FallbackPolicy;
  pureAudioRequested: boolean;
  pureAudioConflict: string | null;
  signalPath: SignalPathSnapshot | null;
  dspState: NaliDspState | null;
  visualizationFrame: VisualizationFrame | null;
  lastErrorCode: NativeAudioErrorCode | null;
  lastFallbackReason: string | null;
}

export const UNAVAILABLE_CAPABILITIES: NativeAudioCapabilities = {
  protocolVersion: NATIVE_AUDIO_PROTOCOL_VERSION,
  enabled: false,
  codecs: {
    FLAC: 'unsupported',
    ALAC: 'unsupported',
    WAV_PCM: 'unsupported',
  },
  outputModes: {
    shared: 'unsupported',
    exclusive: 'unsupported',
  },
  pureAudio: 'unsupported',
};

export function createBrowserNativeAudioTransport(): NativeAudioTransport | null {
  if (typeof window === 'undefined' || !window.losslessApi?.nativeAudioRequest) {
    return null;
  }
  const api = window.losslessApi;
  return {
    request: (req) => api.nativeAudioRequest!(req),
    subscribe: (listener) => api.onNativeAudioEvent?.(listener) ?? (() => {}),
  };
}

export function detectPureAudioConflict(params: {
  audioLab: AudioLabSettings;
  replayGain: ReplayGainSettings;
  transition: PlaybackTransitionSettings;
}): string | null {
  const reasons: string[] = [];
  if (params.audioLab.enabled) reasons.push('Equalizer DSP đang bật');
  if (params.replayGain.mode !== 'off') reasons.push('ReplayGain đang bật');
  if (params.transition.enabled) reasons.push('Fade chuyển bài đang bật');
  if (reasons.length === 0) return null;
  return `Pure Audio yêu cầu tắt ${reasons.join(', ')} để giữ digital gain = 1.0.`;
}

export function describeNativeErrorCode(code: NativeAudioErrorCode): string {
  switch (code) {
    case 'DISABLED':
      return 'Native Audio chưa được bật trong bản build này.';
    case 'SOURCE_NOT_LOCAL':
      return 'Native Audio chỉ hỗ trợ file nhạc cục bộ; dùng Existing Engine cho nguồn này.';
    case 'UNSUPPORTED_FORMAT':
      return 'Định dạng chưa được Rust Decoder hỗ trợ; chuyển về Existing Engine.';
    case 'DEVICE_IN_USE':
      return 'Thiết bị âm thanh đang bị ứng dụng khác chiếm ở chế độ Exclusive.';
    case 'DEVICE_INVALIDATED':
      return 'Thiết bị âm thanh đã ngắt kết nối hoặc thay đổi.';
    case 'DEVICE_NOT_FOUND':
      return 'Không tìm thấy thiết bị âm thanh đã chọn.';
    case 'OUTPUT_FORMAT_UNSUPPORTED':
      return 'Thiết bị không hỗ trợ định dạng PCM gốc ở chế độ Exclusive.';
    case 'PURE_AUDIO_CONFLICT':
      return 'Xung đột Pure Audio: hãy tắt EQ, ReplayGain và Fade trước khi bật.';
    case 'PROCESS_FAILURE':
      return 'Tiến trình Native Audio gặp sự cố và đã được cô lập an toàn.';
    case 'TIMEOUT':
      return 'Hết thời gian chờ phản hồi từ Native Audio.';
    default:
      return `Lỗi Native Audio (${code}).`;
  }
}

export function formatVerificationBadge(levels: readonly VerificationLevel[] | undefined): string {
  if (!levels || levels.length === 0) return 'Unknown';
  if (levels.includes('HARDWARE_OUTPUT_VERIFIED')) {
    return 'Hardware Output Verified';
  }
  if (levels.includes('EXCLUSIVE_PATH_ACTIVE') && levels.includes('NATIVE_FORMAT_MATCH')) {
    return 'Exclusive — Format Matched (Hardware Output Not Verified)';
  }
  if (levels.includes('BIT_PERFECT_UNAVAILABLE')) {
    return 'Shared Mode · Bit-Perfect Unavailable';
  }
  if (levels.includes('PCM_BIT_EXACT_VERIFIED')) {
    return 'PCM Verified — Hardware Output Not Verified';
  }
  return 'Hardware Output Not Verified';
}

/**
 * Renderer-side coordinator for the NRC-03/04 Native Audio Utility Process contract.
 * Enforces strictly monotonic PlaybackGeneration, rejects stale events, and maintains
 * a bounded playback position interpolator anchored to authoritative backend timestamps.
 */
export class NativeAudioAdapter {
  private capabilities: NativeAudioCapabilities = UNAVAILABLE_CAPABILITIES;
  private outputDevices: OutputDeviceInfo[] = [];
  private requestedEngine: PlaybackEngineMode = 'existing';
  private activeEngine: PlaybackEngineMode = 'existing';
  private selectedDeviceId: string | null = null;
  private requestedOutputMode: OutputMode = 'shared';
  private fallbackPolicy: FallbackPolicy = 'shared';
  private pureAudioRequested = false;
  private pureAudioConflict: string | null = null;
  private signalPath: SignalPathSnapshot | null = null;
  private dspState: NaliDspState | null = null;
  private visualizationFrame: VisualizationFrame | null = null;
  private dspRevision = 0;
  private stagedDspInput: Omit<NaliDspSettings, 'version' | 'revision'> | null = null;
  private dspInFlight = false;
  private dspDirty = false;
  private lastErrorCode: NativeAudioErrorCode | null = null;
  private lastFallbackReason: string | null = null;

  private generationCounter = 0;
  private activeGeneration: PlaybackGeneration | null = null;
  private backendState: NativeAudioState = {
    generation: null,
    status: 'idle',
    positionSeconds: 0,
    durationSeconds: null,
  };
  private anchorPositionSeconds = 0;
  private anchorTimeMs = 0;

  private unsubscribeTransport: (() => void) | null = null;
  private snapshotListeners = new Set<(snapshot: NativeAudioRuntimeSnapshot) => void>();
  private eventListeners = new Set<(event: NativeAudioEvent) => void>();
  private initialized = false;
  private cachedSnapshot: NativeAudioRuntimeSnapshot;

  constructor(
    private readonly transport: NativeAudioTransport | null,
    private readonly nowMs: () => number = () => Date.now(),
  ) {
    this.cachedSnapshot = this.buildSnapshot();
  }

  async initialize(): Promise<NativeAudioCapabilities> {
    if (this.initialized) return this.capabilities;
    this.initialized = true;
    if (!this.transport) {
      this.capabilities = UNAVAILABLE_CAPABILITIES;
      this.emitSnapshot();
      return this.capabilities;
    }

    this.unsubscribeTransport = this.transport.subscribe((event) => {
      this.handleBackendEvent(event);
    });

    try {
      const capRes = await this.transport.request({
        version: NATIVE_AUDIO_PROTOCOL_VERSION,
        command: 'queryCapabilities',
      });
      if (capRes.ok) {
        this.capabilities = capRes.result;
      } else {
        this.capabilities = UNAVAILABLE_CAPABILITIES;
      }

      if (this.capabilities.enabled && this.requestedEngine === 'native') {
        const devRes = await this.transport.request({
          version: NATIVE_AUDIO_PROTOCOL_VERSION,
          command: 'listOutputDevices',
        });
        if (devRes.ok) {
          this.outputDevices = devRes.result;
        }
      }
    } catch {
      this.capabilities = UNAVAILABLE_CAPABILITIES;
    }

    this.emitSnapshot();
    return this.capabilities;
  }

  dispose(): void {
    this.unsubscribeTransport?.();
    this.unsubscribeTransport = null;
    this.snapshotListeners.clear();
    this.eventListeners.clear();
  }

  getSnapshot(): NativeAudioRuntimeSnapshot {
    return this.cachedSnapshot;
  }

  private buildSnapshot(): NativeAudioRuntimeSnapshot {
    return {
      capabilities: this.capabilities,
      requestedEngine: this.requestedEngine,
      activeEngine: this.activeEngine,
      outputDevices: [...this.outputDevices],
      selectedDeviceId: this.selectedDeviceId,
      requestedOutputMode: this.requestedOutputMode,
      fallbackPolicy: this.fallbackPolicy,
      pureAudioRequested: this.pureAudioRequested,
      pureAudioConflict: this.pureAudioConflict,
      signalPath: this.signalPath,
      dspState: this.dspState,
      visualizationFrame: this.visualizationFrame,
      lastErrorCode: this.lastErrorCode,
      lastFallbackReason: this.lastFallbackReason,
    };
  }

  subscribeSnapshot(listener: (snapshot: NativeAudioRuntimeSnapshot) => void): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  subscribeEvents(listener: (event: NativeAudioEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  isBackendEnabled(): boolean {
    return this.capabilities.enabled && this.transport !== null;
  }

  getRequestedEngine(): PlaybackEngineMode {
    return this.requestedEngine;
  }

  getActiveEngine(): PlaybackEngineMode {
    return this.activeEngine;
  }

  setRequestedEngine(mode: PlaybackEngineMode): void {
    if (mode === 'native' && !this.isBackendEnabled()) {
      this.requestedEngine = 'existing';
      this.activeEngine = 'existing';
      this.lastErrorCode = 'DISABLED';
      this.emitSnapshot();
      return;
    }
    this.requestedEngine = mode;
    if (mode === 'existing') {
      this.activeEngine = 'existing';
      this.signalPath = null;
    }
    this.lastErrorCode = null;
    this.emitSnapshot();
  }

  markActiveEngine(mode: PlaybackEngineMode, fallbackReason: string | null = null): void {
    this.activeEngine = mode;
    this.lastFallbackReason = fallbackReason;
    if (mode === 'existing') {
      this.signalPath = null;
    }
    this.emitSnapshot();
  }

  setPureAudioConflict(conflict: string | null): void {
    if (this.pureAudioConflict === conflict) return;
    this.pureAudioConflict = conflict;
    this.emitSnapshot();
  }

  nextGeneration(): PlaybackGeneration {
    this.generationCounter += 1;
    this.activeGeneration = this.generationCounter;
    return this.activeGeneration;
  }

  getActiveGeneration(): PlaybackGeneration | null {
    return this.activeGeneration;
  }

  invalidateGeneration(): void {
    this.generationCounter += 1;
    this.activeGeneration = null;
    this.backendState = {
      generation: null,
      status: 'idle',
      positionSeconds: 0,
      durationSeconds: null,
    };
    this.anchorPositionSeconds = 0;
    this.anchorTimeMs = this.nowMs();
  }

  getInterpolatedPositionSeconds(): number {
    if (this.backendState.status !== 'playing') {
      return this.backendState.positionSeconds;
    }
    const elapsedSec = Math.max(0, (this.nowMs() - this.anchorTimeMs) / 1000);
    // Bound interpolation to 1.5s ahead of last authoritative backend update
    const bounded = this.anchorPositionSeconds + Math.min(elapsedSec, 1.5);
    if (
      this.backendState.durationSeconds !== null &&
      this.backendState.durationSeconds > 0
    ) {
      return Math.min(bounded, this.backendState.durationSeconds);
    }
    return bounded;
  }

  async openTrack(
    trackId: string,
    generation: PlaybackGeneration = this.nextGeneration(),
  ): Promise<NativeAudioResponse<'open'>> {
    if (!this.transport || !this.capabilities.enabled) {
      return { ok: false, code: 'DISABLED' };
    }
    this.activeGeneration = generation;
    this.dspRevision = 0;
    this.dspState = null;
    this.visualizationFrame = null;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'open',
      generation,
      payload: { trackId },
    });
    if (res.ok && this.activeGeneration === generation) {
      this.applyStateSnapshot(res.result);
      if (this.stagedDspInput) {
        await this.setDsp(this.stagedDspInput);
      } else {
        await this.refreshSignalPath();
      }
    } else if (!res.ok) {
      this.lastErrorCode = res.code;
      this.emitSnapshot();
    }
    return res;
  }

  async play(): Promise<NativeAudioResponse<'play'>> {
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return { ok: false, code: 'INVALID_STATE' };
    }
    const gen = this.activeGeneration;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'play',
      generation: gen,
    });
    if (res.ok && this.activeGeneration === gen) {
      this.applyStateSnapshot(res.result);
      await this.refreshSignalPath();
    } else if (!res.ok) {
      this.lastErrorCode = res.code;
      this.emitSnapshot();
    }
    return res;
  }

  async pause(): Promise<NativeAudioResponse<'pause'>> {
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return { ok: false, code: 'INVALID_STATE' };
    }
    const gen = this.activeGeneration;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'pause',
      generation: gen,
    });
    if (res.ok && this.activeGeneration === gen) {
      this.applyStateSnapshot(res.result);
    }
    return res;
  }

  async resume(): Promise<NativeAudioResponse<'resume'>> {
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return { ok: false, code: 'INVALID_STATE' };
    }
    const gen = this.activeGeneration;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'resume',
      generation: gen,
    });
    if (res.ok && this.activeGeneration === gen) {
      this.applyStateSnapshot(res.result);
    }
    return res;
  }

  async seek(positionSeconds: number): Promise<NativeAudioResponse<'seek'>> {
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return { ok: false, code: 'INVALID_STATE' };
    }
    const gen = this.activeGeneration;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'seek',
      generation: gen,
      payload: { positionSeconds },
    });
    if (res.ok && this.activeGeneration === gen) {
      this.applyStateSnapshot(res.result);
    }
    return res;
  }

  async stop(): Promise<NativeAudioResponse<'stop'>> {
    const gen = this.activeGeneration;
    this.invalidateGeneration();
    if (!this.transport || !this.capabilities.enabled || gen === null) {
      this.emitSnapshot();
      return { ok: true, result: this.backendState };
    }
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'stop',
      generation: gen,
    });
    this.signalPath = null;
    this.emitSnapshot();
    return res;
  }

  async setOutputMode(
    mode: OutputMode,
    fallbackPolicy: FallbackPolicy = this.fallbackPolicy,
  ): Promise<NativeAudioResponse<'setOutputMode'>> {
    if (!this.transport || !this.capabilities.enabled) {
      return { ok: false, code: 'DISABLED' };
    }
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'setOutputMode',
      payload: { mode, fallbackPolicy },
    });
    if (res.ok) {
      this.requestedOutputMode = mode;
      this.fallbackPolicy = fallbackPolicy;
      this.lastErrorCode = null;
      await this.refreshSignalPath();
    } else {
      this.lastErrorCode = res.code;
      this.emitSnapshot();
    }
    return res;
  }

  async selectOutputDevice(deviceId: string | null): Promise<NativeAudioResponse<'selectOutputDevice'>> {
    if (!this.transport || !this.capabilities.enabled) {
      return { ok: false, code: 'DISABLED' };
    }
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'selectOutputDevice',
      payload: { deviceId },
    });
    if (res.ok) {
      this.selectedDeviceId = deviceId;
      this.lastErrorCode = null;
      await this.refreshSignalPath();
    } else {
      this.lastErrorCode = res.code;
      this.emitSnapshot();
    }
    return res;
  }

  async setPureAudio(
    enabled: boolean,
    conflictMessage: string | null,
  ): Promise<NativeAudioResponse<'setPureAudio'>> {
    if (enabled && conflictMessage) {
      this.pureAudioConflict = conflictMessage;
      this.lastErrorCode = 'PURE_AUDIO_CONFLICT';
      this.emitSnapshot();
      return { ok: false, code: 'PURE_AUDIO_CONFLICT' };
    }
    if (!this.transport || !this.capabilities.enabled) {
      return { ok: false, code: 'DISABLED' };
    }
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'setPureAudio',
      payload: { enabled },
    });
    if (res.ok) {
      this.pureAudioRequested = enabled;
      this.pureAudioConflict = null;
      this.lastErrorCode = null;
      if (enabled) {
        this.requestedOutputMode = 'exclusive';
        this.fallbackPolicy = 'stop';
      }
      await this.refreshSignalPath();
    } else {
      this.lastErrorCode = res.code;
      this.emitSnapshot();
    }
    return res;
  }

  async refreshDevices(): Promise<OutputDeviceInfo[]> {
    if (!this.transport || !this.capabilities.enabled) return [];
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'listOutputDevices',
    });
    if (res.ok) {
      this.outputDevices = res.result;
      this.emitSnapshot();
    }
    return this.outputDevices;
  }

  async refreshSignalPath(): Promise<SignalPathSnapshot | null> {
    if (!this.transport || !this.capabilities.enabled) return null;
    try {
      const res = await this.transport.request({
        version: NATIVE_AUDIO_PROTOCOL_VERSION,
        command: 'querySignalPath',
      });
      if (res.ok) {
        this.signalPath = res.result;
        this.emitSnapshot();
      }
    } catch {
      // Non-fatal
    }
    return this.signalPath;
  }

  stageDspSettings(input: Omit<NaliDspSettings, 'version' | 'revision'>): void {
    this.stagedDspInput = input;
  }

  async setDsp(
    input: Omit<NaliDspSettings, 'version' | 'revision'>,
  ): Promise<NativeAudioResponse<'setDsp'> | null> {
    this.stagedDspInput = input;
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return null;
    }
    if (this.dspInFlight) {
      this.dspDirty = true;
      return null;
    }
    this.dspInFlight = true;
    try {
      let lastRes: NativeAudioResponse<'setDsp'> | null = null;
      do {
        this.dspDirty = false;
        const currentInput = this.stagedDspInput;
        if (!currentInput || this.activeGeneration === null) {
          break;
        }
        const gen: PlaybackGeneration = this.activeGeneration;
        const revision = ++this.dspRevision;
        const payload: NaliDspSettings = {
          ...currentInput,
          version: NALI_DSP_VERSION,
          revision,
        };
        const res = await this.transport.request({
          version: NATIVE_AUDIO_PROTOCOL_VERSION,
          command: 'setDsp',
          generation: gen,
          payload,
        });
        if (this.activeGeneration !== gen || !res) {
          return null;
        }
        lastRes = res;
        if (res.ok) {
          this.dspState = res.result;
          if (!this.dspDirty) {
            await this.refreshSignalPath();
          }
        } else if (res.code !== 'STALE_GENERATION') {
          this.lastErrorCode = res.code;
          this.emitSnapshot();
        }
      } while (this.dspDirty && this.activeGeneration !== null);
      return lastRes;
    } finally {
      this.dspInFlight = false;
    }
  }

  async queryDsp(): Promise<NaliDspState | null> {
    if (!this.transport || !this.capabilities.enabled || this.activeGeneration === null) {
      return null;
    }
    const gen = this.activeGeneration;
    const res = await this.transport.request({
      version: NATIVE_AUDIO_PROTOCOL_VERSION,
      command: 'queryDsp',
      generation: gen,
    });
    if (this.activeGeneration !== gen || !res?.ok) {
      return null;
    }
    this.dspState = res.result;
    this.emitSnapshot();
    return res.result;
  }

  async queryVisualization(): Promise<VisualizationFrame | null> {
    if (
      !this.transport ||
      !this.capabilities.enabled ||
      this.activeGeneration === null ||
      this.pureAudioRequested
    ) {
      if (this.visualizationFrame !== null) {
        this.visualizationFrame = null;
        this.emitSnapshot();
      }
      return null;
    }
    const gen = this.activeGeneration;
    try {
      const res = await this.transport.request({
        version: NATIVE_AUDIO_PROTOCOL_VERSION,
        command: 'queryVisualization',
        generation: gen,
      });
      if (this.activeGeneration !== gen || !res.ok) {
        return null;
      }
      this.visualizationFrame = res.result;
      this.cachedSnapshot = this.buildSnapshot();
      return res.result;
    } catch {
      return null;
    }
  }

  clearVisualization(): void {
    if (this.visualizationFrame !== null) {
      this.visualizationFrame = null;
      this.emitSnapshot();
    }
  }

  private applyStateSnapshot(state: NativeAudioState): void {
    this.backendState = state;
    this.anchorPositionSeconds = state.positionSeconds;
    this.anchorTimeMs = this.nowMs();
  }

  private handleBackendEvent(event: NativeAudioEvent): void {
    if (event.version !== NATIVE_AUDIO_PROTOCOL_VERSION) return;

    if (event.type === 'deviceChanged') {
      this.outputDevices = event.data;
      this.emitSnapshot();
      for (const listener of this.eventListeners) listener(event);
      return;
    }

    if (event.type === 'processFailure') {
      if (event.generation !== null && event.generation !== this.activeGeneration) {
        return;
      }
      this.lastErrorCode = event.data.code;
      this.invalidateGeneration();
      this.emitSnapshot();
      for (const listener of this.eventListeners) listener(event);
      return;
    }

    // Strict generation filtering: discard events from retired generations
    if (this.activeGeneration === null || event.generation !== this.activeGeneration) {
      return;
    }

    switch (event.type) {
      case 'ready':
      case 'playing':
      case 'paused':
      case 'position':
      case 'duration':
      case 'ended':
      case 'buffering':
      case 'seekCompleted':
        this.applyStateSnapshot(event.data);
        break;
      case 'outputModeChanged':
        this.signalPath = event.data;
        if (event.data.fallbackReason) {
          this.lastFallbackReason = describeNativeErrorCode(event.data.fallbackReason);
        }
        this.emitSnapshot();
        break;
      case 'error':
        this.lastErrorCode = event.data.code;
        this.emitSnapshot();
        break;
    }

    for (const listener of this.eventListeners) {
      listener(event);
    }
  }

  private emitSnapshot(): void {
    const snap = this.buildSnapshot();
    this.cachedSnapshot = snap;
    for (const listener of this.snapshotListeners) {
      listener(snap);
    }
  }
}
