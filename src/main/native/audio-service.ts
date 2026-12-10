import { utilityProcess, type UtilityProcess } from 'electron';

import {
  NATIVE_AUDIO_PROTOCOL_VERSION as version,
  type NativeAudioErrorCode,
  type NativeAudioEvent,
  type ExtendedNativeAudioRequest,
  type NativeAudioResponse,
  type PlaybackGeneration,
} from '../../shared/types/native-audio';
import type { ResourceMetricsSnapshot, ResourcePolicySample } from '../../shared/types/iro-resource';
import { isRecord, isRequestId } from './protocol';
import { parsePressure, parseResourceMetrics } from './resource-protocol';

export interface AudioWorkerOptions {
  worker: string;
  addonDirectory: string;
  fixture?: 'crash' | 'timeout';
  timeoutMs?: number;
}

interface Pending {
  finish: (response: NativeAudioResponse) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class NativeAudioService {
  private process: UtilityProcess | null = null;
  private startup: Promise<boolean> | null = null;
  private exit: Promise<void> = Promise.resolve();
  private pending = new Map<number, Pending>();
  private sequence = 0;
  private retiring = false;
  private intentionalIdleRetire = false;
  private closed = false;
  private generation: PlaybackGeneration | null = null;
  private failure: 'PROCESS_FAILURE' | 'TIMEOUT' = 'PROCESS_FAILURE';
  private resourceMetrics: ResourceMetricsSnapshot | null = null;
  private policySample: ResourcePolicySample | null = null;
  private policyTimer?: ReturnType<typeof setTimeout>;
  private idleRetireTimer?: ReturnType<typeof setTimeout>;
  private currentPressure: 'normal' | 'elevated' | 'critical' = 'normal';

  constructor(private readonly options: AudioWorkerOptions, private readonly emit: (event: NativeAudioEvent) => void) {}

  get pid(): number | undefined { return this.process?.pid; }
  get isRunning(): boolean { return Boolean(this.process && !this.retiring); }

  getResourceMetrics(): ResourceMetricsSnapshot | null {
    return this.resourceMetrics;
  }

  updateResourcePolicy(sample: ResourcePolicySample): void {
    if (this.closed) return;
    const pressure = parsePressure(sample.pressure);
    if (!pressure) return;
    this.currentPressure = pressure.value ?? 'normal';
    this.policySample = { pressure };
    this.schedulePolicySample();
    if (pressure.value === 'critical' && this.process && this.generation === null && this.pending.size === 0) {
      this.scheduleIdleRetire();
    }
  }

  private schedulePolicySample(): void {
    if (!this.process || this.retiring || !this.policySample || this.policyTimer) return;
    this.policyTimer = setTimeout(() => {
      this.policyTimer = undefined;
      if (!this.process || this.retiring || !this.policySample) return;
      const sample = this.policySample;
      this.policySample = null;
      try {
        this.process.postMessage({ kind: 'resource-policy', version, sample });
      } catch {
        this.retire('PROCESS_FAILURE');
      }
    }, 100);
  }

  async request(request: ExtendedNativeAudioRequest, filename?: string, superseded = 0): Promise<NativeAudioResponse> {
    clearTimeout(this.idleRetireTimer);
    this.idleRetireTimer = undefined;
    if (this.retiring) await this.exit;
    if (!await this.start() || !this.process || this.retiring) return fail(this.failure);
    if (this.pending.size >= 4) return fail('BUSY');
    const isOpen = request.command === 'open' || request.command === 'load';
    const prevGeneration = this.generation;
    if (isOpen && (prevGeneration === null || request.generation > prevGeneration)) {
      this.generation = request.generation;
      this.resourceMetrics = null;
    }
    const child = this.process;
    const id = ++this.sequence;
    return new Promise((finish) => {
      const timer = setTimeout(() => this.retire('TIMEOUT'), this.options.timeoutMs ?? 4_000);
      this.pending.set(id, { finish, timer });
      try {
        child.postMessage({ id, request, filename, superseded });
      } catch {
        this.retire('PROCESS_FAILURE');
      }
    }).then((response) => {
      const reply = response as NativeAudioResponse;
      if (isOpen && !reply.ok) {
        this.generation = prevGeneration;
      } else if (isOpen && reply.ok) {
        this.generation = request.generation;
      } else if (request.command === 'stop' && reply.ok) {
        this.generation = null;
        this.resourceMetrics = null;
        this.scheduleIdleRetire();
      }
      return reply;
    });
  }

  private scheduleIdleRetire(): void {
    clearTimeout(this.idleRetireTimer);
    const delayMs = this.currentPressure === 'critical' ? 15_000 : 45_000;
    this.idleRetireTimer = setTimeout(() => {
      this.idleRetireTimer = undefined;
      if (this.closed || !this.process || this.retiring || this.generation !== null || this.pending.size > 0) {
        return;
      }
      this.intentionalIdleRetire = true;
      this.retire('PROCESS_FAILURE');
    }, delayMs);
    this.idleRetireTimer.unref?.();
  }

  async close(): Promise<void> {
    this.closed = true;
    this.policySample = null;
    clearTimeout(this.policyTimer);
    this.policyTimer = undefined;
    clearTimeout(this.idleRetireTimer);
    this.idleRetireTimer = undefined;
    this.resourceMetrics = null;
    if (this.process) this.retire('PROCESS_FAILURE');
    await this.exit;
  }

  private async start(): Promise<boolean> {
    if (this.closed) return false;
    if (this.startup) return this.startup;
    let child: UtilityProcess;
    try {
      child = utilityProcess.fork(
        this.options.worker, [this.options.addonDirectory, this.options.fixture ?? ''],
        { serviceName: 'NỐT NRC-04 Audio', stdio: 'ignore' },
      );
    } catch {
      return false;
    }
    this.process = child;
    this.failure = 'PROCESS_FAILURE';
    let finishStartup!: (success: boolean) => void;
    let finishExit!: () => void;
    let ready = false;
    this.startup = new Promise((resolve) => { finishStartup = resolve; });
    this.exit = new Promise((resolve) => { finishExit = resolve; });
    const timer = setTimeout(() => this.retire('TIMEOUT'), this.options.timeoutMs ?? 4_000);
    child.on('message', (message: unknown) => {
      if (this.retiring) return;
      if (!isRecord(message) || message.version !== version) {
        this.retire('PROCESS_FAILURE');
        return;
      }
      if (!ready) {
        if (message.kind !== 'ready') {
          this.retire('PROCESS_FAILURE');
          return;
        }
        clearTimeout(timer);
        ready = true;
        finishStartup(true);
        this.schedulePolicySample();
        return;
      }
      if (message.kind === 'resource-metrics') {
        const metrics = parseResourceMetrics(message.snapshot);
        if (metrics && (metrics.buffer.value?.generation ?? null) === this.generation) {
          this.resourceMetrics = metrics;
        }
        return;
      }
      if (message.kind === 'event' && isAudioWorkerEvent(message.event)) {
        if (message.event.generation === null || message.event.generation === this.generation) this.emit(message.event);
        return;
      }
      if (message.kind !== 'response' || !isRequestId(message.id) || !isAudioResponse(message.response)) {
        this.retire('PROCESS_FAILURE');
        return;
      }
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      pending.finish(message.response);
    });
    child.once('exit', () => {
      clearTimeout(timer);
      clearTimeout(this.policyTimer);
      this.policyTimer = undefined;
      this.resourceMetrics = null;
      this.process = null;
      this.startup = null;
      this.retiring = false;
      const generation = this.generation;
      this.generation = null;
      // Only settle outstanding requests after the process has released ownership.
      finishStartup(false);
      finishExit();
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.finish(fail(this.failure));
      }
      this.pending.clear();
      const wasIntentionalIdle = this.intentionalIdleRetire;
      this.intentionalIdleRetire = false;
      if (!this.closed && !wasIntentionalIdle) this.emit({ version, type: 'processFailure', generation, data: { code: this.failure } });
    });
    return this.startup;
  }

  private retire(code: 'PROCESS_FAILURE' | 'TIMEOUT'): void {
    if (this.retiring || !this.process) return;
    this.retiring = true;
    this.resourceMetrics = null;
    this.failure = code;
    this.process.kill();
  }
}

const audioEventTypes = new Set([
  'ready', 'playing', 'paused', 'position', 'duration', 'ended', 'buffering', 'seekCompleted',
  'outputModeChanged', 'deviceChanged', 'error',
]);

function isAudioWorkerEvent(value: unknown): value is NativeAudioEvent {
  return isRecord(value) && value.version === version &&
    typeof value.type === 'string' && audioEventTypes.has(value.type) &&
    (value.type === 'deviceChanged'
      ? value.generation === null && Array.isArray(value.data)
      : isRequestId(value.generation) && isRecord(value.data));
}

function isAudioResponse(value: unknown): value is NativeAudioResponse {
  return isRecord(value) && (value.ok === true ? 'result' in value : value.ok === false && typeof value.code === 'string');
}

function fail(code: NativeAudioErrorCode): NativeAudioResponse { return { ok: false, code }; }
