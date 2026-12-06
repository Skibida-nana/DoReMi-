import test from 'node:test';
import assert from 'node:assert/strict';
import { IroResourceCoordinator } from '../src/main/services/resource/iro-resource-coordinator';
import { resolveUiAnimationPolicy } from '../src/renderer/src/utils/animation-policy';

const GIB = 1024 ** 3;

test('ADPO NRC-10: Orthogonal hardware, battery, visibility, and Host states adapt budgets deterministically', () => {
  let now = 10_000;
  const coordinator = new IroResourceCoordinator(() => now, 5_000, 8_000);

  // 8 GB laptop on AC, foreground idle -> conservative after dwell/samples
  now += 6_000;
  const res8g = coordinator.evaluate(
    {
      playbackActivity: 'playing-local',
      rendererVisible: true,
      networkRttMs: null,
      networkThroughputBps: null,
      activeScanRunning: false,
      visibilityState: 'foreground',
      powerState: 'ac',
      hostState: 'disabled',
      totalRamBytesOverride: 8 * GIB,
      freeRamBytesOverride: 4 * GIB,
      cpuUtilizationPct: 25,
    },
    false,
  );
  assert.equal(res8g.mode, 'conservative');
  assert.equal(res8g.allowNonessentialVisuals, true);
  assert.equal(res8g.libraryPageCacheBudget, 12);
  assert.ok(res8g.nextTrackWarmupCapBytes <= 1024 * 1024);

  // 32 GB desktop on battery while minimized with active Host streams
  now += 10_000;
  const resBatteryHost = coordinator.evaluate(
    {
      playbackActivity: 'idle',
      rendererVisible: false,
      networkRttMs: 40,
      networkThroughputBps: null,
      activeScanRunning: false,
      visibilityState: 'minimized',
      powerState: 'battery',
      hostState: 'active-client-streams',
      totalRamBytesOverride: 32 * GIB,
      freeRamBytesOverride: 16 * GIB,
      cpuUtilizationPct: 15,
    },
    true,
  );
  assert.equal(resBatteryHost.mode, 'conservative');
  assert.equal(resBatteryHost.allowNonessentialVisuals, false);
  assert.equal(resBatteryHost.idleSamplingMs, 30_000);
  assert.equal(resBatteryHost.allowSpeculativeWork, false);
  assert.ok(resBatteryHost.backgroundConcurrency >= 1, 'Host streaming keeps >= 1 background slot');

  // 32 GB desktop on AC, foreground idle -> expanded
  now += 10_000;
  const res32gAc = coordinator.evaluate(
    {
      playbackActivity: 'idle',
      rendererVisible: true,
      networkRttMs: null,
      networkThroughputBps: null,
      activeScanRunning: false,
      visibilityState: 'foreground',
      powerState: 'ac',
      hostState: 'disabled',
      totalRamBytesOverride: 32 * GIB,
      freeRamBytesOverride: 16 * GIB,
      cpuUtilizationPct: 10,
    },
    false,
  );
  assert.equal(res32gAc.mode, 'expanded');
  assert.equal(res32gAc.libraryPageCacheBudget, 24);
  assert.equal(res32gAc.allowNonessentialVisuals, true);
});

test('ADPO NRC-10/11: Unknown telemetry falls back conservatively without throwing', () => {
  let now = 10_000;
  const coordinator = new IroResourceCoordinator(() => now, 5_000, 8_000);

  for (let i = 0; i < 3; i += 1) {
    now += 6_000;
    const res = coordinator.evaluate(
      {
        playbackActivity: 'paused',
        rendererVisible: true,
        networkRttMs: null,
        networkThroughputBps: null,
        activeScanRunning: false,
        totalRamBytesOverride: 0,
        freeRamBytesOverride: -1,
        cpuUtilizationPct: null,
      },
      null,
    );
    if (i >= 1) {
      assert.equal(res.mode, 'conservative');
      assert.equal(res.reason, 'unknown-telemetry-conservative-fallback');
    }
  }
});

test('ADPO NRC-11: Hidden window disables vinylSpinAllowed without altering user quality preset', () => {
  const visible = resolveUiAnimationPolicy(
    {
      uiQualityPreset: 'high',
      reducedMotion: false,
      vinylAnimation: true,
      backgroundEffects: true,
      dynamicAlbumColors: true,
    },
    { isWindowHidden: false },
  );
  const hidden = resolveUiAnimationPolicy(
    {
      uiQualityPreset: 'high',
      reducedMotion: false,
      vinylAnimation: true,
      backgroundEffects: true,
      dynamicAlbumColors: true,
    },
    { isWindowHidden: true },
  );
  assert.equal(visible.vinylSpinAllowed, true);
  assert.equal(hidden.vinylSpinAllowed, false);
  assert.equal(hidden.qualityPreset, 'high');
  assert.equal(hidden.diffuseBackdropEnabled, true);
});
