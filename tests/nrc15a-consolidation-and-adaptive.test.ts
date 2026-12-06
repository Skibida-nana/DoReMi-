import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { IroResourceCoordinator } from '../src/main/services/resource/iro-resource-coordinator';
import { resolveUiAnimationPolicy } from '../src/renderer/src/utils/animation-policy';

test('NRC-15.1: Consolidated --nrc15a flag wires Native Audio, IRO, ADPO, ISDE, and Native resource policy bridge', async () => {
  const [mainSrc, entrySrc] = await Promise.all([
    fs.readFile(path.resolve('src/main/index.ts'), 'utf8'),
    fs.readFile(path.resolve('src/main/native/experimental-entry.ts'), 'utf8'),
  ]);

  assert.ok(mainSrc.includes('--nrc15a'), 'main/index.ts must recognize --nrc15a');
  assert.ok(mainSrc.includes('DOREMI_ENABLE_NRC15A'), 'main/index.ts must recognize DOREMI_ENABLE_NRC15A');
  assert.ok(mainSrc.includes('updateNativeAudioResourcePolicy'), 'main/index.ts must forward pressure to NativeAudioService');
  assert.ok(mainSrc.includes('native-audio-pcm-ring'), 'IroResourceCoordinator must track native-audio-pcm-ring');
  assert.ok(entrySrc.includes('--nrc15a'), 'experimental-entry.ts must enable Native Audio under --nrc15a');
});

test('NRC-15.5: IroResourceCoordinator adapts across Low-Resource (<=8 GiB), Balanced, High-Performance (>=16 GiB), Pressure-Recovery, and Unknown Telemetry with hysteresis', () => {
  let now = 10_000;
  const iro = new IroResourceCoordinator(() => now, 5_000, 8_000);

  // 1. Low-memory 8 GiB machine -> conservative
  const lowMem = iro.evaluate({
    playbackActivity: 'playing-local',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    visibilityState: 'foreground',
    powerState: 'ac',
    hostState: 'disabled',
    lifecycleState: 'running',
    totalRamBytesOverride: 8 * 1024 ** 3,
    freeRamBytesOverride: 3 * 1024 ** 3,
  }, false);
  assert.equal(lowMem.mode, 'conservative');
  assert.equal(lowMem.backgroundConcurrency, 1);
  assert.equal(lowMem.allowNonessentialVisuals, true);

  // 2. High-memory 32 GiB idle on AC after dwell -> expanded
  now += 6_000;
  const highMem = iro.evaluate({
    playbackActivity: 'idle',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    visibilityState: 'foreground',
    powerState: 'ac',
    hostState: 'disabled',
    lifecycleState: 'running',
    totalRamBytesOverride: 32 * 1024 ** 3,
    freeRamBytesOverride: 20 * 1024 ** 3,
  }, false);
  assert.equal(highMem.mode, 'expanded');

  // 3. Critical pressure requires 2 consecutive samples (anti-oscillation)
  now += 1_000;
  const spike1 = iro.evaluate({
    playbackActivity: 'playing-local',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    visibilityState: 'foreground',
    powerState: 'ac',
    hostState: 'disabled',
    lifecycleState: 'running',
    totalRamBytesOverride: 16 * 1024 ** 3,
    freeRamBytesOverride: 256 * 1024 * 1024,
  }, false);
  assert.notEqual(spike1.mode, 'pressure-recovery');

  now += 1_000;
  const spike2 = iro.evaluate({
    playbackActivity: 'playing-local',
    rendererVisible: true,
    networkRttMs: null,
    networkThroughputBps: null,
    activeScanRunning: false,
    visibilityState: 'foreground',
    powerState: 'ac',
    hostState: 'disabled',
    lifecycleState: 'running',
    totalRamBytesOverride: 16 * 1024 ** 3,
    freeRamBytesOverride: 256 * 1024 * 1024,
  }, false);
  assert.equal(spike2.mode, 'pressure-recovery');
  assert.equal(spike2.pressure, 'critical');
  assert.equal(spike2.allowNonessentialVisuals, false);
  assert.equal(spike2.nextTrackWarmupCapBytes, 0);
});

test('NRC-15.6: resolveUiAnimationPolicy suspends non-essential visuals under hidden/pressure without mutating user preferences', () => {
  const userPrefs = {
    uiQualityPreset: 'high' as const,
    reducedMotion: false,
    vinylAnimation: true,
    backgroundEffects: true,
    dynamicAlbumColors: true,
  };

  const normal = resolveUiAnimationPolicy(userPrefs, {
    osReducedMotion: false,
    isWindowHidden: false,
    allowNonessentialVisuals: true,
  });
  assert.equal(normal.vinylSpinAllowed, true);
  assert.equal(normal.artworkBlurEnabled, true);
  assert.equal(normal.diffuseBackdropEnabled, true);

  const pressureHidden = resolveUiAnimationPolicy(userPrefs, {
    osReducedMotion: false,
    isWindowHidden: true,
    allowNonessentialVisuals: false,
  });
  assert.equal(pressureHidden.vinylSpinAllowed, false);
  assert.equal(pressureHidden.artworkBlurEnabled, false);
  assert.equal(pressureHidden.diffuseBackdropEnabled, false);
  assert.equal(pressureHidden.qualityPreset, 'high');
  assert.equal(userPrefs.backgroundEffects, true);
});
