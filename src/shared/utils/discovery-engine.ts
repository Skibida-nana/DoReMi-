import type { LibrarySourceId } from '../contracts/library-source';
import type { StoredListeningSession } from '../types/stage5';
import { artistIdentityKey } from './library-album-identity';
import { normalizeVietnameseText } from './library-search';

export type DiscoveryIntent =
  | 'auto-continue'
  | 'similar-music'
  | 'artist-mix'
  | 'genre-mix'
  | 'smart-collection';

export type SmartCollectionKind =
  | 'all'
  | 'recently-played'
  | 'recently-added'
  | 'frequently-played'
  | 'rediscover'
  | 'unplayed';

export interface DiscoveryTrackCandidate {
  id: string;
  source: LibrarySourceId;
  title: string;
  artist: string;
  album?: string | null;
  albumArtist?: string | null;
  genre?: string | null;
  year?: number | null;
  codec?: string | null;
  bitDepth?: number | null;
  sampleRateHz?: number | null;
  folderPath?: string | null;
  addedAtMs?: number | null;
  available: boolean;
}

export interface DiscoveryListeningSignal {
  playCount: number;
  lastPlayedAtMs: number;
  totalListenedMs: number;
  favorite: boolean;
}

export interface DiscoveryFilterConstraints {
  codec?: string | null;
  bitDepth?: number | null;
  sampleRateHz?: number | null;
  genre?: string | null;
  year?: number | null;
  artist?: string | null;
  folderPrefix?: string | null;
}

export interface DiscoveryRequest {
  seedTrackId?: string | null;
  source: LibrarySourceId;
  intent: DiscoveryIntent;
  filters?: DiscoveryFilterConstraints;
  recentTrackIds?: readonly string[];
  excludedTrackIds?: readonly string[];
  personalizationEnabled: boolean;
  limit?: number;
  generation?: number;
  nowMs?: number;
  allowRecentFallback?: boolean;
}

export interface DiscoveryResult {
  trackIds: string[];
  generation: number;
  totalEligible: number;
  usedPersonalization: boolean;
}

export const DISCOVERY_SCORE_WEIGHTS = {
  SAME_ARTIST: 40,
  SAME_ALBUM_ARTIST: 25,
  SAME_GENRE: 22,
  SAME_ALBUM: 15,
  CLOSE_YEAR_5Y: 8,
  FAVORITE: 14,
  QUALIFIED_PLAY_UNIT: 3,
  QUALIFIED_PLAY_CAP: 16,
  REDISCOVER_14D: 10,
  DIVERSITY_SAME_ARTIST_PENALTY: 12,
  DIVERSITY_SAME_ALBUM_PENALTY: 10,
} as const;

const REDISCOVER_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const DEFAULT_LIMIT = 40;
const MAX_LIMIT = 100;

/**
 * Aggregates ONLY qualified listening sessions and explicit favorites into per-track signals.
 * Never counts paused restores, failed playback, or speculative warmups.
 */
export function buildListeningSignalMap(
  sessions: readonly StoredListeningSession[],
  favoriteIds: readonly string[],
): Map<string, DiscoveryListeningSignal> {
  const map = new Map<string, DiscoveryListeningSignal>();
  const ensure = (trackId: string): DiscoveryListeningSignal => {
    let entry = map.get(trackId);
    if (!entry) {
      entry = { playCount: 0, lastPlayedAtMs: 0, totalListenedMs: 0, favorite: false };
      map.set(trackId, entry);
    }
    return entry;
  };

  for (const s of sessions) {
    if (!s.qualifiedPlay || !s.trackId) continue;
    const entry = ensure(s.trackId);
    entry.playCount += 1;
    entry.totalListenedMs += Math.max(0, s.listenedMs || 0);
    if (Number.isFinite(s.endedAtMs) && s.endedAtMs > entry.lastPlayedAtMs) {
      entry.lastPlayedAtMs = s.endedAtMs;
    }
  }

  for (const id of favoriteIds) {
    if (id) {
      ensure(id).favorite = true;
    }
  }

  return map;
}

export function matchesDiscoveryFilters(
  candidate: DiscoveryTrackCandidate,
  filters?: DiscoveryFilterConstraints,
): boolean {
  if (!filters) return true;
  if (filters.codec && (candidate.codec ?? '').toLowerCase() !== filters.codec.toLowerCase()) {
    return false;
  }
  if (typeof filters.bitDepth === 'number' && candidate.bitDepth !== filters.bitDepth) {
    return false;
  }
  if (typeof filters.sampleRateHz === 'number' && candidate.sampleRateHz !== filters.sampleRateHz) {
    return false;
  }
  if (
    filters.genre &&
    normalizeVietnameseText(candidate.genre ?? '') !== normalizeVietnameseText(filters.genre)
  ) {
    return false;
  }
  if (typeof filters.year === 'number' && candidate.year !== filters.year) {
    return false;
  }
  if (
    filters.artist &&
    artistIdentityKey(candidate.artist) !== artistIdentityKey(filters.artist)
  ) {
    return false;
  }
  if (filters.folderPrefix) {
    const folder = (candidate.folderPath ?? '').replace(/\\/g, '/').toLowerCase();
    const prefix = filters.folderPrefix.replace(/\\/g, '/').toLowerCase();
    if (!folder.startsWith(prefix)) {
      return false;
    }
  }
  return true;
}

/**
 * Ranks eligible candidates within the exact source and filter constraints.
 * Hard eligibility constraints are never widened.
 */
export function rankDiscoveryCandidates(
  candidates: readonly DiscoveryTrackCandidate[],
  signals: ReadonlyMap<string, DiscoveryListeningSignal>,
  request: DiscoveryRequest,
): DiscoveryResult {
  const limit = Math.max(1, Math.min(MAX_LIMIT, request.limit ?? DEFAULT_LIMIT));
  const generation = request.generation ?? 0;
  const nowMs = request.nowMs ?? Date.now();
  const excluded = new Set(request.excludedTrackIds ?? []);
  if (request.seedTrackId) {
    excluded.add(request.seedTrackId);
  }
  const recent = new Set(request.recentTrackIds ?? []);

  const seed = request.seedTrackId
    ? candidates.find((c) => c.id === request.seedTrackId && c.source === request.source) ?? null
    : null;

  const eligible = candidates.filter(
    (c) =>
      c.source === request.source &&
      c.available &&
      !excluded.has(c.id) &&
      matchesDiscoveryFilters(c, request.filters),
  );

  if (eligible.length === 0) {
    return {
      trackIds: [],
      generation,
      totalEligible: 0,
      usedPersonalization: request.personalizationEnabled,
    };
  }

  const nonRecent = eligible.filter((c) => !recent.has(c.id));
  const pool =
    nonRecent.length > 0
      ? nonRecent
      : request.allowRecentFallback !== false
        ? eligible
        : [];

  if (pool.length === 0) {
    return {
      trackIds: [],
      generation,
      totalEligible: eligible.length,
      usedPersonalization: request.personalizationEnabled,
    };
  }

  const seedArtistKey = seed ? artistIdentityKey(seed.artist) : '';
  const seedAlbumArtistKey = seed?.albumArtist ? artistIdentityKey(seed.albumArtist) : '';
  const seedGenreKey = seed?.genre ? normalizeVietnameseText(seed.genre) : '';
  const seedAlbumKey = seed?.album ? normalizeVietnameseText(seed.album) : '';

  const scored = pool.map((candidate) => {
    let score = 0;
    if (seed) {
      const candArtist = artistIdentityKey(candidate.artist);
      const candAlbumArtist = candidate.albumArtist ? artistIdentityKey(candidate.albumArtist) : '';
      const candGenre = candidate.genre ? normalizeVietnameseText(candidate.genre) : '';
      const candAlbum = candidate.album ? normalizeVietnameseText(candidate.album) : '';

      if (seedArtistKey && candArtist === seedArtistKey) {
        score += DISCOVERY_SCORE_WEIGHTS.SAME_ARTIST;
      }
      if (seedAlbumArtistKey && candAlbumArtist && candAlbumArtist === seedAlbumArtistKey) {
        score += DISCOVERY_SCORE_WEIGHTS.SAME_ALBUM_ARTIST;
      }
      if (seedGenreKey && candGenre && candGenre === seedGenreKey) {
        score += DISCOVERY_SCORE_WEIGHTS.SAME_GENRE;
      }
      if (seedAlbumKey && candAlbum && candAlbum === seedAlbumKey) {
        score += DISCOVERY_SCORE_WEIGHTS.SAME_ALBUM;
      }
      if (
        typeof seed.year === 'number' &&
        typeof candidate.year === 'number' &&
        Math.abs(seed.year - candidate.year) <= 5
      ) {
        score += DISCOVERY_SCORE_WEIGHTS.CLOSE_YEAR_5Y;
      }
    }

    if (request.personalizationEnabled) {
      const sig = signals.get(candidate.id);
      if (sig) {
        if (sig.favorite) {
          score += DISCOVERY_SCORE_WEIGHTS.FAVORITE;
        }
        if (sig.playCount > 0) {
          score += Math.min(
            DISCOVERY_SCORE_WEIGHTS.QUALIFIED_PLAY_CAP,
            sig.playCount * DISCOVERY_SCORE_WEIGHTS.QUALIFIED_PLAY_UNIT,
          );
          if (sig.lastPlayedAtMs > 0 && nowMs - sig.lastPlayedAtMs >= REDISCOVER_WINDOW_MS) {
            score += DISCOVERY_SCORE_WEIGHTS.REDISCOVER_14D;
          }
        }
      }
    }

    return { candidate, baseScore: score };
  });

  // Sort deterministically before bounded diversity re-ranking
  scored.sort((a, b) => b.baseScore - a.baseScore || a.candidate.id.localeCompare(b.candidate.id));
  const shortlist = scored.slice(0, Math.min(scored.length, limit * 3));

  const picked: DiscoveryTrackCandidate[] = [];
  const usedIds = new Set<string>();

  while (picked.length < limit && picked.length < shortlist.length) {
    const prev1 = picked.at(-1);
    const prev2 = picked.at(-2);
    const recentArtists = new Set(
      [prev1, prev2].filter(Boolean).map((t) => artistIdentityKey(t!.artist)),
    );
    const recentAlbums = new Set(
      [prev1, prev2]
        .filter((t): t is DiscoveryTrackCandidate => Boolean(t?.album))
        .map((t) => normalizeVietnameseText(t.album!)),
    );

    let bestItem: (typeof shortlist)[number] | null = null;
    let bestAdjusted = -Infinity;

    for (const item of shortlist) {
      if (usedIds.has(item.candidate.id)) continue;
      let adjusted = item.baseScore;
      if (recentArtists.has(artistIdentityKey(item.candidate.artist))) {
        adjusted -= DISCOVERY_SCORE_WEIGHTS.DIVERSITY_SAME_ARTIST_PENALTY;
      }
      if (item.candidate.album && recentAlbums.has(normalizeVietnameseText(item.candidate.album))) {
        adjusted -= DISCOVERY_SCORE_WEIGHTS.DIVERSITY_SAME_ALBUM_PENALTY;
      }
      if (
        adjusted > bestAdjusted ||
        (adjusted === bestAdjusted &&
          bestItem &&
          item.candidate.id.localeCompare(bestItem.candidate.id) < 0)
      ) {
        bestAdjusted = adjusted;
        bestItem = item;
      }
    }

    if (!bestItem) break;
    usedIds.add(bestItem.candidate.id);
    picked.push(bestItem.candidate);
  }

  return {
    trackIds: picked.map((t) => t.id),
    generation,
    totalEligible: eligible.length,
    usedPersonalization: request.personalizationEnabled,
  };
}

/**
 * Derives dynamic Smart Collections without creating persistent playlists.
 */
export function buildSmartCollection(
  candidates: readonly DiscoveryTrackCandidate[],
  signals: ReadonlyMap<string, DiscoveryListeningSignal>,
  kind: SmartCollectionKind,
  options: {
    source: LibrarySourceId;
    limit?: number;
    nowMs?: number;
    rediscoverWindowMs?: number;
  },
): string[] {
  const limit = Math.max(1, Math.min(500, options.limit ?? 200));
  const nowMs = options.nowMs ?? Date.now();
  const rediscoverWindow = options.rediscoverWindowMs ?? REDISCOVER_WINDOW_MS;

  const seen = new Set<string>();
  const eligible: DiscoveryTrackCandidate[] = [];
  for (const c of candidates) {
    if (c.source !== options.source || !c.available || seen.has(c.id)) continue;
    seen.add(c.id);
    eligible.push(c);
  }

  if (kind === 'all') {
    return eligible.slice(0, limit).map((c) => c.id);
  }

  if (kind === 'recently-added') {
    return [...eligible]
      .sort(
        (a, b) =>
          (b.addedAtMs ?? 0) - (a.addedAtMs ?? 0) || a.id.localeCompare(b.id),
      )
      .slice(0, limit)
      .map((c) => c.id);
  }

  if (kind === 'recently-played') {
    return eligible
      .filter((c) => {
        const sig = signals.get(c.id);
        return Boolean(sig && sig.playCount > 0 && sig.lastPlayedAtMs > 0);
      })
      .sort((a, b) => {
        const sa = signals.get(a.id)!;
        const sb = signals.get(b.id)!;
        return sb.lastPlayedAtMs - sa.lastPlayedAtMs || a.id.localeCompare(b.id);
      })
      .slice(0, limit)
      .map((c) => c.id);
  }

  if (kind === 'frequently-played') {
    return eligible
      .filter((c) => {
        const sig = signals.get(c.id);
        return Boolean(sig && (sig.playCount > 0 || sig.totalListenedMs > 0));
      })
      .sort((a, b) => {
        const sa = signals.get(a.id)!;
        const sb = signals.get(b.id)!;
        return (
          sb.playCount - sa.playCount ||
          sb.totalListenedMs - sa.totalListenedMs ||
          sb.lastPlayedAtMs - sa.lastPlayedAtMs ||
          a.id.localeCompare(b.id)
        );
      })
      .slice(0, limit)
      .map((c) => c.id);
  }

  if (kind === 'rediscover') {
    return eligible
      .filter((c) => {
        const sig = signals.get(c.id);
        return Boolean(
          sig &&
            sig.playCount > 0 &&
            sig.lastPlayedAtMs > 0 &&
            nowMs - sig.lastPlayedAtMs >= rediscoverWindow,
        );
      })
      .sort((a, b) => {
        const sa = signals.get(a.id)!;
        const sb = signals.get(b.id)!;
        return (
          sa.lastPlayedAtMs - sb.lastPlayedAtMs ||
          sb.playCount - sa.playCount ||
          a.id.localeCompare(b.id)
        );
      })
      .slice(0, limit)
      .map((c) => c.id);
  }

  // 'unplayed': never played within DoReMi's available history
  return eligible
    .filter((c) => {
      const sig = signals.get(c.id);
      return !sig || (sig.playCount === 0 && sig.lastPlayedAtMs === 0);
    })
    .sort(
      (a, b) =>
        (b.addedAtMs ?? 0) - (a.addedAtMs ?? 0) || a.id.localeCompare(b.id),
    )
    .slice(0, limit)
    .map((c) => c.id);
}

export function buildArtistMix(
  candidates: readonly DiscoveryTrackCandidate[],
  signals: ReadonlyMap<string, DiscoveryListeningSignal>,
  artistName: string,
  options: Omit<DiscoveryRequest, 'intent' | 'filters'>,
): DiscoveryResult {
  return rankDiscoveryCandidates(candidates, signals, {
    ...options,
    intent: 'artist-mix',
    filters: { artist: artistName },
  });
}

export function buildGenreMix(
  candidates: readonly DiscoveryTrackCandidate[],
  signals: ReadonlyMap<string, DiscoveryListeningSignal>,
  genreName: string,
  options: Omit<DiscoveryRequest, 'intent' | 'filters'>,
): DiscoveryResult {
  return rankDiscoveryCandidates(candidates, signals, {
    ...options,
    intent: 'genre-mix',
    filters: { genre: genreName },
  });
}
