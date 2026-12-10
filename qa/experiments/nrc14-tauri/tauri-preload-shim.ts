// Tauri v2 preload shim exposing window.losslessApi backed by window.__TAURI_INTERNALS__.invoke
// Preserves NỐT's shared React UI (src/renderer/src/**) without modifying production Electron code.

type TauriInternals = {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  transformCallback?: (cb: (event: unknown) => void, once?: boolean) => number;
};

function getTauri(): TauriInternals | null {
  const w = window as unknown as { __TAURI_INTERNALS__?: TauriInternals };
  return w.__TAURI_INTERNALS__ ?? null;
}

const libraryDeltaListeners = new Set<(ev: unknown) => void>();
const diagnosticLogs: Array<Record<string, unknown>> = [];

function listenTauriEvent<T>(event: string, callback: (payload: T) => void): () => void {
  const t = getTauri();
  if (!t || !t.transformCallback) return () => {};
  const cbId = t.transformCallback((raw: unknown) => {
    const payload = (raw && typeof raw === 'object' && 'payload' in raw ? (raw as { payload: T }).payload : raw) as T;
    callback(payload);
  });
  let unlistenId: number | null = null;
  void t
    .invoke<number>('plugin:event|listen', {
      event,
      target: { kind: 'Any' },
      handler: cbId,
    })
    .then((id) => {
      unlistenId = id;
    })
    .catch(() => {});
  return () => {
    if (unlistenId !== null) {
      void t.invoke('plugin:event|unlisten', { event, eventId: unlistenId }).catch(() => {});
    }
  };
}

async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>, fallback?: T): Promise<T> {
  const t = getTauri();
  if (!t) {
    if (fallback !== undefined) return fallback;
    throw new Error(`Tauri runtime unavailable for ${cmd}`);
  }
  return t.invoke<T>(cmd, args);
}

const noopUnsub = () => () => {};
const unsupported = (feature: string) => ({
  ok: false as const,
  code: 'TAURI_POC_UNSUPPORTED',
  message: `${feature} is not implemented in NRC-14 Tauri PoC.`,
});

export function installTauriLosslessApi(): void {
  const api = {
    getAppInfo: () =>
      tauriInvoke('app_get_info', undefined, {
        name: 'NỐT (Tauri RFE Experimental)',
        version: '1.0.0-nrc14-tauri',
        platform: 'win32',
        isPackaged: false,
      }),
    getRuntimeDiagnosticsIdentity: () =>
      tauriInvoke('app_get_info', undefined, {
        runtime: 'tauri-v2-webview2',
        isolated: true,
      }),
    exportPlaybackDiagnosticsJson: async () => unsupported('Diagnostics export'),
    probeOptionalCodecs: async () => ({ bundled: [], optional: [], note: 'TAURI_POC_UNSUPPORTED' }),
    getAdpoPolicyState: () =>
      tauriInvoke('adpo_get_state', undefined, {
        mainVisible: true,
        minimized: false,
        miniPlayerVisible: false,
        onBattery: null,
        policyMode: 'balanced',
      }),
    onAppVisibilityChanged: (callback: (state: unknown) => void) =>
      listenTauriEvent('app:visibility-changed', callback),

    getLibrarySnapshot: () =>
      tauriInvoke('library_get_snapshot', undefined, {
        tracks: [],
        roots: [],
        databasePath: '',
      }),
    getLibrarySummary: () =>
      tauriInvoke('library_get_summary', undefined, {
        totalCount: 0,
        availableCount: 0,
        missingCount: 0,
        totalDurationMs: 0,
        revisionToken: 'nrc14-fix2-v1-0',
        roots: [],
      }),
    queryLibraryPage: (query: Record<string, unknown>) =>
      tauriInvoke('library_query_page', { query }, { items: [], totalMatching: 0, offset: 0, limit: 100, revisionToken: 'nrc14-fix2-v1-0' }),
    queryLibraryIds: (query: Record<string, unknown>) =>
      tauriInvoke('library_query_ids', { query }, { trackIds: [], totalMatching: 0, revisionToken: 'nrc14-fix2-v1-0' }),
    onLibraryDelta: (callback: (event: unknown) => void) => {
      libraryDeltaListeners.add(callback);
      return () => {
        libraryDeltaListeners.delete(callback);
      };
    },

    importFiles: async () => {
      const res = await tauriInvoke<{
        canceled: boolean;
        scannedCount: number;
        addedCount: number;
        updatedCount: number;
        skippedCount: number;
        missingMarkedCount: number;
        recoveredCount: number;
        errors: Array<{ path: string; reason: string }>;
      }>(
        'library_import_files',
        undefined,
        {
          canceled: true,
          scannedCount: 0,
          addedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          missingMarkedCount: 0,
          recoveredCount: 0,
          errors: [],
        },
      );
      if (!res.canceled && res.addedCount > 0) {
        for (const listener of libraryDeltaListeners) {
          listener({ kind: 'imported', addedCount: res.addedCount });
        }
      }
      return res;
    },
    importFolder: async () => {
      const res = await tauriInvoke<{
        canceled: boolean;
        scannedCount: number;
        addedCount: number;
        updatedCount: number;
        skippedCount: number;
        missingMarkedCount: number;
        recoveredCount: number;
        errors: Array<{ path: string; reason: string }>;
      }>(
        'library_import_folder',
        undefined,
        {
          canceled: true,
          scannedCount: 0,
          addedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          missingMarkedCount: 0,
          recoveredCount: 0,
          errors: [],
        },
      );
      if (!res.canceled && res.addedCount > 0) {
        for (const listener of libraryDeltaListeners) {
          listener({ kind: 'imported', addedCount: res.addedCount });
        }
      }
      return res;
    },
    rescanLibrary: async () => {
      const res = await tauriInvoke<{
        canceled: boolean;
        scannedCount: number;
        addedCount: number;
        updatedCount: number;
        skippedCount: number;
        missingMarkedCount: number;
        recoveredCount: number;
        errors: Array<{ path: string; reason: string }>;
      }>(
        'library_rescan',
        undefined,
        {
          canceled: false,
          scannedCount: 0,
          addedCount: 0,
          updatedCount: 0,
          skippedCount: 0,
          missingMarkedCount: 0,
          recoveredCount: 0,
          errors: [],
        },
      );
      if (res.addedCount > 0 || res.updatedCount > 0) {
        for (const listener of libraryDeltaListeners) {
          listener({ kind: 'imported', addedCount: res.addedCount });
        }
      }
      return res;
    },
    verifyTrack: (trackId: string) =>
      tauriInvoke<{ trackId: string; exists: boolean; status: string; reason?: string }>(
        'library_verify_track',
        { trackId },
        {
          trackId,
          exists: false,
          status: 'missing',
          reason: 'Tauri runtime unavailable for file verification.',
        },
      ),
    onScanProgress: () => noopUnsub(),
    onTrackStatusChanged: () => noopUnsub(),

    importCustomArtwork: async () => ({ canceled: true, track: null, error: 'Custom artwork override is not implemented in Tauri PoC.' }),
    removeCustomArtwork: async () => ({ canceled: true, track: null, error: 'Custom artwork override is not implemented in Tauri PoC.' }),
    getTrackLyrics: (trackId: string) =>
      tauriInvoke('lyrics_get', { trackId }, {
        trackId,
        source: 'none',
        format: 'none',
        rawContent: '',
        timedLines: [],
        plainLines: [],
        hasCustomLyrics: false,
        sidecarPath: null,
      }),
    getLyrics: (trackId: string) =>
      tauriInvoke('lyrics_get', { trackId }, {
        trackId,
        source: 'none',
        format: 'none',
        rawContent: '',
        timedLines: [],
        plainLines: [],
        hasCustomLyrics: false,
        sidecarPath: null,
      }),
    importTrackLyricsFile: async () => ({ canceled: true, lyrics: null, error: 'Lyrics file import is not implemented in Tauri PoC.' }),
    saveCustomLyrics: async () => unsupported('Lyrics save'),
    removeCustomLyrics: async () => unsupported('Lyrics remove'),
    updateTrackMetadataOverride: async () => unsupported('Metadata override'),
    restoreTrackMetadataOriginal: async () => unsupported('Metadata restore'),

    getProfile: async () => ({
      displayName: 'NỐT Tauri PoC',
      avatarUrl: null,
      updatedAt: new Date().toISOString(),
    }),
    updateProfileDisplayName: async () => unsupported('Profile update'),
    importProfileAvatar: async () => ({ canceled: true }),
    removeProfileAvatar: async () => unsupported('Avatar remove'),
    getPreferences: () =>
      tauriInvoke('preferences_get', undefined, {
        theme: 'dark',
        glassPreset: 'frosted',
        surfaceOpacity: 0.3,
        backgroundBlurPx: 12,
        backgroundOverlayOpacity: 0.2,
        backgroundMode: 'dynamic',
        historyPersonalizationEnabled: true,
      }),
    updatePreferences: (patch: Record<string, unknown>) =>
      tauriInvoke('preferences_update', { patch }, patch),
    importCustomBackground: async () => ({ canceled: true }),
    removeCustomBackground: async () => ({ ok: true }),
    importEditorialFont: async () => ({ canceled: true }),
    deleteEditorialFont: async () => unsupported('Font delete'),
    getSystemAppearance: async () => ({ shouldUseDarkColors: true, accentColor: '#8b5cf6' }),
    onSystemAppearanceChanged: () => noopUnsub(),
    recordListeningSession: async () => ({ qualifiedPlay: false }),
    getListeningStatistics: async (query?: { range?: string }) => ({
      range: query?.range ?? '7d',
      periodLabel: '7 ngày qua',
      startDateKey: '',
      endDateKey: '',
      canStepForward: false,
      totalListenedMs: 0,
      qualifiedPlays: 0,
      uniqueTracksPlayed: 0,
      averageDailyMs: 0,
      dayCountInPeriod: 7,
      byDay: [],
      byHour: [],
      topTracks: [],
      topArtists: [],
      topAlbums: [],
      deletedGroup: { uniqueTrackCount: 0, qualifiedPlays: 0, listenedMs: 0 },
      hasAnyData: false,
    }),

    removeLibraryRoot: async () => ({ removed: false }),
    getFolderWatcherStatus: async () => ({ active: false, watchedCount: 0 }),
    onLibraryAutoUpdated: () => noopUnsub(),
    getPersistedCollections: async () => null,
    savePersistedCollections: async () => ({ saved: false }),
    createBackup: async () => unsupported('Backup'),
    restoreBackup: async () => unsupported('Backup'),
    scanRelinkFolder: async () => unsupported('Relink'),
    applyRelink: async () => unsupported('Relink'),
    consumePendingExternalFiles: async () => null,
    onOpenExternalFiles: () => noopUnsub(),
    getDiagnosticLogs: async () => [...diagnosticLogs],
    recordDiagnosticLog: async (entry: Record<string, unknown>) => {
      diagnosticLogs.push({ ...entry, recordedAt: new Date().toISOString() });
      if (diagnosticLogs.length > 200) diagnosticLogs.shift();
      return { recorded: true };
    },
    removeTracksFromLibrary: async (
      trackIds: readonly string[],
      options?: { addExclusion?: boolean },
    ) => {
      const res = await tauriInvoke<{
        removedTrackIds: string[];
        excludedCount: number;
        notFoundIds: string[];
      }>(
        'library_remove_tracks',
        { trackIds: [...trackIds], addExclusion: Boolean(options?.addExclusion) },
        { removedTrackIds: [], excludedCount: 0, notFoundIds: [...trackIds] },
      );
      if (res.removedTrackIds.length > 0) {
        for (const listener of libraryDeltaListeners) {
          listener({ kind: 'removed' });
        }
      }
      return res;
    },
    trashOriginalTrackFiles: async () => unsupported('Trash tracks'),
    showTrackInFolder: (trackId: string) =>
      tauriInvoke<{ shown: boolean; error?: string }>(
        'library_show_in_folder',
        { trackId },
        { shown: false, error: 'Tauri runtime unavailable.' },
      ),
    getTrackSourceDetails: (trackId: string) =>
      tauriInvoke('library_get_track_details', { trackId }, null),
    analyzeTrackSpectrum: (
      trackId: string,
      options?: { fftSize?: number; channelMode?: 'combined' | 'left' | 'right' },
    ) => tauriInvoke('audio_analyze_track', { trackId, options: options ?? {} }),
    cancelTrackSpectrumAnalysis: () =>
      tauriInvoke<{ canceled: boolean }>('audio_analyze_cancel', undefined, { canceled: false }),
    onAudioAnalyzeProgress: (callback: (ev: { trackId: string; stage: string; percent: number }) => void) =>
      listenTauriEvent('audio:analyze-progress', callback),
    listWatchedFolders: async () => {
      const snap = await tauriInvoke<{ roots: Array<{ id: string; original_path: string; status: string }> }>(
        'library_get_snapshot',
        undefined,
        { roots: [] },
      );
      return snap.roots.map((r) => ({
        rootId: r.id,
        path: r.original_path,
        status: r.status,
        trackCount: 0,
        recursive: true,
        enabled: true,
        autoWatch: false,
      }));
    },
    rescanWatchedFolder: async () => tauriInvoke('library_rescan', undefined, {
      canceled: false,
      scannedCount: 0,
      addedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      missingMarkedCount: 0,
      recoveredCount: 0,
      errors: [],
    }),
    removeWatchedFolder: async () => ({ removed: false }),
    clearAllImportedMusic: async () => {
      await tauriInvoke('library_clear_all', undefined, { cleared: true });
      for (const listener of libraryDeltaListeners) {
        listener({ kind: 'cleared' });
      }
      return { cleared: true };
    },
    listExcludedTracks: async () => [],
    reimportExcludedTracks: async () => ({ reimportedCount: 0 }),
    clearExclusions: async () => ({ clearedCount: 0 }),
    cancelRescan: async () => ({ canceled: false }),
    updateLibraryRootSettings: async () => null,
    relinkSingleTrackDialog: async () => ({ canceled: true, relinked: false }),

    getPlaylistSnapshot: () =>
      tauriInvoke('playlist_get_snapshot', undefined, { playlists: [], favoriteTrackIds: [] }),
    createPlaylist: async () => unsupported('Playlists'),
    updatePlaylist: async () => unsupported('Playlists'),
    deletePlaylist: async () => ({ deleted: false }),
    addTracksToPlaylist: async () => unsupported('Playlists'),
    removeEntriesFromPlaylist: async () => unsupported('Playlists'),
    reorderPlaylistEntries: async () => unsupported('Playlists'),
    importPlaylistArtwork: async () => ({ canceled: true }),
    removePlaylistArtwork: async () => ({ canceled: true }),
    toggleFavoriteTrack: (trackId: string) =>
      tauriInvoke('favorite_toggle', { trackId }, { isFavorite: false, favoriteTrackIds: [] }),
    setFavoriteTracks: async () => ({ favoriteTrackIds: [] }),

    sessionRestoreLoad: () => tauriInvoke('session_restore_load', undefined, null),
    sessionRestoreSave: (snapshot: unknown) =>
      tauriInvoke('session_restore_save', { snapshot }, { saved: false }),
    sessionRestoreClear: () => tauriInvoke('session_restore_clear', undefined, { cleared: false }),

    connectGetHostSnapshot: async () => {
      try {
        return await tauriInvoke('connect_rpc', { method: 'connect.getHostSnapshot', params: [] });
      } catch (err) {
        return {
          config: {
            enabled: false,
            autoStart: false,
            displayName: 'NỐT Tauri CCA',
            port: 48620,
            bindAddress: 'auto-private',
            resourceLimits: {
              maxActiveClients: 3,
              maxRequestsPerDevice: 16,
              maxGlobalRequests: 48,
            },
            powerPolicy: 'follow-system' as const,
            updatedAt: new Date().toISOString(),
          },
          state: 'ERROR' as const,
          lastError: err instanceof Error ? err.message : String(err),
          identity: null,
          listenAddresses: [],
          listeningPort: null,
          sharedSources: [],
          sharedTrackCount: 0,
          authorizedDevices: [],
          activeSessions: [],
          activeInvitation: null,
          pendingEnrollments: [],
          metrics: {
            sampledAt: new Date().toISOString(),
            hostMetrics: {
              state: 'ERROR' as const,
              uptimeMs: 0,
              sharedTrackCount: 0,
              authorizedDeviceCount: 0,
              connectedDeviceCount: 0,
              activePlaybackClients: 0,
              activePlaybackSessions: 0,
              activeHttpRequests: 0,
              totalBytesReadByStreamer: 0,
              totalBytesTransmitted: 0,
              currentThroughputBytesPerSec: 0,
              metadataCacheEntries: 0,
              artworkCacheEntries: 0,
            },
            appProcessMetrics: {
              processCpuPercent: null,
              rssBytes: 0,
              heapUsedBytes: 0,
              heapTotalBytes: 0,
              externalBytes: 0,
            },
            systemMetrics: {
              totalMemoryBytes: 0,
              freeMemoryBytes: 0,
              logicalCpuCount: 1,
              loadAverageAvailable: false,
            },
          },
          diagnostics: {
            hostState: 'ERROR' as const,
            lastError: err instanceof Error ? err.message : String(err),
            discoveryActive: false,
            discoveryState: 'unavailable' as const,
            networkAvailable: false,
            listenAddresses: [],
            listeningPort: null,
            apiVersion: '1',
            recentErrors: [],
            recentStreamTraces: [],
          },
        };
      }
    },
    connectStartHost: () => tauriInvoke('connect_rpc', { method: 'connect.startHost', params: [] }),
    connectStopHost: () => tauriInvoke('connect_rpc', { method: 'connect.stopHost', params: [] }),
    connectUpdateHostConfig: (patch: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.updateHostConfig', params: [patch] }),
    connectAddSharedSource: (rootId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.addSharedSource', params: [rootId] }),
    connectRemoveSharedSource: (rootId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.removeSharedSource', params: [rootId] }),
    connectCreateInvitation: (options?: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.createInvitation', params: [options ?? {}] }),
    connectRevokeInvitation: () =>
      tauriInvoke('connect_rpc', { method: 'connect.revokeInvitation', params: [] }),
    connectApproveEnrollment: (requestId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.approveEnrollment', params: [requestId] }),
    connectRejectEnrollment: (requestId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.rejectEnrollment', params: [requestId] }),
    connectRenameDevice: (deviceId: string, displayName: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.renameDevice', params: [deviceId, displayName] }),
    connectDisconnectDevice: (deviceId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.disconnectDevice', params: [deviceId] }),
    connectRevokeDevice: (deviceId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.revokeDevice', params: [deviceId] }),
    connectRemoveDevice: (deviceId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.removeDevice', params: [deviceId] }),
    connectSetDeviceRemoteAccess: (deviceId: string, enabled: boolean) =>
      tauriInvoke('connect_rpc', { method: 'connect.setDeviceRemoteAccess', params: [deviceId, enabled] }),
    connectCheckRemoteProvider: () =>
      tauriInvoke('connect_rpc', { method: 'connect.checkRemoteProvider', params: [] }),
    connectEnableRemoteAccess: (options?: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.enableRemoteAccess', params: [options ?? {}] }),
    connectDisableRemoteAccess: () =>
      tauriInvoke('connect_rpc', { method: 'connect.disableRemoteAccess', params: [] }),
    connectRotateHostIdentity: () =>
      tauriInvoke('connect_rpc', { method: 'connect.rotateHostIdentity', params: [] }),
    connectSetHostPowerPolicy: (
      policy: 'follow-system' | 'keep-awake-streaming' | 'keep-awake-host-on',
    ) => tauriInvoke('connect_rpc', { method: 'connect.setHostPowerPolicy', params: [policy] }),
    connectGetHostResourceBreakdown: (options?: { includeTailscaleProcesses?: boolean }) =>
      tauriInvoke('connect_rpc', { method: 'connect.getHostResourceBreakdown', params: [options ?? {}] }),
    onConnectHostStateChanged: (callback: (snapshot: unknown) => void) =>
      listenTauriEvent('connect:host-state-changed', callback),

    connectGetClientSnapshot: async () => {
      try {
        return await tauriInvoke('connect_rpc', { method: 'connect.getClientSnapshot', params: [] });
      } catch (err) {
        return {
          status: 'error' as const,
          activeHost: null,
          intendedHostId: null,
          activeTransport: null,
          alternativeTransportAvailable: null,
          activeEndpointDisplay: null,
          summary: null,
          discoveredHosts: [],
          rememberedHosts: [],
          isDiscovering: false,
          lastError: err instanceof Error ? err.message : String(err),
          lastErrorCode: 'SIDECAR_UNAVAILABLE',
          reconnectAttempt: 0,
          enrollment: {
            state: 'IDLE' as const,
            targetHostId: null,
            targetHostName: null,
            requestId: null,
            verificationCode: null,
            expiresAt: null,
            errorCode: null,
            errorMessage: null,
          },
        };
      }
    },
    connectDiscoverHosts: (timeoutMs?: number) =>
      tauriInvoke('connect_rpc', { method: 'connect.discoverHosts', params: [timeoutMs ?? 1500] }),
    connectProbeHost: (address: string, port: number) =>
      tauriInvoke('connect_rpc', { method: 'connect.probeHost', params: [address, port] }),
    connectEnrollWithHost: (input: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.enrollWithHost', params: [input] }),
    connectEnrollFromPairingPayload: (input: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.enrollFromPairingPayload', params: [input] }),
    connectToRememberedHost: (
      hostId: string,
      overrideAddress?: string,
      overridePort?: number,
      explicitMode?: 'lan-direct' | 'remote-https',
    ) =>
      tauriInvoke('connect_rpc', {
        method: 'connect.toRememberedHost',
        params: [hostId, overrideAddress ?? null, overridePort ?? null, explicitMode ?? null],
      }),
    connectSyncRemoteAccess: (hostId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.syncRemoteAccess', params: [hostId] }),
    connectSetPreferredTransport: (hostId: string, mode: 'lan-direct' | 'remote-https') =>
      tauriInvoke('connect_rpc', { method: 'connect.setPreferredTransport', params: [hostId, mode] }),
    connectSetConnectionMode: (hostId: string, mode: 'automatic' | 'lan-only' | 'remote-only') =>
      tauriInvoke('connect_rpc', { method: 'connect.setConnectionMode', params: [hostId, mode] }),
    connectManualReconnect: () =>
      tauriInvoke('connect_rpc', { method: 'connect.manualReconnect', params: [] }),
    connectNotifyNetworkHint: (hint: 'online' | 'offline' | 'recheck') =>
      tauriInvoke('connect_rpc', { method: 'connect.notifyNetworkHint', params: [hint] }),
    connectVerifyTrackSource: (params: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.verifyTrackSource', params: [params] }),
    connectRecordHandoverOutcome: (params: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.recordHandoverOutcome', params: [params] }),
    connectRotateHostToken: () =>
      tauriInvoke('connect_rpc', { method: 'connect.rotateHostToken', params: [] }),
    connectDisconnectClient: () =>
      tauriInvoke('connect_rpc', { method: 'connect.disconnectClient', params: [] }),
    connectRemoveRememberedHost: (hostId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.removeRememberedHost', params: [hostId] }),
    connectListRemoteTracks: (options?: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.listRemoteTracks', params: [options ?? {}] }),
    connectListRemoteAlbums: (options?: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.listRemoteAlbums', params: [options ?? {}] }),
    connectListRemoteArtists: (options?: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.listRemoteArtists', params: [options ?? {}] }),
    connectGetRemoteLyrics: (hostId: string, trackId: string) =>
      tauriInvoke('connect_rpc', { method: 'connect.getRemoteLyrics', params: [hostId, trackId] }),
    connectGetClientDiagnostics: () =>
      tauriInvoke('connect_rpc', { method: 'connect.getClientDiagnostics', params: [] }),
    connectSetPlaybackContext: (context: Record<string, unknown>) =>
      tauriInvoke('connect_rpc', { method: 'connect.setPlaybackContext', params: [context] }),
    onConnectClientStateChanged: (callback: (snapshot: unknown) => void) =>
      listenTauriEvent('connect:client-state-changed', callback),

    nativeAudioRequest: async () => ({
      ok: false,
      code: 'DISABLED',
      message: 'Native audio is disabled in Tauri WebAudio PoC.',
    }),
    nativeAudioGetSnapshot: async () => ({
      available: false,
      state: 'idle',
      generation: 0,
      positionMs: 0,
      durationMs: 0,
      reason: 'TAURI_FIX3_USES_EXISTING_WEBAUDIO_ENGINE',
    }),
    nativeAudioOpenTrack: (input: Record<string, unknown>) =>
      tauriInvoke('native_audio_open_track', { input }, { ok: false }),
    nativeAudioPlay: () => tauriInvoke('native_audio_play', undefined, { ok: true }),
    nativeAudioPause: () => tauriInvoke('native_audio_pause', undefined, { ok: true }),
    nativeAudioSeek: (positionMs: number) => tauriInvoke('native_audio_seek', { positionMs }, { ok: true }),
    nativeAudioStop: () => tauriInvoke('native_audio_stop', undefined, { ok: true }),
    nativeAudioSetDsp: (dsp: Record<string, unknown>) => tauriInvoke('native_audio_set_dsp', { dsp }, { ok: true }),
    onNativeAudioEvent: () => noopUnsub(),

    ipcPing: (payload: string) => tauriInvoke<string>('ipc_ping', { payload }, payload),
  };

  (window as unknown as { losslessApi: typeof api }).losslessApi = api;
}
