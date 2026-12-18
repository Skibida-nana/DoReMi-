import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('NER-FIX1-REG01 (superseded by R19-02): HybridWaveformSeekBar uses static track waveform without rAF live bar animation', () => {
  const src = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
  assert.doesNotMatch(src, /requestAnimationFrame/, 'R19-02 removes live rAF bar-height animation from compact seek bars');
  assert.doesNotMatch(src, /BoundedAudioTelemetrySession/, 'R19-02 removes live telemetry loop from compact seek bars');
  assert.match(src, /displayBars/);
});

test('NER-FIX1-REG02 (superseded by R19-02): mini-player-bridge & window avoid 80ms liveBands FFT polling and backgroundThrottling toggle', () => {
  const bridgeSrc = readSrc('src/renderer/src/player/mini-player-bridge.ts');
  assert.doesNotMatch(bridgeSrc, /telemetryInterval/, 'R19-02 removes 80ms liveBands FFT polling');
  assert.match(bridgeSrc, /liveEnergy:\s*0/);
  assert.match(bridgeSrc, /liveBands:\s*null/);

  const ipcSrc = readSrc('src/main/ipc/register-ipc.ts');
  assert.match(ipcSrc, /pureAudioRequested:/);

  const winMgrSrc = readSrc('src/main/windows/mini-player-window.ts');
  assert.doesNotMatch(winMgrSrc, /setBackgroundThrottling/);
});

test('NER-FIX1-UI01: Shared Control Material System & SegmentedControl unified across Settings, Audio Lab, and QuickEq', () => {
  const css = readSrc('src/renderer/src/styles/index.css');
  assert.match(css, /\.not-control-secondary/);
  assert.match(css, /\.not-segmented-track/);
  assert.match(css, /\.not-segmented-item/);

  const settingsSrc = readSrc('src/renderer/src/pages/SettingsPage.tsx');
  assert.match(settingsSrc, /SegmentedControl/);
  assert.match(settingsSrc, /className="not-control-secondary"/);

  const audioLabSrc = readSrc('src/renderer/src/pages/AudioLabPage.tsx');
  assert.match(audioLabSrc, /SegmentedControl<'graphic' \| 'parametric'>/);
  assert.match(audioLabSrc, /SegmentedControl<'A' \| 'B'>/);
  assert.match(audioLabSrc, /not-control-secondary/);

  const quickEqSrc = readSrc('src/renderer/src/components/QuickEqPopover.tsx');
  assert.match(quickEqSrc, /not-segmented-track/);
  assert.match(quickEqSrc, /not-segmented-item/);
});

test('NER-FIX1-LIB: LibraryPage removes duplicate sourcePicker alongside LibrarySourceHub', () => {
  const libSrc = readSrc('src/renderer/src/pages/LibraryPage.tsx');
  assert.doesNotMatch(libSrc, /Bộ sưu tập âm nhạc/);
  assert.doesNotMatch(libSrc, /\{sourcePicker\}/);
});
