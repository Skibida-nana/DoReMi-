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
  albumKey?: string | null;
  albumArtist?: string | null;
  genre?: string | null;
  year?: number | null;
  codec?: string | null;
  bitDepth?: number | null;
  sampleRateHz?: number | null;
  folderPath?: string | null;
  addedAtMs?: number | null;
  hasArtwork?: boolean;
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


export type GeneratedMixKind =
  | 'personal-daily'
  | 'artist-mix'
  | 'genre-mix'
  | 'rediscover-mix'
  | 'discovery-mix';

export interface GeneratedMix {
  id: string;
  kind: GeneratedMixKind;
  title: string;
  subtitle: string;
  reason: string;
  source: LibrarySourceId;
  trackIds: string[];
  artworkTrackIds: string[];
  seedArtist?: string;
  seedGenre?: string;
  dateKey: string;
  isPersonalized: boolean;
}

export interface RecommendedAlbum {
  albumKey: string;
  albumTitle: string;
  artist: string;
  year: number | null;
  coverTrackId: string;
  trackIds: string[];
  score: number;
  reason: string;
}

export interface RecommendedArtist {
  artistKey: string;
  artistName: string;
  coverTrackId: string;
  trackCount: number;
  trackIds: string[];
  score: number;
  reason: string;
}

export interface HomeDiscoverySnapshot {
  source: LibrarySourceId;
  dateKey: string;
  personalizationEnabled: boolean;
  isColdStart: boolean;
  trackCount: number;
  featuredMix: GeneratedMix | null;
  quickPicks: string[];
  mixes: GeneratedMix[];
  recommendedAlbums: RecommendedAlbum[];
  recommendedArtists: RecommendedArtist[];
  rediscoverTrackIds: string[];
  recentlyPlayedTrackIds: string[];
  recentlyAddedTrackIds: string[];
  unplayedTrackIds: string[];
}

export interface HomeDiscoveryOptions {
  source: LibrarySourceId;
  personalizationEnabled: boolean;
  nowMs?: number;
  dateKey?: string;
  quickPickLimit?: number;
  mixLimit?: number;
  mixTrackLimit?: number;
  albumLimit?: number;
  artistLimit?: number;
  recentTrackIds?: readonly string[];
}

export function formatLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function deterministicHash32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickArtworkTrackIds(
  trackIds: readonly string[],
  byId: ReadonlyMap<string, DiscoveryTrackCandidate>,
  maxCount = 4,
): string[] {
  const result: string[] = [];
  const seenAlbums = new Set<string>();
  for (const id of trackIds) {
    const c = byId.get(id);
    if (!c) continue;
    const alb = c.album ? normalizeVietnameseText(c.album) : id;
    if (c.hasArtwork !== false && !seenAlbums.has(alb)) {
      seenAlbums.add(alb);
      result.push(id);
      if (result.length >= maxCount) return result;
    }
  }
  for (const id of trackIds) {
    if (!result.includes(id)) {
      result.push(id);
      if (result.length >= maxCount) break;
    }
  }
  return result;
}

function overlapRatio(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  let shared = 0;
  for (const id of a) {
    if (setB.has(id)) shared += 1;
  }
  const union = a.length + b.length - shared;
  return union > 0 ? shared / union : 0;
}

function diversifyTrackList(
  scored: readonly { candidate: DiscoveryTrackCandidate; score: number }[],
  limit: number,
  maxPerArtist: number,
  maxPerAlbum: number,
): DiscoveryTrackCandidate[] {
  const shortlist = scored.slice(0, Math.min(scored.length, Math.max(limit * 5, 60)));
  const picked: DiscoveryTrackCandidate[] = [];
  const usedIds = new Set<string>();
  const artistCounts = new Map<string, number>();
  const albumCounts = new Map<string, number>();

  for (const item of shortlist) {
    if (picked.length >= limit) break;
    if (usedIds.has(item.candidate.id)) continue;
    const aKey = artistIdentityKey(item.candidate.artist);
    const albKey = item.candidate.album ? normalizeVietnameseText(item.candidate.album) : '';
    if (aKey && (artistCounts.get(aKey) ?? 0) >= maxPerArtist) continue;
    if (albKey && (albumCounts.get(albKey) ?? 0) >= maxPerAlbum) continue;
    usedIds.add(item.candidate.id);
    picked.push(item.candidate);
    if (aKey) artistCounts.set(aKey, (artistCounts.get(aKey) ?? 0) + 1);
    if (albKey) albumCounts.set(albKey, (albumCounts.get(albKey) ?? 0) + 1);
  }

  // Graceful fallback if strict caps couldn't fill limit on small libraries
  if (picked.length < limit) {
    for (const item of shortlist) {
      if (picked.length >= limit) break;
      if (usedIds.has(item.candidate.id)) continue;
      usedIds.add(item.candidate.id);
      picked.push(item.candidate);
    }
  }

  return picked;
}

export function buildHomeDiscoverySnapshot(
  candidates: readonly DiscoveryTrackCandidate[],
  signals: ReadonlyMap<string, DiscoveryListeningSignal>,
  options: HomeDiscoveryOptions,
): HomeDiscoverySnapshot {
  const nowMs = options.nowMs ?? Date.now();
  const dateKey = options.dateKey ?? formatLocalDateKey(nowMs);
  const quickPickLimit = Math.max(1, Math.min(24, options.quickPickLimit ?? 10));
  const mixLimit = Math.max(1, Math.min(8, options.mixLimit ?? 5));
  const mixTrackLimit = Math.max(5, Math.min(60, options.mixTrackLimit ?? 25));
  const albumLimit = Math.max(1, Math.min(16, options.albumLimit ?? 10));
  const artistLimit = Math.max(1, Math.min(16, options.artistLimit ?? 10));
  const recentSet = new Set(options.recentTrackIds ?? []);

  const seenIds = new Set<string>();
  const eligible: DiscoveryTrackCandidate[] = [];
  const byId = new Map<string, DiscoveryTrackCandidate>();
  for (const c of candidates) {
    if (c.source !== options.source || !c.available || seenIds.has(c.id)) continue;
    seenIds.add(c.id);
    eligible.push(c);
    byId.set(c.id, c);
  }

  if (eligible.length === 0) {
    return {
      source: options.source,
      dateKey,
      personalizationEnabled: options.personalizationEnabled,
      isColdStart: true,
      trackCount: 0,
      featuredMix: null,
      quickPicks: [],
      mixes: [],
      recommendedAlbums: [],
      recommendedArtists: [],
      rediscoverTrackIds: [],
      recentlyPlayedTrackIds: [],
      recentlyAddedTrackIds: [],
      unplayedTrackIds: [],
    };
  }

  // Privacy guard: when personalizationEnabled is false, strip all listening history
  // while preserving explicit favorites only.
  const effectiveSignals: ReadonlyMap<string, DiscoveryListeningSignal> =
    options.personalizationEnabled
      ? signals
      : new Map(
          Array.from(signals.entries())
            .filter(([, s]) => s.favorite)
            .map(([id]) => [
              id,
              { playCount: 0, lastPlayedAtMs: 0, totalListenedMs: 0, favorite: true },
            ]),
        );

  // Aggregate artist, genre, album affinity in a single O(N) pass
  let totalQualifiedPlays = 0;
  const artistAffinity = new Map<string, { name: string; score: number; tracks: DiscoveryTrackCandidate[]; unplayedCount: number }>();
  const genreAffinity = new Map<string, { name: string; score: number; tracks: DiscoveryTrackCandidate[] }>();
  const albumBuckets = new Map<
    string,
    {
      albumTitle: string;
      artist: string;
      year: number | null;
      tracks: DiscoveryTrackCandidate[];
      score: number;
      favCount: number;
      playScore: number;
      unplayedCount: number;
      latestAddedMs: number;
    }
  >();

  for (const c of eligible) {
    const sig = effectiveSignals.get(c.id);
    const qualifiedPlays = sig?.playCount ?? 0;
    if (qualifiedPlays > 0) totalQualifiedPlays += qualifiedPlays;

    const effectiveTrackPersonalScore = options.personalizationEnabled && sig
      ? (sig.favorite ? 14 : 0) + Math.min(18, sig.playCount * 3)
      : sig?.favorite
        ? 8
        : 0;
    const isUnplayed = !sig || (sig.playCount === 0 && sig.lastPlayedAtMs === 0);

    const aKey = artistIdentityKey(c.artist);
    if (aKey && aKey !== 'unknown artist' && aKey !== 'nghe si khong ro') {
      let aBucket = artistAffinity.get(aKey);
      if (!aBucket) {
        aBucket = { name: c.artist.trim() || 'Nghệ sĩ', score: 0, tracks: [], unplayedCount: 0 };
        artistAffinity.set(aKey, aBucket);
      }
      aBucket.tracks.push(c);
      aBucket.score += effectiveTrackPersonalScore + 1;
      if (isUnplayed) aBucket.unplayedCount += 1;
    }

    const gNorm = c.genre ? normalizeVietnameseText(c.genre) : '';
    if (gNorm && gNorm !== 'unknown' && gNorm !== 'khong ro') {
      let gBucket = genreAffinity.get(gNorm);
      if (!gBucket) {
        gBucket = { name: c.genre!.trim(), score: 0, tracks: [] };
        genreAffinity.set(gNorm, gBucket);
      }
      gBucket.tracks.push(c);
      gBucket.score += effectiveTrackPersonalScore + 1;
    }

    const albTitle = (c.album ?? '').trim();
    const albNorm = normalizeVietnameseText(albTitle);
    if (albTitle && albNorm && albNorm !== 'unknown album' && albNorm !== 'khong ro album') {
      const albKey =
        c.albumKey?.trim() ||
        `${albNorm}::${artistIdentityKey(c.albumArtist || c.artist)}::${c.year ?? ''}`;
      let albBucket = albumBuckets.get(albKey);
      if (!albBucket) {
        albBucket = {
          albumTitle: albTitle,
          artist: (c.albumArtist || c.artist || '').trim(),
          year: c.year ?? null,
          tracks: [],
          score: 0,
          favCount: 0,
          playScore: 0,
          unplayedCount: 0,
          latestAddedMs: 0,
        };
        albumBuckets.set(albKey, albBucket);
      }
      albBucket.tracks.push(c);
      if (sig?.favorite) albBucket.favCount += 1;
      if (options.personalizationEnabled && sig) {
        albBucket.playScore += Math.min(12, sig.playCount * 2);
      }
      if (isUnplayed) albBucket.unplayedCount += 1;
      if ((c.addedAtMs ?? 0) > albBucket.latestAddedMs) {
        albBucket.latestAddedMs = c.addedAtMs ?? 0;
      }
    }
  }

  const isColdStart = !options.personalizationEnabled || totalQualifiedPlays === 0;

  // Smart collections (reuse filtered eligible array & effectiveSignals)
  const recentlyPlayedTrackIds = options.personalizationEnabled
    ? buildSmartCollection(eligible, effectiveSignals, 'recently-played', {
        source: options.source,
        limit: 20,
        nowMs,
      })
    : [];
  const recentlyAddedTrackIds = buildSmartCollection(eligible, effectiveSignals, 'recently-added', {
    source: options.source,
    limit: 20,
    nowMs,
  });
  const rediscoverTrackIds = options.personalizationEnabled
    ? buildSmartCollection(eligible, effectiveSignals, 'rediscover', {
        source: options.source,
        limit: 24,
        nowMs,
      })
    : [];
  const unplayedTrackIds = options.personalizationEnabled
    ? buildSmartCollection(eligible, effectiveSignals, 'unplayed', {
        source: options.source,
        limit: 24,
        nowMs,
      })
    : [];

  // 1. Quick Picks: balanced, diversified, anti-repeat
  const uniqueArtistsCount = artistAffinity.size;
  const maxArtistQuick = uniqueArtistsCount >= 5 ? 2 : 4;
  const maxAlbumQuick = albumBuckets.size >= 5 ? 1 : 3;

  const quickScored = eligible.map((c) => {
    const sig = effectiveSignals.get(c.id);
    let score = 0;
    const jitter = (deterministicHash32(`${dateKey}:qp:${c.id}`) % 1000) / 1000;
    if (!isColdStart && sig) {
      if (sig.favorite) score += 24;
      if (sig.playCount > 0) {
        score += Math.min(18, sig.playCount * 3);
        const ageMs = sig.lastPlayedAtMs > 0 ? Math.max(0, nowMs - sig.lastPlayedAtMs) : 0;
        if (ageMs >= REDISCOVER_WINDOW_MS) score += 12;
        else if (ageMs > 0 && ageMs <= 3 * 24 * 60 * 60 * 1000) score += 8;
      } else {
        score += 6; // slight novelty boost for unplayed tracks
      }
      const aScore = artistAffinity.get(artistIdentityKey(c.artist))?.score ?? 0;
      score += Math.min(12, aScore * 0.4);
    } else {
      if (sig?.favorite) score += 16;
      if (c.hasArtwork !== false) score += 4;
      score += Math.min(8, ((c.addedAtMs ?? 0) / 1_000_000_000_000) * 2);
    }
    if (options.personalizationEnabled && recentSet.has(c.id)) score -= 14;
    score += jitter * 5;
    return { candidate: c, score };
  });
  quickScored.sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  const quickPicks = diversifyTrackList(
    quickScored,
    quickPickLimit,
    maxArtistQuick,
    maxAlbumQuick,
  ).map((c) => c.id);

  // 2. Daily Mixes
  const mixes: GeneratedMix[] = [];
  const maxArtistMix = uniqueArtistsCount >= 5 ? 3 : 8;
  const maxAlbumMix = albumBuckets.size >= 4 ? 2 : 6;
  const effectiveDailyLimit =
    eligible.length >= 12
      ? Math.min(mixTrackLimit, Math.max(8, Math.floor(eligible.length * 0.65)))
      : mixTrackLimit;

  // 2a. Personal Daily Mix (or Cold-Start Collection Mix)
  const dailyScored = eligible.map((c) => {
    const sig = effectiveSignals.get(c.id);
    const jitter = (deterministicHash32(`${dateKey}:daily:${c.id}`) % 1000) / 1000;
    let score = jitter * 8;
    if (!isColdStart && sig) {
      if (sig.favorite) score += 26;
      score += Math.min(20, sig.playCount * 3);
      const aScore = artistAffinity.get(artistIdentityKey(c.artist))?.score ?? 0;
      const gScore = c.genre ? genreAffinity.get(normalizeVietnameseText(c.genre))?.score ?? 0 : 0;
      score += Math.min(14, aScore * 0.35) + Math.min(10, gScore * 0.25);
    } else {
      if (sig?.favorite) score += 16;
      if (c.hasArtwork !== false) score += 3;
    }
    return { candidate: c, score };
  });
  dailyScored.sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  const dailyTracks = diversifyTrackList(dailyScored, effectiveDailyLimit, maxArtistMix, maxAlbumMix).map(
    (c) => c.id,
  );

  if (dailyTracks.length > 0) {
    mixes.push({
      id: `mix:${options.source}:personal-daily:${dateKey}`,
      kind: 'personal-daily',
      title: isColdStart ? 'Khám phá thư viện của bạn' : 'Daily Mix hôm nay',
      subtitle: isColdStart ? 'Tuyển chọn khởi đầu' : 'Dành riêng cho bạn',
      reason: isColdStart
        ? 'Tuyển chọn đa dạng từ các nghệ sĩ và album trong bộ sưu tập'
        : 'Cân bằng giữa bài hát yêu thích, nghệ sĩ quen thuộc và gợi ý mới',
      source: options.source,
      trackIds: dailyTracks,
      artworkTrackIds: pickArtworkTrackIds(dailyTracks, byId),
      dateKey,
      isPersonalized: !isColdStart,
    });
  }

  // 2b. Rediscover Mix (only if >= 3 rediscover tracks)
  if (!isColdStart && rediscoverTrackIds.length >= 3 && mixes.length < mixLimit) {
    const rediscoverMixTracks = rediscoverTrackIds.slice(0, mixTrackLimit);
    if (overlapRatio(rediscoverMixTracks, dailyTracks) < 0.75) {
      mixes.push({
        id: `mix:${options.source}:rediscover:${dateKey}`,
        kind: 'rediscover-mix',
        title: 'Gặp lại giai điệu cũ',
        subtitle: 'Nghe lại từ ký ức',
        reason: 'Những bản thu bạn từng thưởng thức nhưng đã lâu chưa mở lại',
        source: options.source,
        trackIds: rediscoverMixTracks,
        artworkTrackIds: pickArtworkTrackIds(rediscoverMixTracks, byId),
        dateKey,
        isPersonalized: true,
      });
    }
  }

  // 2c. Discovery / Unplayed Mix
  if (options.personalizationEnabled && unplayedTrackIds.length >= 3 && mixes.length < mixLimit) {
    const unplayedCandidates = unplayedTrackIds
      .map((id) => byId.get(id)!)
      .filter(Boolean)
      .map((c) => ({
        candidate: c,
        score:
          (artistAffinity.get(artistIdentityKey(c.artist))?.score ?? 0) * 0.4 +
          (deterministicHash32(`${dateKey}:disc:${c.id}`) % 1000) / 100,
      }));
    unplayedCandidates.sort(
      (a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id),
    );
    const discoveryTracks = diversifyTrackList(
      unplayedCandidates,
      mixTrackLimit,
      maxArtistMix,
      maxAlbumMix,
    ).map((c) => c.id);
    if (
      discoveryTracks.length >= 3 &&
      mixes.every((m) => overlapRatio(discoveryTracks, m.trackIds) < 0.75)
    ) {
      mixes.push({
        id: `mix:${options.source}:discovery:${dateKey}`,
        kind: 'discovery-mix',
        title: isColdStart ? 'Bắt đầu nghe ngay' : 'Khám phá góc mới',
        subtitle: 'Những bản thu chưa nghe',
        reason: isColdStart
          ? 'Tuyển chọn những bài hát chưa phát trong bộ sưu tập'
          : 'Những bài hát bạn chưa nghe, ưu tiên nghệ sĩ gần gu',
        source: options.source,
        trackIds: discoveryTracks,
        artworkTrackIds: pickArtworkTrackIds(discoveryTracks, byId),
        dateKey,
        isPersonalized: !isColdStart,
      });
    }
  }

  // 2d. Top Artist Mix
  const sortedArtists = Array.from(artistAffinity.entries())
    .filter(([, b]) => b.tracks.length >= 3)
    .sort((a, b) => b[1].score - a[1].score || b[1].tracks.length - a[1].tracks.length || a[0].localeCompare(b[0]));

  for (const [, bucket] of sortedArtists) {
    if (mixes.length >= mixLimit) break;
    const artMixResult = buildArtistMix(eligible, effectiveSignals, bucket.name, {
      source: options.source,
      personalizationEnabled: options.personalizationEnabled,
      limit: mixTrackLimit,
    });
    if (
      artMixResult.trackIds.length >= 3 &&
      mixes.every((m) => overlapRatio(artMixResult.trackIds, m.trackIds) < 0.75)
    ) {
      mixes.push({
        id: `mix:${options.source}:artist:${artistIdentityKey(bucket.name)}:${dateKey}`,
        kind: 'artist-mix',
        title: `Mix · ${bucket.name}`,
        subtitle: isColdStart ? 'Tuyển tập nghệ sĩ' : 'Vì bạn thường nghe nghệ sĩ này',
        reason: isColdStart
          ? `Tuyển tập các bản thu của ${bucket.name}`
          : `Tuyển tập ${bucket.name} dựa trên thói quen nghe nhạc của bạn`,
        source: options.source,
        trackIds: artMixResult.trackIds,
        artworkTrackIds: pickArtworkTrackIds(artMixResult.trackIds, byId),
        seedArtist: bucket.name,
        dateKey,
        isPersonalized: !isColdStart,
      });
      break;
    }
  }

  // 2e. Top Genre Mix
  const sortedGenres = Array.from(genreAffinity.entries())
    .filter(([, b]) => b.tracks.length >= 3)
    .sort((a, b) => b[1].score - a[1].score || b[1].tracks.length - a[1].tracks.length || a[0].localeCompare(b[0]));

  for (const [, bucket] of sortedGenres) {
    if (mixes.length >= mixLimit) break;
    const genMixResult = buildGenreMix(eligible, effectiveSignals, bucket.name, {
      source: options.source,
      personalizationEnabled: options.personalizationEnabled,
      limit: mixTrackLimit,
    });
    if (
      genMixResult.trackIds.length >= 3 &&
      mixes.every((m) => overlapRatio(genMixResult.trackIds, m.trackIds) < 0.75)
    ) {
      mixes.push({
        id: `mix:${options.source}:genre:${normalizeVietnameseText(bucket.name)}:${dateKey}`,
        kind: 'genre-mix',
        title: `Không gian ${bucket.name}`,
        subtitle: 'Mix theo thể loại',
        reason: isColdStart
          ? `Thử một thể loại trong thư viện: ${bucket.name}`
          : `Thể loại ${bucket.name} phù hợp với danh sách nghe gần đây`,
        source: options.source,
        trackIds: genMixResult.trackIds,
        artworkTrackIds: pickArtworkTrackIds(genMixResult.trackIds, byId),
        seedGenre: bucket.name,
        dateKey,
        isPersonalized: !isColdStart,
      });
      break;
    }
  }

  // 3. Recommended Albums (preserving edition identity)
  const recommendedAlbums: RecommendedAlbum[] = Array.from(albumBuckets.entries())
    .map(([albumKey, b]) => {
      const aAff = artistAffinity.get(artistIdentityKey(b.artist))?.score ?? 0;
      const hasArtworkTrack = b.tracks.find((t) => t.hasArtwork !== false) ?? b.tracks[0];
      let score = b.favCount * 16 + b.playScore * 2 + Math.min(20, aAff * 0.5);
      if (b.unplayedCount === b.tracks.length && b.tracks.length >= 2) {
        score += 6; // unexplored album boost
      }
      if (b.tracks.length >= 3) score += 4;
      score += (deterministicHash32(`${dateKey}:alb:${albumKey}`) % 100) / 100;

      let reason = 'Trong bộ sưu tập của bạn';
      if (!isColdStart) {
        if (b.favCount > 0) reason = 'Có bài hát bạn yêu thích';
        else if (aAff >= 10) reason = `Từ nghệ sĩ ${b.artist}`;
        else if (b.unplayedCount === b.tracks.length) reason = 'Album bạn chưa khám phá';
        else reason = 'Phù hợp gu nghe gần đây';
      } else if (b.favCount > 0) {
        reason = 'Có bài hát bạn yêu thích';
      }

      return {
        albumKey,
        albumTitle: b.albumTitle,
        artist: b.artist,
        year: b.year,
        coverTrackId: hasArtworkTrack.id,
        trackIds: b.tracks.map((t) => t.id),
        score,
        reason,
      };
    })
    .sort((a, b) => b.score - a.score || a.albumKey.localeCompare(b.albumKey))
    .slice(0, albumLimit);

  // 4. Recommended Artists (normalized by artistIdentityKey)
  const recommendedArtists: RecommendedArtist[] = Array.from(artistAffinity.entries())
    .map(([artistKey, b]) => {
      const hasArtworkTrack = b.tracks.find((t) => t.hasArtwork !== false) ?? b.tracks[0];
      const jitter = (deterministicHash32(`${dateKey}:art:${artistKey}`) % 100) / 100;
      const score = b.score + Math.min(10, b.tracks.length) + jitter;
      let reason = `${b.tracks.length} bản thu trong thư viện`;
      if (!isColdStart) {
        if (b.score > b.tracks.length + 6) reason = 'Nghệ sĩ bạn thường xuyên nghe';
        else if (b.unplayedCount > 0) reason = `Còn ${b.unplayedCount} bài chưa nghe`;
      }
      return {
        artistKey,
        artistName: b.name,
        coverTrackId: hasArtworkTrack.id,
        trackCount: b.tracks.length,
        trackIds: b.tracks.map((t) => t.id),
        score,
        reason,
      };
    })
    .sort((a, b) => b.score - a.score || a.artistKey.localeCompare(b.artistKey))
    .slice(0, artistLimit);

  return {
    source: options.source,
    dateKey,
    personalizationEnabled: options.personalizationEnabled,
    isColdStart,
    trackCount: eligible.length,
    featuredMix: mixes[0] ?? null,
    quickPicks,
    mixes,
    recommendedAlbums,
    recommendedArtists,
    rediscoverTrackIds,
    recentlyPlayedTrackIds,
    recentlyAddedTrackIds,
    unplayedTrackIds,
  };
}
