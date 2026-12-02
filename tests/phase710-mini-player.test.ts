import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveMiniPlayerBounds } from '../src/main/utils/mini-player-bounds';
import {
  DEFAULT_MINI_PLAYER_PREFERENCES,
  MINI_PLAYER_DIMENSIONS,
  validateMiniPlayerAction,
} from '../src/shared/types/mini-player';

const primaryArea = { x: 0, y: 0, width: 1920, height: 1040 };
const secondaryArea = { x: 1920, y: 0, width: 2560, height: 1400 };

test('resolveMiniPlayerBounds places Standard Mini Player at bottom-right above taskbar by default', () => {
  const rect = resolveMiniPlayerBounds({
    mode: 'standard',
    savedBounds: null,
    workAreas: [primaryArea],
    primaryWorkArea: primaryArea,
  });

  assert.equal(rect.width, MINI_PLAYER_DIMENSIONS.standard.width);
  assert.equal(rect.height, MINI_PLAYER_DIMENSIONS.standard.height);
  assert.equal(rect.x, 1920 - rect.width - 20);
  assert.equal(rect.y, 1040 - rect.height - 20);
});

test('resolveMiniPlayerBounds clamps off-screen coords and falls back when monitor disconnects', () => {
  const clamped = resolveMiniPlayerBounds({
    mode: 'compact',
    savedBounds: { x: 1750, y: 1010 },
    workAreas: [primaryArea],
    primaryWorkArea: primaryArea,
    snapToEdges: false,
  });
  assert.equal(clamped.width, MINI_PLAYER_DIMENSIONS.compact.width);
  assert.equal(clamped.height, MINI_PLAYER_DIMENSIONS.compact.height);
  assert.equal(clamped.x, 1920 - clamped.width);
  assert.equal(clamped.y, 1040 - clamped.height);

  // Saved on secondary monitor that is now disconnected -> falls back to primary default
  const disconnected = resolveMiniPlayerBounds({
    mode: 'standard',
    savedBounds: { x: 2400, y: 400 },
    workAreas: [primaryArea],
    primaryWorkArea: primaryArea,
  });
  assert.equal(disconnected.x, 1920 - disconnected.width - 20);
  assert.equal(disconnected.y, 1040 - disconnected.height - 20);

  // Saved on secondary monitor when still connected -> preserved
  const onSecondary = resolveMiniPlayerBounds({
    mode: 'standard',
    savedBounds: { x: 2400, y: 400 },
    workAreas: [primaryArea, secondaryArea],
    primaryWorkArea: primaryArea,
  });
  assert.equal(onSecondary.x, 2400);
  assert.equal(onSecondary.y, 400);
});

test('resolveMiniPlayerBounds snaps within threshold when snapToEdges is enabled', () => {
  const snapped = resolveMiniPlayerBounds({
    mode: 'standard',
    savedBounds: { x: 10, y: 12 },
    workAreas: [primaryArea],
    primaryWorkArea: primaryArea,
    snapToEdges: true,
    snapThresholdPx: 16,
  });
  assert.equal(snapped.x, 0);
  assert.equal(snapped.y, 0);
});

test('validateMiniPlayerAction enforces allowlist and numeric bounds', () => {
  assert.deepEqual(validateMiniPlayerAction({ type: 'toggle-play' }), { type: 'toggle-play' });
  assert.deepEqual(validateMiniPlayerAction({ type: 'seek', value: 42.5 }), {
    type: 'seek',
    value: 42.5,
  });
  assert.deepEqual(validateMiniPlayerAction({ type: 'set-volume', value: 1.8 }), {
    type: 'set-volume',
    value: 1,
  });
  assert.deepEqual(validateMiniPlayerAction({ type: 'set-volume', value: -0.5 }), {
    type: 'set-volume',
    value: 0,
  });

  // Invalid or unauthorized actions rejected
  assert.equal(validateMiniPlayerAction(null), null);
  assert.equal(validateMiniPlayerAction({ type: 'arbitrary-eval' }), null);
  assert.equal(validateMiniPlayerAction({ type: 'seek', value: -10 }), null);
  assert.equal(validateMiniPlayerAction({ type: 'seek', value: Number.NaN }), null);
  assert.equal(validateMiniPlayerAction({ type: 'set-volume', value: 'loud' }), null);

  // Defaults preserve ordinary minimize behavior (opt-in autoOnMinimize)
  assert.equal(DEFAULT_MINI_PLAYER_PREFERENCES.enabled, true);
  assert.equal(DEFAULT_MINI_PLAYER_PREFERENCES.autoOnMinimize, false);
  assert.equal(DEFAULT_MINI_PLAYER_PREFERENCES.alwaysOnTop, true);
});
