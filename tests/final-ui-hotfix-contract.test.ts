import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { sampleInterpolatedSpectrumBar } from '../src/renderer/src/utils/audio-telemetry.js';

const root = process.cwd();

test('Section 3 Contract (Windows): MiniPlayer uses restored v1.2.0 static waveform; Standard/Focus/Orbital NowPlaying use original linear progress bar', () => {
  const miniPlayer = fs.readFileSync(path.join(root, 'src/renderer/src/components/MiniPlayer.tsx'), 'utf8');
  const desktopMini = fs.readFileSync(path.join(root, 'src/renderer/src/components/DesktopMiniPlayerApp.tsx'), 'utf8');
  const nowPlaying = fs.readFileSync(path.join(root, 'src/renderer/src/pages/NowPlayingPage.tsx'), 'utf8');

  assert.match(miniPlayer, /<HybridWaveformSeekBar/);
  assert.match(miniPlayer, /h-\[78px\]/);
  assert.match(desktopMini, /<HybridWaveformSeekBar/);
  assert.doesNotMatch(nowPlaying, /<HybridWaveformSeekBar/);
  assert.match(nowPlaying, /className="lp-slider absolute inset-0/);
});

test('HOTFIX-01 (Windows): HybridWaveformSeekBar uses synchronous layout paint with zero rAF loop', () => {
  const seekBar = fs.readFileSync(path.join(root, 'src/renderer/src/components/HybridWaveformSeekBar.tsx'), 'utf8');
  assert.match(seekBar, /useLayoutEffect/);
  assert.match(seekBar, /displayBars/);
  assert.doesNotMatch(seekBar, /requestAnimationFrame/);
});

test('HOTFIX-02 (Windows): MiniBar restores v1.2.0 3-zone pill layout with transport, center waveform, and right tools', () => {
  const miniPlayer = fs.readFileSync(path.join(root, 'src/renderer/src/components/MiniPlayer.tsx'), 'utf8');
  assert.match(miniPlayer, /data-testid="windows-minibar-root"/);
  assert.match(miniPlayer, /data-testid="mini-player-transport-bar"/);
  assert.match(miniPlayer, /data-testid="mini-player-time-readout"/);
  assert.match(miniPlayer, /data-testid="enter-desktop-mini-btn"/);
  assert.match(miniPlayer, /rounded-full/);
});

test('HOTFIX-03 (Windows): Spectrum sampling preserves silence=0, strong bass/mid/treble dynamic range, and avoids plateau clipping', () => {
  const silence = new Uint8Array(64).fill(0);
  assert.equal(sampleInterpolatedSpectrumBar(silence, 64, 0.1, 0.2, 1).normalized, 0);

  const dynamicSignal = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    dynamicSignal[i] = i < 10 ? 225 - i * 10 : i < 32 ? 120 - (i - 10) * 3 : 35;
  }
  const low = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.02, 0.05, 1).normalized;
  const mid = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.32, 0.36, 1).normalized;
  const high = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.85, 0.90, 1).normalized;

  assert.ok(low > mid * 1.35, `Expected crisp bass-to-mid contrast (low=${low}, mid=${mid})`);
  assert.ok(mid > high * 1.8, `Expected crisp mid-to-high contrast (mid=${mid}, high=${high})`);
  assert.ok(low < 1.0, 'Must not saturate flat at 1.0');
});

test('HOTFIX-05 & HOTFIX-06 (Windows): Audio Lab spectrum canvas is decoupled from SVG EQ curve and EQ controls sit directly below graph', () => {
  const graph = fs.readFileSync(path.join(root, 'src/renderer/src/components/FrequencyResponseGraph.tsx'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'src/renderer/src/pages/AudioLabPage.tsx'), 'utf8');

  assert.match(graph, /const AudioLabSpectrumCanvas = memo/);
  assert.match(graph, /sampleInterpolatedSpectrumBar/);
  const graphIdx = page.indexOf('<FrequencyResponseGraph');
  const eqIdx = page.indexOf('<GraphicEqPanel');
  const preampIdx = page.indexOf('audio-lab-preamp-section');
  assert.ok(graphIdx > 0 && eqIdx > graphIdx && preampIdx > eqIdx, 'EQ band panel must sit directly below graph before Preamp deck');
});
