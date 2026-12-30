import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertExperimentalFeatureEnabled,
  getCandidateFeatureGates,
  getExperimentalFeatureGates,
  setExperimentalUatGateOverride,
} from '../src/shared/contracts/feature-gates';

const root = path.resolve(import.meta.dirname, '..');

test('X08: Experimental M07 gates default OFF and throw FEATURE_DISABLED when queried directly', () => {
  setExperimentalUatGateOverride(null);
  const gates = getExperimentalFeatureGates({});
  assert.equal(gates.momentsMvp, false);
  assert.equal(gates.adaptiveLibraryMvp, false);

  const candidate = getCandidateFeatureGates({});
  assert.equal(candidate.momentsMvp, false);
  assert.equal(candidate.adaptiveLibraryMvp, false);

  assert.throws(() => assertExperimentalFeatureEnabled('momentsMvp', {}), /FEATURE_DISABLED/);
  assert.throws(() => assertExperimentalFeatureEnabled('adaptiveLibraryMvp', {}), /FEATURE_DISABLED/);
});

test('X08: Enabling and disabling UAT experimental gates toggles access cleanly', () => {
  setExperimentalUatGateOverride({ momentsMvp: true, adaptiveLibraryMvp: true });
  assert.equal(getExperimentalFeatureGates({}).momentsMvp, true);
  assert.equal(getExperimentalFeatureGates({}).adaptiveLibraryMvp, true);
  assert.doesNotThrow(() => assertExperimentalFeatureEnabled('momentsMvp', {}));

  setExperimentalUatGateOverride({ momentsMvp: false, adaptiveLibraryMvp: false });
  assert.equal(getExperimentalFeatureGates({}).momentsMvp, false);
  assert.throws(() => assertExperimentalFeatureEnabled('momentsMvp', {}), /FEATURE_DISABLED/);
  setExperimentalUatGateOverride(null);
});

test('M07-A: Protected Windows MiniBar v1.2.0 files remain completely untouched', () => {
  const mini = fs.readFileSync(path.join(root, 'src/renderer/src/components/MiniPlayer.tsx'), 'utf8');
  assert.doesNotMatch(mini, /MomentsSheet|track_moments|momentsMvp/);
});
