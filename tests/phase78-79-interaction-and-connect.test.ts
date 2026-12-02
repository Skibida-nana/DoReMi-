import assert from 'node:assert/strict';
import test from 'node:test';
import { PlaybackQueueController } from '../src/renderer/src/player/playback-queue';
import {
  isEditableOrImeEvent,
  resolveGlobalAppShortcut,
} from '../src/renderer/src/utils/keyboard-shortcuts';
import { buildRemoteTrackId } from '../src/shared/contracts/connect-api';
import { hostLibraryStatus, librarySources } from '../src/shared/contracts/library-source';
import type { ConnectClientSnapshot, RememberedHostRecord } from '../src/shared/types/connect';

test('Global keyboard shortcuts respect Vietnamese IME composition, text inputs, interactive controls, and defaultPrevented', () => {
  const plainTarget = { tagName: 'DIV', isContentEditable: false } as unknown as EventTarget;
  const inputTarget = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget;
  const textareaTarget = { tagName: 'TEXTAREA', isContentEditable: false } as unknown as EventTarget;
  const buttonTarget = { tagName: 'BUTTON', isContentEditable: false } as unknown as EventTarget;

  // Normal shortcuts
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: plainTarget }),
    'toggle-play-pause',
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: 'f', ctrlKey: true, target: plainTarget }),
    'focus-search',
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: 'ArrowLeft', altKey: true, target: plainTarget }),
    'navigate-back',
  );

  // Suppressed in inputs / IME / interactive buttons / already handled
  assert.equal(
    isEditableOrImeEvent({ key: ' ', isComposing: true, target: plainTarget }),
    true,
  );
  assert.equal(
    isEditableOrImeEvent({ key: ' ', keyCode: 229, target: plainTarget }),
    true,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', isComposing: true, target: plainTarget }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: inputTarget }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: textareaTarget }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({ key: ' ', code: 'Space', target: buttonTarget }),
    null,
  );
  assert.equal(
    resolveGlobalAppShortcut({
      key: ' ',
      code: 'Space',
      defaultPrevented: true,
      target: plainTarget,
    }),
    null,
  );
});

test('Safe Undo queue removal restores only playable authorized entries and skips revoked ones', () => {
  const hostId = '1a111111-1111-4111-8111-111111111111';
  const remoteTrack = buildRemoteTrackId(hostId, '2a222222-2222-4222-8222-222222222222');
  let remoteAllowed = true;

  const queue = new PlaybackQueueController({
    isTrackPlayable: (id) => (id === remoteTrack ? remoteAllowed : true),
  });
  queue.startContext({
    context: { contextId: 'c1', label: 'Album', kind: 'album', trackIds: ['t1', 't2'] },
    startTrackId: 't1',
  });
  const added = queue.addToQueue(remoteTrack);
  assert.equal(queue.getState().upcoming.length, 2);

  assert.equal(queue.removeUpcomingEntry(added.queueEntryId), true);
  assert.equal(queue.getState().upcoming.length, 1);

  // If permission is revoked before Undo, enqueueBatch skips the revoked entry
  remoteAllowed = false;
  assert.deepEqual(queue.enqueueBatch([remoteTrack], 'manual'), { added: 0, skipped: 1 });
  assert.equal(queue.getState().upcoming.length, 1);
});

test('Connect source status separates ready, offline, revoked, and keeps Local independent', () => {
  const hostId = '1a111111-1111-4111-8111-111111111111';
  const host: RememberedHostRecord = {
    hostId,
    displayName: 'Host Studio',
  } as RememberedHostRecord;

  const base: ConnectClientSnapshot = {
    activeHost: host,
    intendedHostId: hostId,
    status: 'connected',
    rememberedHosts: [host],
    connectionGeneration: 1,
    lastErrorCode: null,
    smartState: 'CONNECTED_LAN',
    summary: null,
    discoveredHosts: [],
    isDiscovering: false,
    lastError: null,
    reconnectAttempt: 0,
    enrollment: { status: 'idle' },
  };

  const [localReady, remoteReady] = librarySources(base);
  assert.equal(localReady.status, 'ready');
  assert.equal(localReady.capabilities.edit, true);
  assert.equal(remoteReady.status, 'ready');
  assert.equal(remoteReady.capabilities.edit, false);
  assert.equal(remoteReady.capabilities.folders, false);

  const offlineSnap: ConnectClientSnapshot = {
    ...base,
    activeHost: null,
    status: 'error',
    smartState: 'HOST_UNAVAILABLE',
  };
  assert.equal(hostLibraryStatus(offlineSnap, hostId), 'offline');
  assert.equal(librarySources(offlineSnap)[0].status, 'ready');

  const revokedSnap: ConnectClientSnapshot = {
    ...base,
    activeHost: null,
    status: 'error',
    smartState: 'ACCESS_REVOKED',
    lastErrorCode: 'ACCESS_REVOKED',
  };
  assert.equal(hostLibraryStatus(revokedSnap, hostId), 'revoked');
  assert.equal(librarySources(revokedSnap)[0].status, 'ready');
});
