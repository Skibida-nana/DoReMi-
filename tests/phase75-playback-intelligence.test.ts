import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { SessionRestoreService } from '../src/main/services/session-restore-service';
import { AudioEngine, type AudioElementLike, type MediaErrorLike } from '../src/renderer/src/player/audio-engine';
import { PlaybackQueueController } from '../src/renderer/src/player/playback-queue';
import { SessionRestoreCoordinator } from '../src/renderer/src/player/session-restore-coordinator';
import { buildRemoteTrackId } from '../src/shared/contracts/connect-api';
import type { ConnectClientSnapshot, RememberedHostRecord } from '../src/shared/types/connect';
import {
  SESSION_RESTORE_BOUNDS,
  validateAndSanitizeSessionSnapshot,
} from '../src/shared/types/session-restore';
import type { TrackRecord } from '../src/shared/types/track';
import { SleepTimerController } from '../src/shared/utils/sleep-timer';

function makeTrack(id: string, overrides: Partial<TrackRecord> = {}): TrackRecord {
  return {
    id,
    original_path: `C:/music/${id}.flac`,
    normalized_path: `c:/music/${id}.flac`,
    title: `Track ${id}`,
    artist: 'Nghệ sĩ A',
    album: 'Album A',
    album_artist: 'Nghệ sĩ A',
    genre: 'Indie',
    year: 2024,
    track_number: 1,
    disc_number: 1,
    duration_ms: 180_000,
    codec: 'flac',
    container: 'flac',
    bit_depth: 16,
    sample_rate_hz: 44_100,
    channels: 2,
    bitrate_bps: 900_000,
    file_size_bytes: 10_000_000,
    modified_at_ms: 1_700_000_000_000,
    status: 'available',
    added_at: '2026-12-02',
    updated_at: '2026-12-02',
    ...overrides,
  };
}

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
  playCalls = 0;
  private listeners = new Map<string, Set<() => void>>();

  addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const fn of this.listeners.get(type) ?? []) fn();
  }
  async play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    this.ended = false;
  }
  pause(): void {
    this.paused = true;
  }
  load(): void {}
}

function makeEngine(tracks: TrackRecord[], overrides: Record<string, unknown> = {}) {
  const audio = new MockAudioElement();
  const engine = new AudioEngine({
    createAudioElement: () => audio,
    createAudioContext: null,
    verifyTrack: async (trackId) => ({
      trackId,
      exists: tracks.some((t) => t.id === trackId && t.status === 'available'),
      status: tracks.some((t) => t.id === trackId && t.status === 'available') ? 'available' : 'missing',
    }),
    ...overrides,
  });
  engine.syncTrackCatalog(tracks);
  return { engine, audio };
}

test('Clear Upcoming prevents cleared context resurrection and suppresses Auto Continue while keeping Repeat One and manual entries', () => {
  const queue = new PlaybackQueueController({
    initialControls: { repeatMode: 'all', autoNextEnabled: true },
  });
  queue.startContext({
    context: { contextId: 'alb-1', label: 'Album 1', kind: 'album', trackIds: ['t1', 't2', 't3'] },
    startTrackId: 't1',
  });
  assert.equal(queue.canGoNext(), true);

  queue.clearUpcoming();
  assert.equal(queue.isClearUpcomingSuppressed(), true);
  assert.equal(queue.getState().upcoming.length, 0);
  assert.deepEqual(queue.getState().context?.trackIds, ['t1']);
  assert.equal(queue.getState().context?.autoContinueSuppressed, true);

  // Repeat All never resurrects cleared t2/t3
  const repeatAllRes = queue.resolveNaturalTrackEnd();
  assert.equal(repeatAllRes.action, 'play-entry');
  if (repeatAllRes.action === 'play-entry') {
    assert.equal(repeatAllRes.entry.trackId, 't1');
  }

  // With Repeat Off, adding a manual entry plays it and then stops (Auto Continue stays suppressed)
  queue.setRepeatMode('off');
  queue.addToQueue('t4');
  assert.equal(queue.isClearUpcomingSuppressed(), true);
  const firstAdvance = queue.resolveNaturalTrackEnd();
  assert.equal(firstAdvance.action, 'play-entry');
  if (firstAdvance.action === 'play-entry') {
    assert.equal(firstAdvance.entry.trackId, 't4');
  }
  assert.deepEqual(queue.resolveNaturalTrackEnd(), { action: 'stop' });

  // Repeat One on current track still replays even after Clear Upcoming
  queue.setRepeatMode('one');
  const repeatOne = queue.resolveNaturalTrackEnd();
  assert.equal(repeatOne.action, 'replay');
});

test('Next, Previous (2.99s / 3.00s / 3.01s), and Seek preserve paused intent', async () => {
  const id1 = '11111111-1111-4111-8111-111111111111';
  const id2 = '22222222-2222-4222-8222-222222222222';
  const id3 = '33333333-3333-4333-8333-333333333333';
  const tracks = [makeTrack(id1), makeTrack(id2), makeTrack(id3)];
  const { engine, audio } = makeEngine(tracks);

  await engine.playFromContext(
    { contextId: 'ctx-1', label: 'Ctx', kind: 'album', trackIds: [id1, id2, id3] },
    id1,
  );
  assert.equal(engine.getPlaybackState().status, 'playing');

  await engine.next();
  assert.equal(engine.getPlaybackState().currentTrackId, id2);
  assert.equal(engine.getPlaybackState().status, 'playing');

  engine.pause();
  const playCallsAtPause = audio.playCalls;
  assert.equal(engine.getPlaybackState().status, 'paused');

  // Next while paused stays paused
  await engine.next();
  assert.equal(engine.getPlaybackState().currentTrackId, id3);
  assert.equal(engine.getPlaybackState().status, 'paused');
  assert.equal(audio.playCalls, playCallsAtPause);

  // Seek while paused stays paused
  engine.seek(3.01);
  assert.equal(engine.getPlaybackState().currentTimeSeconds, 3.01);
  assert.equal(engine.getPlaybackState().status, 'paused');

  // Previous at 3.01s (> 3s) restarts current track and stays paused
  await engine.previous();
  assert.equal(engine.getPlaybackState().currentTrackId, id3);
  assert.equal(engine.getPlaybackState().currentTimeSeconds, 0);
  assert.equal(engine.getPlaybackState().status, 'paused');

  // Previous at 3.00s and 2.99s goes to history and stays paused
  engine.seek(3.0);
  await engine.previous();
  assert.equal(engine.getPlaybackState().currentTrackId, id2);
  assert.equal(engine.getPlaybackState().status, 'paused');

  engine.seek(2.99);
  await engine.previous();
  assert.equal(engine.getPlaybackState().currentTrackId, id1);
  assert.equal(engine.getPlaybackState().status, 'paused');
  assert.equal(audio.playCalls, playCallsAtPause);
});

test('SessionRestoreService persists atomically, recovers from corrupt primary, and protects future versions', async (t: TestContext) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-sr-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const service = new SessionRestoreService(dir);
  const baseSnap = {
    version: 1,
    sequence: 1,
    savedAtMs: 1_700_000_000_000,
    currentEntry: { queueEntryId: 'qe-1', trackId: 't1', origin: 'context', insertionOrder: 1 },
    currentSource: 'local',
    sourceRevision: '100:200',
    positionSeconds: 42.5,
    durationSeconds: 180,
    controls: { shuffleEnabled: false, repeatMode: 'once', autoNextEnabled: true },
    remainingReplays: 1,
    clearUpcomingSuppressed: false,
    context: { contextId: 'c1', label: 'Album', kind: 'album', trackIds: ['t1', 't2'] },
    upcoming: [{ queueEntryId: 'qe-2', trackId: 't2', origin: 'context', insertionOrder: 2 }],
    history: [],
    removedContextIndices: [],
    playedIndicesInRound: [0],
    // Injected forbidden fields must be stripped
    accessToken: 'secret-token',
    autoplay: true,
  };

  assert.equal((await service.save(baseSnap)).ok, true);
  assert.equal(
    (await service.save({ ...baseSnap, sequence: 2, positionSeconds: 88.25 })).ok,
    true,
  );

  // Corrupt primary -> must recover from .prev.json (sequence 1)
  fs.writeFileSync(path.join(dir, 'session-restore.v1.json'), '{broken json', 'utf8');
  const recovered = await service.load();
  assert.equal(recovered.status, 'ok');
  if (recovered.status === 'ok') {
    assert.equal(recovered.recoveredFromBackup, true);
    assert.equal(recovered.snapshot.sequence, 1);
    assert.equal(recovered.snapshot.positionSeconds, 42.5);
    assert.equal('accessToken' in recovered.snapshot, false);
    assert.equal('autoplay' in recovered.snapshot, false);
  }

  // Future version on disk must not be overwritten
  fs.writeFileSync(
    path.join(dir, 'session-restore.v1.json'),
    JSON.stringify({ ...baseSnap, version: 99, sequence: 10 }),
    'utf8',
  );
  const futureLoad = await service.load();
  assert.equal(futureLoad.status, 'future-version');
  const overwriteAttempt = await service.save({ ...baseSnap, sequence: 99 });
  assert.equal(overwriteAttempt.ok, false);

  // Oversized manual queue is rejected
  const tooManyManual = Array.from({ length: SESSION_RESTORE_BOUNDS.MAX_MANUAL_ENTRIES + 1 }, (_, i) => ({
    queueEntryId: `m-${i}`,
    trackId: `t-${i}`,
    origin: 'manual',
    insertionOrder: i + 1,
  }));
  const invalid = validateAndSanitizeSessionSnapshot({ ...baseSnap, upcoming: tooManyManual });
  assert.equal(invalid.ok, false);
});

test('SessionRestoreCoordinator restores paused without autoplay and filters revoked remote entries', async (t: TestContext) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-src-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const hostId = '1a111111-1111-4111-8111-111111111111';
  const revokedTrack = buildRemoteTrackId(hostId, '2a222222-2222-4222-8222-222222222222');
  const localTrack = makeTrack('local-1');
  const { engine, audio } = makeEngine([localTrack]);
  const service = new SessionRestoreService(dir);

  let now = 1_000_000;
  let connectSnap: ConnectClientSnapshot = {
    activeHost: null,
    intendedHostId: hostId,
    status: 'error',
    rememberedHosts: [{ hostId, displayName: 'Host' } as RememberedHostRecord],
    connectionGeneration: 2,
    lastErrorCode: 'ACCESS_REVOKED',
    smartState: 'ACCESS_REVOKED',
    summary: null,
    discoveredHosts: [],
    isDiscovering: false,
    lastError: null,
    reconnectAttempt: 0,
    enrollment: { status: 'idle' },
  };

  await service.save({
    version: 1,
    sequence: 5,
    savedAtMs: now - 1000,
    currentEntry: { queueEntryId: 'qe-1', trackId: 'local-1', origin: 'context', insertionOrder: 1 },
    currentSource: 'local',
    sourceRevision: `${localTrack.file_size_bytes}:${localTrack.modified_at_ms}`,
    positionSeconds: 55,
    durationSeconds: 180,
    controls: { shuffleEnabled: true, repeatMode: 'twice', autoNextEnabled: true },
    remainingReplays: 2,
    clearUpcomingSuppressed: false,
    context: { contextId: 'c1', label: 'Album', kind: 'album', trackIds: ['local-1'] },
    upcoming: [{ queueEntryId: 'qe-revoked', trackId: revokedTrack, origin: 'manual', insertionOrder: 2 }],
    history: [],
    removedContextIndices: [],
    playedIndicesInRound: [0],
  });

  const coordinator = new SessionRestoreCoordinator(
    engine,
    {
      loadSnapshot: () => service.load(),
      saveSnapshot: (snap) => service.save(snap as unknown),
      getLocalTrack: (id) => (id === 'local-1' ? localTrack : null),
      getConnectSnapshot: () => connectSnap,
    },
    () => now,
  );

  const restored = await coordinator.restoreOnStartup();
  assert.equal(restored.restored, true);
  assert.equal(engine.getPlaybackState().status, 'paused');
  assert.equal(engine.getPlaybackState().intendsToPlay, false);
  assert.equal(engine.getPlaybackState().currentTrackId, 'local-1');
  assert.equal(engine.getPlaybackState().currentTimeSeconds, 55);
  assert.equal(audio.playCalls, 0);
  // Revoked remote entry stripped from upcoming
  assert.equal(engine.queueController.getState().upcoming.length, 0);
});

test('SleepTimerController handles wall-clock expiration across sleep/wake and end-of-track overrides Repeat One', async () => {
  const id1 = '11111111-1111-4111-8111-111111111111';
  const id2 = '22222222-2222-4222-8222-222222222222';
  const tracks = [makeTrack(id1), makeTrack(id2)];
  let now = 10_000;
  let expiredReason: string | null = null;
  const sleepTimer = new SleepTimerController({
    nowMs: () => now,
    onExpire: (reason) => {
      expiredReason = reason;
    },
  });

  const { engine, audio } = makeEngine(tracks, {
    shouldBlockAutoContinue: () => sleepTimer.checkTick() || sleepTimer.handleNaturalTrackEnd(),
  });

  await engine.playFromContext(
    { contextId: 'c1', label: 'C1', kind: 'album', trackIds: [id1, id2] },
    id1,
  );
  engine.setRepeatMode('one');

  // Arm end-of-track -> must override Repeat One on natural end
  sleepTimer.start('end-of-track', { currentTrackId: id1 });
  audio.ended = true;
  audio.emit('ended');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(expiredReason, 'end-of-track');
  assert.equal(sleepTimer.getState().active, false);

  // Wall-clock timer across simulated Windows sleep/wake
  expiredReason = null;
  sleepTimer.start('15m');
  now += 15 * 60 * 1000 + 500;
  assert.equal(sleepTimer.checkTick(), true);
  assert.equal(expiredReason, 'countdown');
  assert.equal(sleepTimer.getState().active, false);
  sleepTimer.dispose();
});
