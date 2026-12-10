import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { runMigrations } from '../src/main/database/migrations';
import { PlaylistRepository } from '../src/main/database/playlist-repository';
import type { AudioElementLike } from '../src/renderer/src/player/audio-engine';
import type { ConnectClientSnapshot, RemoteTrackDto } from '../src/shared/types/connect';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';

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
  addEventListener(): void {}
  removeEventListener(): void {}
  load(): void {}
  async play(): Promise<void> { this.paused = false; }
  pause(): void { this.paused = true; }
}
if (typeof (globalThis as Record<string, unknown>).Audio === 'undefined') {
  (globalThis as Record<string, unknown>).Audio = FakeAudioElement;
}

const { ConnectStore } = await import('../src/renderer/src/stores/connect-store-core');
const { PlaybackQueueController } = await import('../src/renderer/src/player/playback-queue');
const { connectStore } = await import('../src/renderer/src/stores/connect-store');
const { playbackQueueController } = await import('../src/renderer/src/stores/player-store');
const { uiStore } = await import('../src/renderer/src/stores/ui-store');

const HOST_ID = '11111111-1111-4111-8111-111111111111';

function makeDto(idx: number): RemoteTrackDto {
  return {
    trackId: `22222222-2222-4222-8222-${String(idx).padStart(12, '0')}`,
    title: `Remote Song ${idx}`,
    artist: `Artist ${idx}`,
    album: 'Remote Album',
    albumArtist: null,
    albumKey: 'remote-album',
    trackNumber: idx,
    trackTotal: null,
    discNumber: 1,
    discTotal: null,
    year: 2025,
    genre: 'Lossless',
    durationMs: 200_000,
    codec: 'flac',
    container: 'flac',
    sampleRateHz: 44_100,
    bitDepth: 16,
    channels: 2,
    bitrateBps: 900_000,
    fileSizeBytes: 24_000_000,
    sourceRevision: '24000000:1700000000000',
    hasArtwork: false,
    artworkHash: null,
    hasLyrics: false,
    availabilityState: 'available',
  };
}

function makeClientSnap(transport: 'lan-direct' | 'remote-https' = 'remote-https'): ConnectClientSnapshot {
  const host = {
    hostId: HOST_ID,
    displayName: 'Host Library',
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
    preferredTransport: transport,
    remoteDescriptor: null,
    lastRemoteConnectedAt: null,
  };
  return {
    status: 'connected',
    activeHost: host,
    intendedHostId: HOST_ID,
    selectedMode: 'automatic',
    activeTransport: transport,
    smartState: transport === 'remote-https' ? 'CONNECTED_REMOTE' : 'CONNECTED_LAN',
    lastError: null,
    lastErrorCode: null,
    reconnectAttempt: 0,
    connectionGeneration: 1,
    summary: {
      hostId: HOST_ID,
      hostDisplayName: 'Host Library',
      sharedSourceCount: 1,
      totalSharedTracks: 3,
      totalAlbums: 1,
      totalArtists: 3,
      updatedAt: '2026-12-07T01:00:00.000Z',
    },
    rememberedHosts: [host],
    discoveredHosts: [],
    isDiscovering: false,
    enrollment: { status: 'idle' } as ConnectClientSnapshot['enrollment'],
  };
}

test('FIX1-13 / FIX1-15: PlaylistRepository persists client exclusions across DB restart while preserving playlist references', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-excl-db-'));
  const dbPath = path.join(dir, 'library.db');
  const dtoA = makeDto(1);
  const dtoB = makeDto(2);
  const remoteIdA = `remote::${HOST_ID}::${dtoA.trackId}`;
  const remoteIdB = `remote::${HOST_ID}::${dtoB.trackId}`;

  try {
    const conn1 = openLibraryDatabase(dbPath);
    runMigrations(conn1.db);
    const repo1 = new PlaylistRepository(conn1.db);

    const pl = repo1.createPlaylist({ name: 'Mixed', description: '' });
    repo1.addTracksToPlaylist(pl.id, [remoteIdA, remoteIdB]);

    const added = repo1.addClientRemoteExclusion({
      trackId: remoteIdB,
      hostId: HOST_ID,
      remoteTrackId: dtoB.trackId,
      title: dtoB.title,
      artist: dtoB.artist,
      album: dtoB.album,
      excludedAtMs: 1_700_000_000_000,
    });
    assert.equal(added.length, 1);
    assert.equal(added[0].trackId, remoteIdB);
    conn1.close();

    // Reopen DB (simulates app restart): exclusion & playlist reference both preserved!
    const conn2 = openLibraryDatabase(dbPath);
    const repo2 = new PlaylistRepository(conn2.db);
    const loadedExclusions = repo2.listClientRemoteExclusions();
    assert.equal(loadedExclusions.length, 1);
    assert.equal(loadedExclusions[0].trackId, remoteIdB);

    const snap = repo2.getSnapshot();
    const savedPl = snap.playlists.find((p) => p.id === pl.id);
    assert.ok(savedPl);
    assert.deepEqual(savedPl.trackIds, [remoteIdA, remoteIdB]);

    // Restore removes exclusion cleanly
    const afterRestore = repo2.removeClientRemoteExclusion(remoteIdB);
    assert.equal(afterRestore.length, 0);
    conn2.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('FIX1-14 / FIX1-15: Client exclusion filters unified library, resync, transport switch, auto-continue, and queue without mutating Host', async () => {
  const hostCatalog = [makeDto(1), makeDto(2), makeDto(3)];
  const id1 = `remote::${HOST_ID}::${hostCatalog[0].trackId}`;
  const id2 = `remote::${HOST_ID}::${hostCatalog[1].trackId}`;
  const id3 = `remote::${HOST_ID}::${hostCatalog[2].trackId}`;

  let exclusions: import('../src/shared/types/connect').ClientRemoteExclusionRecord[] = [];
  let transport: 'lan-direct' | 'remote-https' = 'remote-https';
  let hostDeleteCalled = false;

  const makeApi = (): Partial<LosslessDesktopApi> => ({
    connectGetHostSnapshot: async () => ({ status: 'stopped' } as never),
    connectGetClientSnapshot: async () => makeClientSnap(transport),
    connectListRemoteTracks: async () => ({
      items: hostCatalog,
      total: hostCatalog.length,
      offset: 0,
      limit: 200,
      hasMore: false,
    }),
    clientExclusionsList: async () => exclusions,
    clientExclusionsAdd: async (rec) => {
      exclusions = [rec, ...exclusions.filter((r) => r.trackId !== rec.trackId)];
      return exclusions;
    },
    clientExclusionsRemove: async (trackId) => {
      exclusions = exclusions.filter((r) => r.trackId !== trackId);
      return exclusions;
    },
    clientExclusionsClear: async () => {
      exclusions = [];
      return exclusions;
    },
  });

  // Client 1 excludes Track 2
  const client1Queue = new PlaybackQueueController();
  const client1 = new ConnectStore({
    getApi: () => makeApi() as LosslessDesktopApi,
    queueController: client1Queue,
    playbackActions: { playQueueEntry: async () => {}, pauseSilently: () => {} },
  });
  await client1.initialize();
  await client1.syncUnifiedCatalog(HOST_ID);
  assert.equal(client1.getSnapshot().unifiedRemoteTracks.length, 3);

  await client1.excludeRemoteTrack({
    trackId: id2,
    hostId: HOST_ID,
    remoteTrackId: hostCatalog[1].trackId,
    title: hostCatalog[1].title,
    artist: hostCatalog[1].artist,
    album: hostCatalog[1].album,
    excludedAtMs: Date.now(),
  });

  assert.equal(hostDeleteCalled, false);
  assert.deepEqual(
    client1.getSnapshot().unifiedRemoteTracks.map((t) => t.id),
    [id1, id3],
  );
  assert.equal(client1.isRemoteTrackPlayable(id2), false);

  // Resync preserves exclusion
  await client1.syncUnifiedCatalog(HOST_ID, { force: true });
  assert.deepEqual(
    client1.getSnapshot().unifiedRemoteTracks.map((t) => t.id),
    [id1, id3],
  );

  // Transport switch (Remote -> LAN) preserves exclusion
  transport = 'lan-direct';
  await client1.refreshSnapshots();
  assert.deepEqual(
    client1.getSnapshot().unifiedRemoteTracks.map((t) => t.id),
    [id1, id3],
  );

  // Auto Continue does not select excluded Track 2
  const autoPlan = await client1.resolveAutoContinue({
    lastTrackId: id1,
    lastContext: {
      contextId: 'lib',
      label: 'Lib',
      kind: 'library',
      trackIds: [id1],
      libraryScope: { source: 'all', closed: false },
    },
    shuffleEnabled: false,
    recentTrackIds: [id1],
  });
  assert.ok(autoPlan);
  assert.equal(autoPlan.context.trackIds.includes(id2), false);

  // Client 2 (independent device without Track 2 excluded) still sees all 3 tracks
  const client2 = new ConnectStore({
    getApi: () =>
      ({
        ...makeApi(),
        clientExclusionsList: async () => [],
      }) as LosslessDesktopApi,
    queueController: new PlaybackQueueController(),
    playbackActions: { playQueueEntry: async () => {}, pauseSilently: () => {} },
  });
  await client2.initialize();
  await client2.syncUnifiedCatalog(HOST_ID);
  assert.equal(client2.getSnapshot().unifiedRemoteTracks.length, 3);

  // Restore on Client 1 makes Track 2 available again
  await client1.restoreRemoteTrack(id2);
  assert.deepEqual(
    client1.getSnapshot().unifiedRemoteTracks.map((t) => t.id),
    [id1, id2, id3],
  );
});

test('FIX1-15: uiStore.excludeRemoteTrack removes future queue entries without stopping current track and blocks re-enqueue', async () => {
  const dto1 = makeDto(1);
  const dto2 = makeDto(2);
  const id1 = `remote::${HOST_ID}::${dto1.trackId}`;
  const id2 = `remote::${HOST_ID}::${dto2.trackId}`;

  const origGetRemote = connectStore.getRemoteTrackRecord.bind(connectStore);
  const origGetSnap = connectStore.getSnapshot.bind(connectStore);

  connectStore.getRemoteTrackRecord = (id) =>
    id === id2
      ? ({ id: id2, title: dto2.title, artist: dto2.artist, album: dto2.album } as never)
      : origGetRemote(id);
  connectStore.getSnapshot = () => ({
    ...origGetSnap(),
    clientSnapshot: makeClientSnap(),
  });

  try {
    playbackQueueController.startContext({
      context: {
        contextId: 'q-test',
        label: 'Test',
        kind: 'library',
        trackIds: [id1, id2],
      },
      startTrackId: id1,
    });
    assert.equal(playbackQueueController.getState().upcoming.some((e) => e.trackId === id2), true);

    await uiStore.excludeRemoteTrack(id2);

    // Current track (id1) untouched; upcoming id2 removed
    assert.equal(playbackQueueController.getState().currentEntry?.trackId, id1);
    assert.equal(playbackQueueController.getState().upcoming.some((e) => e.trackId === id2), false);

    // Re-enqueue blocked while excluded
    uiStore.playNextInQueue(id2);
    assert.equal(playbackQueueController.getState().upcoming.some((e) => e.trackId === id2), false);
  } finally {
    await connectStore.clearClientExclusions();
    connectStore.getRemoteTrackRecord = origGetRemote;
    connectStore.getSnapshot = origGetSnap;
  }
});
