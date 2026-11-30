import { useEffect, useRef, useSyncExternalStore } from 'react';
import { isRemoteTrackId, parseRemoteTrackId } from '../../../shared/contracts/connect-api';
import { buildRemoteTrackMediaUrl } from '../../../shared/contracts/media-protocol';
import type { ExternalTrackResolver } from '../player/audio-engine';
import {
  ConnectStore,
  type ConnectStoreDependencies,
  type ConnectStoreState,
  type RemoteLibraryViewTab,
  type ServerPageTab,
} from './connect-store-core';
import { playbackQueueController, playerActions, usePlaybackCoreState } from './player-store';

export {
  ConnectStore,
  type ConnectStoreDependencies,
  type ConnectStoreState,
  type RemoteLibraryViewTab,
  type ServerPageTab,
};

export const connectStore = new ConnectStore({
  queueController: playbackQueueController,
  playbackActions: playerActions,
});

export const remotePlaybackSourceAdapter: ExternalTrackResolver = {
  ownsTrackId: (trackId) => isRemoteTrackId(trackId),
  getTrack: (trackId) => connectStore.getRemoteTrackRecord(trackId),
  resolveMediaUrl: (trackId) => {
    const parsed = parseRemoteTrackId(trackId);
    if (!parsed) {
      throw new Error(`Invalid remote track identifier: ${trackId}`);
    }
    return buildRemoteTrackMediaUrl(parsed.hostId, parsed.trackId);
  },
  isTrackPlayable: (trackId) => connectStore.isRemoteTrackPlayable(trackId),
  resolveAutoContinue: (request) => connectStore.resolveAutoContinue(request),
  resolveRemoteDiagnosticHint: (trackId) => connectStore.resolveRemoteFailureHintForTrack(trackId),
};

playerActions.setExternalTrackResolver(remotePlaybackSourceAdapter);

export function useConnectState(): ConnectStoreState {
  return useSyncExternalStore(connectStore.subscribe, connectStore.getSnapshot);
}

// Leaf observer so playback updates do not re-render the application shell.
export function ConnectPlaybackLifecycle(): null {
  const { currentTrackId, status, playbackGeneration } = usePlaybackCoreState();
  const { clientSnapshot } = useConnectState();
  const connectionGeneration = clientSnapshot?.connectionGeneration;
  const connectedHost = clientSnapshot?.activeHost?.hostId;
  const previousRemote = useRef<ReturnType<typeof parseRemoteTrackId>>(null);

  useEffect(() => {
    const remote = currentTrackId ? parseRemoteTrackId(currentTrackId) : null;
    const prior = previousRemote.current;
    const active = remote && (status === 'playing' || status === 'loading' || status === 'paused');
    previousRemote.current = active ? remote : null;
    const target = active ? remote : prior;
    if (!target || target.hostId !== connectedHost || connectionGeneration === undefined) return;
    void window.losslessApi?.connectSetPlaybackContext?.({
      hostId: target.hostId,
      trackId: target.trackId,
      connectionGeneration,
      playbackGeneration,
      state: active ? (status === 'paused' ? 'paused' : 'active') : 'inactive',
    }).catch(() => {});
  }, [connectedHost, connectionGeneration, currentTrackId, playbackGeneration, status]);
  return null;
}
