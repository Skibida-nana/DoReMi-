import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { computeAnchoredPopoverPosition } from '../src/renderer/src/components/OverlayLayer';
import {
  applyExplicitModeSelection,
  completeModeTransitionIfCurrent,
  createAuthoritativePresentationState,
  DEFAULT_NVE_PREFERENCES,
  normalizeNowPlayingDisplayMode,
  normalizeNvePreferences,
  readSessionPresentation,
  resolveModeAfterBackgroundInterruption,
  SESSION_PRESENTATION_STORAGE_KEY,
} from '../src/renderer/src/utils/presentation-lifecycle';
import {
  NVE_MOTION_TARGETS_MS,
  resolveNextNowPlayingModePatch,
  resolveNveMotionTokens,
  resolveSidebarAutoHideMode,
  resolveUiAnimationPolicy,
} from '../src/renderer/src/utils/animation-policy';
import {
  BoundedAudioTelemetrySession,
  MAX_TELEMETRY_SPECTRUM_BINS,
  type AudioSpectrumSource,
} from '../src/renderer/src/utils/audio-telemetry';
import { resolveGlobalAppShortcut } from '../src/renderer/src/utils/keyboard-shortcuts';

test('Presentation mode validation, migration, and feature-gated Orbital fallback', () => {
  assert.equal(normalizeNowPlayingDisplayMode('standard'), 'standard');
  assert.equal(normalizeNowPlayingDisplayMode('focus'), 'focus');
  assert.equal(normalizeNowPlayingDisplayMode('orbital', { allowOrbital: false }), 'standard');
  assert.equal(normalizeNowPlayingDisplayMode('orbital', { allowOrbital: true }), 'orbital');
  assert.equal(normalizeNowPlayingDisplayMode('invalid-legacy-mode', { allowOrbital: true }), 'standard');
  assert.equal(normalizeNowPlayingDisplayMode(null), 'standard');

  const migratedEmpty = normalizeNvePreferences(undefined);
  assert.deepEqual(migratedEmpty, DEFAULT_NVE_PREFERENCES);

  const migratedGated = normalizeNvePreferences({
    lastListeningMode: 'orbital',
    orbitalEnabled: false,
    lyricsVisible: false,
    spectrumVisible: false,
    spectrumIntensity: 2.5,
  });
  // FIX1: legacy orbitalEnabled: false migrates to orbitalEnabled: true so Orbital is never locked out
  assert.equal(migratedGated.lastListeningMode, 'orbital');
  assert.equal(migratedGated.orbitalEnabled, true);
  assert.equal(migratedGated.lyricsVisible, false);
  assert.equal(migratedGated.spectrumVisible, false);
  assert.equal(migratedGated.spectrumIntensity, 1);

  const migratedOrbital = normalizeNvePreferences({
    lastListeningMode: 'orbital',
    orbitalEnabled: true,
    spectrumIntensity: 0.01,
  });
  assert.equal(migratedOrbital.lastListeningMode, 'orbital');
  assert.equal(migratedOrbital.spectrumIntensity, 0.1);
  assert.equal(DEFAULT_NVE_PREFERENCES.orbitalEnabled, true);

  const fakeStorage = {
    getItem(key: string) {
      if (key !== SESSION_PRESENTATION_STORAGE_KEY) return null;
      return JSON.stringify({ route: 'now-playing', nowPlayingMode: 'unknown-mode' });
    },
  };
  const sessionSnap = readSessionPresentation(fakeStorage);
  assert.equal(sessionSnap?.nowPlayingMode, 'standard');
});

test('Listening mode transitions, sidebar auto-hide, and background interruption recovery', () => {
  assert.equal(resolveSidebarAutoHideMode('home', 'focus'), 'none');
  assert.equal(resolveSidebarAutoHideMode('now-playing', 'standard'), 'standard-idle');
  assert.equal(resolveSidebarAutoHideMode('now-playing', 'focus'), 'focus-immediate');
  assert.equal(resolveSidebarAutoHideMode('now-playing', 'orbital'), 'focus-immediate');

  const patchToFocus = resolveNextNowPlayingModePatch('now-playing', 'standard', 'focus');
  assert.deepEqual(patchToFocus, { nowPlayingMode: 'focus', nowPlayingSidebarRevealed: false });

  const patchToOrbital = resolveNextNowPlayingModePatch('now-playing', 'focus', 'orbital');
  assert.deepEqual(patchToOrbital, { nowPlayingMode: 'orbital', nowPlayingSidebarRevealed: false });

  const s0 = createAuthoritativePresentationState('standard');
  const s1 = applyExplicitModeSelection(s0, 'focus', 550);
  assert.equal(s1.isTransitioning, true);
  assert.equal(s1.targetMode, 'focus');

  const stale = completeModeTransitionIfCurrent(s1, 0);
  assert.equal(stale.isTransitioning, true);

  const settled = resolveModeAfterBackgroundInterruption(s1);
  assert.equal(settled.isTransitioning, false);
  assert.equal(settled.committedMode, 'focus');
});

test('Shared motion tokens and Reduced Motion compliance', () => {
  const full = resolveNveMotionTokens('full');
  assert.equal(full.instantFeedbackMs, NVE_MOTION_TARGETS_MS.instantFeedback);
  assert.equal(full.microInteractionMs, NVE_MOTION_TARGETS_MS.microInteraction);
  assert.equal(full.glassPopoverMs, NVE_MOTION_TARGETS_MS.glassPopover);
  assert.equal(full.floatingPanelMs, NVE_MOTION_TARGETS_MS.floatingPanel);
  assert.equal(full.typographyRevealMs, NVE_MOTION_TARGETS_MS.typographyReveal);
  assert.equal(full.miniPlayerExpansionMs, NVE_MOTION_TARGETS_MS.miniPlayerExpansion);
  assert.equal(full.listeningModeTransitionMs, NVE_MOTION_TARGETS_MS.listeningModeTransition);
  assert.equal(full.atmosphereTransitionMs, NVE_MOTION_TARGETS_MS.atmosphereTransition);
  assert.equal(full.physicalDiscSwapMs, NVE_MOTION_TARGETS_MS.physicalDiscSwap);
  assert.equal(full.radialLyricsTransitionMs, NVE_MOTION_TARGETS_MS.radialLyricsTransition);

  const none = resolveNveMotionTokens('none');
  assert.equal(none.listeningModeTransitionMs, 0);
  assert.equal(none.physicalDiscSwapMs, 0);

  const policyReduced = resolveUiAnimationPolicy(
    {
      uiQualityPreset: 'high',
      reducedMotion: true,
      vinylAnimation: true,
      backgroundEffects: true,
      dynamicAlbumColors: true,
    },
    { isWindowHidden: false },
  );
  assert.equal(policyReduced.effectiveMotion, 'none');
  assert.equal(policyReduced.vinylSpinAllowed, false);
  assert.equal(policyReduced.motionTokens.listeningModeTransitionMs, 0);
});

test('Audio telemetry respects Pure Audio, disabled spectrum, pause, hidden, Reduced Motion, and dispose', () => {
  const session = new BoundedAudioTelemetrySession(1024);
  assert.equal(session.getBuffer().length, MAX_TELEMETRY_SPECTRUM_BINS);

  const mockSource: AudioSpectrumSource = {
    getAnalyserBinCount: () => 64,
    readSpectrumData: (target) => {
      target[0] = 180;
      target[1] = 95;
      return true;
    },
  };

  const baseCtx = {
    isPlaying: true,
    spectrumEnabled: true,
    pureAudioRequested: false,
    isHidden: false,
    reducedMotion: false,
  };

  assert.deepEqual(session.sample(mockSource, { ...baseCtx, pureAudioRequested: true }), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'pure-audio',
  });
  assert.deepEqual(session.sample(mockSource, { ...baseCtx, spectrumEnabled: false }), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'spectrum-disabled',
  });
  assert.deepEqual(session.sample(mockSource, { ...baseCtx, isPlaying: false }), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'paused',
  });
  assert.deepEqual(session.sample(mockSource, { ...baseCtx, isHidden: true }), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'hidden',
  });
  assert.deepEqual(session.sample(mockSource, { ...baseCtx, reducedMotion: true }), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'reduced-motion',
  });

  const ok = session.sample(mockSource, baseCtx);
  assert.deepEqual(ok, { available: true, binCount: 64, rawBinCount: 64, reason: null });
  assert.equal(session.getBuffer()[0], 180);

  session.dispose();
  assert.equal(session.isDisposed(), true);
  assert.equal(session.getBuffer()[0], 0);
  assert.deepEqual(session.sample(mockSource, baseCtx), {
    available: false,
    binCount: 0,
    rawBinCount: 0,
    reason: 'unavailable',
  });
});

test('Keyboard shortcut safety and floating popover collision flipping', () => {
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: { tagName: 'INPUT' } as unknown as EventTarget }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', isComposing: true }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({
      key: ' ',
      code: 'Space',
      target: { tagName: 'BUTTON' } as unknown as EventTarget,
    }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: { tagName: 'DIV' } as unknown as EventTarget }),
    'toggle-play-pause',
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: 'f', ctrlKey: true, target: { tagName: 'DIV' } as unknown as EventTarget }),
    'focus-search',
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: 'ArrowLeft', altKey: true, target: { tagName: 'DIV' } as unknown as EventTarget }),
    'navigate-back',
  );

  // Popover near bottom edge flips upward cleanly
  const flipped = computeAnchoredPopoverPosition({
    anchor: { top: 680, left: 900, right: 940, bottom: 716, width: 40, height: 36 },
    panelWidth: 260,
    panelHeight: 220,
    viewportWidth: 1024,
    viewportHeight: 740,
    placement: 'bottom',
    align: 'end',
  });
  assert.equal(flipped.actualPlacement, 'top');
  assert.ok(flipped.top < 680);
  assert.ok(flipped.left >= 12 && flipped.left + 260 <= 1012);
});

test('Design system CSS contains NVE semantic and motion tokens', () => {
  const cssPath = path.join(process.cwd(), 'src', 'renderer', 'src', 'styles', 'index.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  for (const token of [
    '--nve-surface-primary',
    '--nve-surface-elevated',
    '--nve-ambient-rgb',
    '--nve-lyric-active',
    '--nve-lyric-inactive',
    '--nve-spectrum-primary',
    '--nve-scrim-contrast',
    '--nve-shadow-vinyl',
    '--nve-shadow-tonearm',
    '--nve-motion-micro',
    '--nve-motion-mode',
    '--nve-motion-disc-swap',
    '--nve-ease-standard',
    '--nve-ease-physical',
  ]) {
    assert.ok(css.includes(token), `Missing CSS token: ${token}`);
  }
});
