import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  AUTO_MOTION_UPGRADE_COOLDOWN_MS,
  resolveUiAnimationPolicy,
  stepAutoMotionHysteresis,
} from '../src/renderer/src/utils/animation-policy';
import { searchLibraryTracks } from '../src/shared/utils/library-search';
import { normalizeVietnameseText } from '../src/renderer/src/utils/vietnamese-search';

const BASE_PREFS = {
  uiQualityPreset: 'high' as const,
  motionMode: 'auto' as const,
  reducedMotion: false,
  vinylAnimation: true,
  backgroundEffects: true,
  dynamicAlbumColors: true,
};

test('ECU-07.1: Policy precedence & adaptationReason reflect OS reduced, ADPO critical, battery, and explicit selection', () => {
  const osReduced = resolveUiAnimationPolicy(
    { ...BASE_PREFS, motionMode: 'full' },
    { osReducedMotion: true, adpoPressure: 'normal' },
  );
  assert.equal(osReduced.effectiveMotionMode, 'reduced');
  assert.equal(osReduced.adaptationReason, 'os-reduced');

  const adpoCritical = resolveUiAnimationPolicy(
    { ...BASE_PREFS, motionMode: 'full' },
    { osReducedMotion: false, adpoPressure: 'critical' },
  );
  assert.equal(adpoCritical.effectiveMotionMode, 'lite');
  assert.equal(adpoCritical.adaptationReason, 'adpo-critical');

  const batteryAuto = resolveUiAnimationPolicy(
    { ...BASE_PREFS, motionMode: 'auto' },
    { osReducedMotion: false, adpoPressure: 'normal', onBattery: true },
  );
  assert.equal(batteryAuto.effectiveMotionMode, 'balanced');
  assert.equal(batteryAuto.adaptationReason, 'battery-or-elevated');

  const fullAuto = resolveUiAnimationPolicy(
    { ...BASE_PREFS, motionMode: 'auto' },
    { osReducedMotion: false, adpoPressure: 'normal', onBattery: false },
  );
  assert.equal(fullAuto.effectiveMotionMode, 'full');
  assert.equal(fullAuto.adaptationReason, 'auto-full');
});

test('ECU-07.2: Auto motion hysteresis downgrades immediately and waits cooldown before upgrading', () => {
  let state = { stableMode: 'full' as const, lastDowngradeAtMs: 0 };

  // Immediate downgrade on elevated/critical pressure
  state = stepAutoMotionHysteresis(state, 'lite', 1000) as typeof state;
  assert.equal(state.stableMode, 'lite');
  assert.equal(state.lastDowngradeAtMs, 1000);

  // Attempted upgrade within cooldown -> held at lite
  const held = stepAutoMotionHysteresis(state, 'full', 1000 + AUTO_MOTION_UPGRADE_COOLDOWN_MS - 100);
  assert.equal(held.stableMode, 'lite');

  // Attempted upgrade after cooldown -> allowed
  const upgraded = stepAutoMotionHysteresis(state, 'full', 1000 + AUTO_MOTION_UPGRADE_COOLDOWN_MS);
  assert.equal(upgraded.stableMode, 'full');
});

test('ECU-07.3: ProfilePage exposes Selected vs Effective motion mode readout', async () => {
  const profileSrc = await fs.readFile(
    path.resolve(process.cwd(), 'src/renderer/src/pages/ProfilePage.tsx'),
    'utf8',
  );
  assert.ok(profileSrc.includes('data-testid="motion-mode-effective-badge"'));
  assert.ok(profileSrc.includes('policy.effectiveMotionMode'));
});

test('ECU-07.4: Large library scaling (100 / 1,000 / 10,000 tracks) stays within interactive latency bounds', () => {
  for (const count of [100, 1000, 10_000]) {
    const tracks = Array.from({ length: count }, (_, idx) => ({
      id: `track-${idx}`,
      title: idx % 50 === 0 ? `Bản Giao Hưởng Mùa Thu ${idx}` : `Track Title ${idx}`,
      artist: `Nghệ sĩ ${idx % 120}`,
      albumTitle: `Album ${idx % 300}`,
      extra: 'FLAC 24-bit 96kHz',
    }));
    const t0 = performance.now();
    const matches = searchLibraryTracks(
      tracks,
      normalizeVietnameseText('ban giao huong'),
      (t) => t,
    );
    const elapsedMs = performance.now() - t0;
    assert.ok(matches.length > 0);
    assert.ok(
      elapsedMs < 250,
      `Expected ${count}-track search < 250ms, got ${elapsedMs.toFixed(2)}ms`,
    );
  }
});
