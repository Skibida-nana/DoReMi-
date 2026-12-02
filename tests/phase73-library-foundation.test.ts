import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRemoteTrackId } from '../src/shared/contracts/connect-api';
import { hostLibraryStatus, librarySources, trackLibrarySource } from '../src/shared/contracts/library-source';
import type { ConnectClientSnapshot, RememberedHostRecord, RemoteLibraryPage, RemoteTrackDto } from '../src/shared/types/connect';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';
import { PlaybackQueueController } from '../src/renderer/src/player/playback-queue';
import { ConnectStore } from '../src/renderer/src/stores/connect-store-core';

const host = '1a111111-1111-4111-8111-111111111111';
const track = '2a222222-2222-4222-8222-222222222222';
const remote = buildRemoteTrackId(host, track);
const remembered = { hostId: host, displayName: 'Host fixture' } as RememberedHostRecord;

function client(change: Partial<ConnectClientSnapshot> = {}): ConnectClientSnapshot {
  return {
    activeHost: remembered, intendedHostId: host, status: 'connected', rememberedHosts: [remembered],
    connectionGeneration: 1, lastErrorCode: null, smartState: 'CONNECTED_LAN',
    summary: null, discoveredHosts: [], isDiscovering: false, lastError: null,
    reconnectAttempt: 0, enrollment: { status: 'idle' }, ...change,
  };
}

test('Library sees stable source IDs and keeps unsupported Host actions out of the capability set', () => {
  assert.equal(trackLibrarySource(track), 'local');
  assert.equal(trackLibrarySource(remote), `connect:${host}`);
  const [local, paired] = librarySources(client());
  assert.equal(local.capabilities.edit, true);
  assert.equal(paired.capabilities.edit, false);
  assert.equal(paired.capabilities.folders, false);
  assert.equal(paired.capabilities.lyrics, true);
  assert.equal(paired.status, 'ready');
  assert.equal(hostLibraryStatus(client({ smartState: 'HOST_UNAVAILABLE', status: 'error', activeHost: null }), host), 'offline');
  assert.equal(hostLibraryStatus(client({ smartState: 'ACCESS_REVOKED', status: 'error', activeHost: null }), host), 'revoked');
});

test('Explicit Play snapshots scope and retains cross-source manual items and ordered batches', () => {
  const queue = new PlaybackQueueController({ isTrackPlayable: (id) => id !== 'missing' });
  queue.startContext({ context: { contextId: 'old', label: 'Old', kind: 'album', trackIds: ['first', 'old-next'] } });
  queue.addToQueue(remote);
  assert.deepEqual(queue.enqueueBatch(['x', 'missing', 'y'], 'play-next'), { added: 2, skipped: 1 });
  queue.enqueueBatch(['z'], 'play-next');
  const displayed = ['selected', 'last'];
  const scope = { source: 'local' as const, closed: true };
  queue.startContext({ context: { contextId: 'new', label: 'New', kind: 'folder', trackIds: displayed, libraryScope: scope } });
  displayed.reverse();
  scope.closed = false;
  const state = queue.getState();
  assert.deepEqual(state.context?.trackIds, ['selected', 'last']);
  assert.equal(state.context?.libraryScope?.closed, true);
  assert.equal(state.currentEntry?.trackId, 'selected');
  assert.deepEqual(state.upcoming.map((entry) => entry.trackId), ['z', 'x', 'y', remote, 'last']);
  assert.equal(trackLibrarySource(state.upcoming[3].trackId), `connect:${host}`);
});

test('Host browsing validates the source at request and result time and rejects pending results after revoke', async () => {
  let snapshot = client();
  let resolve!: (page: RemoteLibraryPage<RemoteTrackDto>) => void;
  const api = {
    connectGetHostSnapshot: async () => ({ activeInvitation: null }),
    connectGetClientSnapshot: async () => snapshot,
    connectListRemoteTracks: (options: { expectedHostId: string; limit: number }) => {
      assert.deepEqual(options, { expectedHostId: host, limit: 100 });
      return new Promise<RemoteLibraryPage<RemoteTrackDto>>((complete) => { resolve = complete; });
    },
  } as unknown as LosslessDesktopApi;
  const store = new ConnectStore({
    getApi: () => api,
    queueController: new PlaybackQueueController(),
    playbackActions: { playQueueEntry: async () => {}, pauseSilently: () => {} },
  });
  await store.refreshSnapshots();
  const pending = store.browseLibraryPage(host, 'tracks', { limit: 100 });
  snapshot = client({ smartState: 'ACCESS_REVOKED', status: 'error', activeHost: null });
  await store.refreshSnapshots();
  resolve({ items: [], offset: 0, total: 0, limit: 100, hasMore: false });
  await assert.rejects(pending, /Source changed/);
  await assert.rejects(store.browseLibraryPage(host, 'tracks', { limit: 100 }), /Source unavailable/);
  assert.deepEqual(store.registerLibraryTracks(host, []), []);
});
