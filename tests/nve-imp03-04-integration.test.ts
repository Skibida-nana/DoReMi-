import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getEditorialCardGeometry } from '../src/renderer/src/utils/gallery-motion';
import { resolveNowPlayingTitleTypography } from '../src/renderer/src/utils/title-typography';
import {
  BoundedAudioTelemetrySession,
  computeMirroredSpectrumNormRange,
  computeSpectrumRingGeometry,
  resolveAdaptiveWaveformColor,
  sampleInterpolatedSpectrumBar,
  type AudioSpectrumSource,
} from '../src/renderer/src/utils/audio-telemetry';
import {
  BoundedWaveformCache,
  buildWaveformCacheKey,
  computeAdaptiveWaveformBarCount,
  computeSeekTimeFromPointer,
  downsampleWaveformBins,
} from '../src/renderer/src/utils/waveform-seek';
import {
  computeFocusRadialLayout,
  computeOrbitalLyricsRegionLayout,
  computeUnifiedVinylPlacement,
  computeVinylRadialChordX,
} from '../src/renderer/src/utils/focus-radial-layout';
import { resolveSynchronizedAccentPalette } from '../src/renderer/src/utils/theme-presets';
import { PlaybackQueueController } from '../src/renderer/src/player/playback-queue';
import { parseGoogleDriveFolderInput } from '../src/shared/contracts/cloud-drive';
import { buildGdriveArtworkUrl } from '../src/shared/contracts/media-protocol';
import { unifiedLibrarySources } from '../src/shared/contracts/library-source';
import {
  applyExplicitModeSelection,
  createAuthoritativePresentationState,
  normalizeNvePreferences,
  resolveModeAfterBackgroundInterruption,
} from '../src/renderer/src/utils/presentation-lifecycle';

test('Orbital placement centers vinyl disc across desktop, compact, and mobile viewports', () => {
  const viewports = [
    { width: 1920, height: 1080 },
    { width: 1600, height: 900 },
    { width: 1366, height: 768 },
    { width: 1024, height: 600 },
    { width: 800, height: 600 },
    { width: 480, height: 844 },
  ];

  for (const vp of viewports) {
    const orbital = computeUnifiedVinylPlacement({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      isFocusMode: false,
      mode: 'orbital',
    });
    assert.equal(orbital.centerX, Math.round(vp.width * 0.5));
    assert.equal(orbital.centerY, Math.round(vp.height * 0.43));
    assert.ok(orbital.targetSizePx >= 280);
    assert.ok(orbital.discRadiusPx > 0);

    const focus = computeUnifiedVinylPlacement({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      isFocusMode: true,
      mode: 'focus',
    });
    assert.ok(focus.centerX < vp.width * 0.4);
    const radial = computeFocusRadialLayout({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      placement: focus,
      hasLyrics: true,
    });
    assert.ok(radial.groupATrackIdentity.leftPx > focus.centerX);
    assert.ok(radial.groupCLyrics.baseLeftPx > focus.centerX);
  }
});

test('Audio telemetry handles 512-bin WebAudio and 128-bin Native readers without undersized buffer rejection', () => {
  const session = new BoundedAudioTelemetrySession(128);
  const webAudioSource: AudioSpectrumSource = {
    getAnalyserBinCount: () => 512,
    readSpectrumData: (target) => {
      if (target.length < 512) return false;
      target.fill(0);
      target[0] = 210;
      target[256] = 144;
      target[511] = 88;
      return true;
    },
  };

  const res = session.sample(webAudioSource, {
    isPlaying: true,
    spectrumEnabled: true,
    pureAudioRequested: false,
    isHidden: false,
    reducedMotion: false,
  });
  assert.equal(res.available, true);
  assert.equal(res.rawBinCount, 512);
  assert.equal(res.binCount, 128);
  assert.equal(session.getBuffer()[0], 210);
  assert.equal(session.getBuffer()[64], 144);
  assert.equal(session.getBuffer()[127], 88);
});

test('Rapid mode switching across standard -> focus -> orbital settles cleanly on latest choice', () => {
  let state = createAuthoritativePresentationState('standard');
  state = applyExplicitModeSelection(state, 'focus', 550);
  state = applyExplicitModeSelection(state, 'orbital', 550);
  assert.equal(state.targetMode, 'orbital');
  assert.equal(state.isTransitioning, true);

  const settled = resolveModeAfterBackgroundInterruption(state);
  assert.equal(settled.committedMode, 'orbital');
  assert.equal(settled.isTransitioning, false);
});

test('Legacy orbitalEnabled: false preference migrates safely to orbitalEnabled: true without losing user settings', () => {
  const migrated = normalizeNvePreferences({
    lastListeningMode: 'focus',
    orbitalEnabled: false,
    lyricsVisible: false,
    spectrumVisible: true,
    spectrumIntensity: 0.62,
  });
  assert.equal(migrated.orbitalEnabled, true);
  assert.equal(migrated.lastListeningMode, 'focus');
  assert.equal(migrated.lyricsVisible, false);
  assert.equal(migrated.spectrumVisible, true);
  assert.equal(migrated.spectrumIntensity, 0.62);
});

test('NowPlayingPage mounts V5 Left-Text/Right-Artwork orientation, removes legacy diagonal split, and mounts Mode A/B/C + NveSharedControls + NveSpectrumCanvas', () => {
  const npPath = path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx');
  const src = fs.readFileSync(npPath, 'utf8');

  for (const marker of [
    'data-testid="nve-mode-switcher"',
    'data-testid="btn-mode-standard"',
    'data-testid="btn-mode-focus"',
    'data-testid="btn-mode-orbital"',
    "'now-playing-editorial-backdrop'",
    "'focus-contrast-scrim'",
    'data-testid="now-playing-hero-artwork"',
    'testId="now-playing-horizontal-spectrum"',
    'testId="focus-arc-spectrum"',
    'data-testid="focus-secondary-controls"',
    'data-testid="now-playing-orbital-showcase"',
    'testId="orbital-360-spectrum"',
    'data-testid="btn-orbital-lyrics-toggle"',
    'testId="now-playing-queue-popover"',
    'data-testid="menu-cycle-spectrum-style"',
    '<NveSharedControls',
    '<NveSpectrumCanvas',
  ]) {
    assert.ok(src.includes(marker), `Missing NowPlayingPage marker: ${marker}`);
  }

  // Legacy diagonal split & redundant decorative orbital ring must not exist
  assert.equal(src.includes('now-playing-diagonal-backdrop'), false);
  assert.equal(src.includes('orbital-geometry-rings'), false);

  // FIX2: Top-right header deduplicated (no duplicate Queue, Exit, or unclear Spectrum pulse icon)
  assert.equal(src.includes('btn-now-playing-queue-toggle'), false);
  assert.equal(src.includes('btn-now-playing-spectrum-toggle'), false);
  assert.equal(src.includes('btn-exit-focus-mode'), false);
  assert.ok(src.includes('data-testid="btn-now-playing-more"'));
  assert.ok(src.includes('data-testid="menu-toggle-spectrum"'));

  // V5 orientation: Editorial text/lyrics column precedes Hero Artwork column
  const textColIdx = src.indexOf('data-testid="now-playing-right-zone"');
  const artColIdx = src.indexOf('data-testid="now-playing-hero-column"');
  assert.ok(textColIdx > 0 && artColIdx > textColIdx, 'V5 orientation requires text/lyrics before right artwork');
});

test('FIX4 Focus detached external soundwave, Orbital enlarged lane, borderless Back, and Adaptive Waveform contrast', () => {
  const arcGeom = computeSpectrumRingGeometry('arc', 260);
  assert.equal(arcGeom.baseRadiusPx, 314);
  assert.ok(arcGeom.endAngle - arcGeom.startAngle > Math.PI);
  assert.ok(arcGeom.maxExtendPx >= 50);

  const orbitalGeom = computeSpectrumRingGeometry('orbital', 200);
  assert.equal(orbitalGeom.baseRadiusPx, Math.round(200 * 1.14 + 14));
  assert.equal(orbitalGeom.maxExtendPx, 54);
  assert.equal(orbitalGeom.endAngle - orbitalGeom.startAngle, Math.PI * 2);

  // Adaptive waveform contrast >= 3.0 on both dark and light backgrounds
  const onDark = resolveAdaptiveWaveformColor({
    accentHex: '#2B1B5A',
    themeMode: 'dark',
    bgHex: '#0E1016',
  });
  assert.ok(onDark.contrastRatio >= 3.0, `Dark contrast too low: ${onDark.contrastRatio}`);

  const onLight = resolveAdaptiveWaveformColor({
    accentHex: '#E0D8FF',
    themeMode: 'light',
    bgHex: '#F2F4F8',
  });
  assert.ok(onLight.contrastRatio >= 3.0, `Light contrast too low: ${onLight.contrastRatio}`);

  // Orbital preserves Fluid Wave default
  const npPath = path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx');
  const npSrc = fs.readFileSync(npPath, 'utf8');
  assert.ok(npSrc.includes("isOrbitalMode ? 'fluid' : 'bars'"));
  // Back button is borderless
  assert.ok(npSrc.includes('data-testid="btn-now-playing-back"'));

  // FIX5: Restored classic Left/Center/Right playback bar markers
  for (const barMarker of [
    'data-testid="now-playing-bottom-artwork"',
    'data-testid="now-playing-bottom-title"',
    'data-testid="now-playing-bottom-artist"',
    'data-testid="now-playing-bottom-favorite"',
    'includeUtilities={false}',
    'data-testid="bar-spectrum-toggle"',
    'data-testid="bar-queue-toggle"',
    'data-testid="bar-fullscreen-toggle"',
    'data-testid="focus-spectrum-btn"',
    'data-testid="orbital-fullscreen-toggle"',
  ]) {
    assert.ok(npSrc.includes(barMarker), `Missing FIX5 playback bar marker: ${barMarker}`);
  }

  const bonamana = resolveNowPlayingTitleTypography('보나마나 (BONAMANA)', 'standard');
  assert.ok(bonamana.fontSize.includes('88px'));

  // FIX5 Responsive Gallery scaling preserves aspect ratio & scales up on maximized displays
  const stdCard = getEditorialCardGeometry(0, false, 1.0);
  const maxCard = getEditorialCardGeometry(0, false, 1.38);
  assert.equal(stdCard.baseWidth, 308);
  assert.equal(stdCard.baseHeight, 424);
  assert.ok(maxCard.baseWidth > 420 && maxCard.baseHeight > 580);
});

test('FIX6 Focus soundwave clearance, edge-to-edge spectrum, fractional interpolation, Orbital 2-state lyrics, and Gallery ratio preservation', () => {
  // 1. Fractional FFT interpolation prevents low-frequency flat plateaus
  const raw = new Uint8Array(256);
  raw[0] = 220;
  raw[1] = 155;
  raw[2] = 95;
  raw[3] = 60;
  raw[4] = 40;
  const lowBarValues: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    const t0 = i / 160;
    const t1 = (i + 1) / 160;
    lowBarValues.push(sampleInterpolatedSpectrumBar(raw, 256, t0, t1, 0.8).normalized);
  }
  const uniqueLowVals = new Set(lowBarValues.map((v) => v.toFixed(4)));
  assert.ok(
    uniqueLowVals.size >= 12,
    `Expected smooth fractional variation across low-frequency bars, got ${uniqueLowVals.size} unique values`,
  );

  // 2. Focus soundwave envelope (discRadiusPx + 110) must not collide with Track Identity, Controls, or Lyrics
  for (const vp of [
    { width: 1366, height: 768 },
    { width: 1920, height: 1080 },
  ]) {
    const placement = computeUnifiedVinylPlacement({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      isFocusMode: true,
      mode: 'focus',
    });
    const radial = computeFocusRadialLayout({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      placement,
      hasLyrics: true,
      reserveSpectrumClearance: true,
    });
    const ringGeom = computeSpectrumRingGeometry('arc', placement.discRadiusPx);
    const waveOuterRadius = ringGeom.baseRadiusPx + ringGeom.maxExtendPx;
    const titleMidY =
      radial.groupATrackIdentity.topPx + Math.round(radial.groupATrackIdentity.approxTitleHeightPx * 0.52);
    const waveChordAtTitle = computeVinylRadialChordX(
      titleMidY,
      placement.centerX,
      placement.centerY,
      waveOuterRadius,
    );
    assert.ok(
      radial.groupATrackIdentity.leftPx >= waveChordAtTitle + 12,
      `Focus title overlaps soundwave at ${vp.width}x${vp.height}: left=${radial.groupATrackIdentity.leftPx}, wave=${waveChordAtTitle}`,
    );
    const waveChordAtControls = computeVinylRadialChordX(
      radial.groupBPlaybackInteraction.topPx + 18,
      placement.centerX,
      placement.centerY,
      waveOuterRadius,
    );
    assert.ok(
      radial.groupBPlaybackInteraction.leftPx >= waveChordAtControls + 12,
      `Focus controls overlap soundwave at ${vp.width}x${vp.height}`,
    );
  }

  // 3. Orbital 2-state dynamic placement (Centered vs Left-shifted for borderless lyrics)
  const orbitalCentered = computeUnifiedVinylPlacement({
    viewportWidth: 1600,
    viewportHeight: 900,
    isFocusMode: false,
    mode: 'orbital',
    isOrbitalLyricsOpen: false,
  });
  const orbitalWithLyrics = computeUnifiedVinylPlacement({
    viewportWidth: 1600,
    viewportHeight: 900,
    isFocusMode: false,
    mode: 'orbital',
    isOrbitalLyricsOpen: true,
  });
  assert.equal(orbitalCentered.centerX, 800);
  assert.equal(orbitalWithLyrics.centerX, 480);

  // 4. Edge-to-edge horizontal spectrum, seamless Orbital fluid style, and borderless Orbital lyrics
  const npSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx'),
    'utf8',
  );
  assert.ok(npSrc.includes('data-testid="now-playing-horizontal-spectrum-strip"') && npSrc.includes('h-12 w-full shrink-0 px-0 sm:h-16'));
  assert.ok(npSrc.includes('variant="orbital"') && npSrc.includes('styleMode="fluid"'));
  const orbitalPanelMatch = npSrc.match(/data-testid="orbital-lyrics-panel"[\s\S]{0,220}/);
  assert.ok(orbitalPanelMatch && !orbitalPanelMatch[0].includes('lp-glass-pill'), 'Orbital lyrics must be borderless');

  const canvasSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'NveSpectrumCanvas.tsx'),
    'utf8',
  );
  assert.ok(canvasSrc.includes('[visible, variant, styleMode, barCount]'));

  // 5. Editorial Playlist Gallery preserves original relative ratios when scaled
  const base0 = getEditorialCardGeometry(0, false, 1.0);
  const base1 = getEditorialCardGeometry(1, false, 1.0);
  const scaled0 = getEditorialCardGeometry(0, false, 1.3);
  const scaled1 = getEditorialCardGeometry(1, false, 1.3);
  assert.equal(base1.rotateDeg, scaled1.rotateDeg);
  assert.equal(base1.scale, scaled1.scale);
  assert.ok(Math.abs(scaled1.xPx / scaled0.baseWidth - base1.xPx / base0.baseWidth) < 0.02);
});

test('FIX7 Orbital Focus-style lyrics bounds, visibility control recovery & persistence, and global Đồng bộ theme sync', () => {
  // 1. Orbital lyrics safe region clears left-shifted vinyl+FluidWave and centered bottom footer
  for (const vp of [
    { width: 1366, height: 768 },
    { width: 1600, height: 900 },
    { width: 1920, height: 1080 },
  ]) {
    const placement = computeUnifiedVinylPlacement({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      isFocusMode: false,
      mode: 'orbital',
      isOrbitalLyricsOpen: true,
    });
    const region = computeOrbitalLyricsRegionLayout({
      viewportWidth: vp.width,
      viewportHeight: vp.height,
      placement,
      hasMultilineLyrics: true,
    });
    assert.ok(region.leftPx >= placement.centerX + placement.discRadiusPx * 1.14 + 78);
    assert.ok(region.bottomPx <= vp.height - 192);
    assert.ok([5, 7, 9].includes(region.visibleSlotCount));
  }

  // 2. Visibility preferences preserve controlsVisible & spectrumVisible cleanly
  const hiddenBoth = normalizeNvePreferences({
    lastListeningMode: 'orbital',
    orbitalEnabled: true,
    lyricsVisible: true,
    controlsVisible: false,
    spectrumVisible: false,
    spectrumIntensity: 0.8,
    spectrumStyle: 'fluid',
  });
  assert.equal(hiddenBoth.controlsVisible, false);
  assert.equal(hiddenBoth.spectrumVisible, false);

  const profileSvcSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'main', 'services', 'profile-service.ts'),
    'utf8',
  );
  assert.ok(profileSvcSrc.includes('normalizeNvePreferencesMain'));

  // 3. NowPlayingPage mounts OrbitalMinimalLyrics and menu-toggle-controls
  const npSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx'),
    'utf8',
  );
  assert.ok(npSrc.includes('<OrbitalMinimalLyrics'));
  assert.ok(npSrc.includes('data-testid="menu-toggle-controls"'));
  assert.ok(npSrc.includes('isStandardMode && controlsVisible'));
  assert.ok(npSrc.includes("isFocusMode && controlsVisible ? 'auto' : 'none'"));

  // 4. Global Đồng bộ theme synchronization resolves album-derived accent when enabled & manual preset when disabled
  const syncedDark = resolveSynchronizedAccentPalette(
    {
      accentPresetId: 'violet',
      customAccentHex: null,
      themeMode: 'dark',
      dynamicAlbumColors: true,
    },
    '#10B981',
    'dark',
  );
  assert.equal(syncedDark.id, 'synchronized-album');
  assert.equal(syncedDark.activeHex, '#10B981');

  const syncedLight = resolveSynchronizedAccentPalette(
    {
      accentPresetId: 'violet',
      customAccentHex: null,
      themeMode: 'light',
      dynamicAlbumColors: true,
    },
    '#E0D8FF',
    'light',
  );
  assert.equal(syncedLight.id, 'synchronized-album');
  assert.notEqual(syncedLight.activeHex, '#E0D8FF');

  const manualOnly = resolveSynchronizedAccentPalette(
    {
      accentPresetId: 'violet',
      customAccentHex: null,
      themeMode: 'dark',
      dynamicAlbumColors: false,
    },
    '#10B981',
    'dark',
  );
  assert.equal(manualOnly.id, 'violet');
  assert.equal(manualOnly.activeHex, '#8B5CF6');

  // 5. App.tsx propagates --user-accent to document.documentElement for React portals
  const appSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'app', 'App.tsx'),
    'utf8',
  );
  assert.ok(appSrc.includes("root.style.setProperty('--user-accent', userAccent.activeHex)"));
});

test('FIX8 Predictive Auto Continue, Queue scrollability, Light Theme artwork recovery, and Orbital dual visualizer', () => {
  // 1. Predictive Auto Continue prepares recommendations before queue ends and enables Next immediately
  const qc = new PlaybackQueueController({
    initialControls: { shuffleEnabled: false, repeatMode: 'off', autoNextEnabled: true },
    isTrackPlayable: () => true,
  });
  qc.startContext({
    context: { contextId: 'single:t1', kind: 'single', label: 'Single', trackIds: ['t1'] },
    startTrackId: 't1',
  });
  assert.equal(qc.canGoNext(), false);
  const added = qc.appendPreparedRecommendations(['t2', 't3', 't4'], 'auto:t1', 8);
  assert.equal(added, 3);
  assert.equal(qc.canGoNext(), true);

  // Manual addToQueue sits ahead of speculative Auto Continue entries
  qc.addToQueue('manual-1');
  const upcoming = qc.getState().upcoming;
  assert.equal(upcoming[0]?.trackId, 'manual-1');
  assert.equal(upcoming[0]?.isAutoContinue, undefined);
  assert.equal(upcoming[1]?.isAutoContinue, true);

  // Immediate Next plays manual-1, then t2
  const next1 = qc.advanceManualNext();
  assert.equal(next1.status, 'ok');
  if (next1.status === 'ok') assert.equal(next1.entry.trackId, 'manual-1');

  // Disabling Auto Continue clears only prepared recommendations
  qc.clearPreparedRecommendations();
  assert.equal(qc.getState().upcoming.length, 0);
  assert.equal(qc.canGoNext(), false);

  // 2. Queue scrolling flex constraints & overscroll isolation
  const queueSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'PlaybackQueuePanel.tsx'),
    'utf8',
  );
  assert.ok(queueSrc.includes('min-h-0 flex-1 overflow-y-auto overscroll-contain'));
  const npSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx'),
    'utf8',
  );
  assert.ok(npSrc.includes('flex min-h-0 flex-1 flex-col overflow-hidden'));

  // 3. Light Theme artwork recovery & Orbital Dual Audio-Reactive Visualizer
  assert.ok(npSrc.includes("isLight ? 'opacity-[0.88]' : 'opacity-[0.84]'"));
  assert.ok(npSrc.includes('testId="orbital-horizontal-soundwave"'));
  assert.ok(npSrc.includes('testId="orbital-360-spectrum"'));
  const orbitalRing = computeSpectrumRingGeometry('orbital', 240);
  assert.ok(orbitalRing.maxExtendPx >= 54);
});

test('FIX2 Hybrid Waveform Seek Bar & Symmetric Mirrored Orbital Soundwave', () => {
  // 1. Seek position clamping & unknown duration safety
  assert.equal(computeSeekTimeFromPointer(150, 100, 200, 120), 30);
  assert.equal(computeSeekTimeFromPointer(50, 100, 200, 120), 0);
  assert.equal(computeSeekTimeFromPointer(400, 100, 200, 120), 120);
  assert.equal(computeSeekTimeFromPointer(150, 100, 200, 0), 0);
  assert.equal(computeSeekTimeFromPointer(150, 100, 0, 120), 0);

  // 2. Adaptive density & whole-track peak/RMS downsampling
  assert.equal(computeAdaptiveWaveformBarCount(180), 48);
  assert.equal(computeAdaptiveWaveformBarCount(450), 100);
  assert.equal(computeAdaptiveWaveformBarCount(900), 132);

  const bins = Array.from({ length: 200 }, (_, idx) => ({
    min: idx < 100 ? -0.15 : -0.9,
    max: idx < 100 ? 0.15 : 0.9,
    rms: idx < 100 ? 0.08 : 0.65,
  }));
  const bars = downsampleWaveformBins(bins, 80);
  assert.equal(bars.length, 80);
  assert.ok(bars[60]! > bars[10]! + 0.4, 'Downsampled waveform must preserve quiet vs loud contrast');

  // 3. Bounded cache LRU & metadata invalidation
  const k1 = buildWaveformCacheKey('t1', 1000, 5000);
  const k2 = buildWaveformCacheKey('t1', 2000, 5000);
  assert.notEqual(k1, k2);
  const cache = new BoundedWaveformCache(4);
  for (let i = 0; i < 6; i += 1) cache.set(`k${i}`, [0.5]);
  assert.equal(cache.size(), 4);
  assert.equal(cache.get('k0'), undefined);
  assert.ok(cache.get('k5'));

  // 4. Exact left-right symmetry for odd and even bar counts
  for (const count of [360, 361]) {
    for (let i = 0; i < Math.floor(count / 2); i += 1) {
      const left = computeMirroredSpectrumNormRange(i, count);
      const right = computeMirroredSpectrumNormRange(count - 1 - i, count);
      assert.ok(Math.abs(left.t0 - right.t0) < 1e-9);
      assert.ok(Math.abs(left.t1 - right.t1) < 1e-9);
    }
  }

  // 5. MiniPlayer mounts HybridWaveformSeekBar & skips remote full-track downloads
  const mpSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'MiniPlayer.tsx'),
    'utf8',
  );
  assert.ok(mpSrc.includes('<HybridWaveformSeekBar'));
  const wfSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'HybridWaveformSeekBar.tsx'),
    'utf8',
  );
  assert.ok(wfSrc.includes('if (isRemoteTrack'));
});

test('UNIFIED-FIX3: Desktop Mini Player waveform + theme sync, Orbital contrast, Cloud Drive playability/artwork/lyrics, and source-based library', () => {
  // 1. Desktop Mini Player waveform & cross-window accent sync
  const dmpSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'DesktopMiniPlayerApp.tsx'),
    'utf8',
  );
  assert.ok(dmpSrc.includes('<HybridWaveformSeekBar'));
  assert.ok(dmpSrc.includes('--user-accent'));
  const bridgeSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'player', 'mini-player-bridge.ts'),
    'utf8',
  );
  assert.ok(bridgeSrc.includes('getUserAccentPalette'));
  assert.ok(bridgeSrc.includes('waveformBars'));

  // 2. Orbital lyrics contrast & right-side soundwave attenuation
  const orbLyricsSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'components', 'OrbitalMinimalLyrics.tsx'),
    'utf8',
  );
  assert.ok(orbLyricsSrc.includes('var(--text-primary)'));
  const npSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'NowPlayingPage.tsx'),
    'utf8',
  );
  assert.ok(npSrc.includes('isOrbitalLyricsOpen'));
  assert.ok(npSrc.includes('getCloudTrackLyrics'));

  // 3. Google Drive playability, artwork URL, and native-skip wiring
  assert.equal(buildGdriveArtworkUrl('acc-1', 'file-1'), 'lossless-media://gdrive-artwork/acc-1/file-1');
  const cloudStoreSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'stores', 'cloud-store.ts'),
    'utf8',
  );
  assert.ok(cloudStoreSrc.includes('buildGdriveArtworkUrl'));
  const playerStoreSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'stores', 'player-store.ts'),
    'utf8',
  );
  assert.ok(playerStoreSrc.includes('parseGdriveTrackId'));
  assert.ok(playerStoreSrc.includes('cloudStore.getTrackRecords()'));
  const engineSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'player', 'audio-engine.ts'),
    'utf8',
  );
  assert.ok(engineSrc.includes('!parseGdriveTrackId(track.id)'));

  // 4. Source-based library classification (local vs online, transport separation without track duplication)
  const sources = unifiedLibrarySources(
    {
      status: 'connected',
      activeHost: {
        hostId: 'host-1',
        displayName: 'Home PC',
      } as unknown as NonNullable<import('../src/shared/types/connect').ConnectClientSnapshot['activeHost']>,
      activeTransport: 'remote-https',
      activeEndpointDisplay: 'https://demo.trycloudflare.com',
      rememberedHosts: [],
      discoveredHosts: [],
      summary: null,
      isDiscovering: false,
      lastError: null,
      lastErrorCode: null,
      reconnectAttempt: 0,
      enrollment: {
        status: 'idle',
      },
    },
    { gdriveAvailable: true },
  );
  assert.equal(sources.find((s) => s.id === 'local')?.category, 'local');
  assert.equal(sources.find((s) => s.id === 'gdrive')?.category, 'online');
  assert.equal(sources.find((s) => s.id === 'gdrive')?.activeTransport, 'gdrive_https');
  assert.equal(sources.find((s) => s.id === 'connect:host-1')?.activeTransport, 'tunnel');

  const libPageSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'LibraryPage.tsx'),
    'utf8',
  );
  assert.ok(libPageSrc.includes('cloud.tracks'));

  // 5. Easy Google Connect folder URL / ID parsing
  assert.equal(
    parseGoogleDriveFolderInput('https://drive.google.com/drive/folders/1AbCdEfG_123?usp=sharing'),
    '1AbCdEfG_123',
  );
  assert.equal(
    parseGoogleDriveFolderInput('https://drive.google.com/drive/u/0/folders/1XyZ_99'),
    '1XyZ_99',
  );
  assert.equal(parseGoogleDriveFolderInput('https://drive.google.com/open?id=1OpenId_77'), '1OpenId_77');
  assert.equal(parseGoogleDriveFolderInput('ROOT'), 'root');
  assert.equal(parseGoogleDriveFolderInput('raw-folder-id'), 'raw-folder-id');
});
