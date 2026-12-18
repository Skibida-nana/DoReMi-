import assert from 'node:assert/strict';
import test from 'node:test';
import type { AudioElementLike, AutoContinueResolution } from '../src/renderer/src/player/audio-engine';
import type { ConnectClientSnapshot, RemoteTrackDto } from '../src/shared/types/connect';
import type { TrackRecord } from '../src/shared/types/track';
import type { PlaybackQueueEntry } from '../src/shared/types/player';

class FakeAudioElement implements AudioElementLike {
  src = '';
  currentTime = 0;
  duration = 200;
  volume = 1;
  muted = false;
  paused = true;
  ended = false;
  readyState = 4;
  error = null;
  crossOrigin: string | null = null;
  preload = 'auto';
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
    this.paused = false;
    this.ended = false;
    this.dispatch('playing');
  }
  pause(): void {
    this.paused = true;
    this.dispatch('pause');
  }
}

if (typeof (globalThis as Record<string, unknown>).Audio === 'undefined') {
  (globalThis as Record<string, unknown>).Audio = FakeAudioElement;
}

const { AudioEngine } = await import('../src/renderer/src/player/audio-engine');
const { PlaybackQueueController } = await import('../src/renderer/src/player/playback-queue');
const { connectStore } = await import('../src/renderer/src/stores/connect-store');
const { libraryStore } = await import('../src/renderer/src/stores/library-store');
const { playbackQueueController, playerActions } = await import('../src/renderer/src/stores/player-store');
const { uiStore } = await import('../src/renderer/src/stores/ui-store');

const TEST_HOST_ID = '11111111-1111-4111-8111-111111111111';

function makeTrackUuid(idx: number): string {
  return `22222222-2222-4222-8222-${String(idx).padStart(12, '0')}`;
}

function makeClientSnap(overrides: Partial<ConnectClientSnapshot> = {}): ConnectClientSnapshot {
  const host = {
    hostId: TEST_HOST_ID,
    displayName: 'Máy chủ phòng khách',
    lastAddress: '192.168.1.50',
    port: 44880,
    pinnedFingerprint: 'FP-A',
    shortFingerprint: 'FPA1',
    apiVersion: '1',
    deviceId: 'dev-1',
    pairedAt: '2026-12-07T00:00:00.000Z',
    lastConnectedAt: '2026-12-07T00:00:00.000Z',
    createdAt: '2026-12-07T00:00:00.000Z',
    updatedAt: '2026-12-07T00:00:00.000Z',
    connectionMode: 'automatic' as const,
    preferredTransport: 'remote-https' as const,
    remoteDescriptor: null,
    lastRemoteConnectedAt: null,
  };
  return {
    status: 'connected',
    activeHost: host,
    intendedHostId: TEST_HOST_ID,
    selectedMode: 'automatic',
    activeTransport: 'remote-https',
    smartState: 'CONNECTED_REMOTE',
    lastError: null,
    lastErrorCode: null,
    reconnectAttempt: 0,
    connectionGeneration: 1,
    summary: {
      hostId: TEST_HOST_ID,
      hostDisplayName: 'Máy chủ phòng khách',
      sharedSourceCount: 1,
      totalSharedTracks: 20,
      totalAlbums: 2,
      totalArtists: 2,
      updatedAt: '2026-12-07T01:00:00.000Z',
    },
    rememberedHosts: [host],
    discoveredHosts: [],
    isDiscovering: false,
    enrollment: { status: 'idle' } as ConnectClientSnapshot['enrollment'],
    ...overrides,
  };
}

function makeRemoteDto(idx: number): RemoteTrackDto {
  return {
    trackId: makeTrackUuid(idx),
    title: `Bài hát Remote ${idx}`,
    artist: `Nghệ sĩ ${idx % 2}`,
    album: `Album Remote ${idx % 2}`,
    albumArtist: null,
    albumKey: `album-remote-${idx % 2}`,
    trackNumber: idx + 1,
    trackTotal: null,
    discNumber: 1,
    discTotal: null,
    year: 2025,
    genre: 'Lossless',
    durationMs: 210_000,
    codec: 'flac',
    container: 'flac',
    sampleRateHz: 44_100,
    bitDepth: 16,
    channels: 2,
    bitrateBps: 900_000,
    fileSizeBytes: 25_000_000,
    sourceRevision: '25000000:1700000000000',
    hasArtwork: false,
    artworkHash: null,
    hasLyrics: false,
    availabilityState: 'available',
  };
}

function makeLocalTrack(id: string, title: string): TrackRecord {
  return {
    id,
    title,
    artist: 'Nghệ sĩ Local',
    album: 'Album Local',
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

// FakeAudioElement defined above before dynamic store imports

test('FIX1-05: uiStore.playTrack resolves both Remote and Local tracks uniformly without dropping Queue', async () => {
  const remoteDto = makeRemoteDto(1);
  const remoteId = `remote::${TEST_HOST_ID}::${remoteDto.trackId}`;
  const localTrack = makeLocalTrack('local-track-1', 'Bài hát Local 1');

  const playedEntries: PlaybackQueueEntry[] = [];
  const origPlayQueueEntry = playerActions.playQueueEntry;
  const origGetSnap = connectStore.getSnapshot.bind(connectStore);
  const origGetRemote = connectStore.getRemoteTrackRecord.bind(connectStore);
  const origIsRemotePlayable = connectStore.isRemoteTrackPlayable.bind(connectStore);
  const origRegister = connectStore.registerLibraryTracks.bind(connectStore);
  const origGetLocalById = libraryStore.getTrackById.bind(libraryStore);
  const origGetLibSnap = libraryStore.getSnapshot.bind(libraryStore);

  const remoteCache = new Map<string, TrackRecord>();
  const regDto = (hostId: string, items: readonly RemoteTrackDto[]) => {
    const out: string[] = [];
    for (const d of items) {
      const cid = `remote::${hostId}::${d.trackId}`;
      remoteCache.set(cid, {
        ...makeLocalTrack(cid, d.title),
        artist: d.artist,
        album: d.album,
        original_path: cid,
      });
      out.push(cid);
    }
    return out;
  };
  regDto(TEST_HOST_ID, [remoteDto]);

  (playerActions as { playQueueEntry: typeof origPlayQueueEntry }).playQueueEntry = async (entry) => {
    playedEntries.push(entry);
  };
  connectStore.getSnapshot = () => ({
    ...origGetSnap(),
    clientSnapshot: makeClientSnap(),
  });
  connectStore.getRemoteTrackRecord = (id) => remoteCache.get(id) ?? null;
  connectStore.isRemoteTrackPlayable = (id) => remoteCache.has(id);
  connectStore.registerLibraryTracks = regDto;
  libraryStore.getTrackById = (id) => (id === localTrack.id ? localTrack : undefined);
  libraryStore.getSnapshot = () => ({
    ...origGetLibSnap(),
    tracks: [localTrack],
  });

  try {
    // 1. Direct play of Remote track from Unified Library ('all')
    const okRemote = await uiStore.playTrack(remoteId, {
      contextId: 'library-songs-title-all',
      label: 'Thư viện nhạc',
      kind: 'library',
      trackIds: [localTrack.id, remoteId],
      libraryScope: { source: 'all', closed: false },
    });
    assert.equal(okRemote, true);
    assert.equal(playedEntries.length, 1);
    assert.equal(playedEntries[0].trackId, remoteId);
    assert.equal(playbackQueueController.getState().currentEntry?.trackId, remoteId);

    // 2. Direct play of Local track via same unified playTrack
    const okLocal = await uiStore.playTrack(localTrack.id, {
      contextId: 'library-songs-title-all',
      label: 'Thư viện nhạc',
      kind: 'library',
      trackIds: [localTrack.id, remoteId],
      libraryScope: { source: 'all', closed: false },
    });
    assert.equal(okLocal, true);
    assert.equal(playedEntries.length, 2);
    assert.equal(playedEntries[1].trackId, localTrack.id);

    // 3. Home Discovery playQuickPick with source === 'all' and Remote trackId
    const okQuick = await uiStore.playQuickPick(remoteId, 'all', [remoteDto]);
    assert.equal(okQuick, true);
    assert.equal(playedEntries.length, 3);
    assert.equal(playedEntries[2].trackId, remoteId);

    // 4. Play Next LIFO + Add to Queue mixed order preserved
    uiStore.addToQueue(localTrack.id);
    uiStore.playNextInQueue(remoteId);
    const upcomingIds = playbackQueueController.getState().upcoming.map((e) => e.trackId);
    assert.equal(upcomingIds[0], remoteId);
    assert.ok(upcomingIds.includes(localTrack.id));

    // 5. Unavailable track returns false and does not hijack current playing entry
    const okMissing = await uiStore.playTrack(`remote::${TEST_HOST_ID}::${makeTrackUuid(999)}`);
    assert.equal(okMissing, false);
    assert.equal(playedEntries.length, 3);
  } finally {
    (playerActions as { playQueueEntry: typeof origPlayQueueEntry }).playQueueEntry = origPlayQueueEntry;
    connectStore.getSnapshot = origGetSnap;
    connectStore.getRemoteTrackRecord = origGetRemote;
    connectStore.isRemoteTrackPlayable = origIsRemotePlayable;
    connectStore.registerLibraryTracks = origRegister;
    libraryStore.getTrackById = origGetLocalById;
    libraryStore.getSnapshot = origGetLibSnap;
  }
});

test('FIX1-05: AudioEngine Auto Continue works in Unified Library ("all") scope for Remote tracks', async () => {
  const remoteId1 = `remote::${TEST_HOST_ID}::${makeTrackUuid(10)}`;
  const remoteId2 = `remote::${TEST_HOST_ID}::${makeTrackUuid(11)}`;
  const audio = new FakeAudioElement();
  const queue = new PlaybackQueueController();

  const autoContinueCalls: string[] = [];
  const remoteRecords = new Map<string, TrackRecord>([
    [remoteId1, makeLocalTrack(remoteId1, 'Remote 1')],
    [remoteId2, makeLocalTrack(remoteId2, 'Remote 2')],
  ]);

  const engine = new AudioEngine({
    createAudioElement: () => audio,
    queueController: queue,
    externalTrackResolver: {
      ownsTrackId: (id) => id.startsWith('remote::'),
      isTrackPlayable: (id) => remoteRecords.has(id),
      getTrack: (id) => remoteRecords.get(id) ?? null,
      resolveMediaUrl: (id) => `lossless-media://remote-track/${TEST_HOST_ID}/${id}`,
      resolveAutoContinue: async (req): Promise<AutoContinueResolution | null> => {
        autoContinueCalls.push(req.lastTrackId ?? '');
        return {
          context: {
            contextId: 'auto-remote',
            label: 'Tự động phát tiếp',
            kind: 'library',
            trackIds: [remoteId2],
            libraryScope: { source: 'all', closed: false },
          },
          startTrackId: remoteId2,
        };
      },
    },
  });
  engine.setAutoContinueEnabled(true);

  const entry = queue.startContext({
    context: {
      contextId: 'unified-all',
      label: 'Tất cả nguồn',
      kind: 'library',
      trackIds: [remoteId1],
      libraryScope: { source: 'all', closed: false },
    },
    startTrackId: remoteId1,
  });
  assert.ok(entry);
  await engine.playQueueEntry(entry);
  assert.equal(engine.getPlaybackState().currentTrackId, remoteId1);

  // Simulate natural track end -> Auto Continue must trigger for 'all' scope
  audio.ended = true;
  audio.dispatch('ended');
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(autoContinueCalls[0], remoteId1);
  assert.ok(autoContinueCalls.length >= 1);
  assert.equal(engine.getPlaybackState().currentTrackId, remoteId2);
});
