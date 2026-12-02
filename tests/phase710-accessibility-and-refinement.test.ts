import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { SessionRestoreService } from '../src/main/services/session-restore-service';
import { AudioEngine, type AudioElementLike, type MediaErrorLike } from '../src/renderer/src/player/audio-engine';
import { SessionRestoreCoordinator } from '../src/renderer/src/player/session-restore-coordinator';
import { SESSION_RESTORE_BOUNDS } from '../src/shared/types/session-restore';
import type { TrackRecord } from '../src/shared/types/track';
import { computeAdaptiveFocusArcGeometry } from '../src/renderer/src/utils/circular-progress';

class MockAudioElement implements AudioElementLike {
  src = '';
  preload = 'auto';
  currentTime = 0;
  duration = 180;
  volume = 1;
  muted = false;
  paused = true;
  ended = false;
  error: MediaErrorLike | null = null;
  addEventListener(): void {}
  removeEventListener(): void {}
  async play(): Promise<void> {
    this.paused = false;
  }
  pause(): void {
    this.paused = true;
  }
  load(): void {}
}

function makeTrack(id: string): TrackRecord {
  return {
    id,
    original_path: `C:/music/${id}.wav`,
    normalized_path: `c:/music/${id}.wav`,
    title: `Track ${id}`,
    artist: 'DoReMi QA',
    album: 'Phase 7.10',
    duration_ms: 180_000,
    codec: 'pcm_s16le',
    container: 'wav',
    sample_rate_hz: 44_100,
    bit_depth: 16,
    bitrate_bps: 1_411_200,
    file_size_bytes: 1_000_000,
    modified_at_ms: 1_700_000_000_000,
    status: 'available',
    added_at: '2026-12-02',
    updated_at: '2026-12-02',
  };
}

test('Session Restore preserves bounded 200-track window and libraryScope for >200-track contexts in paused state', async (t: TestContext) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-p710-sr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const tracks = Array.from({ length: 260 }, (_, i) =>
    makeTrack(`11111111-1111-4111-8111-${String(i).padStart(12, '0')}`),
  );
  const service = new SessionRestoreService(dir);
  const audio = new MockAudioElement();
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    createAudioContext: null,
    verifyTrack: async (trackId) => ({ trackId, exists: true, status: 'available' }),
  });
  engine.syncTrackCatalog(tracks);

  await engine.playFromContext(
    {
      contextId: 'large-ctx',
      label: 'Large Library',
      kind: 'library',
      trackIds: tracks.map((tr) => tr.id),
      libraryScope: { source: 'local', closed: false },
    },
    tracks[0].id,
  );
  engine.pause();

  const coordinator = new SessionRestoreCoordinator(engine, {
    loadSnapshot: () => service.load(),
    saveSnapshot: (snap) => service.save(snap as unknown),
    getLocalTrack: (id) => tracks.find((tr) => tr.id === id) ?? null,
    getConnectSnapshot: () => null,
  });

  const built = coordinator.buildSnapshot();
  assert.equal(built.contextTruncated, true);
  assert.equal(built.context?.trackIds.length, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW);
  assert.deepEqual(built.context?.libraryScope, { source: 'local', closed: false });
  assert.equal((await service.save(built)).ok, true);

  // Restore into a fresh engine -> stays paused and keeps libraryScope
  const engine2 = new AudioEngine({
    createAudioElement: () => new MockAudioElement(),
    createAudioContext: null,
  });
  engine2.syncTrackCatalog(tracks);
  const coordinator2 = new SessionRestoreCoordinator(engine2, {
    loadSnapshot: () => service.load(),
    saveSnapshot: (snap) => service.save(snap as unknown),
    getLocalTrack: (id) => tracks.find((tr) => tr.id === id) ?? null,
    getConnectSnapshot: () => null,
  });
  const res = await coordinator2.restoreOnStartup();
  assert.equal(res.restored, true);
  assert.equal(engine2.getPlaybackState().status, 'paused');
  assert.equal(engine2.getPlaybackState().intendsToPlay, false);
  assert.deepEqual(engine2.queueController.getState().context?.libraryScope, {
    source: 'local',
    closed: false,
  });
});

test('Focus Vinyl arc geometry remains valid and monotonic across 960x600..2560x1440 viewports', () => {
  for (const [w, h] of [
    [960, 600],
    [1024, 600],
    [1280, 720],
    [1366, 768],
    [1600, 900],
    [1920, 1080],
    [2560, 1440],
  ]) {
    const base = {
      centerXSvg: 500,
      centerYSvg: 500,
      radiusSvg: 460,
      centerViewportX: w * 0.25,
      centerViewportY: h * 0.5,
      arcRadiusPx: h * 0.48,
      viewportHeight: h,
    };
    const geom0 = computeAdaptiveFocusArcGeometry({ ...base, progressRatio: 0 });
    const geom50 = computeAdaptiveFocusArcGeometry({ ...base, progressRatio: 0.5 });
    const geom100 = computeAdaptiveFocusArcGeometry({ ...base, progressRatio: 1 });
    assert.ok(geom0.startAngleDeg < geom0.endAngleDeg);
    assert.ok(geom50.handleXSvg > 0 && geom100.handleYSvg > geom0.handleYSvg);
  }
});
