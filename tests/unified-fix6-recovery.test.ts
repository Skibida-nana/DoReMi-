import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);

test('UNIFIED-FIX6: Native analyzer addon.node and nrc15b-analyzer-worker.js are built and export analyzeTrackSpectrum', () => {
  const addonPath = path.join(process.cwd(), 'native', 'target', 'nrc04', 'addon.node');
  assert.ok(fs.existsSync(addonPath), `Missing native addon at ${addonPath}`);
  const addon = require(addonPath) as { analyzeTrackSpectrum?: unknown };
  assert.equal(typeof addon.analyzeTrackSpectrum, 'function');

  const workerPath = path.join(process.cwd(), 'out', 'main', 'nrc15b-analyzer-worker.js');
  assert.ok(fs.existsSync(workerPath), `Missing analyzer worker at ${workerPath}`);
});

test('UNIFIED-FIX6: MINI_PLAYER_PUBLISH_STATE preserves waveformBars and liveEnergy, and main CSP allows lossless-media:', () => {
  const regIpc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'main', 'ipc', 'register-ipc.ts'),
    'utf8',
  );
  assert.ok(regIpc.includes('waveformBars:'), 'register-ipc must forward waveformBars');
  assert.ok(regIpc.includes('liveEnergy:'), 'register-ipc must forward liveEnergy');

  const mainIdx = fs.readFileSync(path.join(process.cwd(), 'src', 'main', 'index.ts'), 'utf8');
  assert.ok(
    mainIdx.includes("connect-src 'self' lossless-media:"),
    'CSP connect-src must include lossless-media:',
  );

  const uiStoreSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'stores', 'ui-store.ts'),
    'utf8',
  );
  const coverSection = uiStoreSrc.slice(uiStoreSrc.indexOf('getCoverForTrack('), uiStoreSrc.indexOf('getPlaylistCovers('));
  assert.ok(
    coverSection.includes('isGdriveTrackId(trackId)'),
    'uiStore.getCoverForTrack must resolve gdrive artwork URLs',
  );
});
