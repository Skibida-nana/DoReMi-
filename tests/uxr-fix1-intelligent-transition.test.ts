import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine, type AudioElementLike } from '../src/renderer/src/player/audio-engine';
import { predictNextPlayableTrackId } from '../src/renderer/src/player/next-track-predictor';
import { PlaybackQueueController } from '../src/renderer/src/player/playback-queue';
import type { TrackRecord } from '../src/shared/types/track';

function makeTrack(id: string, title: string): TrackRecord {
  return {
    id,
    title,
    artist: 'Artist',
    album: 'Album',
    album_artist: null,
    track_number: 1,
    disc_number: 1,
    year: 2025,
    genre: 'Lossless',
    duration_ms: 180_000,
    codec: 'flac',
    container: 'flac',
    sample_rate_hz: 44_100,
    bit_depth: 16,
    channels: 2,
    bitrate_bps: 850_000,
    file_size_bytes: 20_000_000,
    original_path: `C:\\Music\\${id}.flac`,
    normalized_path: `c:/music/${id}.flac`,
    file_name: `${id}.flac`,
    status: 'available',
    availability_state: 'available',
    artwork_url: null,
    artwork_thumb_url: null,
    modified_at_ms: 1_700_000_000_000,
    added_at: '2026-12-07T00:00:00.000Z',
    updated_at: '2026-12-07T00:00:00.000Z',
  };
}

class FakeAudioElement implements AudioElementLike {
  src = '';
  currentTime = 0;
  duration = 180;
  volume = 1;
  muted = false;
  paused = true;
  ended = false;
  readyState = 4;
  error = null;
  crossOrigin: string | null = null;
  preload = 'auto';
  playCount = 0;
  private listeners = new Map<string, Set<(e: unknown) => void>>();

  addEventListener(type: string, listener: (e: unknown) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: (e: unknown) => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  dispatch(type: string, event: unknown = {}): void {
    for (const l of this.listeners.get(type) ?? []) l(event);
  }
  load(): void {}
  async play(): Promise<void> {
    this.playCount += 1;
    this.paused = false;
    this.ended = false;
    this.dispatch('playing');
  }
  pause(): void {
    this.paused = true;
    this.dispatch('pause');
  }
}

test('ITT-02: predictNextPlayableTrackId respects Play Next LIFO, exclusions, Repeat One/All, and never mutates Shuffle', () => {
  const q = new PlaybackQueueController();
  q.startContext({
    context: {
      contextId: 'ctx-1',
      label: 'Test',
      kind: 'library',
      trackIds: ['t1', 't2', 't3', 't4'],
    },
    startTrackId: 't1',
    shuffle: true,
  });

  const beforeUpcoming = q.getState().upcoming.map((e) => e.trackId);

  // Exclude upcoming[0] -> predictor must skip it without mutating upcoming
  const excluded = new Set([beforeUpcoming[0]]);
  const predicted = predictNextPlayableTrackId(q.getState(), 't1', (id) => !excluded.has(id));
  assert.equal(predicted, beforeUpcoming[1]);
  assert.deepEqual(q.getState().upcoming.map((e) => e.trackId), beforeUpcoming);

  // Play Next LIFO overrides context upcoming
  q.playNext('t4');
  const predictedAfterPlayNext = predictNextPlayableTrackId(q.getState(), 't1', () => true);
  assert.equal(predictedAfterPlayNext, 't4');

  // Repeat One predicts currentTrackId
  q.setRepeatMode('one');
  assert.equal(predictNextPlayableTrackId(q.getState(), 't1', () => true), 't1');

  // Repeat All wraps around when upcoming is empty
  q.setRepeatMode('all');
  q.clearUpcoming();
  assert.equal(predictNextPlayableTrackId(q.getState(), 't1', () => true), 't1');
});

test('ITT-07 / ITT-10: Rapid 10x Next and Mixed Local<->Remote transitions enforce Latest Intent Wins and Previous 3s rule', async () => {
  const audio = new FakeAudioElement();
  const queue = new PlaybackQueueController();
  const hostId = '11111111-1111-4111-8111-111111111111';
  const remoteIds = Array.from({ length: 10 }, (_, i) => `remote::${hostId}::22222222-2222-4222-8222-${String(i).padStart(12, '0')}`);
  const localId = 'local-1';
  const allIds = [localId, ...remoteIds];

  const remoteMap = new Map(remoteIds.map((id, i) => [id, makeTrack(id, `Remote ${i}`)]));

  const engine = new AudioEngine({
    createAudioElement: () => audio,
    queueController: queue,
    externalTrackResolver: {
      ownsTrackId: (id) => id.startsWith('remote::'),
      isTrackPlayable: (id) => remoteMap.has(id),
      getTrack: (id) => remoteMap.get(id) ?? null,
      resolveMediaUrl: (id) => `lossless-media://remote-track/${hostId}/${id}`,
    },
  });
  engine.syncTrackCatalog([makeTrack(localId, 'Local 1')]);

  const entry = queue.startContext({
    context: {
      contextId: 'mixed-ctx',
      label: 'Mixed',
      kind: 'library',
      trackIds: allIds,
    },
    startTrackId: localId,
  });
  assert.ok(entry);
  await engine.playQueueEntry(entry);
  assert.equal(engine.getPlaybackState().currentTrackId, localId);

  // Rapid 10x Next without awaiting intermediate transitions
  const latenciesMs: number[] = [];
  const tStart = performance.now();
  const pending: Promise<void>[] = [];
  for (let i = 0; i < 10; i += 1) {
    pending.push(engine.next());
  }
  await Promise.all(pending);
  latenciesMs.push(performance.now() - tStart);

  // Latest Intent Wins: should land on remoteIds[9]
  assert.equal(queue.getState().currentEntry?.trackId, remoteIds[9]);
  assert.equal(engine.getPlaybackState().currentTrackId, remoteIds[9]);

  // Previous 3-second rule: if currentTime > 3s, previous() restarts current track
  audio.currentTime = 5;
  audio.dispatch('timeupdate');
  await engine.previous();
  assert.equal(engine.getPlaybackState().currentTrackId, remoteIds[9]);

  // If currentTime <= 3s, previous() goes to remoteIds[8]
  audio.currentTime = 0.5;
  audio.dispatch('timeupdate');
  await engine.previous();
  assert.equal(engine.getPlaybackState().currentTrackId, remoteIds[8]);
  assert.ok(latenciesMs[0] >= 0);
});
