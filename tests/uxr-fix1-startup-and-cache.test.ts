import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ConnectCatalogCache } from '../src/main/services/connect/catalog-cache';
import { SmartConnectionManager } from '../src/main/services/connect/smart-connection-manager';
import { ConnectStore } from '../src/renderer/src/stores/connect-store-core';
import type { ConnectClientSnapshot, RemoteTrackDto } from '../src/shared/types/connect';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';

const HOST_ID = '11111111-1111-4111-8111-111111111111';

function makeTrackDto(idx: number): RemoteTrackDto {
  return {
    trackId: `22222222-2222-4222-8222-${String(idx).padStart(12, '0')}`,
    title: `Track ${idx}`,
    artist: 'Artist A',
    album: 'Album A',
    albumArtist: null,
    albumKey: 'album-a',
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

function makeClientSnap(overrides: Partial<ConnectClientSnapshot> = {}): ConnectClientSnapshot {
  const host = {
    hostId: HOST_ID,
    displayName: 'Host Home',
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
    intendedHostId: HOST_ID,
    selectedMode: 'automatic',
    activeTransport: 'remote-https',
    smartState: 'CONNECTED_REMOTE',
    lastError: null,
    lastErrorCode: null,
    reconnectAttempt: 0,
    connectionGeneration: 1,
    summary: {
      hostId: HOST_ID,
      hostDisplayName: 'Host Home',
      sharedSourceCount: 1,
      totalSharedTracks: 2,
      totalAlbums: 1,
      totalArtists: 1,
      updatedAt: '2026-12-07T01:00:00.000Z',
    },
    rememberedHosts: [host],
    discoveredHosts: [],
    isDiscovering: false,
    enrollment: { status: 'idle' } as ConnectClientSnapshot['enrollment'],
    ...overrides,
  };
}

test('FIX1-07: ConnectCatalogCache persists metadata across restarts and recovers from corruption', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-cat-cache-'));
  try {
    const cache1 = new ConnectCatalogCache(dir);
    const dtos = [makeTrackDto(1), makeTrackDto(2)];
    assert.equal(cache1.save(HOST_ID, 'rev-1', dtos), true);

    const cache2 = new ConnectCatalogCache(dir);
    const loaded = cache2.load(HOST_ID);
    assert.ok(loaded);
    assert.equal(loaded.summaryUpdatedAt, 'rev-1');
    assert.equal(loaded.tracks.length, 2);
    assert.equal(loaded.tracks[0].title, 'Track 1');

    // Corrupt file recovery
    fs.writeFileSync(path.join(dir, `${HOST_ID}.json`), '{broken json', 'utf8');
    assert.equal(cache2.load(HOST_ID), null);
    assert.equal(fs.existsSync(path.join(dir, `${HOST_ID}.json`)), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('FIX1-07 / FIX1-10: ConnectStore loads cached catalog while reconnecting and skips redundant sync if revision matches', async () => {
  const dtos = [makeTrackDto(1), makeTrackDto(2)];
  let listCalls = 0;
  let savedCount = 0;

  const reconnectingSnap = makeClientSnap({
    status: 'reconnecting',
    activeHost: null,
    smartState: 'RECONNECTING',
    summary: null,
  });
  const connectedSnapSameRev = makeClientSnap();

  let currentSnap = reconnectingSnap;

  const fakeApi: Partial<LosslessDesktopApi> = {
    connectGetHostSnapshot: async () => ({ status: 'stopped' } as never),
    connectGetClientSnapshot: async () => currentSnap,
    connectGetCachedCatalog: async () => ({
      summaryUpdatedAt: '2026-12-07T01:00:00.000Z',
      savedAtMs: Date.now(),
      tracks: dtos,
    }),
    connectSaveCachedCatalog: async () => {
      savedCount += 1;
      return true;
    },
    connectListRemoteTracks: async () => {
      listCalls += 1;
      return {
        items: dtos,
        total: 2,
        offset: 0,
        limit: 200,
        hasMore: false,
      };
    },
  };

  const store = new ConnectStore({
    getApi: () => fakeApi as LosslessDesktopApi,
    queueController: {
      getState: () => ({
        currentEntry: null,
        upcoming: [],
        history: [],
        controls: { shuffleEnabled: false, repeatMode: 'off', autoNextEnabled: true },
        context: null,
      }),
    } as never,
    playbackActions: {
      playQueueEntry: async () => {},
      pauseSilently: () => {},
    },
  });

  await store.refreshSnapshots();
  // Give async loadCachedCatalogForHost a tick to settle
  await new Promise((r) => setTimeout(r, 15));

  const stateWhileReconnecting = store.getSnapshot();
  assert.equal(stateWhileReconnecting.unifiedRemoteTracks.length, 2);
  // Must NOT pretend tracks are playable while reconnecting
  assert.equal(stateWhileReconnecting.unifiedRemoteTracks[0].status, 'missing');

  // Now Host connects with SAME summary.updatedAt -> syncUnifiedCatalog skips redundant pagination!
  currentSnap = connectedSnapSameRev;
  await store.refreshSnapshots();
  await store.syncUnifiedCatalog(HOST_ID);
  assert.equal(listCalls, 0);
  assert.equal(store.getSnapshot().unifiedRemoteTracks[0].status, 'available');

  // Now Host summary.updatedAt changes -> syncUnifiedCatalog fetches & saves updated cache
  currentSnap = makeClientSnap({
    summary: { ...connectedSnapSameRev.summary!, updatedAt: '2026-12-07T02:00:00.000Z' },
  });
  await store.refreshSnapshots();
  await store.syncUnifiedCatalog(HOST_ID);
  assert.equal(listCalls, 1);
  assert.equal(savedCount, 1);
});

test('FIX1-08: SmartConnectionManager runs Remote probe in parallel when preferredTransport is remote-https', async () => {
  let mdnsCalled = false;
  let remoteStarted = false;
  let remoteAborted = false;

  const host = {
    hostId: HOST_ID,
    displayName: 'Host Home',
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
    credentialRef: 'cred-lan',
    remoteCredentialRef: 'cred-rem',
  };

  const manager = new SmartConnectionManager({
    driver: {
      findRememberedHost: () => host,
      setRememberedHostMode: () => true,
      hasLanCredential: () => true,
      hasRemoteCredential: () => true,
      inspectRemoteDescriptorEligibility: () => ({ eligible: true, availability: 'verifying' }),
      discoverLanCandidates: async () => {
        mdnsCalled = true;
        return [];
      },
      prepareLanTransport: async () => {
        await new Promise((r) => setTimeout(r, 30));
        return {
          ok: false,
          errorCode: 'CONNECTION_FAILED',
          category: 'recoverable_network',
          message: 'LAN unreachable',
          latencyMs: 30,
        };
      },
      prepareRemoteTransport: async (_h, signal) => {
        remoteStarted = true;
        let resolved = false;
        signal.addEventListener('abort', () => {
          if (!resolved) remoteAborted = true;
        });
        await new Promise((r) => setTimeout(r, 10));
        resolved = true;
        return {
          ok: true,
          session: {
            host,
            transport: 'remote-https',
            token: 'tok',
            summary: makeClientSnap().summary!,
            remoteDescriptor: null,
            verifiedAddress: 'example.ts.net',
            verifiedPort: 443,
            latencyMs: 10,
          },
        };
      },
      probeActiveTransportHealth: async () => ({ ok: true }),
      commitPreparedSession: () => ({ streamsCancelled: 0 }),
      clearActiveSession: () => ({ streamsCancelled: 0 }),
      onStateUpdated: () => {},
    },
  });

  await manager.connect(HOST_ID);
  assert.equal(remoteStarted, true);
  assert.equal(mdnsCalled, false);
  assert.equal(remoteAborted, false);
  assert.equal(manager.getSmartState(), 'CONNECTED_REMOTE');
  manager.shutdown();
});
