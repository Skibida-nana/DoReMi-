import {
  buildRemoteTrackId,
  isRemoteTrackId,
  mapRemoteTrackDtoToTrackRecord,
  parseRemoteTrackId,
} from '../../../shared/contracts/connect-api';
import { buildRemoteArtworkMediaUrl } from '../../../shared/contracts/media-protocol';
import { hostLibraryStatus } from '../../../shared/contracts/library-source';
import type {
  ClientDiagnosticsSnapshot,
  ClientRemoteExclusionRecord,
  ConnectClientSnapshot,
  ConnectionSelectionMode,
  DiscoveredHostRecord,
  EnrollmentInvitationSummary,
  HandoverEventSummary,
  HostPowerPolicy,
  HostProbeResult,
  HostSnapshot,
  RemoteAlbumDto,
  RemoteArtistDto,
  RemoteBrowseTrackOptions,
  RemoteLibraryPage,
  RemoteTrackDto,
  ScopedHostResourceBreakdown,
  SmartConnectionState,
} from '../../../shared/types/connect';
import type { LosslessDesktopApi } from '../../../shared/types/ipc';
import type { PlaybackContextDescriptor, PlaybackQueueEntry, PlaybackState } from '../../../shared/types/player';
import type { TrackRecord } from '../../../shared/types/track';
import { DEFAULT_DOREMI_ARTWORK_URL } from '../assets/default-artwork';
import type { PrototypeTrack } from '../data/prototype-catalog';
import type { AutoContinueRequest, AutoContinueResolution } from '../player/audio-engine';
import { playbackTrace } from '../player/playback-trace';
import type { PlaybackQueueController } from '../player/playback-queue';
import { formatTrackAudioSpecs } from '../utils/formatters';

export type ServerPageTab = 'overview' | 'shared' | 'devices' | 'connect' | 'resources' | 'diagnostics';
export type RemoteLibraryViewTab = 'tracks' | 'albums' | 'artists';

export interface ConnectStoreState {
  hostSnapshot: HostSnapshot | null;
  clientSnapshot: ConnectClientSnapshot | null;
  clientDiagnostics: ClientDiagnosticsSnapshot | null;
  lastInvitation: EnrollmentInvitationSummary | null;
  probeResult: HostProbeResult | null;
  isProbing: boolean;
  isLoadingHost: boolean;
  isMutatingRemoteAccess: boolean;
  remoteAccessPendingAction: 'enabling' | 'disabling' | 'checking' | null;
  isLoadingClient: boolean;
  isLoadingRemoteLibrary: boolean;
  serverPageTab: ServerPageTab;
  remoteViewTab: RemoteLibraryViewTab;
  remoteTracks: RemoteTrackDto[];
  remoteTracksTotal: number;
  remoteTracksHasMore: boolean;
  remoteAlbums: RemoteAlbumDto[];
  remoteArtists: RemoteArtistDto[];
  remoteSearchInput: string;
  remoteSearchQuery: string;
  selectedRemoteAlbumKey: string | null;
  selectedRemoteArtist: string | null;
  remoteLibraryError: string | null;
  remoteLibraryLoadedHostId: string | null;
  unifiedRemoteTracks: TrackRecord[];
  excludedRemoteTracks: ClientRemoteExclusionRecord[];
  isSyncingUnifiedCatalog: boolean;
  unifiedCatalogSyncHostId: string | null;
  actionError: string | null;
}

interface UnfilteredRemoteLibraryCache {
  hostId: string;
  summaryUpdatedAt: string | null;
  tracks: RemoteTrackDto[];
  total: number;
  hasMore: boolean;
  albums: RemoteAlbumDto[];
  artists: RemoteArtistDto[];
}

export interface ConnectStoreDependencies {
  getApi?: () => LosslessDesktopApi | undefined;
  queueController: Pick<
    PlaybackQueueController,
    'getState' | 'playTrackInCurrentOrNewContext' | 'removeTracksFromQueue'
  >;
  playbackActions: {
    playQueueEntry(entry: PlaybackQueueEntry): Promise<void>;
    getPlaybackState?: () => PlaybackState | null | undefined;
    pauseSilently(preservePlayIntent?: boolean): void;
    setRemoteHandoverPendingPredicate?: (fn: ((trackId: string) => boolean) | undefined) => void;
    recoverCurrentTrackTransport?: (options: {
      expectedTrackId: string;
      targetTimeSeconds?: number;
      shouldPlay?: boolean;
      handoverSeq: number;
    }) => Promise<{ recovered: boolean; positionBeforeSec: number; positionAfterSec: number }>;
  };
}

const TRANSIENT_RECOVERY_SMART_STATES = new Set<SmartConnectionState>([
  'CHECKING_NETWORK',
  'DISCOVERING_LAN',
  'VERIFYING_LAN',
  'CONNECTING_LAN',
  'VERIFYING_REMOTE',
  'CONNECTING_REMOTE',
  'HANDOVER_PENDING',
  'HANDOVER_IN_PROGRESS',
  'RECONNECTING',
  'DEGRADED',
]);

export class ConnectStore {
  private state: ConnectStoreState = {
    hostSnapshot: null,
    clientSnapshot: null,
    clientDiagnostics: null,
    lastInvitation: null,
    probeResult: null,
    isProbing: false,
    isLoadingHost: false,
    isMutatingRemoteAccess: false,
    remoteAccessPendingAction: null,
    isLoadingClient: false,
    isLoadingRemoteLibrary: false,
    serverPageTab: 'overview',
    remoteViewTab: 'tracks',
    remoteTracks: [],
    remoteTracksTotal: 0,
    remoteTracksHasMore: false,
    remoteAlbums: [],
    remoteArtists: [],
    remoteSearchInput: '',
    remoteSearchQuery: '',
    selectedRemoteAlbumKey: null,
    selectedRemoteArtist: null,
    remoteLibraryError: null,
    remoteLibraryLoadedHostId: null,
    unifiedRemoteTracks: [],
    excludedRemoteTracks: [],
    isSyncingUnifiedCatalog: false,
    unifiedCatalogSyncHostId: null,
    actionError: null,
  };

  private readonly getApi: () => LosslessDesktopApi | undefined;
  private readonly queueController: ConnectStoreDependencies['queueController'];
  private readonly playbackActions: ConnectStoreDependencies['playbackActions'];

  private readonly listeners = new Set<() => void>();
  private initialized = false;
  private cleanups: Array<() => void> = [];
  private remoteTrackCache = new Map<string, TrackRecord>();
  private remoteSourceRevisionMap = new Map<string, string | null>();
  private defaultLibraryCache: UnfilteredRemoteLibraryCache | null = null;
  private libraryRequestSeq = 0;
  private unifiedHostTracks = new Map<string, TrackRecord[]>();
  private excludedTrackIdSet = new Set<string>();
  private unifiedSyncedKeys = new Map<string, string>();
  private unifiedSyncSeq = 0;
  private unifiedSyncInFlightHostId: string | null = null;
  private unifiedSyncInFlightPromise: Promise<void> | null = null;
  private lastHandledHandoverSeq = 0;
  private outageAutoPausedTrackId: string | null = null;
  private activeHandoverTrackId: string | null = null;
  private handoverGraceUntilMs = 0;
  private hostLoadingCount = 0;
  private clientLoadingCount = 0;
  private hostSnapshotEpoch = 0;
  private clientSnapshotEpoch = 0;
  private remoteAccessAction: 'enabling' | 'disabling' | 'checking' | null = null;

  constructor(deps: ConnectStoreDependencies) {
    this.getApi =
      deps.getApi ?? (() => (typeof window !== 'undefined' ? window.losslessApi : undefined));
    this.queueController = deps.queueController;
    this.playbackActions = deps.playbackActions;
    this.playbackActions.setRemoteHandoverPendingPredicate?.((trackId) =>
      this.isHandoverPendingForTrack(trackId),
    );
  }

  getSnapshot = (): ConnectStoreState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(partial: Partial<ConnectStoreState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  private beginHostLoading(clearError = true): void {
    this.hostLoadingCount += 1;
    this.setState({
      isLoadingHost: true,
      ...(clearError ? { actionError: null } : {}),
    });
  }

  private endHostLoading(): void {
    this.hostLoadingCount = Math.max(0, this.hostLoadingCount - 1);
    if (this.hostLoadingCount === 0 && this.state.isLoadingHost) {
      this.setState({ isLoadingHost: false });
    }
  }

  private beginClientLoading(clearError = true): void {
    this.clientLoadingCount += 1;
    this.setState({
      isLoadingClient: true,
      ...(clearError ? { actionError: null } : {}),
    });
  }

  private endClientLoading(): void {
    this.clientLoadingCount = Math.max(0, this.clientLoadingCount - 1);
    if (this.clientLoadingCount === 0 && this.state.isLoadingClient) {
      this.setState({ isLoadingClient: false });
    }
  }

  setServerPageTab(tab: ServerPageTab): void {
    if (this.state.serverPageTab !== tab) {
      this.setState({ serverPageTab: tab });
    }
  }

  setRemoteViewTab(viewTab: RemoteLibraryViewTab): void {
    if (this.state.remoteViewTab !== viewTab) {
      this.setState({ remoteViewTab: viewTab });
    }
  }

  /**
   * Synchronizes the visible search input field in store state across page unmounts (e.g. Now Playing -> Back).
   * If user clears an active search input to empty string, immediately restores the unfiltered library.
   */
  setRemoteSearchInput(value: string): void {
    const hadActiveQuery = this.state.remoteSearchQuery.length > 0;
    this.setState({ remoteSearchInput: value });
    if (hadActiveQuery && value.trim() === '') {
      void this.loadRemoteLibrary({ query: '' });
    }
  }

  async searchRemoteLibrary(rawQuery: string): Promise<void> {
    const trimmed = rawQuery.trim();
    this.setState({ remoteSearchInput: rawQuery });
    await this.loadRemoteLibrary({ query: trimmed });
  }

  async clearRemoteSearch(): Promise<void> {
    this.setState({ remoteSearchInput: '' });
    await this.loadRemoteLibrary({ query: '' });
  }

  async clearRemoteFilters(): Promise<void> {
    this.setState({ remoteSearchInput: '' });
    await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null });
  }

  private resetRemoteLibraryState(clearHostCaches: boolean): void {
    this.libraryRequestSeq += 1;
    if (clearHostCaches) {
      this.defaultLibraryCache = null;
      this.remoteTrackCache.clear();
      this.remoteSourceRevisionMap.clear();
      this.unifiedHostTracks.clear();
      this.unifiedSyncedKeys.clear();
      this.unifiedSyncSeq += 1;
      this.unifiedSyncInFlightHostId = null;
    }
    this.setState({
      isLoadingRemoteLibrary: false,
      remoteViewTab: 'tracks',
      remoteTracks: [],
      remoteTracksTotal: 0,
      remoteTracksHasMore: false,
      remoteAlbums: [],
      remoteArtists: [],
      remoteSearchInput: '',
      remoteSearchQuery: '',
      selectedRemoteAlbumKey: null,
      selectedRemoteArtist: null,
      remoteLibraryError: null,
      remoteLibraryLoadedHostId: null,
      ...(clearHostCaches
        ? {
            unifiedRemoteTracks: [],
            isSyncingUnifiedCatalog: false,
            unifiedCatalogSyncHostId: null,
          }
        : {}),
    });
  }

  private rebuildUnifiedRemoteTracks(snapshot: ConnectClientSnapshot | null): void {
    const merged: TrackRecord[] = [];
    for (const [hostId, tracks] of this.unifiedHostTracks.entries()) {
      const ready = hostLibraryStatus(snapshot, hostId) === 'ready';
      for (const track of tracks) {
        if (this.excludedTrackIdSet.has(track.id)) {
          continue;
        }
        if (ready && track.status === 'available') {
          merged.push(track);
        } else if (!ready && track.status !== 'missing') {
          merged.push({
            ...track,
            status: 'missing',
            availability_state: 'missing',
          });
        } else if (ready && track.status === 'missing') {
          merged.push({
            ...track,
            status: 'available',
            availability_state: 'available',
          });
        } else {
          merged.push(track);
        }
      }
    }
    this.setState({ unifiedRemoteTracks: merged });
  }

  async syncUnifiedCatalog(hostId: string, options?: { force?: boolean }): Promise<void> {
    const api = this.getApi();
    const listRemoteTracks = api?.connectListRemoteTracks;
    const snap = this.state.clientSnapshot;
    if (!listRemoteTracks || !snap || snap.status !== 'connected' || snap.activeHost?.hostId !== hostId) {
      return;
    }
    const syncKey = `${hostId}::${snap.summary?.updatedAt ?? 'initial'}`;
    if (!options?.force && this.unifiedSyncedKeys.get(hostId) === syncKey && this.unifiedHostTracks.has(hostId)) {
      this.rebuildUnifiedRemoteTracks(snap);
      return;
    }
    if (!options?.force && this.unifiedSyncInFlightHostId === hostId && this.unifiedSyncInFlightPromise) {
      return this.unifiedSyncInFlightPromise;
    }

    const seq = ++this.unifiedSyncSeq;
    this.unifiedSyncInFlightHostId = hostId;
    this.setState({ isSyncingUnifiedCatalog: true, unifiedCatalogSyncHostId: hostId });

    const run = (async () => {
      try {
        const collected: TrackRecord[] = [];
        const collectedDtos: RemoteTrackDto[] = [];
        let offset = 0;
        const pageLimit = 200;
        const maxSafetyTracks = 50_000;

        while (offset < maxSafetyTracks) {
          const currentSnap = this.state.clientSnapshot;
          if (
            seq !== this.unifiedSyncSeq ||
            !currentSnap ||
            currentSnap.status !== 'connected' ||
            currentSnap.activeHost?.hostId !== hostId
          ) {
            return;
          }
          const page = await listRemoteTracks({
            offset,
            limit: pageLimit,
            expectedHostId: hostId,
          });
          if (
            seq !== this.unifiedSyncSeq ||
            this.state.clientSnapshot?.status !== 'connected' ||
            this.state.clientSnapshot?.activeHost?.hostId !== hostId
          ) {
            return;
          }
          this.cacheRemoteTrackDtos(hostId, page.items);
          for (const dto of page.items) {
            collectedDtos.push(dto);
            const rec = this.remoteTrackCache.get(`remote::${hostId}::${dto.trackId}`);
            if (rec) collected.push(rec);
          }
          if (!page.hasMore || page.items.length === 0) {
            break;
          }
          offset += page.items.length;
        }

        this.unifiedHostTracks.set(hostId, collected);
        this.unifiedSyncedKeys.set(hostId, syncKey);
        this.rebuildUnifiedRemoteTracks(this.state.clientSnapshot);
        void api.connectSaveCachedCatalog?.(
          hostId,
          snap.summary?.updatedAt ?? null,
          collectedDtos,
        ).catch(() => {});
      } catch {
        // Non-fatal: keep previously synced catalog tracks if Host went offline mid-sync
        this.rebuildUnifiedRemoteTracks(this.state.clientSnapshot);
      } finally {
        if (this.unifiedSyncInFlightHostId === hostId) {
          this.unifiedSyncInFlightHostId = null;
          this.unifiedSyncInFlightPromise = null;
        }
        if (seq === this.unifiedSyncSeq) {
          this.setState({ isSyncingUnifiedCatalog: false, unifiedCatalogSyncHostId: null });
        }
      }
    })();

    this.unifiedSyncInFlightPromise = run;
    return run;
  }

  private getLogicalHostId(snap: ConnectClientSnapshot | null | undefined): string | null {
    if (!snap) return null;
    return snap.activeHost?.hostId ?? snap.intendedHostId ?? null;
  }

  isExecutingPlaybackHandover(): boolean {
    return this.activeHandoverTrackId !== null;
  }

  isHandoverPendingForTrack(compositeId: string): boolean {
    const parsed = parseRemoteTrackId(compositeId);
    if (!parsed) return false;
    const snap = this.state.clientSnapshot;
    const logicalHostId = this.getLogicalHostId(snap);
    if (!snap || !logicalHostId || logicalHostId.toLowerCase() !== parsed.hostId.toLowerCase()) {
      return false;
    }
    if (
      this.activeHandoverTrackId === compositeId ||
      Date.now() < this.handoverGraceUntilMs
    ) {
      return true;
    }
    if (snap.status === 'reconnecting') {
      return true;
    }
    if (snap.smartState && TRANSIENT_RECOVERY_SMART_STATES.has(snap.smartState)) {
      return true;
    }
    return false;
  }

  private async executePlaybackHandover(handover: HandoverEventSummary): Promise<void> {
    if (!this.playbackActions.recoverCurrentTrackTransport) {
      return;
    }
    const initialPb = this.playbackActions.getPlaybackState?.();
    if (!initialPb?.currentTrackId || initialPb.status === 'idle' || initialPb.status === 'ended') {
      this.outageAutoPausedTrackId = null;
      this.activeHandoverTrackId = null;
      return;
    }
    const parsed = parseRemoteTrackId(initialPb.currentTrackId);
    if (!parsed || parsed.hostId.toLowerCase() !== handover.hostId.toLowerCase()) {
      this.activeHandoverTrackId = null;
      return;
    }

    const expectedCompositeId = initialPb.currentTrackId;
    this.activeHandoverTrackId = expectedCompositeId;
    this.handoverGraceUntilMs = Date.now() + 2_000;

    try {
      const initialShouldPlay =
        initialPb.status === 'playing' ||
        initialPb.status === 'loading' ||
        initialPb.status === 'error' ||
        this.outageAutoPausedTrackId === expectedCompositeId;
      const initialPositionSec = initialPb.currentTimeSeconds;

      const cachedTrack = this.remoteTrackCache.get(expectedCompositeId) ?? null;
      const expectedSourceRevision = this.remoteSourceRevisionMap.get(expectedCompositeId) ?? null;

      let sourceConsistent = true;
      const api = this.getApi();
      if (api?.connectVerifyTrackSource) {
        try {
          const verified = await api.connectVerifyTrackSource({
            hostId: parsed.hostId,
            trackId: parsed.trackId,
            expectedFileSize: cachedTrack?.file_size_bytes ?? null,
            expectedSourceRevision,
          });
          if (verified.missingOrUnshared) {
            this.outageAutoPausedTrackId = null;
            const curPb = this.playbackActions.getPlaybackState?.();
            if (curPb?.currentTrackId === expectedCompositeId) {
              this.playbackActions.pauseSilently();
            }
            this.setState({
              actionError: 'Bài hát hiện tại đã bị gỡ hoặc ngừng chia sẻ trên máy Host.',
            });
            return;
          }
          if (verified.updatedTrack) {
            this.cacheRemoteTrackDtos(parsed.hostId, [verified.updatedTrack]);
          }
          if (verified.ok && !verified.sourceConsistent) {
            sourceConsistent = false;
          }
        } catch {
          // Proceed with transport reload if lightweight metadata check fails transiently
        }
      }

      const latestPb = this.playbackActions.getPlaybackState?.();
      if (
        !latestPb ||
        latestPb.currentTrackId !== expectedCompositeId ||
        latestPb.status === 'idle' ||
        latestPb.status === 'ended'
      ) {
        this.outageAutoPausedTrackId = null;
        return;
      }

      const userPausedManually =
        latestPb.status === 'paused' && this.outageAutoPausedTrackId !== expectedCompositeId;
      const finalShouldPlay = userPausedManually ? false : initialShouldPlay;
      const targetTimeSeconds = sourceConsistent
        ? latestPb.status === 'playing'
          ? latestPb.currentTimeSeconds
          : initialPositionSec
        : 0;

      this.outageAutoPausedTrackId = null;

      const outcome = await this.playbackActions.recoverCurrentTrackTransport({
        expectedTrackId: expectedCompositeId,
        targetTimeSeconds,
        shouldPlay: finalShouldPlay,
        handoverSeq: handover.handoverSeq,
      });

      if (api?.connectRecordHandoverOutcome) {
        void api
          .connectRecordHandoverOutcome({
            handoverSeq: handover.handoverSeq,
            positionBeforeSec: targetTimeSeconds,
            positionAfterSec: outcome.recovered ? outcome.positionAfterSec : null,
          })
          .catch(() => {});
      }
      void this.refreshClientDiagnostics();
    } finally {
      this.activeHandoverTrackId = null;
      this.handoverGraceUntilMs = 0;
    }
  }

  private applyClientSnapshot(nextSnap: ConnectClientSnapshot): void {
    const prevSnap = this.state.clientSnapshot;
    const prevLogicalHostId =
      this.getLogicalHostId(prevSnap) ?? this.state.remoteLibraryLoadedHostId;
    const nextLogicalHostId = this.getLogicalHostId(nextSnap);

    this.setState({ clientSnapshot: nextSnap });
    if (prevSnap?.status !== nextSnap.status ||
        prevSnap?.connectionGeneration !== nextSnap.connectionGeneration ||
        prevSnap?.activeTransport !== nextSnap.activeTransport) {
      playbackTrace.add('connect-client-state', {
        status: nextSnap.status,
        transport: nextSnap.activeTransport ?? null,
        connectionGeneration: nextSnap.connectionGeneration ?? null,
      }, 'network');
    }

    // 1. Switched to a different Host -> clear previous Host's remote playback & library cache
    if (prevLogicalHostId && nextLogicalHostId && prevLogicalHostId !== nextLogicalHostId) {
      this.outageAutoPausedTrackId = null;
      this.clearRemotePlaybackState();
      this.resetRemoteLibraryState(true);
      return;
    }

    // 2. Explicit user disconnect (no intended Host)
    if (nextSnap.status === 'disconnected' && !nextLogicalHostId) {
      if (prevLogicalHostId || this.state.remoteTracks.length > 0 || this.remoteTrackCache.size > 0) {
        this.outageAutoPausedTrackId = null;
        this.clearRemotePlaybackState();
        this.resetRemoteLibraryState(true);
      }
      return;
    }

    // 3. Terminal security or full revocation failure -> wipe playback & library cache immediately
    if (
      nextSnap.smartState === 'ACCESS_REVOKED' ||
      nextSnap.smartState === 'SECURITY_BLOCKED' ||
      nextSnap.lastErrorCode === 'ACCESS_REVOKED' ||
      nextSnap.lastErrorCode === 'HOST_IDENTITY_MISMATCH' ||
      (nextSnap.status === 'error' &&
        nextSnap.activeHost === null &&
        nextSnap.lastErrorCode === 'AUTH_FAILED')
    ) {
      this.outageAutoPausedTrackId = null;
      this.clearRemotePlaybackState();
      this.resetRemoteLibraryState(true);
      return;
    }

    // 4. Mode-specific authorization block (e.g. Remote Only without Remote permission/descriptor)
    if (nextSnap.smartState === 'AUTHORIZATION_REQUIRED' && nextSnap.activeHost === null) {
      this.outageAutoPausedTrackId = null;
      const pb = this.playbackActions.getPlaybackState?.();
      if (pb?.currentTrackId && isRemoteTrackId(pb.currentTrackId)) {
        this.playbackActions.pauseSilently();
      }
      return;
    }

    // 5. Bounded retry exhaustion (HOST_UNAVAILABLE / NETWORK_UNAVAILABLE):
    //    Keep library, search/filters, and Queue intact, and transition stuck 'loading' cleanly to 'paused'
    if (
      nextSnap.smartState === 'HOST_UNAVAILABLE' ||
      nextSnap.smartState === 'NETWORK_UNAVAILABLE'
    ) {
      const pb = this.playbackActions.getPlaybackState?.();
      if (pb?.currentTrackId && pb.status === 'loading') {
        const parsed = parseRemoteTrackId(pb.currentTrackId);
        if (
          parsed &&
          nextLogicalHostId &&
          parsed.hostId.toLowerCase() === nextLogicalHostId.toLowerCase()
        ) {
          this.outageAutoPausedTrackId = pb.currentTrackId;
          this.playbackActions.pauseSilently(true);
        }
      }
      if (this.unifiedHostTracks.size > 0) {
        this.rebuildUnifiedRemoteTracks(nextSnap);
      }
      return;
    }

    // 6. Connected state: invalidate unfiltered cache if Host library summary updatedAt changed
    const nextActiveHostId = nextSnap.activeHost?.hostId ?? null;
    if (
      this.defaultLibraryCache &&
      nextActiveHostId === this.defaultLibraryCache.hostId &&
      nextSnap.summary?.updatedAt &&
      this.defaultLibraryCache.summaryUpdatedAt &&
      nextSnap.summary.updatedAt !== this.defaultLibraryCache.summaryUpdatedAt
    ) {
      this.defaultLibraryCache = null;
    }

    if (
      nextSnap.smartState === 'HANDOVER_PENDING' ||
      nextSnap.smartState === 'HANDOVER_IN_PROGRESS' ||
      nextSnap.smartState === 'RECONNECTING'
    ) {
      this.handoverGraceUntilMs = Date.now() + 1_000;
    }

    // 7. Execute playback-aware handover recovery if SmartConnectionManager completed a handover
    if (
      nextSnap.status === 'connected' &&
      nextSnap.handoverSignal &&
      nextSnap.handoverSignal.handoverSeq > this.lastHandledHandoverSeq
    ) {
      this.lastHandledHandoverSeq = nextSnap.handoverSignal.handoverSeq;
      const curTrackId = this.playbackActions.getPlaybackState?.()?.currentTrackId ?? null;
      if (curTrackId && isRemoteTrackId(curTrackId)) {
        this.activeHandoverTrackId = curTrackId;
        this.handoverGraceUntilMs = Date.now() + 2_000;
      }
      void this.executePlaybackHandover(nextSnap.handoverSignal);
    }

    // 8. Refresh availability of any already-synced unified catalog tracks
    if (this.unifiedHostTracks.size > 0) {
      this.rebuildUnifiedRemoteTracks(nextSnap);
    }
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;
    const api = this.getApi();
    if (!api?.connectGetHostSnapshot || !api?.connectGetClientSnapshot) {
      return;
    }

    if (api.onConnectHostStateChanged) {
      this.cleanups.push(
        api.onConnectHostStateChanged((hostSnapshot) => {
          this.hostSnapshotEpoch += 1;
          this.setState({
            hostSnapshot,
            lastInvitation: hostSnapshot.activeInvitation ?? this.state.lastInvitation,
          });
        }),
      );
    }

    if (api.onConnectClientStateChanged) {
      this.cleanups.push(
        api.onConnectClientStateChanged((clientSnapshot) => {
          this.clientSnapshotEpoch += 1;
          this.applyClientSnapshot(clientSnapshot);
        }),
      );
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onOnline = (): void => {
        if (this.getLogicalHostId(this.state.clientSnapshot)) {
          void this.getApi()?.connectNotifyNetworkHint?.('online').catch(() => {});
        }
      };
      const onOffline = (): void => {
        if (this.getLogicalHostId(this.state.clientSnapshot)) {
          void this.getApi()?.connectNotifyNetworkHint?.('offline').catch(() => {});
        }
      };
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      this.cleanups.push(() => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      });
    }

    await this.loadClientExclusions();
    await this.refreshSnapshots();
  }

  isTrackExcluded(trackId: string): boolean {
    return this.excludedTrackIdSet.has(trackId);
  }

  applyClientExclusions(records: readonly ClientRemoteExclusionRecord[]): void {
    const clean = records.filter((r) => Boolean(r && isRemoteTrackId(r.trackId)));
    this.excludedTrackIdSet = new Set(clean.map((r) => r.trackId));
    this.setState({ excludedRemoteTracks: [...clean] });
    this.rebuildUnifiedRemoteTracks(this.state.clientSnapshot);
  }

  async loadClientExclusions(): Promise<void> {
    const api = this.getApi();
    if (!api?.clientExclusionsList) return;
    try {
      const list = await api.clientExclusionsList();
      this.applyClientExclusions(list);
    } catch {
      // keep existing exclusions
    }
  }

  async excludeRemoteTrack(record: ClientRemoteExclusionRecord): Promise<void> {
    if (!isRemoteTrackId(record.trackId)) return;
    const optimistic = [
      record,
      ...this.state.excludedRemoteTracks.filter((r) => r.trackId !== record.trackId),
    ];
    this.applyClientExclusions(optimistic);
    const api = this.getApi();
    if (api?.clientExclusionsAdd) {
      try {
        const persisted = await api.clientExclusionsAdd(record);
        this.applyClientExclusions(persisted);
      } catch {
        // retain optimistic state
      }
    }
  }

  async restoreRemoteTrack(trackId: string): Promise<void> {
    const optimistic = this.state.excludedRemoteTracks.filter((r) => r.trackId !== trackId);
    this.applyClientExclusions(optimistic);
    const api = this.getApi();
    if (api?.clientExclusionsRemove) {
      try {
        const persisted = await api.clientExclusionsRemove(trackId);
        this.applyClientExclusions(persisted);
      } catch {
        // retain optimistic state
      }
    }
  }

  async clearClientExclusions(): Promise<void> {
    this.applyClientExclusions([]);
    const api = this.getApi();
    if (api?.clientExclusionsClear) {
      try {
        const persisted = await api.clientExclusionsClear();
        this.applyClientExclusions(persisted);
      } catch {
        // retain optimistic state
      }
    }
  }

  async loadCachedCatalogForHost(hostId: string): Promise<boolean> {
    const api = this.getApi();
    if (!api?.connectGetCachedCatalog) return false;
    try {
      const cached = await api.connectGetCachedCatalog(hostId);
      if (!cached || cached.tracks.length === 0 || this.unifiedHostTracks.has(hostId)) {
        return false;
      }
      this.cacheRemoteTrackDtos(hostId, cached.tracks);
      const collected: TrackRecord[] = [];
      for (const dto of cached.tracks) {
        const rec = this.remoteTrackCache.get(`remote::${hostId}::${dto.trackId}`);
        if (rec) collected.push(rec);
      }
      this.unifiedHostTracks.set(hostId, collected);
      if (cached.summaryUpdatedAt) {
        this.unifiedSyncedKeys.set(hostId, `${hostId}::${cached.summaryUpdatedAt}`);
      }
      this.rebuildUnifiedRemoteTracks(this.state.clientSnapshot);
      playbackTrace.add('connect-cached-catalog-loaded', {
        hostId,
        trackCount: collected.length,
        hasSummaryRevision: Boolean(cached.summaryUpdatedAt),
      }, 'network');
      return true;
    } catch {
      return false;
    }
  }

  async ensureHostReadyForPlayback(hostId: string): Promise<void> {
    const snap = this.state.clientSnapshot;
    if (!snap) return;
    if (snap.status === 'connected' && snap.activeHost?.hostId === hostId) {
      return;
    }
    if (snap.status === 'connecting' || snap.status === 'reconnecting') {
      return;
    }
    const api = this.getApi();
    if (api?.connectManualReconnect) {
      await api.connectManualReconnect().catch(() => {});
    }
  }

  async refreshSnapshots(options?: { silent?: boolean }): Promise<void> {
    const api = this.getApi();
    if (!api?.connectGetHostSnapshot || !api?.connectGetClientSnapshot) {
      return;
    }
    const silent = options?.silent === true;
    const hostEpochAtStart = this.hostSnapshotEpoch;
    const clientEpochAtStart = this.clientSnapshotEpoch;
    if (!silent) {
      this.beginHostLoading(true);
      this.beginClientLoading(true);
    }
    try {
      const [hostSnapshot, clientSnapshot, clientDiagnostics] = await Promise.all([
        api.connectGetHostSnapshot(),
        api.connectGetClientSnapshot(),
        api.connectGetClientDiagnostics ? api.connectGetClientDiagnostics() : Promise.resolve(null),
      ]);
      const canApplyHost =
        this.hostSnapshotEpoch === hostEpochAtStart &&
        this.remoteAccessAction === null &&
        (!silent || this.hostLoadingCount === 0);
      const canApplyClient =
        this.clientSnapshotEpoch === clientEpochAtStart &&
        (!silent || this.clientLoadingCount === 0);

      if (canApplyHost) {
        this.setState({
          hostSnapshot,
          clientDiagnostics,
          lastInvitation: hostSnapshot.activeInvitation ?? this.state.lastInvitation,
        });
      } else if (clientDiagnostics !== null) {
        this.setState({ clientDiagnostics });
      }
      if (canApplyClient) {
        this.applyClientSnapshot(clientSnapshot);
        const logicalHostId = this.getLogicalHostId(clientSnapshot);
        if (logicalHostId && !this.unifiedHostTracks.has(logicalHostId)) {
          void this.loadCachedCatalogForHost(logicalHostId);
        }
      }
    } catch (err) {
      if (!silent) {
        this.setState({
          actionError: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      if (!silent) {
        this.endHostLoading();
        this.endClientLoading();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Host Actions
  // ---------------------------------------------------------------------------

  async startHost(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectStartHost) return;
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectStartHost();
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endHostLoading();
    }
  }

  async stopHost(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectStopHost) return;
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectStopHost();
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
      playbackTrace.add('connect-host-stop', { status: hostSnapshot.state }, 'network');
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endHostLoading();
    }
  }

  async updateHostConfig(patch: {
    autoStart?: boolean;
    displayName?: string;
    port?: number;
    maxActiveClients?: number;
    powerPolicy?: HostPowerPolicy;
  }): Promise<void> {
    const api = this.getApi();
    if (!api?.connectUpdateHostConfig) return;
    try {
      const hostSnapshot = await api.connectUpdateHostConfig(patch);
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot, actionError: null });
    } catch (err) {
      this.setState({ actionError: err instanceof Error ? err.message : String(err) });
    }
  }

  async setHostPowerPolicy(policy: HostPowerPolicy): Promise<void> {
    const api = this.getApi();
    try {
      if (api?.connectSetHostPowerPolicy) {
        const hostSnapshot = await api.connectSetHostPowerPolicy(policy);
        this.hostSnapshotEpoch += 1;
        this.setState({ hostSnapshot, actionError: null });
        return;
      }
      await this.updateHostConfig({ powerPolicy: policy });
    } catch (err) {
      this.setState({ actionError: err instanceof Error ? err.message : String(err) });
    }
  }

  async getHostResourceBreakdown(options?: {
    includeTailscaleProcesses?: boolean;
  }): Promise<ScopedHostResourceBreakdown | null> {
    const api = this.getApi();
    if (!api?.connectGetHostResourceBreakdown) {
      return null;
    }
    return api.connectGetHostResourceBreakdown(options);
  }

  async addSharedSource(rootId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectAddSharedSource) return;
    const hostSnapshot = await api.connectAddSharedSource(rootId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async removeSharedSource(rootId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRemoveSharedSource) return;
    const hostSnapshot = await api.connectRemoveSharedSource(rootId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async createInvitation(autoApproveSingleUse = false): Promise<EnrollmentInvitationSummary | null> {
    const api = this.getApi();
    if (!api?.connectCreateInvitation) return null;
    try {
      const inv = await api.connectCreateInvitation({ autoApproveSingleUse });
      await this.refreshSnapshots({ silent: true });
      this.setState({ lastInvitation: inv, actionError: null });
      return inv;
    } catch (err) {
      this.setState({ actionError: err instanceof Error ? err.message : String(err) });
      return null;
    }
  }

  async revokeInvitation(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRevokeInvitation) return;
    const hostSnapshot = await api.connectRevokeInvitation();
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot, lastInvitation: null });
  }

  async approveEnrollment(requestId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectApproveEnrollment) return;
    const hostSnapshot = await api.connectApproveEnrollment(requestId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async rejectEnrollment(requestId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRejectEnrollment) return;
    const hostSnapshot = await api.connectRejectEnrollment(requestId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async renameDevice(deviceId: string, displayName: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRenameDevice) return;
    const hostSnapshot = await api.connectRenameDevice(deviceId, displayName);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async disconnectDevice(deviceId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectDisconnectDevice) return;
    const hostSnapshot = await api.connectDisconnectDevice(deviceId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async revokeDevice(deviceId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRevokeDevice) return;
    const hostSnapshot = await api.connectRevokeDevice(deviceId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async removeDevice(deviceId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRemoveDevice) return;
    const hostSnapshot = await api.connectRemoveDevice(deviceId);
    this.hostSnapshotEpoch += 1;
    this.setState({ hostSnapshot });
  }

  async setDeviceRemoteAccess(deviceId: string, enabled: boolean): Promise<void> {
    const api = this.getApi();
    if (!api?.connectSetDeviceRemoteAccess) return;
    try {
      const hostSnapshot = await api.connectSetDeviceRemoteAccess(deviceId, enabled);
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot, actionError: null });
    } catch (err) {
      this.setState({ actionError: err instanceof Error ? err.message : String(err) });
    }
  }

  async checkRemoteProvider(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectCheckRemoteProvider) return;
    if (this.remoteAccessAction !== null) return;
    this.remoteAccessAction = 'checking';
    this.setState({ isMutatingRemoteAccess: true, remoteAccessPendingAction: 'checking' });
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectCheckRemoteProvider();
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.remoteAccessAction = null;
      this.setState({ isMutatingRemoteAccess: false, remoteAccessPendingAction: null });
      this.endHostLoading();
    }
  }

  async enableRemoteAccess(options?: {
    confirmPublicExposure?: boolean;
    preferredPublicPort?: 443 | 8443 | 10000;
  }): Promise<void> {
    const api = this.getApi();
    if (!api?.connectEnableRemoteAccess) return;
    if (this.remoteAccessAction !== null) return;
    const currentRemote = this.state.hostSnapshot?.remoteAccess;
    const requestedPort = options?.preferredPublicPort ?? currentRemote?.preferredPublicPort ?? 443;
    if (
      currentRemote?.state === 'READY' &&
      currentRemote.preferredPublicPort === requestedPort &&
      currentRemote.gatewayListeningPort !== null
    ) {
      return;
    }
    this.remoteAccessAction = 'enabling';
    this.setState({ isMutatingRemoteAccess: true, remoteAccessPendingAction: 'enabling' });
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectEnableRemoteAccess(options);
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.remoteAccessAction = null;
      this.setState({ isMutatingRemoteAccess: false, remoteAccessPendingAction: null });
      this.endHostLoading();
    }
  }

  async disableRemoteAccess(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectDisableRemoteAccess) return;
    if (this.remoteAccessAction !== null) return;
    this.remoteAccessAction = 'disabling';
    this.setState({ isMutatingRemoteAccess: true, remoteAccessPendingAction: 'disabling' });
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectDisableRemoteAccess();
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.remoteAccessAction = null;
      this.setState({ isMutatingRemoteAccess: false, remoteAccessPendingAction: null });
      this.endHostLoading();
    }
  }

  async rotateHostIdentity(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRotateHostIdentity) return;
    if (this.remoteAccessAction !== null) return;
    this.beginHostLoading(true);
    try {
      const hostSnapshot = await api.connectRotateHostIdentity();
      this.hostSnapshotEpoch += 1;
      this.setState({ hostSnapshot });
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endHostLoading();
    }
  }

  // ---------------------------------------------------------------------------
  // Client Actions & Remote Library Browsing
  // ---------------------------------------------------------------------------

  async discoverHosts(): Promise<DiscoveredHostRecord[]> {
    const api = this.getApi();
    if (!api?.connectDiscoverHosts) return [];
    const found = await api.connectDiscoverHosts(1500);
    if (api.connectGetClientSnapshot) {
      const clientSnapshot = await api.connectGetClientSnapshot();
      this.applyClientSnapshot(clientSnapshot);
    }
    return found;
  }

  async probeHost(address: string, port: number): Promise<HostProbeResult | null> {
    const api = this.getApi();
    if (!api?.connectProbeHost) return null;
    this.setState({ isProbing: true, probeResult: null, actionError: null });
    try {
      const probeResult = await api.connectProbeHost(address, port);
      this.setState({ isProbing: false, probeResult });
      return probeResult;
    } catch (err) {
      this.setState({
        isProbing: false,
        actionError: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }

  clearProbeResult(): void {
    this.setState({ probeResult: null });
  }

  async enrollWithHost(input: {
    address: string;
    port: number;
    expectedFingerprintSha256: string;
    inviteCode: string;
    deviceName: string;
  }): Promise<ConnectClientSnapshot | null> {
    const api = this.getApi();
    if (!api?.connectEnrollWithHost) return null;
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectEnrollWithHost(input);
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
      if (clientSnapshot.status === 'connected') {
        await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null, forceRefresh: true });
      }
      return clientSnapshot;
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      this.endClientLoading();
    }
  }

  async enrollFromPairingPayload(input: {
    rawPayload: string;
    deviceName: string;
  }): Promise<ConnectClientSnapshot | null> {
    const api = this.getApi();
    if (!api?.connectEnrollFromPairingPayload) return null;
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectEnrollFromPairingPayload(input);
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
      if (clientSnapshot.status === 'connected') {
        await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null, forceRefresh: true });
      }
      return clientSnapshot;
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      this.endClientLoading();
    }
  }

  async rotateActiveHostToken(): Promise<ConnectClientSnapshot | null> {
    const api = this.getApi();
    if (!api?.connectRotateHostToken) return null;
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectRotateHostToken();
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
      await this.refreshClientDiagnostics();
      return clientSnapshot;
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      this.endClientLoading();
    }
  }

  async connectToRememberedHost(
    hostId: string,
    overrideAddress?: string,
    overridePort?: number,
    explicitMode?: 'lan-direct' | 'remote-https',
  ): Promise<void> {
    const api = this.getApi();
    if (!api?.connectToRememberedHost) return;
    if (this.state.clientSnapshot?.activeHost?.hostId !== hostId) {
      this.resetRemoteLibraryState(true);
    }
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectToRememberedHost(
        hostId,
        overrideAddress,
        overridePort,
        explicitMode,
      );
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
      if (clientSnapshot.status === 'connected') {
        await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null, forceRefresh: true });
      }
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endClientLoading();
    }
  }

  async syncRemoteAccessOverLan(hostId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectSyncRemoteAccess) return;
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectSyncRemoteAccess(hostId);
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endClientLoading();
    }
  }

  async setConnectionMode(hostId: string, mode: ConnectionSelectionMode): Promise<void> {
    const api = this.getApi();
    if (api?.connectSetConnectionMode) {
      this.beginClientLoading(true);
      try {
        const clientSnapshot = await api.connectSetConnectionMode(hostId, mode);
        this.clientSnapshotEpoch += 1;
        this.applyClientSnapshot(clientSnapshot);
        if (
          clientSnapshot.status === 'connected' &&
          clientSnapshot.activeHost?.hostId === hostId &&
          this.state.remoteLibraryLoadedHostId !== hostId
        ) {
          await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null });
        }
      } catch (err) {
        this.setState({
          actionError: err instanceof Error ? err.message : String(err),
        });
      } finally {
        this.endClientLoading();
      }
      return;
    }
    if (mode !== 'automatic') {
      await this.setPreferredTransport(
        hostId,
        mode === 'remote-only' ? 'remote-https' : 'lan-direct',
      );
    }
  }

  async manualReconnect(): Promise<void> {
    const api = this.getApi();
    if (!api?.connectManualReconnect) {
      const fallbackHostId = this.getLogicalHostId(this.state.clientSnapshot);
      if (fallbackHostId) {
        await this.connectToRememberedHost(fallbackHostId);
      }
      return;
    }
    this.beginClientLoading(true);
    try {
      const clientSnapshot = await api.connectManualReconnect();
      this.clientSnapshotEpoch += 1;
      this.applyClientSnapshot(clientSnapshot);
      if (
        clientSnapshot.status === 'connected' &&
        clientSnapshot.activeHost &&
        this.state.remoteLibraryLoadedHostId !== clientSnapshot.activeHost.hostId
      ) {
        await this.loadRemoteLibrary({ query: '', albumKey: null, artist: null });
      }
    } catch (err) {
      this.setState({
        actionError: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.endClientLoading();
    }
  }

  async setPreferredTransport(
    hostId: string,
    mode: 'lan-direct' | 'remote-https',
  ): Promise<void> {
    const api = this.getApi();
    if (!api?.connectSetPreferredTransport) return;
    const clientSnapshot = await api.connectSetPreferredTransport(hostId, mode);
    this.applyClientSnapshot(clientSnapshot);
  }

  async disconnectClient(): Promise<void> {
    const api = this.getApi();
    this.outageAutoPausedTrackId = null;
    this.clearRemotePlaybackState();
    this.resetRemoteLibraryState(true);
    if (!api?.connectDisconnectClient) return;
    const clientSnapshot = await api.connectDisconnectClient();
    this.applyClientSnapshot(clientSnapshot);
    playbackTrace.add('connect-client-disconnect', { status: clientSnapshot.status }, 'network');
  }

  async removeRememberedHost(hostId: string): Promise<void> {
    const api = this.getApi();
    if (!api?.connectRemoveRememberedHost) return;
    const wasActive = this.getLogicalHostId(this.state.clientSnapshot) === hostId;
    if (wasActive) {
      this.outageAutoPausedTrackId = null;
      this.clearRemotePlaybackState();
      this.resetRemoteLibraryState(true);
    }
    const clientSnapshot = await api.connectRemoveRememberedHost(hostId);
    this.applyClientSnapshot(clientSnapshot);
  }

  private cacheRemoteTrackDtos(hostId: string, items: readonly RemoteTrackDto[]): void {
    for (const dto of items) {
      const fullUrl = dto.hasArtwork
        ? buildRemoteArtworkMediaUrl(hostId, dto.trackId, 'full', dto.artworkHash)
        : null;
      const thumbUrl = dto.hasArtwork
        ? buildRemoteArtworkMediaUrl(hostId, dto.trackId, 'thumb', dto.artworkHash)
        : null;
      const record = mapRemoteTrackDtoToTrackRecord(hostId, dto, {
        fullUrl,
        thumbUrl,
      });
      this.remoteTrackCache.set(record.id, record);
      this.remoteSourceRevisionMap.set(record.id, dto.sourceRevision ?? null);
    }
  }

  async loadRemoteLibrary(options?: {
    query?: string;
    albumKey?: string | null;
    artist?: string | null;
    append?: boolean;
    forceRefresh?: boolean;
  }): Promise<void> {
    const api = this.getApi();
    const activeHost = this.state.clientSnapshot?.activeHost;
    if (
      !api?.connectListRemoteTracks ||
      !api?.connectListRemoteAlbums ||
      !api?.connectListRemoteArtists ||
      !activeHost
    ) {
      return;
    }

    const query =
      options?.query !== undefined ? options.query.trim() : this.state.remoteSearchQuery;
    const albumKey =
      options?.albumKey !== undefined ? options.albumKey : this.state.selectedRemoteAlbumKey;
    const artist =
      options?.artist !== undefined ? options.artist : this.state.selectedRemoteArtist;

    const filterChanged =
      query !== this.state.remoteSearchQuery ||
      albumKey !== this.state.selectedRemoteAlbumKey ||
      artist !== this.state.selectedRemoteArtist ||
      this.state.remoteLibraryLoadedHostId !== activeHost.hostId;

    // Pagination ALWAYS resets when query/filter/Host changes
    const shouldAppend = Boolean(options?.append) && !filterChanged;
    const offset = shouldAppend ? this.state.remoteTracks.length : 0;
    const isUnfiltered = query === '' && !albumKey && !artist;

    // Fast path: restore cached unfiltered baseline for this Host with ZERO extra network requests
    if (
      isUnfiltered &&
      !shouldAppend &&
      !options?.forceRefresh &&
      this.defaultLibraryCache &&
      this.defaultLibraryCache.hostId === activeHost.hostId
    ) {
      this.libraryRequestSeq += 1;
      this.cacheRemoteTrackDtos(activeHost.hostId, this.defaultLibraryCache.tracks);
      this.setState({
        isLoadingRemoteLibrary: false,
        remoteLibraryError: null,
        actionError: null,
        remoteSearchInput: '',
        remoteSearchQuery: '',
        selectedRemoteAlbumKey: null,
        selectedRemoteArtist: null,
        remoteTracks: this.defaultLibraryCache.tracks,
        remoteTracksTotal: this.defaultLibraryCache.total,
        remoteTracksHasMore: this.defaultLibraryCache.hasMore,
        remoteAlbums: this.defaultLibraryCache.albums,
        remoteArtists: this.defaultLibraryCache.artists,
        remoteLibraryLoadedHostId: activeHost.hostId,
      });
      return;
    }

    const requestSeq = ++this.libraryRequestSeq;
    const requestHostId = activeHost.hostId;
    const shouldFetchCollections =
      !shouldAppend &&
      (query !== this.state.remoteSearchQuery ||
        options?.forceRefresh === true ||
        this.state.remoteLibraryLoadedHostId !== requestHostId ||
        (this.state.remoteAlbums.length === 0 && this.state.remoteArtists.length === 0));

    this.setState({
      isLoadingRemoteLibrary: true,
      remoteSearchInput: query,
      remoteSearchQuery: query,
      selectedRemoteAlbumKey: albumKey,
      selectedRemoteArtist: artist,
      remoteLibraryError: null,
      actionError: null,
      ...(!shouldAppend ? { remoteTracksHasMore: false } : {}),
    });

    try {
      const [tracksPage, albumsPage, artistsPage] = await Promise.all([
        api.connectListRemoteTracks({
          offset,
          limit: 100,
          query: query || undefined,
          albumKey: albumKey || undefined,
          artist: artist || undefined,
        }),
        shouldFetchCollections
          ? api.connectListRemoteAlbums({ offset: 0, limit: 100, query: query || undefined })
          : Promise.resolve(null),
        shouldFetchCollections
          ? api.connectListRemoteArtists({ offset: 0, limit: 100, query: query || undefined })
          : Promise.resolve(null),
      ]);

      // Guard against out-of-order responses or Host switch/disconnect while awaiting
      if (
        requestSeq !== this.libraryRequestSeq ||
        this.state.clientSnapshot?.activeHost?.hostId !== requestHostId
      ) {
        return;
      }

      const nextTracks = shouldAppend
        ? [...this.state.remoteTracks, ...tracksPage.items]
        : tracksPage.items;

      this.cacheRemoteTrackDtos(requestHostId, tracksPage.items);

      const nextAlbums = albumsPage ? albumsPage.items : this.state.remoteAlbums;
      const nextArtists = artistsPage ? artistsPage.items : this.state.remoteArtists;

      if (isUnfiltered && !shouldAppend) {
        this.defaultLibraryCache = {
          hostId: requestHostId,
          summaryUpdatedAt: this.state.clientSnapshot?.summary?.updatedAt ?? null,
          tracks: nextTracks,
          total: tracksPage.total,
          hasMore: tracksPage.hasMore,
          albums: nextAlbums,
          artists: nextArtists,
        };
      } else if (isUnfiltered && shouldAppend && this.defaultLibraryCache?.hostId === requestHostId) {
        this.defaultLibraryCache = {
          ...this.defaultLibraryCache,
          tracks: nextTracks,
          total: tracksPage.total,
          hasMore: tracksPage.hasMore,
        };
      }

      this.setState({
        isLoadingRemoteLibrary: false,
        remoteLibraryError: null,
        remoteLibraryLoadedHostId: requestHostId,
        remoteTracks: nextTracks,
        remoteTracksTotal: tracksPage.total,
        remoteTracksHasMore: tracksPage.hasMore,
        ...(albumsPage ? { remoteAlbums: albumsPage.items } : {}),
        ...(artistsPage ? { remoteArtists: artistsPage.items } : {}),
      });
    } catch (err) {
      if (
        requestSeq !== this.libraryRequestSeq ||
        this.state.clientSnapshot?.activeHost?.hostId !== requestHostId
      ) {
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      this.setState({
        isLoadingRemoteLibrary: false,
        remoteLibraryError: message,
        actionError: message,
      });
    }
  }

  async browseLibraryPage(
    hostId: string,
    view: RemoteLibraryViewTab,
    options: RemoteBrowseTrackOptions,
  ): Promise<RemoteLibraryPage<RemoteTrackDto | RemoteAlbumDto | RemoteArtistDto>> {
    const api = this.getApi();
    const snapshot = this.state.clientSnapshot;
    const fetchPage = view === 'tracks' ? api?.connectListRemoteTracks
      : view === 'albums' ? api?.connectListRemoteAlbums : api?.connectListRemoteArtists;
    if (!fetchPage || hostLibraryStatus(snapshot, hostId) !== 'ready') throw new Error('Source unavailable');
    const page = await fetchPage({ ...options, expectedHostId: hostId });
    const current = this.state.clientSnapshot;
    if (hostLibraryStatus(current, hostId) !== 'ready' ||
        current?.connectionGeneration !== snapshot?.connectionGeneration) throw new Error('Source changed');
    return page;
  }

  registerLibraryTracks(hostId: string, tracks: readonly RemoteTrackDto[]): string[] {
    if (hostLibraryStatus(this.state.clientSnapshot, hostId) !== 'ready') return [];
    this.cacheRemoteTrackDtos(hostId, tracks);
    return tracks.map((track) => buildRemoteTrackId(hostId, track.trackId));
  }

  // ---------------------------------------------------------------------------
  // Remote Playback Source Adapter Helpers
  // ---------------------------------------------------------------------------

  getRemoteTrackRecord(compositeId: string): TrackRecord | null {
    const parsed = parseRemoteTrackId(compositeId);
    if (!parsed || hostLibraryStatus(this.state.clientSnapshot, parsed.hostId) === 'revoked') return null;
    return this.remoteTrackCache.get(compositeId) ?? null;
  }

  isRemoteTrackPlayable(compositeId: string): boolean {
    if (this.excludedTrackIdSet.has(compositeId)) {
      return false;
    }
    const snap = this.state.clientSnapshot;
    if (!snap) {
      return false;
    }
    const parsed = parseRemoteTrackId(compositeId);
    if (!parsed) {
      return false;
    }
    if (hostLibraryStatus(snap, parsed.hostId) === 'revoked') return false;
    const logicalHostId = this.getLogicalHostId(snap);
    const isSameConnectedHost =
      snap.status === 'connected' && snap.activeHost?.hostId === parsed.hostId;
    const isSameTransientHost =
      Boolean(logicalHostId && logicalHostId === parsed.hostId) &&
      this.isHandoverPendingForTrack(compositeId);
    if (!isSameConnectedHost && !isSameTransientHost) {
      return false;
    }
    const track = this.remoteTrackCache.get(compositeId);
    return Boolean(track && track.status === 'available');
  }

  getCoverForTrack(compositeId: string, size: 'full' | 'thumb' = 'full'): string {
    const rec = this.remoteTrackCache.get(compositeId);
    if (!rec) {
      return DEFAULT_DOREMI_ARTWORK_URL;
    }
    const url =
      size === 'thumb'
        ? rec.artwork_thumb_url ?? rec.artwork_url
        : rec.artwork_url ?? rec.artwork_thumb_url;
    return url || DEFAULT_DOREMI_ARTWORK_URL;
  }

  getPrototypeTrack(compositeId: string): PrototypeTrack | null {
    const t = this.remoteTrackCache.get(compositeId);
    if (!t) return null;
    const durationSec = t.duration_ms ? Math.round(t.duration_ms / 1000) : 0;
    return {
      id: t.id,
      albumId: `remote-album-${t.album ?? 'unknown'}`,
      title: t.title,
      artist: t.artist || 'Unknown Artist',
      albumTitle: t.album ?? 'Không rõ Album',
      albumArtist: t.album_artist ?? null,
      trackNumber: t.track_number ?? 1,
      trackTotal: t.track_total ?? null,
      discNumber: t.disc_number ?? null,
      discTotal: t.disc_total ?? null,
      year: t.year ?? null,
      genre: t.genre ?? null,
      channels: t.channels ?? null,
      durationSec,
      formatBadge: formatTrackAudioSpecs(t),
      container: (t.container ?? t.codec ?? 'AUDIO').toUpperCase(),
      bitDepth: t.bit_depth,
      sampleRateHz: t.sample_rate_hz,
      bitrateKbps: t.bitrate_bps ? Math.round(t.bitrate_bps / 1000) : 0,
      fileSizeBytes: t.file_size_bytes ?? 0,
      coverUrl: t.artwork_thumb_url ?? t.artwork_url ?? DEFAULT_DOREMI_ARTWORK_URL,
      status: t.status === 'available' ? 'available' : 'missing',
      availabilityState: t.availability_state,
      source: 'local',
      addedOrder: 0,
      playCount: 0,
      filePathDisplay: 'LAN Remote Stream',
    };
  }

  async playRemoteTrack(trackDto: RemoteTrackDto): Promise<void> {
    const host = this.state.clientSnapshot?.activeHost;
    if (!host) return;
    this.cacheRemoteTrackDtos(host.hostId, [trackDto]);
    const recordId = `${'remote::'}${host.hostId}::${trackDto.trackId}`;

    const contextIds = this.state.remoteTracks
      .map((t) => {
        const rec = this.remoteTrackCache.get(`remote::${host.hostId}::${t.trackId}`);
        return rec?.id;
      })
      .filter((id): id is string => Boolean(id));

    const isSearch = Boolean(this.state.remoteSearchQuery);
    const context: PlaybackContextDescriptor = {
      contextId: `remote-${isSearch ? 'search' : 'host'}-${host.hostId}`,
      label: `Remote · ${host.displayName}`,
      kind: isSearch ? 'search' : 'library',
      trackIds: contextIds.includes(recordId) ? contextIds : [recordId],
    };

    const entry = this.queueController.playTrackInCurrentOrNewContext(recordId, context);
    await this.playbackActions.playQueueEntry(entry);
  }

  async resolveAutoContinue(request: AutoContinueRequest): Promise<AutoContinueResolution | null> {
    const parsed = parseRemoteTrackId(request.lastTrackId);
    const snapshot = this.state.clientSnapshot;
    const host = snapshot?.activeHost;
    const api = this.getApi();
    if (!parsed || snapshot?.status !== 'connected' || host?.hostId !== parsed.hostId ||
        !api?.connectListRemoteTracks) return null;

    const anchor = this.getRemoteTrackRecord(request.lastTrackId!);
    const recent = new Set(request.recentTrackIds);
    const score = (track: RemoteTrackDto) =>
      (anchor?.artist && track.artist === anchor.artist ? 4 : 0) +
      (anchor?.genre && track.genre === anchor.genre ? 2 : 0) +
      (anchor?.album && track.album === anchor.album ? 1 : 0);

    try {
      // Run only at queue exhaustion, using the existing authenticated Host library endpoint.
      const candidates = new Set<string>();
      let offset = 0;
      // Most queues continue from the first page. Scan further when it only
      // contains the current song, unavailable tracks, or recent history.
      for (let pageIndex = 0; pageIndex < 5; pageIndex++) {
        const page = await api.connectListRemoteTracks({ offset, limit: 100 });
        const current = this.state.clientSnapshot;
        if (current?.status !== 'connected' || current.activeHost?.hostId !== host.hostId ||
            current.connectionGeneration !== snapshot.connectionGeneration) return null;

        this.cacheRemoteTrackDtos(host.hostId, page.items);
        for (const track of [...page.items].sort((a, b) => score(b) - score(a))) {
          const id = buildRemoteTrackId(host.hostId, track.trackId);
          if (id !== request.lastTrackId && !recent.has(id) && !this.excludedTrackIdSet.has(id) &&
              this.isRemoteTrackPlayable(id) &&
              (!request.lastContext?.libraryScope || score(track) > 0)) {
            candidates.add(id);
            if (candidates.size === 64) break;
          }
        }
        if (candidates.size > 0 || !page.hasMore || page.items.length === 0) break;
        offset += page.items.length;
      }
      if (candidates.size === 0) return null;
      return {
        context: {
          contextId: `remote-auto-continue-${host.hostId}`,
          label: `Phát tiếp · ${host.displayName}`,
          kind: 'library',
          trackIds: [...candidates],
        },
      };
    } catch {
      return null;
    }
  }

  private clearRemotePlaybackState(): void {
    const qState = this.queueController.getState();
    const remoteIds = new Set<string>();
    if (qState.currentEntry && isRemoteTrackId(qState.currentEntry.trackId)) {
      remoteIds.add(qState.currentEntry.trackId);
    }
    for (const item of qState.upcoming) {
      if (isRemoteTrackId(item.trackId)) {
        remoteIds.add(item.trackId);
      }
    }
    for (const item of qState.history) {
      if (isRemoteTrackId(item.trackId)) {
        remoteIds.add(item.trackId);
      }
    }
    const currentPlayback = this.playbackActions.getPlaybackState?.();
    if (currentPlayback?.currentTrackId && isRemoteTrackId(currentPlayback.currentTrackId)) {
      this.playbackActions.pauseSilently();
    }
    if (remoteIds.size > 0) {
      this.queueController.removeTracksFromQueue(Array.from(remoteIds));
    }
  }

  async refreshClientDiagnostics(): Promise<ClientDiagnosticsSnapshot | null> {
    const api = this.getApi();
    if (!api?.connectGetClientDiagnostics) {
      return null;
    }
    try {
      const clientDiagnostics = await api.connectGetClientDiagnostics();
      this.setState({ clientDiagnostics });
      return clientDiagnostics;
    } catch {
      return null;
    }
  }

  async resolveRemoteFailureHintForTrack(compositeTrackId: string): Promise<{
    errorCode: string | null;
    statusCode: number | null;
    detail: string | null;
  } | null> {
    const parsed = parseRemoteTrackId(compositeTrackId);
    if (!parsed) return null;
    const diag = await this.refreshClientDiagnostics();
    if (!diag) return null;
    const matchingTrace =
      diag.recentTraces.find(
        (t) =>
          t.hostId === parsed.hostId &&
          t.trackId === parsed.trackId &&
          t.errorCode !== null,
      ) ??
      (diag.lastTrackFailure &&
      diag.lastTrackFailure.hostId === parsed.hostId &&
      diag.lastTrackFailure.trackId === parsed.trackId
        ? diag.lastTrackFailure
        : null);

    if (matchingTrace) {
      return {
        errorCode: matchingTrace.errorCode,
        statusCode: matchingTrace.statusCode,
        detail: matchingTrace.detail,
      };
    }

    if (diag.lastErrorCode === 'ACCESS_REVOKED') {
      return { errorCode: 'ERR_REMOTE_ACCESS_REVOKED', statusCode: 403, detail: diag.lastError };
    }
    if (diag.lastErrorCode === 'AUTH_FAILED') {
      return { errorCode: 'ERR_REMOTE_AUTH_FAILED', statusCode: 401, detail: diag.lastError };
    }
    if (diag.lastErrorCode === 'HOST_UNAVAILABLE' || diag.status === 'error') {
      return {
        errorCode: 'ERR_REMOTE_STREAM_INTERRUPTED',
        statusCode: null,
        detail: diag.lastError,
      };
    }
    return null;
  }

  dispose(): void {
    this.playbackActions.setRemoteHandoverPendingPredicate?.(undefined);
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups = [];
  }
}
