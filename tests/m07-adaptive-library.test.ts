import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeVerifiedExactCopies,
  resolveAdaptivePlaybackSource,
  type TrackSourceCandidate,
} from '../src/shared/utils/adaptive-source-resolver';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);

function makeCandidate(overrides: Partial<TrackSourceCandidate> & { trackId: string; sourceKind: 'local' | 'host' }): TrackSourceCandidate {
  const { trackId, sourceKind, ...rest } = overrides;
  return {
    identity: {
      trackId,
      sourceId: sourceKind,
      sourceKind,
      title: 'Same Title',
      artist: 'Same Artist',
      album: 'Same Album',
      durationMs: 210_000,
      exactContentSha256: null,
      ...(rest.identity ?? {}),
    },
    available: rest.available ?? true,
    uri: rest.uri ?? (sourceKind === 'local' ? `file:///music/${trackId}.flac` : `https://192.168.1.10:8443/api/v1/stream/${trackId}`),
    hostAuthState: rest.hostAuthState ?? (sourceKind === 'host' ? 'authorized' : undefined),
    hostReachable: rest.hostReachable ?? true,
  };
}

test('M07-B: Exact SHA-256 copy merges into Local + Host and prefers verified Local on playback', () => {
  const local = makeCandidate({ trackId: 'loc-1', sourceKind: 'local', identity: { trackId: 'loc-1', sourceId: 'local', sourceKind: 'local', title: 'Song', artist: 'Art', album: 'Alb', exactContentSha256: SHA_A } });
  const host = makeCandidate({ trackId: 'host-1', sourceKind: 'host', identity: { trackId: 'host-1', sourceId: 'host', sourceKind: 'host', title: 'Song', artist: 'Art', album: 'Alb', exactContentSha256: SHA_A } });

  const merged = mergeVerifiedExactCopies([local], [host]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].availability, 'local-and-host');

  const resolved = resolveAdaptivePlaybackSource({ adaptiveLibraryEnabled: true, localCandidate: local, hostCandidate: host });
  assert.equal(resolved.status, 'selected_local');
  assert.equal(resolved.selectedSource, 'local');
  assert.equal(resolved.preserveQueueAndPlaylists, true);
});

test('M07-B: Same title/artist/album/duration with DIFFERENT master hash NEVER auto-merges', () => {
  const local = makeCandidate({ trackId: 'loc-1', sourceKind: 'local', identity: { trackId: 'loc-1', sourceId: 'local', sourceKind: 'local', title: 'Song', artist: 'Art', album: 'Alb', exactContentSha256: SHA_A } });
  const hostRemaster = makeCandidate({ trackId: 'host-2', sourceKind: 'host', identity: { trackId: 'host-2', sourceId: 'host', sourceKind: 'host', title: 'Song', artist: 'Art', album: 'Alb', exactContentSha256: SHA_B } });

  const merged = mergeVerifiedExactCopies([local], [hostRemaster]);
  assert.equal(merged.length, 2);
});

test('M07-B: Local missing falls back to authorized Host; Host revoked fails closed without deleting playlists', () => {
  const missingLocal = makeCandidate({ trackId: 'loc-1', sourceKind: 'local', available: false });
  const authHost = makeCandidate({ trackId: 'host-1', sourceKind: 'host', hostAuthState: 'authorized', hostReachable: true });
  const fallback = resolveAdaptivePlaybackSource({ adaptiveLibraryEnabled: true, localCandidate: missingLocal, hostCandidate: authHost });
  assert.equal(fallback.status, 'selected_host');

  const revokedHost = makeCandidate({ trackId: 'host-1', sourceKind: 'host', hostAuthState: 'revoked', hostReachable: true });
  const denied = resolveAdaptivePlaybackSource({ adaptiveLibraryEnabled: true, localCandidate: null, hostCandidate: revokedHost });
  assert.equal(denied.status, 'revoked');
  assert.equal(denied.resolvedUri, null);
  assert.equal(denied.preserveQueueAndPlaylists, true);
});
