import crypto from 'node:crypto';
import { TRACK_UUID_REGEX, isValidTrackUuid } from '../../../shared/contracts/media-protocol';
import { CONNECT_MAX_PAGE_LIMIT, parseRemoteTrackId } from '../../../shared/contracts/connect-api';
import type { RemoteTrackDto } from '../../../shared/types/connect';
import { normalizeVietnameseText, searchLibraryTracks } from '../../../shared/utils/library-search';
import { resolveCanonicalArtistKey, smartShuffleItems } from '../../../shared/utils/smart-shuffle';

const scopes = new Set(['library', 'album', 'artist', 'playlist', 'genre', 'search', 'favorites']);

export function normalizeProposalTrackId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (TRACK_UUID_REGEX.test(trimmed)) return trimmed.toLowerCase();
  const remoteParsed = parseRemoteTrackId(trimmed);
  if (remoteParsed) return remoteParsed.trackId;
  const parts = trimmed.split(':');
  if (
    parts.length === 3 &&
    parts[0] === 'connect' &&
    TRACK_UUID_REGEX.test(parts[1]) &&
    TRACK_UUID_REGEX.test(parts[2])
  ) {
    return parts[2].toLowerCase();
  }
  return null;
}

function trackIds(value: unknown): { ids: string[]; usedRemotePrefix: boolean } {
  if (value == null) return { ids: [], usedRemotePrefix: false };
  if (!Array.isArray(value) || value.length > 500) throw new Error('INVALID_TRACK_IDS');
  const normalizedIds: string[] = [];
  let usedRemotePrefix = false;
  for (const item of value) {
    if (typeof item !== 'string' || item.length > 256) throw new Error('INVALID_TRACK_IDS');
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('remote::')) usedRemotePrefix = true;
    const id = normalizeProposalTrackId(trimmed);
    // Foreign/local non-UUID IDs (e.g., Android local media IDs in recentTrackIds) are safely ignored.
    if (id) normalizedIds.push(id);
  }
  return { ids: normalizedIds, usedRemotePrefix };
}

export function parseProposalRequest(body: Record<string, unknown>) {
  const rawRequestId = body.requestId;
  const requestId =
    rawRequestId == null
      ? crypto.randomUUID()
      : typeof rawRequestId === 'string' && rawRequestId.trim() && rawRequestId.length <= 128
        ? rawRequestId.trim()
        : null;
  const scope = body.scope;
  const rawContextId = body.contextId == null ? '' : body.contextId;
  const rawSeedTrackId = body.seedTrackId == null || body.seedTrackId === '' ? undefined : body.seedTrackId;
  const limit = body.limit == null ? 50 : body.limit;
  const shuffleEnabled = body.shuffleEnabled == null ? false : body.shuffleEnabled;
  const rawIdFormat = body.idFormat;
  const idFormat =
    rawIdFormat == null
      ? undefined
      : rawIdFormat === 'raw' || rawIdFormat === 'composite'
        ? rawIdFormat
        : null;
  const seedTrackId = rawSeedTrackId === undefined ? undefined : normalizeProposalTrackId(rawSeedTrackId);

  if (
    requestId == null ||
    typeof scope !== 'string' ||
    !scopes.has(scope) ||
    typeof rawContextId !== 'string' ||
    rawContextId.length > 512 ||
    (rawSeedTrackId !== undefined && !seedTrackId) ||
    typeof limit !== 'number' ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    typeof shuffleEnabled !== 'boolean' ||
    idFormat === null
  ) {
    throw new Error('INVALID_PROPOSAL');
  }

  const recent = trackIds(body.recentTrackIds);
  const exclude = trackIds(body.excludeTrackIds);
  const seedUsedRemotePrefix =
    typeof rawSeedTrackId === 'string' && rawSeedTrackId.trim().startsWith('remote::');

  return {
    requestId,
    scope,
    contextId: rawContextId.trim(),
    seedTrackId: seedTrackId ?? undefined,
    limit: Math.min(limit, CONNECT_MAX_PAGE_LIMIT),
    recentTrackIds: recent.ids,
    excludeTrackIds: exclude.ids,
    shuffleEnabled,
    idFormat,
    inputUsedRemotePrefix: seedUsedRemotePrefix || recent.usedRemotePrefix || exclude.usedRemotePrefix,
  };
}

const meta = (track: RemoteTrackDto) => ({ ...track, albumTitle: track.album });
const normalized = (value?: string | null) => normalizeVietnameseText(value ?? '');

export function buildPlaybackProposal(
  catalog: readonly RemoteTrackDto[],
  request: ReturnType<typeof parseProposalRequest>,
  recommend: boolean,
  collection?: ReadonlySet<string>,
): string[] {
  const { scope, contextId, seedTrackId, recentTrackIds } = request;
  const available = catalog.filter(
    (track) =>
      (track.availabilityState === 'available' || track.availabilityState === 'unchecked') &&
      isValidTrackUuid(track.trackId),
  );
  const seed = available.find((track) => track.trackId === seedTrackId);
  const excluded = new Set(request.excludeTrackIds);
  if (seedTrackId) excluded.add(seedTrackId);
  const nonExcluded = available.filter((track) => !excluded.has(track.trackId));
  let candidates = nonExcluded;
  switch (scope) {
    case 'favorites':
    case 'playlist':
      candidates = candidates.filter((track) => collection?.has(track.trackId));
      break;
    case 'album': {
      const key = contextId || seed?.albumKey;
      candidates = candidates.filter((track) => !!key && track.albumKey === key);
      break;
    }
    case 'artist':
    case 'genre': {
      const key = normalized(contextId || seed?.[scope]);
      candidates = candidates.filter((track) => !!key && normalized(track[scope]) === key);
      break;
    }
    case 'search':
      candidates = contextId
        ? searchLibraryTracks(candidates, normalized(contextId), (track) => ({
            id: track.trackId,
            title: track.title,
            artist: track.artist,
            album: track.album,
            extra: track.genre ?? '',
          }))
        : [];
      break;
  }

  const recent = new Set(recentTrackIds);
  const seedArtist = seed && resolveCanonicalArtistKey(seed);
  const rank = (track: RemoteTrackDto) => {
    let score = recent.has(track.trackId) ? -16 : 0;
    if (recommend && seed) {
      if (resolveCanonicalArtistKey(track) === seedArtist) score += 4;
      if (seed.album && seed.albumKey && seed.albumKey === track.albumKey) score += 2;
      if (seed.genre && normalized(track.genre) === normalized(seed.genre)) score += 1;
    }
    return score;
  };

  const orderCandidates = (items: readonly RemoteTrackDto[]) => {
    const ordered =
      !recommend || request.shuffleEnabled
        ? smartShuffleItems({ items, getTrackMeta: meta, anchorTrack: seed && meta(seed), recentTrackIds })
        : [...items];
    return ordered
      .map((track, idx) => ({ id: track.trackId, rank: rank(track), idx }))
      .sort((a, b) => (b.rank !== a.rank ? b.rank - a.rank : a.idx - b.idx))
      .map((item) => item.id);
  };

  const primaryIds = orderCandidates(candidates);
  if (!recommend || scope === 'library' || primaryIds.length >= request.limit) {
    return primaryIds.slice(0, request.limit);
  }

  // Graceful album/playlist/scope-end continuation: fill remaining slots from non-excluded library tracks
  const picked = new Set(primaryIds);
  const fallbackCandidates = nonExcluded.filter((track) => !picked.has(track.trackId));
  const fallbackOrdered = orderCandidates(fallbackCandidates);
  return [...primaryIds, ...fallbackOrdered].slice(0, request.limit);
}
