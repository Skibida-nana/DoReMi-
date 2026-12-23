import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { computeAdaptiveLightingProfile } from '../src/renderer/src/utils/adaptive-artwork';
import { computeAdaptiveGeometry } from '../src/renderer/src/utils/adaptive-geometry';
import {
  PHYSICAL_33_RPM_DURATION_SEC,
  computeSpinPlaybackRate,
  resolveAdaptiveSpinDurationSec,
} from '../src/renderer/src/utils/adaptive-rotation';
import { computeEclipseFocusArcGeometry, localCoordsToAdaptiveArcRatio } from '../src/renderer/src/utils/circular-progress';
import { FALLBACK_DOREMI_PALETTE } from '../src/renderer/src/utils/dynamic-color';
import { normalizeNvePreferences } from '../src/renderer/src/utils/presentation-lifecycle';
import {
  computeKeyboardSeekTime,
  computeRadialWaveformSegments,
} from '../src/renderer/src/utils/radial-waveform';
import { computeEclipseTonearmGeometry } from '../src/renderer/src/utils/vinyl-geometry';

const VIEWPORT_MATRIX = [
  { width: 1280, height: 720, dpr: 1 },
  { width: 1366, height: 768, dpr: 1 },
  { width: 1600, height: 900, dpr: 1 },
  { width: 1920, height: 1080, dpr: 1 },
  { width: 1920, height: 1200, dpr: 1.25 },
  { width: 2560, height: 1080, dpr: 1 },
  { width: 2560, height: 1440, dpr: 1.25 },
  { width: 3440, height: 1440, dpr: 1 },
  { width: 3840, height: 2160, dpr: 2 },
  { width: 5120, height: 1440, dpr: 1 },
] as const;

test('IPX-01 FIX1: Upper-Right Eclipse Focus & Expanded Orbital 2.1 maintain safe bounds across 10 viewports', () => {
  for (const vp of VIEWPORT_MATRIX) {
    const focusGeo = computeAdaptiveGeometry({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      devicePixelRatio: vp.dpr,
      mode: 'focus',
      layoutState: 'lyrics',
      hasLyrics: true,
      isPlaying: true,
      spectrumVisible: true,
    });

    assert.equal(focusGeo.collisionBounds.hasCollision, false, `Focus collision at ${vp.width}x${vp.height}`);
    assert.ok(focusGeo.disc.centerX > vp.width * 0.55, `Focus disc should be upper-right at ${vp.width}x${vp.height}`);
    assert.ok(focusGeo.disc.centerY < vp.height * 0.40, `Focus disc should sit in upper quadrant at ${vp.width}x${vp.height}`);
    assert.ok(focusGeo.waveform.sweepDeg >= 20, `Eclipse lower-left arc sweep too small at ${vp.width}x${vp.height}`);
    assert.equal(focusGeo.tonearm.visible, true);

    if (vp.width / vp.height >= 2.1) {
      assert.equal(focusGeo.viewport.isUltrawide, true);
      assert.ok(focusGeo.availableContentBounds.width < vp.width, 'Ultrawide stage should be bounded');
    }

    for (const lyricsOpen of [false, true]) {
      const orbitalGeo = computeAdaptiveGeometry({
        viewportWidth: vp.width,
        viewportHeight: vp.height,
        devicePixelRatio: vp.dpr,
        mode: 'orbital',
        layoutState: lyricsOpen ? 'lyrics' : 'immersive',
        hasLyrics: true,
        isPlaying: true,
        spectrumVisible: true,
        isOrbitalLyricsOpen: lyricsOpen,
      });

      assert.equal(orbitalGeo.tonearm.visible, false, 'Orbital must hide tonearm');
      const totalRadius = orbitalGeo.spectrum.radiusPx + orbitalGeo.spectrum.maxExtendPx;
      assert.ok(orbitalGeo.disc.centerX - totalRadius >= 0, `Orbital left spectrum clipped at ${vp.width}x${vp.height}`);
      assert.ok(orbitalGeo.disc.centerX + totalRadius <= vp.width, `Orbital right spectrum clipped at ${vp.width}x${vp.height}`);
      assert.ok(orbitalGeo.disc.centerY - totalRadius >= 0, `Orbital top spectrum clipped at ${vp.width}x${vp.height}`);
      if (!lyricsOpen && vp.width === 1920 && vp.height === 1080) {
        assert.ok(orbitalGeo.disc.diameterPx / vp.height >= 0.54, 'Orbital 2.1 central disc should be expanded');
      }
      if (lyricsOpen) {
        assert.ok(orbitalGeo.disc.centerX < vp.width * 0.5, 'Orbital assembly must shift left when lyrics open');
      }
    }
  }
});

test('IPX-01 FIX1: Eclipse lower-left arc geometry & drag ratio map top-to-bottom cleanly', () => {
  const arc = computeEclipseFocusArcGeometry({
    centerXSvg: 500,
    centerYSvg: 500,
    radiusSvg: 435,
    centerViewportX: 1574,
    centerViewportY: 270,
    arcRadiusPx: 640,
    viewportWidth: 1920,
    viewportHeight: 1080,
    progressRatio: 0.5,
  });

  assert.ok(arc.startAngleDeg > arc.endAngleDeg, 'Eclipse lower-left arc sweeps from ~170deg down to ~100deg');
  const startRatio = localCoordsToAdaptiveArcRatio(arc.startXSvg, arc.startYSvg, 500, 500, arc.startAngleDeg, arc.endAngleDeg);
  const endRatio = localCoordsToAdaptiveArcRatio(arc.endXSvg, arc.endYSvg, 500, 500, arc.startAngleDeg, arc.endAngleDeg);
  assert.ok(startRatio <= 0.05);
  assert.ok(endRatio >= 0.95);
});

test('IPX-01 FIX2: Physical 33⅓ RPM (1.8s/rev), Eclipse Tonearm visibility, and Sidebar suppression', () => {
  assert.equal(PHYSICAL_33_RPM_DURATION_SEC, 1.8);
  assert.equal(resolveAdaptiveSpinDurationSec({ mode: 'focus' }), 1.8);
  assert.equal(resolveAdaptiveSpinDurationSec({ mode: 'orbital' }), 1.8);
  assert.equal(resolveAdaptiveSpinDurationSec({ bpm: 60 }), 1.8);
  assert.equal(computeSpinPlaybackRate(1.8), 1);

  const armPlay = computeEclipseTonearmGeometry({ isPlaying: true, isSwappingOff: false, progressRatio: 0.3 });
  assert.equal(armPlay.isNeedleOnGrooves, true);
  assert.equal(armPlay.pivotX, 645);
  assert.equal(armPlay.pivotY, 905);

  const geo1080 = computeAdaptiveGeometry({
    viewportWidth: 1920,
    viewportHeight: 1080,
    mode: 'focus',
    layoutState: 'lyrics',
    hasLyrics: true,
    isPlaying: true,
    spectrumVisible: true,
  });
  assert.ok(geo1080.tonearm.pivotX > 0 && geo1080.tonearm.pivotX < 1920, 'Eclipse tonearm pivot must be inside viewport');
  assert.ok(geo1080.tonearm.pivotY > 0 && geo1080.tonearm.pivotY < 1080, 'Eclipse tonearm pivot Y must be inside viewport');
  assert.ok(geo1080.tonearm.stylusX > 0 && geo1080.tonearm.stylusX < 1920);
  assert.equal(geo1080.spectrum.endDeg - geo1080.spectrum.startDeg, 360, 'Focus Vinyl spectrum must be full 360 degrees');

  const sidebarSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/components/Sidebar.tsx'),
    'utf8',
  );
  assert.equal(sidebarSrc.includes('focus-sidebar-edge-trigger'), false, 'Accidental left-edge hover trigger must be removed');
});

test('IPX-01 FIX1: Cinematic Lighting adapts exposure for bright/dark artworks and preserves Light Theme', () => {
  const brightDarkMode = computeAdaptiveLightingProfile(
    { midToneRgb: { r: 235, g: 230, b: 220 }, palette: FALLBACK_DOREMI_PALETTE },
    false,
  );
  const darkDarkMode = computeAdaptiveLightingProfile(
    { midToneRgb: { r: 20, g: 24, b: 32 }, palette: FALLBACK_DOREMI_PALETTE },
    false,
  );
  const lightMode = computeAdaptiveLightingProfile(
    { midToneRgb: { r: 140, g: 130, b: 160 }, palette: FALLBACK_DOREMI_PALETTE },
    true,
  );

  assert.equal(brightDarkMode.exposureLevel, 'bright');
  assert.equal(darkDarkMode.exposureLevel, 'dark');
  assert.ok(brightDarkMode.washOpacity < darkDarkMode.washOpacity);
  assert.ok(lightMode.scrimCss.includes('244,246,250'));
});

test('IPX-01 FIX1: Rebalanced Vinyl 76% artwork ratio, slow 84s CSS rotor, and Radial Waveform wiring', () => {
  const vinylSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/components/VinylTurntable.tsx'),
    'utf8',
  );
  const cssSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/styles/index.css'),
    'utf8',
  );

  assert.match(vinylSrc, /data-artwork-ratio=\{isOrbitalCircle \? '1\.00' : '0\.76'\}/);
  assert.match(cssSrc, /animation-duration:\s*1\.8s;/);
  assert.equal(normalizeNvePreferences({}).vinylSurfaceStyle, 'picture');

  const segs = computeRadialWaveformSegments({
    bars: [0.3, 0.7, 0.5, 0.9],
    centerX: 500,
    centerY: 500,
    radiusSvg: 435,
    startAngleDeg: 170,
    endAngleDeg: 100,
    targetBarCount: 24,
  });
  assert.equal(segs.length, 24);
  assert.equal(computeKeyboardSeekTime({ key: 'ArrowRight', currentTimeSec: 10, durationSec: 100 }), 15);
});
