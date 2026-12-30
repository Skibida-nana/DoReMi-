export type SourceKind = 'local' | 'host';

export type HostAuthState = 'authorized' | 'revoked' | 'unpaired';

export interface TrackIdentityRecord {
  trackId: string;
  sourceId: string;
  sourceKind: SourceKind;
  recordingIdentity?: string | null;
  editionIdentity?: string | null;
  localFileIdentity?: string | null;
  hostCatalogIdentity?: string | null;
  exactContentSha256?: string | null;
  title: string;
  artist: string;
  album: string;
  durationMs?: number | null;
}

export interface TrackSourceCandidate {
  identity: TrackIdentityRecord;
  available: boolean;
  uri?: string | null;
  hostBaseUrl?: string | null;
  hostAuthState?: HostAuthState;
  hostReachable?: boolean;
}

export type ResolvedSourceStatus =
  | 'selected_local'
  | 'selected_host'
  | 'revoked'
  | 'unavailable';

export interface ResolvedPlaybackSource {
  status: ResolvedSourceStatus;
  selectedSource: SourceKind | null;
  selectedTrackId: string | null;
  resolvedUri: string | null;
  reason: string;
  preserveQueueAndPlaylists: true;
}

export interface UnifiedLogicalTrack {
  logicalId: string;
  primaryTrackId: string;
  exactContentSha256: string | null;
  localCandidate: TrackSourceCandidate | null;
  hostCandidate: TrackSourceCandidate | null;
  availability: 'local' | 'host' | 'local-and-host' | 'offline';
}

function normalizeHash(hash: string | null | undefined): string | null {
  if (!hash || typeof hash !== 'string') return null;
  const trimmed = hash.trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(trimmed) ? trimmed : null;
}

/**
 * Merges ONLY verified exact-content copies (`exactContentSha256` match).
 * Never merges tracks by title, artist, album, duration, or filename.
 */
export function mergeVerifiedExactCopies(
  localCandidates: readonly TrackSourceCandidate[],
  hostCandidates: readonly TrackSourceCandidate[],
): UnifiedLogicalTrack[] {
  const result: UnifiedLogicalTrack[] = [];
  const hostByHash = new Map<string, TrackSourceCandidate[]>();
  const matchedHostIds = new Set<string>();

  for (const hc of hostCandidates) {
    const h = normalizeHash(hc.identity.exactContentSha256);
    if (!h) continue;
    const list = hostByHash.get(h) ?? [];
    list.push(hc);
    hostByHash.set(h, list);
  }

  for (const lc of localCandidates) {
    const h = normalizeHash(lc.identity.exactContentSha256);
    let matchedHost: TrackSourceCandidate | null = null;
    if (h) {
      const pool = hostByHash.get(h);
      if (pool && pool.length > 0) {
        matchedHost = pool.find((c) => !matchedHostIds.has(c.identity.trackId)) ?? null;
        if (matchedHost) {
          matchedHostIds.add(matchedHost.identity.trackId);
        }
      }
    }

    const localAvail = lc.available;
    const hostAvail = Boolean(
      matchedHost &&
        matchedHost.available &&
        matchedHost.hostAuthState === 'authorized' &&
        matchedHost.hostReachable !== false,
    );

    const availability: UnifiedLogicalTrack['availability'] =
      localAvail && hostAvail
        ? 'local-and-host'
        : localAvail
          ? 'local'
          : hostAvail
            ? 'host'
            : 'offline';

    result.push({
      logicalId: h ? `sha256:${h}` : `local:${lc.identity.trackId}`,
      primaryTrackId: lc.identity.trackId,
      exactContentSha256: h,
      localCandidate: lc,
      hostCandidate: matchedHost,
      availability,
    });
  }

  for (const hc of hostCandidates) {
    if (matchedHostIds.has(hc.identity.trackId)) continue;
    const h = normalizeHash(hc.identity.exactContentSha256);
    const hostAvail =
      hc.available && hc.hostAuthState === 'authorized' && hc.hostReachable !== false;
    result.push({
      logicalId: h ? `host-sha256:${h}:${hc.identity.trackId}` : `host:${hc.identity.trackId}`,
      primaryTrackId: hc.identity.trackId,
      exactContentSha256: h,
      localCandidate: null,
      hostCandidate: hc,
      availability: hostAvail ? 'host' : 'offline',
    });
  }

  return result;
}

/**
 * Deterministic playback source resolver:
 * 1. When `adaptiveLibraryEnabled` is false, preserves single-source selection without cross-source preference.
 * 2. When enabled, prefers verified Local exact copy if readable.
 * 3. Falls back to authorized, reachable live Host endpoint (never stale/revoked tokens).
 * 4. Always preserves queue, playlists, favorites, and Moments on `unavailable` / `revoked`.
 */
export function resolveAdaptivePlaybackSource(input: {
  adaptiveLibraryEnabled: boolean;
  localCandidate: TrackSourceCandidate | null;
  hostCandidate: TrackSourceCandidate | null;
}): ResolvedPlaybackSource {
  const { adaptiveLibraryEnabled, localCandidate, hostCandidate } = input;

  if (!adaptiveLibraryEnabled) {
    if (localCandidate && localCandidate.available && localCandidate.uri) {
      return {
        status: 'selected_local',
        selectedSource: 'local',
        selectedTrackId: localCandidate.identity.trackId,
        resolvedUri: localCandidate.uri,
        reason: 'adaptive_disabled_local_direct',
        preserveQueueAndPlaylists: true,
      };
    }
    if (hostCandidate) {
      if (hostCandidate.hostAuthState === 'revoked') {
        return {
          status: 'revoked',
          selectedSource: null,
          selectedTrackId: null,
          resolvedUri: null,
          reason: 'host_revoked_fail_closed',
          preserveQueueAndPlaylists: true,
        };
      }
      if (
        hostCandidate.available &&
        hostCandidate.hostAuthState === 'authorized' &&
        hostCandidate.hostReachable !== false &&
        hostCandidate.uri
      ) {
        return {
          status: 'selected_host',
          selectedSource: 'host',
          selectedTrackId: hostCandidate.identity.trackId,
          resolvedUri: hostCandidate.uri,
          reason: 'adaptive_disabled_host_direct',
          preserveQueueAndPlaylists: true,
        };
      }
    }
    return {
      status: 'unavailable',
      selectedSource: null,
      selectedTrackId: null,
      resolvedUri: null,
      reason: 'source_unavailable',
      preserveQueueAndPlaylists: true,
    };
  }

  // Adaptive Library MVP enabled: verify exact identity if both local and host exist
  const localHash = normalizeHash(localCandidate?.identity.exactContentSha256);
  const hostHash = normalizeHash(hostCandidate?.identity.exactContentSha256);
  const bothHashesPresent = Boolean(localHash && hostHash);
  const exactCopyVerified = !hostCandidate || !localCandidate || (bothHashesPresent && localHash === hostHash);

  if (localCandidate && localCandidate.available && localCandidate.uri && exactCopyVerified) {
    return {
      status: 'selected_local',
      selectedSource: 'local',
      selectedTrackId: localCandidate.identity.trackId,
      resolvedUri: localCandidate.uri,
      reason: 'verified_local_preferred',
      preserveQueueAndPlaylists: true,
    };
  }

  if (hostCandidate) {
    if (hostCandidate.hostAuthState === 'revoked') {
      return {
        status: 'revoked',
        selectedSource: null,
        selectedTrackId: null,
        resolvedUri: null,
        reason: 'host_revoked_fail_closed',
        preserveQueueAndPlaylists: true,
      };
    }
    if (
      hostCandidate.available &&
      hostCandidate.hostAuthState === 'authorized' &&
      hostCandidate.hostReachable !== false &&
      hostCandidate.uri
    ) {
      return {
        status: 'selected_host',
        selectedSource: 'host',
        selectedTrackId: hostCandidate.identity.trackId,
        resolvedUri: hostCandidate.uri,
        reason: 'host_authorized_fallback',
        preserveQueueAndPlaylists: true,
      };
    }
  }

  return {
    status: 'unavailable',
    selectedSource: null,
    selectedTrackId: null,
    resolvedUri: null,
    reason: 'no_verified_available_source',
    preserveQueueAndPlaylists: true,
  };
}
