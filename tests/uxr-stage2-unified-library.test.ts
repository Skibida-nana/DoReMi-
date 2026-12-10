import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { runMigrations } from '../src/main/database/migrations';
import { PlaylistRepository } from '../src/main/database/playlist-repository';
import { ConnectStore } from '../src/renderer/src/stores/connect-store-core';
import { librarySources, unifiedLibrarySources } from '../src/shared/contracts/library-source';
import type { ConnectClientSnapshot, RemoteTrackDto } from '../src/shared/types/connect';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';

const TEST_HOST_ID = '11111111-1111-4111-8111-111111111111';
function makeTrackUuid(idx: number): string {
  return `22222222-2222-4222-8222-${String(idx).padStart(12, '0')}`;
}

function makeClientSnap(overrides: Partial<ConnectClientSnapshot> = {}): ConnectClientSnapshot {
  const host = {
    hostId: TEST_HOST_ID,
    displayName: 'Máy chủ nhạc',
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
      hostDisplayName: 'Máy chủ nhạc',
      sharedSourceCount: 1,
      totalSharedTracks: 300,
      totalAlbums: 20,
      totalArtists: 10,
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
    title: `Bài hát ${idx}`,
    artist: `Nghệ sĩ ${idx % 5}`,
    album: `Album ${idx % 3}`,
    albumArtist: null,
    albumKey: `album-${idx % 3}`,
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

test('UXR-06 / UXR-08: unifiedLibrarySources includes All Sources when remote host exists and preserves librarySources', () => {
  const snap = makeClientSnap();
  const legacy = librarySources(snap);
  assert.equal(legacy.length, 2);
  assert.equal(legacy[0].id, 'local');
  assert.equal(legacy[1].id, `connect:${TEST_HOST_ID}`);

  const unified = unifiedLibrarySources(snap);
  assert.equal(unified.length, 3);
  assert.equal(unified[0].id, 'all');
  assert.equal(unified[0].name, 'Tất cả nguồn');
  assert.equal(unified[1].id, 'local');
  assert.equal(unified[2].id, `connect:${TEST_HOST_ID}`);

  const localOnly = unifiedLibrarySources(null);
  assert.equal(localOnly.length, 1);
  assert.equal(localOnly[0].id, 'local');
});

test('UXR-07: ConnectStore.syncUnifiedCatalog paginates all remote tracks, avoids transport duplication, and preserves offline availability', async () => {
  const allDtos = Array.from({ length: 300 }, (_, i) => makeRemoteDto(i));
  const snap = makeClientSnap();

  const mockApi: Partial<LosslessDesktopApi> = {
    connectGetHostSnapshot: async () => null as never,
    connectGetClientSnapshot: async () => snap,
    connectListRemoteTracks: async (params) => {
      const offset = Number((params as { offset?: number } | undefined)?.offset ?? 0);
      const limit = Number((params as { limit?: number } | undefined)?.limit ?? 250);
      const items = allDtos.slice(offset, offset + limit);
      return {
        items,
        total: allDtos.length,
        offset,
        limit,
        hasMore: offset + items.length < allDtos.length,
      };
    },
  };

  const store = new ConnectStore({
    getApi: () => mockApi as LosslessDesktopApi,
    queueController: {
      getState: () => ({ currentTrackId: null, entries: [], controls: { shuffle: false, repeat: 'off', autoNextEnabled: true } }) as never,
      playTrackInCurrentOrNewContext: (trackId) => ({ queueEntryId: `qe-${trackId}`, trackId, origin: 'context', insertionOrder: 0 }),
      removeTracksFromQueue: () => {},
    },
    playbackActions: {
      playQueueEntry: async () => {},
      pauseSilently: () => {},
    },
  });

  (store as unknown as { applyClientSnapshot: (s: ConnectClientSnapshot) => void }).applyClientSnapshot(snap);
  await store.syncUnifiedCatalog(TEST_HOST_ID);

  let state = store.getSnapshot();
  assert.equal(state.unifiedRemoteTracks.length, 300);
  assert.equal(state.unifiedRemoteTracks[0].id, `remote::${TEST_HOST_ID}::${makeTrackUuid(0)}`);
  assert.equal(state.unifiedRemoteTracks[299].id, `remote::${TEST_HOST_ID}::${makeTrackUuid(299)}`);
  assert.equal(state.unifiedRemoteTracks[0].status, 'available');

  // Switching transport from remote-https to lan-direct on same hostId does NOT duplicate tracks
  const lanSnap = makeClientSnap({ activeTransport: 'lan-direct', smartState: 'CONNECTED_LAN' });
  (store as unknown as { applyClientSnapshot: (s: ConnectClientSnapshot) => void }).applyClientSnapshot(lanSnap);
  await store.syncUnifiedCatalog(TEST_HOST_ID);
  assert.equal(store.getSnapshot().unifiedRemoteTracks.length, 300);

  // Temporary Host offline keeps tracks as unavailable instead of deleting catalog
  const offlineSnap = makeClientSnap({
    status: 'disconnected',
    activeHost: null,
    smartState: 'HOST_UNAVAILABLE',
  });
  (store as unknown as { applyClientSnapshot: (s: ConnectClientSnapshot) => void }).applyClientSnapshot(offlineSnap);
  state = store.getSnapshot();
  assert.equal(state.unifiedRemoteTracks.length, 300);
  assert.equal(state.unifiedRemoteTracks[0].status, 'missing');
});

test('UXR-09: PlaylistRepository persists mixed local + remote tracks and remote favorites on SQLite v10', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uxr-stage2-db-'));
  const dbPath = path.join(tempDir, 'library.db');
  const conn = openLibraryDatabase(dbPath);
  try {
    const applied = runMigrations(conn.db);
    assert.equal(applied[applied.length - 1].version, 10);

    const localTrackId = 'local-track-1';
    conn.db
      .prepare(
        `INSERT INTO tracks (
          id, original_path, normalized_path, title, artist, album,
          duration_ms, codec, container, sample_rate_hz, bit_depth, bitrate_bps,
          file_size_bytes, modified_at_ms, status, added_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        localTrackId,
        'C:\\Music\\local.flac',
        'c:\\music\\local.flac',
        'Local Song',
        'Local Artist',
        'Local Album',
        180_000,
        'flac',
        'flac',
        44_100,
        16,
        900_000,
        20_000_000,
        1_700_000_000_000,
        'available',
        '2026-12-07T00:00:00.000Z',
        '2026-12-07T00:00:00.000Z',
      );

    const remoteTrackId = `remote::${TEST_HOST_ID}::${makeTrackUuid(42)}`;
    const playlistRepo = new PlaylistRepository(conn.db);

    const created = playlistRepo.createPlaylist({
      name: 'Mixed Playlist',
      description: 'Local + Remote',
      initialTrackIds: [localTrackId, remoteTrackId],
    });
    assert.equal(created.trackIds.length, 2);
    assert.equal(created.trackIds[0], localTrackId);
    assert.equal(created.trackIds[1], remoteTrackId);

    const favRes = playlistRepo.toggleFavorite(remoteTrackId);
    assert.equal(favRes.isFavorite, true);
    assert.ok(favRes.favoriteTrackIds.includes(remoteTrackId));

    const favLocal = playlistRepo.toggleFavorite(localTrackId);
    assert.equal(favLocal.isFavorite, true);
    assert.equal(playlistRepo.getFavoriteTrackIds().length, 2);

    const removed = playlistRepo.removeEntriesFromPlaylist(created.id, [created.entries[1].entryId]);
    assert.equal(removed.trackIds.length, 1);
    assert.equal(removed.trackIds[0], localTrackId);

    const deleted = playlistRepo.deletePlaylist(created.id);
    assert.equal(deleted.deleted, true);
  } finally {
    conn.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
