import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  isCapabilities, isRecord, isRequestId, parseRequest, PROTOCOL_VERSION,
  type NativeCapabilities, type NativeErrorCode,
} from './protocol';

interface Addon {
  getVersion(): string;
  getCapabilities(): { protocolVersion: number; maxPayloadBytes: number };
  ping(): boolean;
  checksum(payload: Buffer): number;
  simulatePanic(): void;
}

const port = process.parentPort;
const [addonDirectory, fixture] = process.argv.slice(2);

function failStartup(code: NativeErrorCode): void {
  port.postMessage({ kind: 'startup-error', version: PROTOCOL_VERSION, code });
}

function run(): void {
  if (process.platform !== 'win32' || process.arch !== 'x64' || fixture === 'bad-arch') {
    failStartup('UNSUPPORTED_ARCH');
    return;
  }
  let addon: Addon;
  const started = performance.now();
  try {
    const directory = realpathSync(addonDirectory);
    const location = path.join(directory, 'addon.node');
    if (realpathSync(location) !== location) {
      failStartup('ADDON_LOAD_FAILED');
      return;
    }
    addon = createRequire(import.meta.url)(location) as Addon;
  } catch (error) {
    failStartup(isRecord(error) && error.code === 'ENOENT' ? 'ADDON_MISSING' : 'ADDON_LOAD_FAILED');
    return;
  }
  let capabilities: NativeCapabilities;
  try {
    capabilities = {
      ...addon.getCapabilities(),
      version: addon.getVersion(),
      arch: 'x64',
      nodeApi: Number(process.versions.napi),
      addonLoadMs: performance.now() - started,
    };
  } catch {
    failStartup('ADDON_LOAD_FAILED');
    return;
  }
  if (!isCapabilities(capabilities) || fixture === 'bad-version') {
    failStartup('PROTOCOL_MISMATCH');
    return;
  }
  let fixtureConsumed = false;
  port.on('message', ({ data }) => {
    const request = parseRequest(data);
    const envelope = {
      kind: 'response',
      version: PROTOCOL_VERSION,
      id: request?.id ?? (isRecord(data) && isRequestId(data.id) ? data.id : null),
    };
    if (!request) {
      port.postMessage({ ...envelope, ok: false, code: 'INVALID_REQUEST' });
      return;
    }
    try {
      if (request.command === 'ping' && !fixtureConsumed) {
        fixtureConsumed = true;
        if (fixture === 'timeout') return;
        if (fixture === 'crash') process.crash();
        if (fixture === 'panic') addon.simulatePanic();
      }
      let result: unknown;
      switch (request.command) {
        case 'ping':
          result = addon.ping();
          break;
        case 'getVersion':
          result = addon.getVersion();
          break;
        case 'getCapabilities':
          result = capabilities;
          break;
        case 'checksum': {
          const { payload } = request;
          const start = performance.now();
          const checksum = addon.checksum(Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength));
          result = { checksum, computeMs: performance.now() - start };
          break;
        }
      }
      port.postMessage({ ...envelope, ok: true, result });
    } catch {
      port.postMessage({ ...envelope, ok: false, code: 'COMPUTATION_FAILED' });
    }
  });
  port.postMessage({ kind: 'ready', version: PROTOCOL_VERSION, capabilities });
}

run();
