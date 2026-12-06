import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import {
  NATIVE_AUDIO_PROTOCOL_VERSION as version,
  type NativeAudioCapabilities,
  type NativeAudioErrorCode,
  type NativeAudioEvent,
  type ExtendedNativeAudioRequest,
  type NativeAudioResponse,
  type NativeAudioState,
  type NativePcmFormat,
  type OutputDeviceInfo,
  type OutputMode,
  type SignalPathSnapshot,
  type SourceCodec,
} from '../../shared/types/native-audio';
import { NALI_DSP_VERSION, type NaliDspSettings, type NaliDspState, type VisualizationFrame } from '../../shared/types/nali-dsp';
import {
  IRO_RESOURCE_CONTRACT_VERSION,
  type BufferTelemetrySnapshot,
  type ResourceBudgetEntry,
  type ResourceMetric,
  type ResourceMetricsSnapshot,
  type ResourcePolicyMode,
  type ResourcePressureLevel,
} from '../../shared/types/iro-resource';
import { parseAudioRequest } from './audio-protocol';
import { isRecord, isRequestId } from './protocol';
import { parsePressure } from './resource-protocol';

interface TrackInfo extends NativePcmFormat {
  codec: SourceCodec;
  durationSeconds?: number;
}

interface Track {
  info(): TrackInfo;
  play(mode: OutputMode, device: string | null, fallback: boolean, pure: boolean): {
    mode: OutputMode; deviceId: string; fallbackReason?: NativeAudioErrorCode;
  };
  pause(): number;
  close(): void;
  seek(seconds: number, superseded?: number): number;
  tick(): { positionSeconds: number; ended: boolean; buffering: boolean };
  setResourceMode?(mode: ResourcePolicyMode): void;
  metrics?(): { buffer: BufferTelemetrySnapshot; budgets: ResourceBudgetEntry[] };
  setDsp?(input: ReturnType<typeof nativeDspInput>): Pick<NaliDspState, 'digitalGain' | 'dspBypassed'>;
  dspBypassed?(): boolean;
  visualization?(): Omit<VisualizationFrame, 'version' | 'generation'> | null;
}

interface Addon {
  AudioTrack: new (filename: string, generation: number) => Track;
  AudioDevices: new () => { list(): OutputDeviceInfo[]; changed(): boolean };
  AudioResourcePolicy?: new () => { sample(pressure: ResourcePressureLevel | null): ResourcePolicyMode };
}

const supportedErrors = new Set<NativeAudioErrorCode>([
  'SOURCE_IO', 'SOURCE_NOT_LOCAL', 'UNSUPPORTED_FORMAT', 'CORRUPT_SOURCE', 'SEEK_FAILED',
  'STALE_GENERATION', 'INVALID_REQUEST', 'INVALID_STATE', 'DEVICE_NOT_FOUND', 'DEVICE_IN_USE',
  'DEVICE_INVALIDATED', 'OUTPUT_FORMAT_UNSUPPORTED', 'OUTPUT_FAILED', 'PURE_AUDIO_CONFLICT',
]);

const idle: NativeAudioState = { generation: null, status: 'idle', positionSeconds: 0, durationSeconds: null };
const capabilities: NativeAudioCapabilities = {
  protocolVersion: version,
  enabled: true,
  codecs: { FLAC: 'verified', ALAC: 'verified', WAV_PCM: 'verified' },
  outputModes: { shared: 'implemented', exclusive: 'implemented' },
  pureAudio: 'implemented',
};

const port = process.parentPort;
const [directory, fixture] = process.argv.slice(2);

function run(addon: Addon): void {
  const devices = new addon.AudioDevices();
  const dspAvailable = typeof addon.AudioTrack.prototype.setDsp === 'function';
  let state = idle;
  let generationFloor = 0;
  let track: Track | null = null;
  let source: TrackInfo | null = null;
  let active: ReturnType<Track['play']> | null = null;
  let mode: OutputMode = 'shared';
  let deviceId: string | null = null;
  let fallback = 'stop';
  let pure = false;
  const unity = { revision: 0, digitalGain: 1, dspBypassed: true };
  let target = unity;
  let lastReportedBypass = true;
  let visualization: VisualizationFrame | null = null;
  let lastVisualizationRead = -Infinity;
  let timer: ReturnType<typeof setInterval> | undefined;
  let lastPositionEvent = 0;
  const policy = addon.AudioResourcePolicy ? new addon.AudioResourcePolicy() : undefined;
  const unknown = { kind: 'unknown', value: null } as const;
  let modeValue: ResourcePolicyMode = 'conservative';
  let pressure: ResourceMetric<ResourcePressureLevel> = unknown;
  let lastPressureAt = -Infinity;
  let pendingPressure = false;
  let staleRejections = 0;

  const emit = (event: NativeAudioEvent) => port.postMessage({ kind: 'event', version, event });
  function emitState(type: 'ready' | 'playing' | 'paused' | 'position' | 'duration' | 'ended' | 'buffering' | 'seekCompleted') {
    if (state.generation !== null) emit({ version, type, generation: state.generation, data: state });
  }
  function dspState(generation: number): NaliDspState {
    return {
      version: NALI_DSP_VERSION, generation, revision: target.revision, pureAudio: pure,
      digitalGain: pure ? 1 : target.digitalGain,
      dspBypassed: pure || (target.dspBypassed && (!active || (track?.dspBypassed?.() ?? true))),
    };
  }
  function readVisualization(generation: number): VisualizationFrame | null {
    if (pure || state.status !== 'playing' || !active) return null;
    const now = performance.now();
    if (now - lastVisualizationRead >= 100) {
      lastVisualizationRead = now;
      const frame = track?.visualization?.();
      visualization = frame ? { version: NALI_DSP_VERSION, generation, ...frame } : null;
    }
    return visualization;
  }
  function signal(): SignalPathSnapshot | null {
    if (state.generation === null || !source) return null;
    const { codec, durationSeconds: _duration, ...pcm } = source;
    const exclusive = active?.mode === 'exclusive';
    const { digitalGain, dspBypassed } = dspState(state.generation);
    return {
      generation: state.generation, codec, pcm, dspBypassed, digitalGain,
      requestedOutputMode: mode, activeOutputMode: active?.mode ?? null,
      outputFormat: exclusive ? pcm : null, deviceId: active?.deviceId ?? deviceId, pureAudio: pure,
      verification: active
        ? ['HARDWARE_OUTPUT_NOT_VERIFIED',
          ...(dspBypassed ? ['DSP_BYPASS_VERIFIED'] as const : []),
          ...(exclusive ? ['NATIVE_FORMAT_MATCH', 'EXCLUSIVE_PATH_ACTIVE'] as const : []),
          ...(!exclusive || !dspBypassed ? ['BIT_PERFECT_UNAVAILABLE'] as const : [])]
        : ['UNKNOWN'],
      fallbackReason: active?.fallbackReason ?? null,
    };
  }
  function emitSignal() {
    const data = signal();
    if (data) {
      lastReportedBypass = data.dspBypassed;
      emit({ version, type: 'outputModeChanged', generation: data.generation, data });
    }
  }
  function release() {
    clearInterval(timer);
    timer = undefined;
    if (track && active) state = { ...state, positionSeconds: track.pause() };
    active = null;
    visualization = null;
    lastVisualizationRead = -Infinity;
  }
  function publishResources(): void {
    if (!policy) return;
    if (performance.now() - lastPressureAt >= 3_000) {
      pressure = unknown;
      pendingPressure = true;
    }
    if (pendingPressure) {
      pendingPressure = false;
      const next = policy.sample(pressure.value);
      if (next !== modeValue) {
        track?.setResourceMode?.(next);
        modeValue = next;
      }
    }
    const native = track?.metrics?.();
    const budgets = native?.budgets ?? [];
    const snapshot: ResourceMetricsSnapshot = {
      version: IRO_RESOURCE_CONTRACT_VERSION,
      sampledAtMs: Date.now(),
      mode: { kind: 'configured', value: modeValue },
      pressure,
      buffer: native ? {
        kind: 'measured',
        value: {
          ...native.buffer,
          staleRejections: Math.min(Number.MAX_SAFE_INTEGER, native.buffer.staleRejections + staleRejections),
        },
      } : unknown,
      budgets,
      memory: budgets.map(({ owner, priority, reclaimPolicy, reason, allocatedBytes }) => ({
        owner, priority, reclaimPolicy, reason, allocatedBytes: { kind: 'measured', value: allocatedBytes },
      })),
    };
    port.postMessage({ kind: 'resource-metrics', version, snapshot });
  }
  function tick() {
    if (!track || state.generation === null) return;
    try {
      const { positionSeconds, ended, buffering } = track.tick();
      const previous = state.status;
      state = { ...state, positionSeconds, status: ended ? 'ended' : buffering ? 'buffering' : 'playing' };
      if (!ended && dspState(state.generation!).dspBypassed !== lastReportedBypass) emitSignal();
      if (ended) {
        release();
        const durationSeconds = track.info().durationSeconds ?? positionSeconds;
        if (state.durationSeconds !== durationSeconds) {
          state = { ...state, durationSeconds };
          emitState('duration');
        }
        emitSignal();
        emitState('ended');
      } else if (previous !== state.status) {
        emitState(state.status === 'buffering' ? 'buffering' : 'playing');
      } else if (performance.now() - lastPositionEvent >= 100) {
        lastPositionEvent = performance.now();
        emitState('position');
      }
    } catch (error) {
      release();
      state = { ...state, status: 'error' };
      emitSignal();
      emit({ version, type: 'error', generation: state.generation!, data: { code: codeOf(error) } });
    }
  }
  function play(): NativeAudioResponse {
    if (!track || state.status === 'error' || state.status === 'ended') return rejected('INVALID_STATE');
    if (!active) {
      active = track.play(mode, deviceId, !pure && fallback === 'shared', pure);
      timer = setInterval(tick, 10);
    }
    state = { ...state, status: 'playing' };
    emitSignal();
    emitState('playing');
    return accepted(state);
  }
  function handle(request: ExtendedNativeAudioRequest, filename: unknown, superseded: number): NativeAudioResponse {
    if (request.command === 'open' || request.command === 'load') {
      if (request.generation <= generationFloor) return stale();
      if (typeof filename !== 'string' || !/^[a-z]:[\\/][^:]*$/i.test(filename)) return rejected('SOURCE_NOT_LOCAL');
      generationFloor = request.generation;
      release();
      track?.close();
      track = null;
      source = null;
      state = idle;
      target = unity;
      track = new addon.AudioTrack(filename, request.generation);
      track.setResourceMode?.(modeValue);
      staleRejections = 0;
      source = track.info();
      state = { ...idle, generation: request.generation, status: 'ready', durationSeconds: source.durationSeconds ?? null };
      emitState('ready');
      emitState('duration');
      return accepted(state);
    }
    if (request.generation !== undefined && request.generation !== state.generation) return stale();
    switch (request.command) {
      case 'queryCapabilities': return accepted({ ...capabilities, dsp: dspAvailable ? 'implemented' : 'unsupported' });
      case 'queryState': return accepted(state);
      case 'querySignalPath': return accepted(signal());
      case 'queryDsp': return dspAvailable ? accepted(dspState(request.generation)) : rejected('DISABLED');
      case 'queryVisualization': return dspAvailable ? accepted(readVisualization(request.generation)) : rejected('DISABLED');
      case 'setDsp': {
        if (!track?.setDsp) return rejected('DISABLED');
        if (state.status === 'error' || state.status === 'ended') return rejected('INVALID_STATE');
        const { revision } = request.payload;
        if (revision <= target.revision) return stale();
        const prepared = track.setDsp(nativeDspInput(request.payload));
        target = { revision, ...prepared };
        visualization = null;
        emitSignal();
        return accepted(dspState(request.generation));
      }
      case 'listOutputDevices': return accepted(devices.list());
      case 'play':
      case 'resume': return play();
      case 'pause':
        release();
        state = { ...state, status: 'paused' };
        emitSignal();
        emitState('paused');
        return accepted(state);
      case 'seek': {
        if (!track || state.status === 'error') return rejected('INVALID_STATE');
        const resume = active !== null;
        release();
        try {
          state = { ...state, status: 'paused', positionSeconds: track.seek(request.payload.positionSeconds, superseded) };
        } catch (error) {
          state = { ...state, status: 'error' };
          emitSignal();
          throw error;
        }
        if (resume) {
          const result = play();
          if (!result.ok) return result;
        }
        emitState('seekCompleted');
        return accepted(state);
      }
      case 'stop':
        release();
        track?.close();
        track = null;
        source = null;
        state = idle;
        return accepted(state);
      case 'setOutputMode':
        if (active) return rejected('BUSY');
        if (pure && request.payload.mode !== 'exclusive') return rejected('PURE_AUDIO_CONFLICT');
        mode = request.payload.mode;
        fallback = request.payload.fallbackPolicy;
        emitSignal();
        return accepted(state);
      case 'selectOutputDevice':
        if (active) return rejected('BUSY');
        if (request.payload.deviceId !== null && !devices.list().some((item) => item.id === request.payload.deviceId)) {
          return rejected('DEVICE_NOT_FOUND');
        }
        deviceId = request.payload.deviceId;
        emitSignal();
        return accepted(state);
      case 'setPureAudio':
        if (active) return rejected('BUSY');
        if (request.payload.enabled && mode !== 'exclusive') return rejected('PURE_AUDIO_CONFLICT');
        pure = request.payload.enabled;
        emitSignal();
        return accepted(state);
    }
  }
  function stale(): NativeAudioResponse {
    if (track) staleRejections = Math.min(Number.MAX_SAFE_INTEGER, staleRejections + 1);
    return rejected('STALE_GENERATION');
  }
  setInterval(() => {
    try {
      publishResources();
    } catch {
      // A failed diagnostic sample must not interrupt playback.
    }
  }, 500);
  setInterval(() => {
    if (!devices.changed()) return;
    try {
      const data = devices.list();
      emit({ version, type: 'deviceChanged', generation: null, data });
      if (active && (!data.some((item) => item.id === active?.deviceId) ||
          (deviceId === null && !data.some((item) => item.isDefault && item.id === active?.deviceId)))) {
        release();
        state = { ...state, status: 'error' };
        emitSignal();
        emit({ version, type: 'error', generation: state.generation!, data: { code: 'DEVICE_INVALIDATED' } });
      }
    } catch {
      // Driver errors on enumeration do not interrupt a healthy active stream.
    }
  }, 500);
  port.on('message', ({ data }: { data: unknown }) => {
    if (!isRecord(data)) return;
    if (data.kind === 'resource-policy' && data.version === version && isRecord(data.sample)) {
      const sample = parsePressure(data.sample.pressure);
      if (sample) {
        pressure = sample;
        lastPressureAt = performance.now();
        pendingPressure = true;
      }
      return;
    }
    if (!isRequestId(data.id)) return;
    if (fixture === 'crash') process.crash();
    if (fixture === 'timeout') return;
    const request = parseAudioRequest(data.request);
    let response = rejected('INVALID_REQUEST');
    if (request) {
      try {
        const superseded = typeof data.superseded === 'number' && Number.isInteger(data.superseded)
          && data.superseded >= 0 && data.superseded <= 0xffff_ffff ? data.superseded : 0;
        response = handle(request, data.filename, superseded);
      } catch (error) {
        response = rejected(codeOf(error));
      }
    }
    port.postMessage({ kind: 'response', version, id: data.id, response });
  });
  port.postMessage({ kind: 'ready', version });
}

function nativeDspInput(settings: NaliDspSettings) {
  const { audioLab, replayGain, trackReplayGain, transition } = settings;
  return {
    revision: settings.revision,
    mode: audioLab.slot.mode,
    eqEnabled: audioLab.enabled,
    graphic: audioLab.slot.graphicGainsDb,
    parametric: audioLab.slot.parametricBands.map(({ enabled, type, frequencyHz, gainDb, q }) => ({
      enabled, filter: type, hz: frequencyHz, db: gainDb, q,
    })),
    preampDb: audioLab.slot.preampDb,
    autoHeadroom: audioLab.slot.autoHeadroom,
    replayGainMode: replayGain.mode,
    preventClipping: replayGain.preventClipping,
    trackGainDb: trackReplayGain?.trackGainDb ?? undefined,
    trackPeak: trackReplayGain?.trackPeak ?? undefined,
    albumGainDb: trackReplayGain?.albumGainDb ?? undefined,
    albumPeak: trackReplayGain?.albumPeak ?? undefined,
    volume: settings.volume,
    muted: settings.muted,
    fadeSeconds: transition.enabled ? transition.durationSec : 0,
    spectrumEnabled: audioLab.spectrumEnabled,
  };
}

function codeOf(error: unknown): NativeAudioErrorCode {
  const message = error instanceof Error ? error.message as NativeAudioErrorCode : 'OUTPUT_FAILED';
  return supportedErrors.has(message) ? message : 'OUTPUT_FAILED';
}

function accepted(result: Extract<NativeAudioResponse, { ok: true }>['result']): NativeAudioResponse {
  return { ok: true, result };
}

function rejected(code: NativeAudioErrorCode): NativeAudioResponse {
  return { ok: false, code };
}

try {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('unsupported architecture');
  const filename = path.join(realpathSync(directory), 'addon.node');
  if (realpathSync(filename) !== filename) throw new Error('invalid addon location');
  run(createRequire(import.meta.url)(filename) as Addon);
} catch {
  port.postMessage({ kind: 'startup-error', version });
}
