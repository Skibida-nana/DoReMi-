import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

test('RFE-FIX5-R1: tauri-preload-shim satisfies StatisticsDashboardData, HostSnapshot, and ConnectClientSnapshot contracts', async () => {
  const shim = await fs.readFile(path.resolve('qa/experiments/nrc14-tauri/tauri-preload-shim.ts'), 'utf8');

  for (const field of ['byDay', 'byHour', 'topAlbums', 'deletedGroup', 'hasAnyData']) {
    assert.ok(shim.includes(field), `getListeningStatistics missing "${field}"`);
  }
  for (const field of ['displayName', 'authorizedDevices', 'sharedSources', 'metrics', 'diagnostics']) {
    assert.ok(shim.includes(field), `connectGetHostSnapshot missing "${field}"`);
  }
  for (const field of ['rememberedHosts', 'discoveredHosts', 'enrollment']) {
    assert.ok(shim.includes(field), `connectGetClientSnapshot missing "${field}"`);
  }
});

test('RFE-FIX5-R1: AudioLabPage exposes capability-gated Analyzer entry point', async () => {
  const audioLab = await fs.readFile(path.resolve('src/renderer/src/pages/AudioLabPage.tsx'), 'utf8');
  assert.ok(audioLab.includes('audio-lab-analyzer-section'));
  assert.ok(audioLab.includes('audio-lab-analyze-btn'));
  assert.ok(audioLab.includes('analyzeTrackSpectrum'));
});
