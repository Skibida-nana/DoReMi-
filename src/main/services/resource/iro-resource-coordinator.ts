import os from 'node:os';
import {
  IRO_RESOURCE_CONTRACT_VERSION,
  type MemoryOwnershipEntry,
  type PriorityTier,
  type ResourceBudgetEntry,
  type ResourceMetric,
  type ResourceMetricsSnapshot,
  type ResourcePolicyMode,
  type ResourcePolicySample,
  type ResourcePressureLevel,
} from '../../../shared/types/iro-resource';

export interface HardwareCapabilitySnapshot {
  totalRamBytes: number;
  freeRamBytes: number;
  logicalCpuCount: number;
  onBattery: ResourceMetric<boolean>;
}

export type AdpoVisibilityState =
  | 'foreground'
  | 'minimized'
  | 'hidden'
  | 'mini-player-visible'
  | 'multiple-windows-visible';

export type AdpoPowerState = 'ac' | 'battery' | 'battery-saver' | 'unknown';
export type AdpoHostState = 'disabled' | 'standby' | 'active' | 'active-client-streams';
export type AdpoLifecycleState =
  | 'starting'
  | 'running'
  | 'suspending'
  | 'resuming'
  | 'shutting-down';

export interface RuntimeActivitySignals {
  playbackActivity: 'idle' | 'playing-local' | 'playing-remote' | 'paused' | 'buffering';
  rendererVisible: boolean;
  networkRttMs: number | null;
  networkThroughputBps: number | null;
  activeScanRunning: boolean;
  visibilityState?: AdpoVisibilityState;
  powerState?: AdpoPowerState;
  hostState?: AdpoHostState;
  lifecycleState?: AdpoLifecycleState;
  /** Optional override for deterministic unit tests */
  freeRamBytesOverride?: number;
  totalRamBytesOverride?: number;
  cpuUtilizationPct?: number | null;
}

export interface PolicyEvaluationResult {
  mode: ResourcePolicyMode;
  pressure: ResourcePressureLevel;
  backgroundConcurrency: number;
  remoteRawBudgetBytes: number;
  remoteWorkBudgetBytes: number;
  artworkThumbCacheBytes: number;
  nextTrackWarmupCapBytes: number;
  libraryPageCacheBudget: number;
  allowSpeculativeWork: boolean;
  allowNonessentialVisuals: boolean;
  idleSamplingMs: number;
  reason: string;
  transitioned: boolean;
}

export interface ScheduledJobHandle {
  key: string;
  cancel: () => void;
}

interface QueuedJob {
  key: string;
  priority: PriorityTier;
  enqueuedAtMs: number;
  controller: AbortController;
  run: (signal: AbortSignal) => Promise<void>;
}

const DEFAULT_MIN_DWELL_MS = 5_000;
const DEFAULT_COOLDOWN_MS = 8_000;
const CONSECUTIVE_PRESSURE_SAMPLES = 2;
const HARD_NEXT_TRACK_WARMUP_CAP_BYTES = 1024 * 1024; // Protected <= 1 MB contract

export class IroResourceCoordinator {
  private mode: ResourcePolicyMode = 'balanced';
  private pressure: ResourcePressureLevel = 'normal';
  private lastTransitionMs = 0;
  private lastPressureMs = 0;
  private consecutiveElevated = 0;
  private consecutiveCritical = 0;
  private consecutiveUnknown = 0;
  private lastReason = 'initial-balanced';

  private readonly memoryOwners = new Map<string, MemoryOwnershipEntry>();
  private readonly reclaimHooks = new Map<string, (targetBytes: number) => number>();
  private readonly jobQueue: QueuedJob[] = [];
  private activeJobs = 0;
  private deferredJobs = 0;
  private maxConcurrentJobs = 2;
  private policyTransitions = 0;
  private lastEvaluation: PolicyEvaluationResult | null = null;

  constructor(
    private readonly nowMs: () => number = () => Date.now(),
    private readonly minDwellMs: number = DEFAULT_MIN_DWELL_MS,
    private readonly cooldownMs: number = DEFAULT_COOLDOWN_MS,
  ) {}

  detectHardwareCapabilities(onBattery: boolean | null = null): HardwareCapabilitySnapshot {
    return {
      totalRamBytes: os.totalmem(),
      freeRamBytes: os.freemem(),
      logicalCpuCount: Math.max(1, os.cpus().length),
      onBattery:
        onBattery === null
          ? { kind: 'unknown', value: null }
          : { kind: 'measured', value: onBattery },
    };
  }

  evaluate(signals: RuntimeActivitySignals, onBattery: boolean | null = null): PolicyEvaluationResult {
    const now = this.nowMs();
    const hw = this.detectHardwareCapabilities(onBattery);
    const totalRam = signals.totalRamBytesOverride ?? hw.totalRamBytes;
    const freeRam = signals.freeRamBytesOverride ?? hw.freeRamBytes;

    const observedPressure = this.classifyPressure(totalRam, freeRam, signals.cpuUtilizationPct ?? null);
    let transitioned = false;

    if (observedPressure === null) {
      this.consecutiveUnknown += 1;
      this.consecutiveElevated = 0;
      this.consecutiveCritical = 0;
      if (
        this.consecutiveUnknown >= CONSECUTIVE_PRESSURE_SAMPLES &&
        this.mode !== 'conservative' &&
        now - this.lastTransitionMs >= this.minDwellMs
      ) {
        this.mode = 'conservative';
        this.pressure = 'normal';
        this.lastTransitionMs = now;
        this.policyTransitions += 1;
        this.lastReason = 'unknown-telemetry-conservative-fallback';
        transitioned = true;
      }
    } else {
      this.consecutiveUnknown = 0;
      if (observedPressure === 'critical') {
        this.consecutiveCritical += 1;
        this.consecutiveElevated += 1;
        this.lastPressureMs = now;
      } else if (observedPressure === 'elevated') {
        this.consecutiveCritical = 0;
        this.consecutiveElevated += 1;
        this.lastPressureMs = now;
      } else {
        this.consecutiveCritical = 0;
        this.consecutiveElevated = 0;
      }

      const targetMode = this.selectTargetMode(totalRam, onBattery, signals);
      const canTransition =
        now - this.lastTransitionMs >= this.minDwellMs &&
        (targetMode !== 'pressure-recovery' ? now - this.lastPressureMs >= this.cooldownMs || this.mode !== 'pressure-recovery' : true);

      if (this.consecutiveCritical >= CONSECUTIVE_PRESSURE_SAMPLES) {
        if (this.mode !== 'pressure-recovery') {
          this.mode = 'pressure-recovery';
          this.pressure = 'critical';
          this.lastTransitionMs = now;
          this.policyTransitions += 1;
          this.lastReason = 'critical-resource-pressure';
          transitioned = true;
          this.triggerPressureReclaim();
        } else {
          this.pressure = 'critical';
        }
      } else if (this.consecutiveElevated >= CONSECUTIVE_PRESSURE_SAMPLES) {
        if (this.mode !== 'conservative' && this.mode !== 'pressure-recovery' && canTransition) {
          this.mode = 'conservative';
          this.pressure = 'elevated';
          this.lastTransitionMs = now;
          this.policyTransitions += 1;
          this.lastReason = 'elevated-resource-pressure';
          transitioned = true;
        } else {
          this.pressure = 'elevated';
        }
      } else if (observedPressure === 'normal' && targetMode !== this.mode && canTransition) {
        this.mode = targetMode;
        this.pressure = 'normal';
        this.lastTransitionMs = now;
        this.policyTransitions += 1;
        this.lastReason = `normal-${targetMode}`;
        transitioned = true;
      } else if (observedPressure === 'normal' && this.mode !== 'pressure-recovery') {
        this.pressure = 'normal';
      }
    }

    const budgets = this.computeBudgets(signals);
    this.maxConcurrentJobs = budgets.backgroundConcurrency;
    void this.drainJobs();

    const result: PolicyEvaluationResult = {
      ...budgets,
      mode: this.mode,
      pressure: this.pressure,
      reason: this.lastReason,
      transitioned,
    };
    this.lastEvaluation = result;
    return result;
  }

  getLastEvaluation(): PolicyEvaluationResult | null {
    return this.lastEvaluation;
  }

  private classifyPressure(
    totalRamBytes: number,
    freeRamBytes: number,
    cpuPct: number | null,
  ): ResourcePressureLevel | null {
    if (!Number.isFinite(totalRamBytes) || totalRamBytes <= 0 || !Number.isFinite(freeRamBytes) || freeRamBytes < 0) {
      return null;
    }
    const freeRatio = freeRamBytes / totalRamBytes;
    const freeMiB = freeRamBytes / (1024 * 1024);

    if (freeMiB < 512 || freeRatio < 0.08 || (cpuPct !== null && cpuPct >= 92)) {
      return 'critical';
    }
    if (freeMiB < 1280 || freeRatio < 0.18 || (cpuPct !== null && cpuPct >= 75)) {
      return 'elevated';
    }
    return 'normal';
  }

  private selectTargetMode(
    totalRamBytes: number,
    onBattery: boolean | null,
    signals: RuntimeActivitySignals,
  ): ResourcePolicyMode {
    const totalGiB = totalRamBytes / (1024 ** 3);
    const batteryActive =
      onBattery === true || signals.powerState === 'battery' || signals.powerState === 'battery-saver';
    const hiddenOrMinimized =
      !signals.rendererVisible ||
      signals.visibilityState === 'minimized' ||
      signals.visibilityState === 'hidden';
    if (totalGiB <= 8.5 || batteryActive || hiddenOrMinimized) {
      return 'conservative';
    }
    if (
      totalGiB >= 15.5 &&
      !batteryActive &&
      signals.playbackActivity === 'idle' &&
      signals.hostState !== 'active-client-streams'
    ) {
      return 'expanded';
    }
    return 'balanced';
  }

  private computeBudgets(signals: RuntimeActivitySignals): Omit<
    PolicyEvaluationResult,
    'mode' | 'pressure' | 'reason' | 'transitioned'
  > {
    const isActivePlayback =
      signals.playbackActivity === 'playing-local' ||
      signals.playbackActivity === 'playing-remote' ||
      signals.playbackActivity === 'buffering';
    const hostStreaming = signals.hostState === 'active-client-streams';
    const hiddenOrMinimized =
      !signals.rendererVisible ||
      signals.visibilityState === 'minimized' ||
      signals.visibilityState === 'hidden';
    const onBattery = signals.powerState === 'battery' || signals.powerState === 'battery-saver';
    const highRtt = signals.networkRttMs !== null && signals.networkRttMs > 250;
    const allowNonessentialVisuals = !hiddenOrMinimized;
    const idleSamplingMs = hiddenOrMinimized || onBattery ? 30_000 : 15_000;

    switch (this.mode) {
      case 'pressure-recovery':
        return {
          backgroundConcurrency: 1,
          remoteRawBudgetBytes: 1 * 1024 * 1024,
          remoteWorkBudgetBytes: 1 * 1024 * 1024,
          artworkThumbCacheBytes: 1 * 1024 * 1024,
          nextTrackWarmupCapBytes: 0,
          libraryPageCacheBudget: 8,
          allowSpeculativeWork: false,
          allowNonessentialVisuals: false,
          idleSamplingMs: 30_000,
        };
      case 'conservative':
        return {
          backgroundConcurrency: isActivePlayback || hostStreaming ? 1 : 2,
          remoteRawBudgetBytes: 2 * 1024 * 1024,
          remoteWorkBudgetBytes: 1536 * 1024,
          artworkThumbCacheBytes: 2 * 1024 * 1024,
          nextTrackWarmupCapBytes: highRtt || onBattery ? 512 * 1024 : HARD_NEXT_TRACK_WARMUP_CAP_BYTES,
          libraryPageCacheBudget: 12,
          allowSpeculativeWork: !highRtt && !onBattery,
          allowNonessentialVisuals,
          idleSamplingMs,
        };
      case 'expanded':
        return {
          backgroundConcurrency: isActivePlayback || hostStreaming ? 2 : 4,
          remoteRawBudgetBytes: 4 * 1024 * 1024,
          remoteWorkBudgetBytes: 2 * 1024 * 1024,
          artworkThumbCacheBytes: 4 * 1024 * 1024,
          nextTrackWarmupCapBytes: HARD_NEXT_TRACK_WARMUP_CAP_BYTES,
          libraryPageCacheBudget: 24,
          allowSpeculativeWork: true,
          allowNonessentialVisuals,
          idleSamplingMs,
        };
      case 'balanced':
      default:
        return {
          backgroundConcurrency: isActivePlayback || hostStreaming ? 2 : 3,
          remoteRawBudgetBytes: 4 * 1024 * 1024,
          remoteWorkBudgetBytes: 2 * 1024 * 1024,
          artworkThumbCacheBytes: 3 * 1024 * 1024,
          nextTrackWarmupCapBytes: HARD_NEXT_TRACK_WARMUP_CAP_BYTES,
          libraryPageCacheBudget: 16,
          allowSpeculativeWork: !highRtt,
          allowNonessentialVisuals,
          idleSamplingMs,
        };
    }
  }

  registerMemoryOwner(
    entry: MemoryOwnershipEntry,
    reclaimHook?: (targetBytes: number) => number,
  ): void {
    this.memoryOwners.set(entry.owner, entry);
    if (reclaimHook) {
      this.reclaimHooks.set(entry.owner, reclaimHook);
    }
  }

  private triggerPressureReclaim(): void {
    for (const [owner, entry] of this.memoryOwners) {
      if (entry.reclaimPolicy === 'on-pressure') {
        const hook = this.reclaimHooks.get(owner);
        if (hook) {
          const remaining = hook(0);
          this.memoryOwners.set(owner, {
            ...entry,
            allocatedBytes: { kind: 'measured', value: remaining },
          });
        }
      }
    }
  }

  scheduleBackgroundJob(
    key: string,
    priority: PriorityTier,
    run: (signal: AbortSignal) => Promise<void>,
  ): ScheduledJobHandle {
    const existing = this.jobQueue.find((j) => j.key === key);
    if (existing) {
      return {
        key,
        cancel: () => this.cancelJob(key),
      };
    }
    const controller = new AbortController();
    this.jobQueue.push({
      key,
      priority,
      enqueuedAtMs: this.nowMs(),
      controller,
      run,
    });
    // Sort by priority (lower tier = higher priority), then FIFO age to avoid starvation
    this.jobQueue.sort((a, b) => a.priority - b.priority || a.enqueuedAtMs - b.enqueuedAtMs);
    this.deferredJobs = this.jobQueue.length;
    void this.drainJobs();
    return {
      key,
      cancel: () => this.cancelJob(key),
    };
  }

  cancelJob(key: string): void {
    const idx = this.jobQueue.findIndex((j) => j.key === key);
    if (idx >= 0) {
      const [job] = this.jobQueue.splice(idx, 1);
      job.controller.abort();
      this.deferredJobs = this.jobQueue.length;
    }
  }

  private async drainJobs(): Promise<void> {
    while (this.activeJobs < this.maxConcurrentJobs && this.jobQueue.length > 0) {
      const next = this.jobQueue.shift()!;
      this.deferredJobs = this.jobQueue.length;
      if (next.controller.signal.aborted) continue;
      this.activeJobs += 1;
      void next
        .run(next.controller.signal)
        .catch(() => {})
        .finally(() => {
          this.activeJobs = Math.max(0, this.activeJobs - 1);
          void this.drainJobs();
        });
    }
  }

  toNativePolicySample(): ResourcePolicySample {
    return {
      pressure: { kind: 'measured', value: this.pressure },
    };
  }

  buildUnifiedSnapshot(
    signals: RuntimeActivitySignals,
    nativeSnapshot: ResourceMetricsSnapshot | null = null,
  ): ResourceMetricsSnapshot & {
    activeJobs: number;
    deferredJobs: number;
    policyTransitions: number;
    reason: string;
  } {
    const evalBudgets = this.computeBudgets(signals);
    const appBudgets: ResourceBudgetEntry[] = [
      {
        owner: 'remote-playback-buffer',
        priority: 1,
        minBytes: 1024 * 1024,
        targetBytes: evalBudgets.remoteRawBudgetBytes,
        maxBytes: 4 * 1024 * 1024,
        allocatedBytes:
          this.memoryOwners.get('remote-playback-buffer')?.allocatedBytes.value ?? 0,
        reclaimPolicy: 'on-idle',
        reason: this.lastReason,
      },
      {
        owner: 'artwork-thumb-cache',
        priority: 2,
        minBytes: 512 * 1024,
        targetBytes: evalBudgets.artworkThumbCacheBytes,
        maxBytes: 4 * 1024 * 1024,
        allocatedBytes:
          this.memoryOwners.get('artwork-thumb-cache')?.allocatedBytes.value ?? 0,
        reclaimPolicy: 'on-pressure',
        reason: this.lastReason,
      },
      {
        owner: 'next-track-warmup',
        priority: 3,
        minBytes: 0,
        targetBytes: evalBudgets.nextTrackWarmupCapBytes,
        maxBytes: HARD_NEXT_TRACK_WARMUP_CAP_BYTES,
        allocatedBytes: 0,
        reclaimPolicy: 'on-pressure',
        reason: this.lastReason,
      },
    ];

    const mergedBudgets = [...(nativeSnapshot?.budgets ?? []), ...appBudgets];
    const mergedMemory = [...(nativeSnapshot?.memory ?? []), ...this.memoryOwners.values()];

    return {
      version: IRO_RESOURCE_CONTRACT_VERSION,
      sampledAtMs: this.nowMs(),
      mode: { kind: 'configured', value: this.mode },
      pressure: { kind: 'measured', value: this.pressure },
      buffer: nativeSnapshot?.buffer ?? { kind: 'unknown', value: null },
      budgets: mergedBudgets,
      memory: mergedMemory,
      activeJobs: this.activeJobs,
      deferredJobs: this.deferredJobs,
      policyTransitions: this.policyTransitions,
      reason: this.lastReason,
    };
  }
}
