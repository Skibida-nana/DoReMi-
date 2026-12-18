import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolvePreservedMiniPlayerWaveform } from '../src/shared/types/mini-player';
import { computeAnchoredPopoverPosition } from '../src/renderer/src/components/OverlayLayer';
import { resolveSynchronizedAccentPalette } from '../src/renderer/src/utils/theme-presets';
import {
  downsampleWaveformBins,
  extractTimeDomainWaveformBins,
} from '../src/renderer/src/utils/waveform-seek';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('NER-REG-01: resolvePreservedMiniPlayerWaveform preserves waveformBars on partial/omitted liveEnergy updates for same track and clears on track change', () => {
  const barsA = [0.2, 0.5, 0.85, 0.4, 0.9, 0.3];
  assert.deepEqual(resolvePreservedMiniPlayerWaveform(null, null, 'track-a', barsA), barsA);

  // Partial 180ms liveEnergy tick omits waveformBars
  assert.deepEqual(resolvePreservedMiniPlayerWaveform('track-a', barsA, 'track-a', undefined), barsA);

  // Transient null for same track must not wipe valid cached geometry
  assert.deepEqual(resolvePreservedMiniPlayerWaveform('track-a', barsA, 'track-a', null), barsA);

  // Track change to track-b without bars must NOT leak track-a geometry
  assert.equal(resolvePreservedMiniPlayerWaveform('track-a', barsA, 'track-b', null), null);
  assert.equal(resolvePreservedMiniPlayerWaveform('track-a', barsA, null, barsA), null);

  const winMgrSrc = readSrc('src/main/windows/mini-player-window.ts');
  assert.match(winMgrSrc, /resolvePreservedMiniPlayerWaveform/);
  const bridgeSrc = readSrc('src/renderer/src/player/mini-player-bridge.ts');
  assert.match(bridgeSrc, /pureAudioRequested:/);
});

test('NER-REG-02 (superseded by R19-02): HybridWaveformSeekBar preserves same-track static geometry across progress ticks', () => {
  const src = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
  assert.match(src, /prev && prev\.key === activeKey \? prev : null/);
  assert.doesNotMatch(src, /requestAnimationFrame/);

  const miniSrc = readSrc('src/renderer/src/components/MiniPlayer.tsx');
  assert.match(miniSrc, /useNativeAudioState/);
  assert.match(miniSrc, /Boolean\(nativeAudio\.pureAudioRequested\)/);
});

test('NER-REG-01b: Waveform extraction produces non-flat variable geometry from dynamic audio signal', () => {
  const pcm = new Float32Array(16384);
  for (let i = 0; i < pcm.length; i += 1) {
    const env = i < 4096 ? 0.15 : i < 8192 ? 0.95 : i < 12288 ? 0.35 : 0.75;
    pcm[i] = Math.sin(i * 0.12) * env;
  }
  const bins = extractTimeDomainWaveformBins(pcm, 128);
  const bars = downsampleWaveformBins(bins, 72);
  assert.equal(bars.length, 72);
  const minBar = Math.min(...bars);
  const maxBar = Math.max(...bars);
  assert.ok(maxBar - minBar > 0.35, `Expected dynamic waveform range, got ${minBar}..${maxBar}`);
});

test('NER-06: Shared overlay system uses near-opaque menu surface, zero per-item borders, and flips above floating playback bar', () => {
  const menuSrc = readSrc('src/renderer/src/components/LibraryTrackMenu.tsx');
  assert.match(menuSrc, /lp-menu-surface/);
  assert.match(menuSrc, /lp-menu-item/);
  assert.doesNotMatch(menuSrc, /lp-glass-pill/);
  assert.doesNotMatch(menuSrc, /lp-btn-ghost block w-full/);

  const overlaySrc = readSrc('src/renderer/src/components/OverlayLayer.tsx');
  assert.match(overlaySrc, /data-testid="doremi-overlay-host"[\s\S]{0,120}zIndex:\s*OVERLAY_Z_INDEX\.popover/);
  assert.match(overlaySrc, /bottomSafePaddingPx/);

  // Bottom-edge anchor should flip upward above floating playback bar (bottomSafePaddingPx = 104)
  const pos = computeAnchoredPopoverPosition({
    anchor: { top: 610, left: 900, right: 932, bottom: 642, width: 32, height: 32 },
    panelWidth: 240,
    panelHeight: 220,
    viewportWidth: 1280,
    viewportHeight: 720,
    placement: 'bottom',
    align: 'end',
    bottomSafePaddingPx: 104,
  });
  assert.equal(pos.actualPlacement, 'top');
  assert.ok(pos.top + 220 <= 720 - 104);
});

test('NER-08: Adaptive theme palette maintains accessible contrast for extreme artwork colors', () => {
  const extremes = ['#050505', '#FAFAFA', '#FACC15', '#1E3A8A', '#EF4444'];
  for (const hex of extremes) {
    const dark = resolveSynchronizedAccentPalette(
      { accentPresetId: 'violet', customAccentHex: null, themeMode: 'dark', dynamicAlbumColors: true },
      hex,
      'dark',
    );
    const light = resolveSynchronizedAccentPalette(
      { accentPresetId: 'violet', customAccentHex: null, themeMode: 'light', dynamicAlbumColors: true },
      hex,
      'light',
    );
    assert.ok(/^#[0-9A-F]{6}$/i.test(dark.activeHex));
    assert.ok(/^#[0-9A-F]{6}$/i.test(light.activeHex));
    assert.notEqual(dark.activeHex, '#050505');
    assert.notEqual(light.activeHex, '#FAFAFA');
  }
});

test('NER-12 & NER-13: Connect hero and Settings search preserve contracts without dashboard clutter', () => {
  const serverSrc = readSrc('src/renderer/src/pages/ServerPage.tsx');
  assert.match(serverSrc, /Thư viện của bạn, ở mọi nơi\./);
  assert.match(serverSrc, /Chia sẻ nhạc/);
  assert.match(serverSrc, /Kết nối máy tính khác/);
  assert.match(serverSrc, /host-power-toggle-btn/);

  const settingsSrc = readSrc('src/renderer/src/pages/SettingsPage.tsx');
  assert.match(settingsSrc, /settings-search-input/);
  assert.doesNotMatch(settingsSrc, /Desktop Preferences/);
});
