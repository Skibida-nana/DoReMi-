import {
  IRO_RESOURCE_CONTRACT_VERSION,
  type ResourceMetric,
  type ResourceMetricsSnapshot,
  type ResourcePressureLevel,
} from '../../shared/types/iro-resource';
import { isRecord } from './protocol';

const kinds = new Set(['measured', 'estimated', 'configured']);
const pressures = new Set(['normal', 'elevated', 'critical']);
const modes = new Set(['conservative', 'balanced', 'expanded', 'pressure-recovery']);
const states = new Set([
  'EMPTY', 'PRIMING', 'READY', 'PLAYING', 'LOW_WATERMARK', 'REBUFFERING', 'SEEKING',
  'DRAINING', 'EOF', 'CANCELLED', 'ERROR',
]);
const reclaim = new Set(['protected', 'on-pressure', 'on-idle']);

const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const member = (set: Set<string>, value: unknown): boolean => typeof value === 'string' && set.has(value);
const label = (value: unknown): boolean => typeof value === 'string' && value.length <= 120;

function metric(value: unknown, check: (item: unknown) => boolean): boolean {
  return isRecord(value) && (value.kind === 'unknown' ? value.value === null : member(kinds, value.kind) && check(value.value));
}

export function parsePressure(value: unknown): ResourceMetric<ResourcePressureLevel> | null {
  if (!metric(value, (item) => member(pressures, item))) return null;
  const sample = value as ResourceMetric<ResourcePressureLevel>;
  return { kind: sample.kind, value: sample.value } as ResourceMetric<ResourcePressureLevel>;
}

function validBuffer(value: unknown): boolean {
  if (!isRecord(value) || !member(states, value.state)) return false;
  const { generation, capacityFrames, occupancyFrames, lowWatermarkFrames, highWatermarkFrames } = value;
  return integer(generation) && generation > 0 &&
    integer(capacityFrames) && capacityFrames <= 65_536 &&
    integer(occupancyFrames) && occupancyFrames <= capacityFrames &&
    integer(lowWatermarkFrames) && integer(highWatermarkFrames) &&
    lowWatermarkFrames <= highWatermarkFrames && highWatermarkFrames <= capacityFrames &&
    ['revision', 'underruns', 'rebufferCount', 'seekCancellations', 'staleRejections', 'bytesRead', 'bytesReused']
      .every((key) => integer(value[key]));
}

function validBudget(value: unknown): boolean {
  if (!isRecord(value) || !validOwner(value)) return false;
  const { minBytes, targetBytes, maxBytes, allocatedBytes } = value;
  return integer(minBytes) && integer(targetBytes) && integer(maxBytes) && integer(allocatedBytes) &&
    minBytes <= targetBytes && targetBytes <= maxBytes && allocatedBytes <= maxBytes;
}

function validOwner(value: Record<string, unknown>): boolean {
  return label(value.owner) && integer(value.priority) && value.priority <= 4 &&
    member(reclaim, value.reclaimPolicy) && label(value.reason);
}

export function parseResourceMetrics(value: unknown): ResourceMetricsSnapshot | null {
  if (!isRecord(value) || value.version !== IRO_RESOURCE_CONTRACT_VERSION ||
      !integer(value.sampledAtMs) || !metric(value.mode, (item) => member(modes, item)) ||
      !parsePressure(value.pressure) || !metric(value.buffer, validBuffer) ||
      !Array.isArray(value.budgets) || value.budgets.length > 3 || !value.budgets.every(validBudget) ||
      !Array.isArray(value.memory) || value.memory.length > 3 ||
      !value.memory.every((item) => isRecord(item) && validOwner(item) && metric(item.allocatedBytes, integer))) return null;
  return value as unknown as ResourceMetricsSnapshot;
}
