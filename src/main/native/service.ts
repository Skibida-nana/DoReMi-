import { utilityProcess, type UtilityProcess } from 'electron';
import {
  isCapabilities, isRecord, isRequestId, isResult, MAX_IN_FLIGHT, parseRequest, PROTOCOL_VERSION,
  NativeBridgeError, type NativeCapabilities, type NativeCommand, type NativeErrorCode, type NativeResults,
} from './protocol';

export const NATIVE_SERVICE_NAME = 'NỐT NRC-02';
type NativeState = 'DISABLED' | 'STARTING' | 'READY' | 'FAILED' | 'STOPPING' | 'STOPPED';
type Fixture = 'timeout' | 'panic' | 'crash' | 'bad-version' | 'bad-arch';
const STARTUP_ERRORS = new Set(['ADDON_MISSING', 'ADDON_LOAD_FAILED', 'UNSUPPORTED_ARCH', 'PROTOCOL_MISMATCH']);

function deferredResult<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason: NativeBridgeError) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

interface Options {
  enabled: boolean;
  worker: string;
  addonDirectory: string;
  fixture?: Fixture;
  startupTimeoutMs?: number;
  requestTimeoutMs?: number;
}

interface PendingRequest {
  command: NativeCommand;
  timer: ReturnType<typeof setTimeout>;
  resolve: (result: NativeResults[NativeCommand]) => void;
  reject: (error: NativeBridgeError) => void;
}

export class NativeService {
  private currentState: NativeState;
  private child: UtilityProcess | null = null;
  private sequence = 0;
  private pending = new Map<number, PendingRequest>();
  private startup?: {
    promise: Promise<NativeCapabilities>;
    resolve: (capabilities: NativeCapabilities) => void;
    reject: (error: NativeBridgeError) => void;
    timer: ReturnType<typeof setTimeout>;
  };
  private capabilities?: NativeCapabilities;
  private stopping?: Promise<void>;

  constructor(private readonly options: Options) {
    this.currentState = options.enabled ? 'STOPPED' : 'DISABLED';
  }

  get state(): NativeState { return this.currentState; }
  get pid(): number | undefined { return this.child?.pid; }
  get pendingCount(): number { return this.pending.size; }

  async start(): Promise<NativeCapabilities> {
    if (this.state === 'DISABLED') throw new NativeBridgeError('DISABLED');
    if (this.state === 'READY' && this.capabilities) return this.capabilities;
    if (this.startup) return this.startup.promise;
    if (this.child) throw new NativeBridgeError('BUSY');
    this.currentState = 'STARTING';
    let child: UtilityProcess;
    try {
      child = utilityProcess.fork(
        this.options.worker,
        [this.options.addonDirectory, this.options.fixture ?? ''],
        { serviceName: NATIVE_SERVICE_NAME, stdio: 'ignore' },
      );
    } catch {
      this.currentState = 'FAILED';
      throw new NativeBridgeError('SPAWN_FAILED');
    }
    this.child = child;
    const deferred = deferredResult<NativeCapabilities>();
    const timer = setTimeout(() => this.fail('TIMEOUT'), this.options.startupTimeoutMs ?? 5_000);
    this.startup = { ...deferred, timer };
    child.on('message', (message: unknown) => {
      if (this.child === child) this.receive(message);
    });
    child.once('exit', () => {
      if (this.child !== child) return;
      this.child = null;
      const stopping = this.state === 'STOPPING';
      this.currentState = stopping ? 'STOPPED' : 'FAILED';
      this.capabilities = undefined;
      this.rejectAll(stopping ? 'STOPPED' : 'PROCESS_EXIT');
    });
    return deferred.promise;
  }

  async request<Command extends Exclude<NativeCommand, 'checksum'>>(command: Command): Promise<NativeResults[Command]>;
  async request(command: 'checksum', payload: Uint8Array): Promise<NativeResults['checksum']>;
  async request(command: NativeCommand, payload?: Uint8Array): Promise<NativeResults[NativeCommand]> {
    if (this.state === 'DISABLED') throw new NativeBridgeError('DISABLED');
    if (this.state !== 'READY' || !this.child) throw new NativeBridgeError('NOT_READY');
    if (this.pending.size >= MAX_IN_FLIGHT) throw new NativeBridgeError('BUSY');
    const id = ++this.sequence;
    const envelope = { version: PROTOCOL_VERSION, id, command };
    const request = parseRequest(payload === undefined ? envelope : { ...envelope, payload });
    if (!request) throw new NativeBridgeError('INVALID_REQUEST');
    // Copy only the view's bytes. The caller's original backing buffer stays with the caller.
    if (request.command === 'checksum') request.payload = Uint8Array.from(request.payload);
    const deferred = deferredResult<NativeResults[NativeCommand]>();
    // A stalled worker may still hold queued payloads. Retire that generation before accepting more.
    const timer = setTimeout(() => this.fail('TIMEOUT'), this.options.requestTimeoutMs ?? 3_000);
    this.pending.set(id, { command, resolve: deferred.resolve, reject: deferred.reject, timer });
    try {
      this.child.postMessage(request);
    } catch {
      this.finishRequest(id)?.reject(new NativeBridgeError('INVALID_REQUEST'));
    }
    return deferred.promise;
  }

  async stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    const child = this.child;
    if (this.state === 'DISABLED') return;
    this.capabilities = undefined;
    this.rejectAll('STOPPED');
    if (!child) {
      this.currentState = 'STOPPED';
      return;
    }
    this.currentState = 'STOPPING';
    const deferred = deferredResult<void>();
    const onExit = () => {
      clearTimeout(timer);
      deferred.resolve();
    };
    const timer = setTimeout(() => {
      child.removeListener('exit', onExit);
      this.currentState = 'FAILED';
      deferred.reject(new NativeBridgeError('TIMEOUT'));
    }, 3_000);
    child.once('exit', onExit);
    this.stopping = deferred.promise;
    child.kill();
    try {
      await this.stopping;
    } finally {
      this.stopping = undefined;
    }
  }

  private receive(message: unknown): void {
    if (!isRecord(message) || message.version !== PROTOCOL_VERSION) {
      this.fail('PROTOCOL_MISMATCH');
      return;
    }
    if (this.state === 'STARTING' && this.startup) {
      if (message.kind === 'ready' && isCapabilities(message.capabilities)) {
        const { timer, resolve } = this.startup;
        clearTimeout(timer);
        this.startup = undefined;
        this.capabilities = message.capabilities;
        this.currentState = 'READY';
        resolve(message.capabilities);
      } else if (message.kind === 'startup-error' && typeof message.code === 'string' && STARTUP_ERRORS.has(message.code)) {
        this.fail(message.code as NativeErrorCode);
      } else {
        this.fail('PROTOCOL_MISMATCH');
      }
      return;
    }
    if (this.state !== 'READY') return;
    if (message.kind !== 'response' || !isRequestId(message.id)) {
      this.fail('INVALID_RESPONSE');
      return;
    }
    const request = this.finishRequest(message.id);
    if (!request) return; // Late response to an already settled request.
    if (message.ok === true && isResult(request.command, message.result)) {
      request.resolve(message.result);
    } else if (message.ok === false && (message.code === 'INVALID_REQUEST' || message.code === 'COMPUTATION_FAILED')) {
      request.reject(new NativeBridgeError(message.code));
    } else {
      request.reject(new NativeBridgeError('INVALID_RESPONSE'));
      this.fail('INVALID_RESPONSE');
    }
  }

  private finishRequest(id: number): PendingRequest | undefined {
    const request = this.pending.get(id);
    if (request) {
      clearTimeout(request.timer);
      this.pending.delete(id);
    }
    return request;
  }

  private rejectAll(code: NativeErrorCode): void {
    const error = new NativeBridgeError(code);
    if (this.startup) {
      clearTimeout(this.startup.timer);
      this.startup.reject(error);
      this.startup = undefined;
    }
    for (const id of this.pending.keys()) this.finishRequest(id)?.reject(error);
  }

  private fail(code: NativeErrorCode): void {
    this.currentState = 'FAILED';
    this.capabilities = undefined;
    this.rejectAll(code);
    this.child?.kill();
  }
}
