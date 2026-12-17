import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  MOTION_DURATIONS_MS,
  MOTION_EASINGS,
  MOTION_MODE_LABELS,
} from '../src/shared/contracts/motion-tokens';
import { resolveUiAnimationPolicy } from '../src/renderer/src/utils/animation-policy';

test('ECU-03.1 & ECU-03.2: Centralized motion tokens & easings match CSS custom properties', () => {
  const css = fs.readFileSync(
    path.resolve('src/renderer/src/styles/motion-tokens.css'),
    'utf8',
  );
  for (const [name, ms] of Object.entries(MOTION_DURATIONS_MS)) {
    assert.match(css, new RegExp(`--not-dur-${name}:\\s*${ms}ms;`));
  }
  assert.match(css, new RegExp(`--not-ease-standard:\\s*${MOTION_EASINGS.standard.replace(/[()]/g, '\\$&')}`));
  assert.match(css, new RegExp(`--not-ease-spring-snappy:\\s*${MOTION_EASINGS.springSnappy.replace(/[()]/g, '\\$&')}`));
  assert.equal(Object.keys(MOTION_MODE_LABELS).length, 5);
});

test('ECU-03.4 & ECU-03.5: Adaptive Motion 5-mode precedence, ADPO critical override, and hidden-window suspension', () => {
  const basePrefs = {
    uiQualityPreset: 'high' as const,
    motionMode: 'auto' as const,
    reducedMotion: false,
    vinylAnimation: true,
    backgroundEffects: true,
    dynamicAlbumColors: true,
  };

  // Auto on AC + normal pressure -> full
  const autoFull = resolveUiAnimationPolicy(basePrefs, {
    adpoPressure: 'normal',
    onBattery: false,
  });
  assert.equal(autoFull.effectiveMotionMode, 'full');
  assert.equal(autoFull.vinylSpinAllowed, true);

  // Auto on battery -> balanced
  const autoBattery = resolveUiAnimationPolicy(basePrefs, {
    adpoPressure: 'normal',
    onBattery: true,
  });
  assert.equal(autoBattery.effectiveMotionMode, 'balanced');

  // Critical ADPO pressure overrides even explicit 'full' mode -> 'lite'
  const criticalOverride = resolveUiAnimationPolicy(
    { ...basePrefs, motionMode: 'full' },
    { adpoPressure: 'critical', allowNonessentialVisuals: true },
  );
  assert.equal(criticalOverride.effectiveMotionMode, 'lite');
  assert.equal(criticalOverride.artworkBlurEnabled, false);

  // OS reduced-motion overrides everything -> 'reduced'
  const osReduced = resolveUiAnimationPolicy(
    { ...basePrefs, motionMode: 'full' },
    { osReducedMotion: true },
  );
  assert.equal(osReduced.effectiveMotionMode, 'reduced');
  assert.equal(osReduced.vinylSpinAllowed, false);
  assert.equal(osReduced.modeTransitionMs, 0);

  // Hidden window pauses vinyl spin without mutating preference
  const hiddenWin = resolveUiAnimationPolicy(basePrefs, { isWindowHidden: true });
  assert.equal(hiddenWin.vinylSpinAllowed, false);
});
