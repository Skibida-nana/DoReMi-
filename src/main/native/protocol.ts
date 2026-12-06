export const PROTOCOL_VERSION = 1;
export const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_IN_FLIGHT = 4;

export interface NativeCapabilities {
  protocolVersion: number;
  maxPayloadBytes: number;
  version: string;
  arch: 'x64';
  nodeApi: number;
  addonLoadMs: number;
}

export interface NativeResults {
  ping: true;
  getVersion: string;
  getCapabilities: NativeCapabilities;
  checksum: { checksum: number; computeMs: number };
}

type SimpleCommand = Exclude<keyof NativeResults, 'checksum'>;
export type NativeRequest = { version: number; id: number } & (
  | { command: SimpleCommand }
  | { command: 'checksum'; payload: Uint8Array }
);
export type NativeCommand = NativeRequest['command'];
export type NativeErrorCode =
  | 'DISABLED' | 'NOT_READY' | 'BUSY' | 'INVALID_REQUEST' | 'INVALID_RESPONSE'
  | 'ADDON_MISSING' | 'ADDON_LOAD_FAILED' | 'UNSUPPORTED_ARCH' | 'PROTOCOL_MISMATCH'
  | 'COMPUTATION_FAILED' | 'SPAWN_FAILED' | 'TIMEOUT' | 'PROCESS_EXIT' | 'STOPPED';

export class NativeBridgeError extends Error {
  constructor(readonly code: NativeErrorCode) {
    super(code);
    this.name = 'NativeBridgeError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isRequestId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function parseRequest(value: unknown): NativeRequest | null {
  if (!isRecord(value) || value.version !== PROTOCOL_VERSION || !isRequestId(value.id)) return null;
  const { version, id, command, payload } = value;
  const keys = Object.keys(value);
  if (!keys.every((key) => ['version', 'id', 'command', 'payload'].includes(key))) return null;
  if (command === 'checksum') {
    return payload instanceof Uint8Array && payload.byteLength <= MAX_PAYLOAD_BYTES
      ? { version, id, command, payload }
      : null;
  }
  if ('payload' in value || (command !== 'ping' && command !== 'getVersion' && command !== 'getCapabilities')) {
    return null;
  }
  return { version, id, command };
}

export function isCapabilities(value: unknown): value is NativeCapabilities {
  return isRecord(value) && value.protocolVersion === PROTOCOL_VERSION
    && value.maxPayloadBytes === MAX_PAYLOAD_BYTES && value.arch === 'x64'
    && typeof value.version === 'string' && /^[0-9A-Za-z.+-]{1,64}$/.test(value.version)
    && typeof value.nodeApi === 'number' && Number.isInteger(value.nodeApi) && value.nodeApi >= 6
    && typeof value.addonLoadMs === 'number' && Number.isFinite(value.addonLoadMs) && value.addonLoadMs >= 0;
}

export function isResult(command: NativeCommand, value: unknown): value is NativeResults[NativeCommand] {
  switch (command) {
    case 'ping': return value === true;
    case 'getVersion': return typeof value === 'string' && /^[0-9A-Za-z.+-]{1,64}$/.test(value);
    case 'getCapabilities': return isCapabilities(value);
    case 'checksum':
      return isRecord(value) && typeof value.checksum === 'number'
        && Number.isInteger(value.checksum) && value.checksum >= 0 && value.checksum <= 0xffffffff
        && typeof value.computeMs === 'number' && Number.isFinite(value.computeMs) && value.computeMs >= 0;
  }
}
