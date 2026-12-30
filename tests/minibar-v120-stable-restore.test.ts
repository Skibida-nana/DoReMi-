import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeAdaptiveWaveformBarCount,
  normalizeNativeWaveformPeaksV120,
} from '../src/renderer/src/utils/waveform-seek.js';

const root = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

test('v1.2.0 Restore: MiniPlayer restores v1.2.0 pill capsule, time readout, and control layout', () => {
  const mini = readSrc('src/renderer/src/components/MiniPlayer.tsx');
  assert.match(mini, /h-\[78px\]/);
  assert.match(mini, /max-w-\[clamp\(560px,72vw,1200px\)\]/);
  assert.match(mini, /rounded-full/);
  assert.match(mini, /MiniPlayerTimeReadout/);
  assert.match(mini, /data-testid="mini-player-time-readout"/);
  assert.match(mini, /data-testid="mini-player-transport-bar"/);
  assert.match(mini, /data-testid="enter-desktop-mini-btn"/);
  assert.match(mini, /<HybridWaveformSeekBar/);
  assert.doesNotMatch(mini, /QuickEqPopover/);
  assert.doesNotMatch(mini, /PlaybackTransitionControl/);
  assert.doesNotMatch(mini, /MoreHorizontal/);
  assert.doesNotMatch(mini, /h-\[88px\]/);
});

test('v1.2.0 Restore: HybridWaveformSeekBar restores centered symmetrical bars and Tauri adapter without SoundCloud mirror', () => {
  const seekBar = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
  assert.match(seekBar, /const SOURCE_ANALYSIS_BINS = 256/);
  assert.match(seekBar, /const gap = 1\.5/);
  assert.match(seekBar, /Math\.round\(\(h - barH\) \* 0\.5\)/);
  assert.match(seekBar, /ctx\.fillRect\(playheadX - 1, 0, 2, h\)/);
  assert.match(seekBar, /h-\[22px\] w-full/);
  assert.match(seekBar, /getTrackWaveformPeaks/);
  assert.match(seekBar, /normalizeNativeWaveformPeaksV120/);
  assert.doesNotMatch(seekBar, /horizonY/);
  assert.doesNotMatch(seekBar, /lowerRatio/);
  assert.doesNotMatch(seekBar, /requestAnimationFrame/);
});

test('v1.2.0 Restore: computeAdaptiveWaveformBarCount and normalizeNativeWaveformPeaksV120 match v1.2.0 density and range', () => {
  assert.equal(computeAdaptiveWaveformBarCount(0), 84);
  assert.equal(computeAdaptiveWaveformBarCount(-10), 84);
  assert.equal(computeAdaptiveWaveformBarCount(100), 48);
  assert.equal(computeAdaptiveWaveformBarCount(450), 100);
  assert.equal(computeAdaptiveWaveformBarCount(1200), 132);

  const normalized = normalizeNativeWaveformPeaksV120([0.04, 0.5, 1.0, Number.NaN, 1.5]);
  assert.deepEqual(normalized, [0.12, 0.5, 1, 0.12, 1]);
});

test('v1.2.0 Restore: Protected screens (NowPlaying, DesktopMiniPlayerApp) remain untouched', () => {
  const nowPlaying = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');
  const desktopMini = readSrc('src/renderer/src/components/DesktopMiniPlayerApp.tsx');
  assert.doesNotMatch(nowPlaying, /<HybridWaveformSeekBar/);
  assert.match(nowPlaying, /className="lp-slider absolute inset-0/);
  assert.match(desktopMini, /<HybridWaveformSeekBar/);
});
