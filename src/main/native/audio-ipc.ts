import { realpath, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';

import { IPC_CHANNELS } from '../../shared/contracts/channels';
import {
  NATIVE_AUDIO_PROTOCOL_VERSION as version,
  type NativeAudioCapabilities,
  type NativeAudioEvent,
  type ExtendedNativeAudioRequest,
  type NativeAudioResponse,
} from '../../shared/types/native-audio';
import type { ResourceMetricsSnapshot, ResourcePolicySample } from '../../shared/types/iro-resource';
import type { TrackRepository } from '../database/track-repository';
import { handleDisabledAudioRequest, parseAudioRequest } from './audio-protocol';
import type { NativeAudioService } from './audio-service';
import { QueuedAudioSeek } from './audio-seek-queue';

type AudioServiceFactory = (emit: (event: NativeAudioEvent) => void) => NativeAudioService;
type StaticCapabilitiesProvider = () => NativeAudioCapabilities;
const SEEK_COALESCE_MS = 8;
let createService: AudioServiceFactory | undefined;
let getStaticCapabilities: StaticCapabilitiesProvider | undefined;
let close: (() => Promise<void>) | undefined;
let activeService: NativeAudioService | null = null;

export function getNativeAudioResourceMetrics(): ResourceMetricsSnapshot | null {
  return activeService?.getResourceMetrics() ?? null;
}

export function updateNativeAudioResourcePolicy(sample: ResourcePolicySample): void {
  activeService?.updateResourcePolicy(sample);
}

export function enableExperimentalAudio(
  factory: AudioServiceFactory,
  staticCapabilities?: StaticCapabilitiesProvider,
): void {
  createService = factory;
  getStaticCapabilities = staticCapabilities;
}

export async function stopExperimentalAudio(): Promise<void> {
  await close?.();
}

export function registerNativeAudioIpc(
  repository: TrackRepository | undefined,
  isPrimaryFrame: (event: IpcMainInvokeEvent) => boolean,
): void {
  let owner: WebContents | null = null;
  let lease: symbol | null = null;
  let service: NativeAudioService | null = null;
  let queue = Promise.resolve<unknown>(undefined);
  let waiting = 0;
  let generationFloor = 0;
  let shuttingDown = false;
  let queuedSeek: QueuedAudioSeek | undefined;

  async function release() {
    const retiring = service;
    if (activeService === retiring) activeService = null;
    service = null;
    owner = null;
    lease = null;
    generationFloor = 0;
    queuedSeek = undefined;
    // The next sender must wait for this process to exit before it can start another.
    if (retiring) {
      const previous = queue;
      queue = Promise.all([previous, retiring.close()]);
      await queue;
    }
  }

  close = async () => {
    shuttingDown = true;
    await release();
  };

  ipcMain.handle(IPC_CHANNELS.NATIVE_AUDIO_REQUEST, (event, raw: unknown): Promise<NativeAudioResponse> | NativeAudioResponse => {
    if (!createService || !repository || shuttingDown) return handleDisabledAudioRequest(raw);
    if (!isPrimaryFrame(event)) return { ok: false, code: 'INVALID_REQUEST' };
    const request = parseAudioRequest(raw);
    if (!request) {
      return typeof raw === 'object' && raw !== null && 'version' in raw && raw.version !== version
        ? { ok: false, code: 'PROTOCOL_MISMATCH' }
        : { ok: false, code: 'INVALID_REQUEST' };
    }
    if (request.command === 'queryCapabilities' && (!service || !service.isRunning) && getStaticCapabilities) {
      return { ok: true, result: getStaticCapabilities() };
    }
    const sender = event.sender;
    if (owner && owner !== sender) return { ok: false, code: 'BUSY' };
    if (!owner) {
      owner = sender;
      lease = Symbol();
      const currentLease = lease;
      const lost = () => {
        sender.removeListener('did-start-navigation', navigating);
        sender.removeListener('render-process-gone', lost);
        sender.removeListener('destroyed', lost);
        if (lease === currentLease) void release();
      };
      const navigating = (details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>) => {
        if (details.isMainFrame && !details.isSameDocument) lost();
      };
      sender.on('did-start-navigation', navigating);
      sender.once('render-process-gone', lost);
      sender.once('destroyed', lost);
    }
    if (request.command === 'seek' && queuedSeek?.generation === request.generation) {
      return queuedSeek.replace(request);
    }
    if (waiting >= 4) return { ok: false, code: 'BUSY' };
    const batch = request.command === 'seek' ? new QueuedAudioSeek(request.generation) : undefined;
    queuedSeek = batch;
    const latest = batch && request.command === 'seek' ? batch.replace(request) : undefined;
    const create = createService;
    const currentLease = lease;
    waiting++;
    const run = async (request: ExtendedNativeAudioRequest, superseded = 0): Promise<NativeAudioResponse> => {
      if (lease !== currentLease || !isPrimaryFrame(event) || shuttingDown) return { ok: false, code: 'DISABLED' };
      let filename: string | undefined;
      if (request.command === 'open' || request.command === 'load') {
        if (request.generation <= generationFloor) return { ok: false, code: 'STALE_GENERATION' };
        const record = repository.findById(request.payload.trackId);
        if (!record || record.status !== 'available') return { ok: false, code: 'SOURCE_NOT_FOUND' };
        const resolved = await localSource(record.original_path);
        if (!resolved.ok) return resolved;
        filename = resolved.filename;
        if (lease !== currentLease || !isPrimaryFrame(event) || shuttingDown) return { ok: false, code: 'DISABLED' };
        generationFloor = request.generation;
      }
      service ??= create((data) => {
        if (lease === currentLease && !sender.isDestroyed()) sender.send(IPC_CHANNELS.NATIVE_AUDIO_EVENT, data);
      });
      activeService = service;
      return service.request(request, filename, superseded);
    };
    const result = queue.then(async () => {
      if (!batch) return run(request);
      // Electron delivers invokes across turns. Give consecutive seeks one short window.
      if (queuedSeek === batch) await delay(SEEK_COALESCE_MS);
      if (queuedSeek === batch) queuedSeek = undefined;
      const work = batch.take();
      try {
        work.finish(await run(work.request, work.superseded));
      } catch {
        work.finish({ ok: false, code: 'PROCESS_FAILURE' });
      }
    }).catch((): NativeAudioResponse => ({ ok: false, code: 'PROCESS_FAILURE' }));
    queue = result;
    void result.then(() => { waiting--; });
    return latest ?? result.then((reply): NativeAudioResponse => reply ?? { ok: false, code: 'PROCESS_FAILURE' });
  });
}

export async function localSource(filename: string): Promise<
  { ok: true; filename: string } | { ok: false; code: 'SOURCE_NOT_LOCAL' | 'SOURCE_IO' }
> {
  const drivePath = /^[a-z]:[\\/][^:]*$/i;
  if (!drivePath.test(filename)) return { ok: false, code: 'SOURCE_NOT_LOCAL' };
  try {
    const canonical = await realpath(filename);
    if (!drivePath.test(canonical)) return { ok: false, code: 'SOURCE_NOT_LOCAL' };
    if (!(await stat(canonical)).isFile()) return { ok: false, code: 'SOURCE_NOT_LOCAL' };
    return { ok: true, filename: canonical };
  } catch {
    return { ok: false, code: 'SOURCE_IO' };
  }
}
