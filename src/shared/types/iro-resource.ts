export const IRO_RESOURCE_CONTRACT_VERSION = 1 as const;

export type ResourcePolicyMode = 'conservative' | 'balanced' | 'expanded' | 'pressure-recovery';
export type ResourcePressureLevel = 'normal' | 'elevated' | 'critical';
export type PriorityTier = 0 | 1 | 2 | 3 | 4;
export type BufferState =
  | 'EMPTY' | 'PRIMING' | 'READY' | 'PLAYING' | 'LOW_WATERMARK' | 'REBUFFERING'
  | 'SEEKING' | 'DRAINING' | 'EOF' | 'CANCELLED' | 'ERROR';
export type ResourceReclaimPolicy = 'protected' | 'on-pressure' | 'on-idle';
export type ResourceMetric<T> =
  | { kind: 'measured' | 'estimated' | 'configured'; value: T }
  | { kind: 'unknown'; value: null };

export interface ResourceBudgetEntry {
  owner: string;
  priority: PriorityTier;
  minBytes: number;
  targetBytes: number;
  maxBytes: number;
  allocatedBytes: number;
  reclaimPolicy: ResourceReclaimPolicy;
  reason: string;
}

export interface AdaptiveBufferPolicy {
  lowWatermarkFrames: number;
  highWatermarkFrames: number;
  capacityFrames: number;
}

export interface BufferTelemetrySnapshot extends AdaptiveBufferPolicy {
  generation: number;
  revision: number;
  state: BufferState;
  occupancyFrames: number;
  underruns: number;
  rebufferCount: number;
  seekCancellations: number;
  staleRejections: number;
  bytesRead: number;
  bytesReused: number;
}

export interface MemoryOwnershipEntry {
  owner: string;
  priority: PriorityTier;
  allocatedBytes: ResourceMetric<number>;
  reclaimPolicy: ResourceReclaimPolicy;
  reason: string;
}

export interface ResourcePolicySample {
  pressure: ResourceMetric<ResourcePressureLevel>;
}

export interface ResourceMetricsSnapshot {
  version: typeof IRO_RESOURCE_CONTRACT_VERSION;
  sampledAtMs: number;
  mode: ResourceMetric<ResourcePolicyMode>;
  pressure: ResourceMetric<ResourcePressureLevel>;
  buffer: ResourceMetric<BufferTelemetrySnapshot>;
  budgets: ResourceBudgetEntry[];
  memory: MemoryOwnershipEntry[];
}
