import test from 'node:test';
import assert from 'node:assert/strict';
import { IroResourceCoordinator } from '../src/main/services/resource/iro-resource-coordinator';
import { RemotePlaybackBuffer, validateCacheableAudioRange } from '../src/main/services/connect/remote-playback-buffer';

test('IroResourceCoordinator enforces hysteresis, consecutive samples, pressure reclaim, and <= 1MB warmup cap', () => {
  let now = 10_000;
  const coordinator = new IroResourceCoordinator(() => now, 5_000, 8_000);

  let reclaimedTo: number | null = null;
  coordinator.registerMemoryOwner(
    {
      owner: 'artwork-thumb-cache',
      priority: 2,
      allocatedBytes: { kind: 'measured', value: 3 * 1024 * 1024 },
      reclaimPolicy: 'on-pressure',
      reason: 'test',
    },
    (target) => {
      reclaimedTo = target;
      return 0;
    },
  );

  // Single critical sample should NOT immediately oscillate policy (requires 2 consecutive)
  const r1 = coordinator.evaluate({
    playbackActivity: 'playing-local',
    rendererVisible: true,
    networkRttMs: 20,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 8 * 1024 ** 3,
    freeRamBytesOverride: 300 * 1024 * 1024, // < 512 MiB critical
  });
  assert.notEqual(r1.mode, 'pressure-recovery');

  // Second consecutive critical sample triggers pressure-recovery + reclaim hook + 0 warmup
  now += 1000;
  const r2 = coordinator.evaluate({
    playbackActivity: 'playing-local',
    rendererVisible: true,
    networkRttMs: 20,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 8 * 1024 ** 3,
    freeRamBytesOverride: 300 * 1024 * 1024,
  });
  assert.equal(r2.mode, 'pressure-recovery');
  assert.equal(r2.pressure, 'critical');
  assert.equal(r2.nextTrackWarmupCapBytes, 0);
  assert.equal(r2.allowSpeculativeWork, false);
  assert.equal(reclaimedTo, 0);

  // Immediate normal sample within dwell/cooldown does NOT oscillate back prematurely
  now += 1000;
  const r3 = coordinator.evaluate({
    playbackActivity: 'idle',
    rendererVisible: true,
    networkRttMs: 10,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 32 * 1024 ** 3,
    freeRamBytesOverride: 20 * 1024 ** 3,
  });
  assert.equal(r3.mode, 'pressure-recovery');

  // After dwell + cooldown, recovers cleanly and preserves <= 1MB warmup cap
  now += 10_000;
  const r4 = coordinator.evaluate({
    playbackActivity: 'idle',
    rendererVisible: true,
    networkRttMs: 10,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 32 * 1024 ** 3,
    freeRamBytesOverride: 20 * 1024 ** 3,
  });
  assert.equal(r4.mode, 'expanded');
  assert.ok(r4.nextTrackWarmupCapBytes <= 1024 * 1024);
});

test('IroResourceCoordinator falls back to conservative on unknown telemetry and respects job priority', async () => {
  let now = 20_000;
  const coordinator = new IroResourceCoordinator(() => now, 5_000, 8_000);
  coordinator.evaluate({
    playbackActivity: 'idle',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 0, // invalid/unknown
    freeRamBytesOverride: -1,
  });
  now += 6_000;
  const res = coordinator.evaluate({
    playbackActivity: 'idle',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    totalRamBytesOverride: 0,
    freeRamBytesOverride: -1,
  });
  assert.equal(res.mode, 'conservative');

  const order: string[] = [];
  coordinator.scheduleBackgroundJob('low-scan', 4, async () => { order.push('low'); });
  coordinator.scheduleBackgroundJob('high-art', 2, async () => { order.push('high'); });
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(order.includes('low') && order.includes('high'));
});

test('RemotePlaybackBuffer honors adaptive byte budgets and pressure reclaim', () => {
  const buf = new RemotePlaybackBuffer();
  const total = 1024 * 1024;
  const rev = `${total}:1`;
  for (let i = 0; i < 4; i++) {
    const start = i * 256 * 1024;
    const end = start + 256 * 1024 - 1;
    const range = validateCacheableAudioRange(
      206,
      {
        'content-range': `bytes ${start}-${end}/${total}`,
        'content-length': String(256 * 1024),
        'content-type': 'audio/flac',
        etag: '"e1"',
        'x-doremi-source-revision': rev,
        'x-doremi-transfer-mode': 'direct-original',
      },
      `bytes=${start}-${end}`,
    )!;
    const cap = buf.capture('k1', range);
    assert.ok(cap);
    cap.append(Buffer.alloc(256 * 1024, i));
    cap.finish(true);
  }
  assert.equal(buf.snapshot().managedBytes, 1024 * 1024);
  buf.reclaimToBudget(512 * 1024);
  assert.equal(buf.snapshot().managedBytes, 512 * 1024);
  buf.clear();
});
