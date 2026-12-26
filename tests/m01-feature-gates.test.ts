import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertCandidateFeatureEnabled,
  getCandidateFeatureGates,
  isCandidateFeatureFreezeEnabled,
} from '../src/shared/contracts/feature-gates';

test('M01-R07: feature-gates defaults to enabled when NOT_CANDIDATE_FEATURE_FREEZE is unset', () => {
  assert.equal(isCandidateFeatureFreezeEnabled({}), false);
  assert.deepEqual(getCandidateFeatureGates({}), {
    remoteInternet: true,
    googleDrive: true,
    recap: true,
  });
  assert.doesNotThrow(() => assertCandidateFeatureEnabled('remoteInternet', {}));
  assert.doesNotThrow(() => assertCandidateFeatureEnabled('googleDrive', {}));
  assert.doesNotThrow(() => assertCandidateFeatureEnabled('recap', {}));
});

test('M01-R07: feature-gates blocks remoteInternet, googleDrive, and recap when NOT_CANDIDATE_FEATURE_FREEZE=1', () => {
  const env = { NOT_CANDIDATE_FEATURE_FREEZE: '1' };
  assert.equal(isCandidateFeatureFreezeEnabled(env), true);
  assert.deepEqual(getCandidateFeatureGates(env), {
    remoteInternet: false,
    googleDrive: false,
    recap: false,
  });
  assert.throws(() => assertCandidateFeatureEnabled('remoteInternet', env), /FEATURE_GATED_IN_CANDIDATE: remoteInternet/);
  assert.throws(() => assertCandidateFeatureEnabled('googleDrive', env), /FEATURE_GATED_IN_CANDIDATE: googleDrive/);
  assert.throws(() => assertCandidateFeatureEnabled('recap', env), /FEATURE_GATED_IN_CANDIDATE: recap/);
});

test('M01-R07: Windows IPC and HostService enforce assertCandidateFeatureEnabled', () => {
  const ipcSrc = fs.readFileSync(path.join(process.cwd(), 'src/main/ipc/register-ipc.ts'), 'utf8');
  const hostSrc = fs.readFileSync(path.join(process.cwd(), 'src/main/services/connect/host-service.ts'), 'utf8');
  assert.match(ipcSrc, /assertCandidateFeatureEnabled\('recap'\)/);
  assert.match(ipcSrc, /assertCandidateFeatureEnabled\('googleDrive'\)/);
  assert.match(ipcSrc, /assertCandidateFeatureEnabled\('remoteInternet'\)/);
  assert.match(hostSrc, /assertCandidateFeatureEnabled\('remoteInternet'\)/);
});
