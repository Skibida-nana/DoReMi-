import { useEffect, useRef, useSyncExternalStore } from 'react';
import { isRemoteTrackId, parseRemoteTrackId } from '../../../shared/contracts/connect-api';
import { buildRemoteTrackMediaUrl } from '../../../shared/contracts/media-protocol';
import type { ExternalTrackResolver } from '../player/audio-engine';
import { predictNextPlayableTrackId } from '../player/next-track-predictor';
import {
  ConnectStore,
  type ConnectStoreDependencies,
  type ConnectStoreState,
  type RemoteLibraryViewTab,
  type ServerPageTab,
} from './connect-store-core';
import {
  playbackQueueController, playerActions, usePlaybackCoreState, usePlaybackQueueState, usePlaybackTimeSeconds,
} from './player-store';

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
  getSourceType: () => {
    const snap = connectStore.getSnapshot().clientSnapshot;
    if (snap?.activeTransport === 'remote-https') return 'remote-https';
    if (snap?.activeTransport === 'lan-direct') return 'lan';
    return 'unknown';
  },
  resolveAutoContinue: (request) => connectStore.resolveAutoContinue(request),
  resolveRemoteDiagnosticHint: (trackId) => connectStore.resolveRemoteFailureHintForTrack(trackId),
};

playerActions.setExternalTrackResolver(remotePlaybackSourceAdapter);

export function useConnectState(): ConnectStoreState {
  return useSyncExternalStore(connectStore.subscribe, connectStore.getSnapshot);
}

const getClientSnapshot = () => connectStore.getSnapshot().clientSnapshot;

export function useConnectClientSnapshot() {
  return useSyncExternalStore(connectStore.subscribe, getClientSnapshot);
}

// Leaf observer so playback updates do not re-render the application shell.
export function ConnectPlaybackLifecycle(): null {
  const { currentTrackId, status, activity, intendsToPlay, playbackGeneration, durationSeconds } = usePlaybackCoreState();
  const positionSeconds = usePlaybackTimeSeconds();
  const queue = usePlaybackQueueState();
  const remainingSeconds = durationSeconds - positionSeconds;
  const inWarmupWindow = remainingSeconds >= 2 && remainingSeconds <= 18;
  const queueVersion = useRef({ snapshot: queue, generation: 0 });
  const { clientSnapshot } = useConnectState();
  const connectionGeneration = clientSnapshot?.connectionGeneration;
  const connectedHost = clientSnapshot?.activeHost?.hostId;
  const connectedStatus = clientSnapshot?.status;
  const summaryUpdatedAt = clientSnapshot?.summary?.updatedAt;
  const previousRemote = useRef<ReturnType<typeof parseRemoteTrackId>>(null);

  useEffect(() => {
    if (connectedStatus === 'connected' && connectedHost) {
      void connectStore.syncUnifiedCatalog(connectedHost);
    }
  }, [connectedStatus, connectedHost, connectionGeneration, summaryUpdatedAt]);

  useEffect(() => {
    const remote = currentTrackId ? parseRemoteTrackId(currentTrackId) : null;
    const prior = previousRemote.current;
    const active = remote && activity !== 'stopped' &&
      (status === 'playing' || status === 'loading' || status === 'paused');
    if (queueVersion.current.snapshot !== queue) {
      queueVersion.current = { snapshot: queue, generation: queueVersion.current.generation + 1 };
    }
    previousRemote.current = active ? remote : null;
    const target = active ? remote : prior;
    if (!target || target.hostId !== connectedHost || connectionGeneration === undefined) return;
    const predictedId = predictNextPlayableTrackId(
      queue,
      currentTrackId,
      (trackId) => !isRemoteTrackId(trackId) || connectStore.isRemoteTrackPlayable(trackId),
    );
    const next = predictedId ? parseRemoteTrackId(predictedId) : null;
    void window.losslessApi?.connectSetPlaybackContext?.({
      hostId: target.hostId,
      trackId: target.trackId,
      connectionGeneration,
      playbackGeneration,
      state: active ? (intendsToPlay ? 'active' : 'paused') : 'inactive',
      activity,
      intendsToPlay,
      queueGeneration: queueVersion.current.generation,
      nextTrackId: next?.hostId === target.hostId ? next.trackId : null,
      // Sample once at the window edge or when playback/queue intent changes.
      remainingSeconds: inWarmupWindow ? remainingSeconds : null,
    }).catch(() => {});
  }, [connectedHost, connectionGeneration, currentTrackId, intendsToPlay, playbackGeneration, status,
    activity, queue, inWarmupWindow]);
  return null;
}
