import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeSpectrumRingGeometry } from '../src/renderer/src/utils/audio-telemetry';
import { computeFocusRadialLayout, computeUnifiedVinylPlacement } from '../src/renderer/src/utils/focus-radial-layout';

const ROOT = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('R19-01: OverlayHost elevates stacking context above NowPlaying and isolates Escape & listbox clicks', () => {
  const overlaySrc = readSrc('src/renderer/src/components/OverlayLayer.tsx');
  assert.match(overlaySrc, /data-testid="doremi-overlay-host"/);
  assert.match(overlaySrc, /zIndex:\s*OVERLAY_Z_INDEX\.popover/);
  assert.match(overlaySrc, /stopImmediatePropagation/);
  assert.match(overlaySrc, /\[role="listbox"\]/);

  const npSrc = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');
  assert.match(npSrc, /if \(event\.defaultPrevented\)\s*\{\s*return;\s*\}/);
  assert.match(npSrc, /visibility:\s*isStandardMode\s*\?\s*'visible'\s*:\s*'hidden'/);
  assert.match(npSrc, /zIndex:\s*isStandardMode\s*\?\s*25\s*:\s*0/);
  assert.match(npSrc, /data-testid="orbital-spectrum-toggle"/);
  assert.match(npSrc, /toggleQueueFromButton/);
});

test('R19-02: Compact waveform seek bars are static track timelines without live animation loops', () => {
  const barSrc = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
  assert.doesNotMatch(barSrc, /requestAnimationFrame/);
  assert.doesNotMatch(barSrc, /BoundedAudioTelemetrySession/);
  assert.match(barSrc, /displayBars/);

  const bridgeSrc = readSrc('src/renderer/src/player/mini-player-bridge.ts');
  assert.doesNotMatch(bridgeSrc, /telemetryInterval/);
  assert.match(bridgeSrc, /liveEnergy:\s*0/);
  assert.match(bridgeSrc, /liveBands:\s*null/);

  const miniAppSrc = readSrc('src/renderer/src/components/DesktopMiniPlayerApp.tsx');
  assert.doesNotMatch(miniAppSrc, /externalLiveEnergy/);
  assert.doesNotMatch(miniAppSrc, /externalLiveBands/);
});

test('R19-03: Now Playing transport bar uses balanced 3-zone grid architecture', () => {
  const npSrc = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');
  assert.match(npSrc, /data-testid="now-playing-bottom-bar"/);
  assert.match(npSrc, /grid-cols-\[minmax\(190px,1fr\)_minmax\(340px,1\.45fr\)_minmax\(210px,1fr\)\]/);
  assert.match(npSrc, /font-mono-tabular/);
});

test('R19-05: Focus Vinyl external arc spectrum has increased density, visual weight, and safe radial clearance', () => {
  // IPX-01 FIX2-05: Focus Vinyl spectrum upgraded to full 360° around disc (180 + 38 = 218)
  const ring = computeSpectrumRingGeometry('arc', 180);
  assert.equal(ring.baseRadiusPx, 218);
  assert.equal(ring.maxExtendPx, 56);

  const placement = computeUnifiedVinylPlacement({
    viewportWidth: 1280,
    viewportHeight: 800,
    isFocusMode: true,
    mode: 'focus',
  });
  const layout = computeFocusRadialLayout({
    viewportWidth: 1280,
    viewportHeight: 800,
    placement,
    hasLyrics: true,
    reserveSpectrumClearance: true,
  });
  const arcRing = computeSpectrumRingGeometry('arc', placement.discRadiusPx);
  assert.ok(
    layout.groupCLyrics.guideRadius >= placement.discRadiusPx + arcRing.maxExtendPx,
    `lyrics guideRadius (${layout.groupCLyrics.guideRadius}) must clear disc + spectrum (${placement.discRadiusPx + arcRing.maxExtendPx})`,
  );
  assert.ok(
    layout.groupATrackIdentity.leftPx > layout.vinylRightEdgePx,
    'track identity must remain strictly outside vinylRightEdgePx',
  );

  const canvasSrc = readSrc('src/renderer/src/components/NveSpectrumCanvas.tsx');
  assert.match(canvasSrc, /\b260\b/);
  assert.match(canvasSrc, /lineWidth\s*=\s*isOrbital\s*\?\s*2\.4\s*:\s*2\.5/);
});
