import type {
  ListeningOutputMode,
  ListeningPlaybackEngine,
  ListeningSourceType,
} from '../types/listening-history';
import type {
  RecapAlbumRankItem,
  RecapArtistRankItem,
  RecapAudiophileMetrics,
  RecapCoreMetrics,
  RecapDataCoverage,
  RecapDecadeItem,
  RecapDiscoveryMetrics,
  RecapDistributionItem,
  RecapGenreRankItem,
  RecapHabitMetrics,
  RecapPeriodQuery,
  RecapResolvedPeriod,
  RecapSnapshot,
  RecapStatisticsResult,
  RecapTrackRankItem,
} from '../contracts/recap';
import { formatLocalDateKey, parseLocalDateKey } from './statistics-engine';

export interface RecapEventInputRow {
  id: string;
  canonicalTrackId: string;
  sourceTrackId: string;
  sourceType: ListeningSourceType;
  trackTitle: string;
  artist: string | null;
  album: string | null;
  genre: string | null;
  mood?: string | null;
  releaseYear: number | null;
  startedAtMs: number;
  endedAtMs: number;
  actualListenedMs: number;
  trackDurationMs: number | null;
  qualifiedPlay: boolean;
  repeatCount: number;
  sourceCodec: string | null;
  sourceContainer: string | null;
  sourceSampleRateHz: number | null;
  sourceBitDepth: number | null;
  playbackEngine: ListeningPlaybackEngine;
  outputMode: ListeningOutputMode;
  outputSampleRateHz: number | null;
  outputBitDepth: number | null;
  outputDeviceName: string | null;
  dspActive: boolean | null;
  bitPerfectVerified: boolean | null;
  provenance: 'ecu-v11' | 'legacy-v3-backfill';
  trackAvailable?: boolean;
}

export interface RecapDailyBucketRow {
  eventId: string;
  localDate: string; // YYYY-MM-DD
  localHour: number; // 0..23
  listenedMs: number;
}

export interface RecapPriorFirstSeen {
  tracksBeforePeriod: Set<string>;
  artistsBeforePeriod: Set<string>;
  albumsBeforePeriod: Set<string>;
}

const LOSSLESS_CODECS = new Set([
  'flac',
  'alac',
  'pcm',
  'lpcm',
  'ape',
  'wavpack',
  'wv',
  'dsd',
  'dsf',
  'dff',
  'aiff',
  'tta',
]);

const LOSSY_CODECS = new Set([
  'mp3',
  'aac',
  'opus',
  'vorbis',
  'mp2',
  'wma',
  'ac3',
  'eac3',
]);

export function isLosslessCodec(codec: string | null | undefined): boolean | null {
  if (!codec) return null;
  const norm = codec.trim().toLowerCase();
  if (!norm || norm === 'unknown') return null;
  if (LOSSLESS_CODECS.has(norm) || norm.startsWith('pcm_') || norm.includes('lossless')) {
    return true;
  }
  if (LOSSY_CODECS.has(norm)) {
    return false;
  }
  return null;
}

export function isHiResAudio(
  sampleRateHz: number | null | undefined,
  bitDepth: number | null | undefined,
): boolean {
  return (sampleRateHz !== null && sampleRateHz !== undefined && sampleRateHz > 48_000) ||
    (bitDepth !== null && bitDepth !== undefined && bitDepth > 16);
}

export function splitMultiValueCredits(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const parts = raw
    .split(/\s*(?:,|;|&|\/|\bfeat\.?\b|\bft\.?\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const key = part.toLocaleLowerCase('vi');
    if (!seen.has(key)) {
      seen.add(key);
      result.push(part);
    }
  }
  return result;
}

export function resolveRecapPeriod(
  query: RecapPeriodQuery,
  options?: {
    now?: Date;
    earliestAtMs?: number | null;
    latestAtMs?: number | null;
  },
): RecapResolvedPeriod {
  const now = options?.now ?? new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const todayKey = formatLocalDateKey(now);

  let start: Date;
  let endInclusive: Date;
  let label = '';
  let labelVi = '';
  let periodKey = '';

  if (query.type === 'monthly') {
    const y = query.year ?? currentYear;
    const m = Math.min(12, Math.max(1, query.month ?? currentMonth));
    start = new Date(y, m - 1, 1, 0, 0, 0, 0);
    endInclusive = new Date(y, m, 0, 0, 0, 0, 0);
    const mStr = String(m).padStart(2, '0');
    periodKey = `${y}-${mStr}`;
    label = `${y}-${mStr}`;
    labelVi = `Tháng ${m}/${y}`;
  } else if (query.type === 'seasonal') {
    const y = query.year ?? currentYear;
    const q = (query.quarter ?? (Math.floor((currentMonth - 1) / 3) + 1)) as 1 | 2 | 3 | 4;
    const startMonthIdx = (q - 1) * 3;
    start = new Date(y, startMonthIdx, 1, 0, 0, 0, 0);
    endInclusive = new Date(y, startMonthIdx + 3, 0, 0, 0, 0, 0);
    periodKey = `${y}-Q${q}`;
    label = `Q${q} ${y}`;
    labelVi = `Quý ${q}/${y}`;
  } else if (query.type === 'yearly') {
    const y = query.year ?? currentYear;
    start = new Date(y, 0, 1, 0, 0, 0, 0);
    endInclusive = new Date(y, 11, 31, 0, 0, 0, 0);
    periodKey = `${y}`;
    label = `${y}`;
    labelVi = `Năm ${y}`;
  } else if (query.type === 'custom') {
    const sKey = query.startDate || todayKey;
    const eKey = query.endDate || todayKey;
    const sParsed = parseLocalDateKey(sKey);
    const eParsed = parseLocalDateKey(eKey);
    if (sParsed.getTime() > eParsed.getTime()) {
      throw new Error('Khoảng ngày không hợp lệ: ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.');
    }
    start = sParsed;
    endInclusive = eParsed;
    periodKey = `${formatLocalDateKey(start)}_to_${formatLocalDateKey(endInclusive)}`;
    label = `${formatLocalDateKey(start)} – ${formatLocalDateKey(endInclusive)}`;
    labelVi = `${formatLocalDateKey(start)} → ${formatLocalDateKey(endInclusive)}`;
  } else {
    // all-time
    const earliest = options?.earliestAtMs ? new Date(options.earliestAtMs) : now;
    const latest = options?.latestAtMs ? new Date(options.latestAtMs) : now;
    start = new Date(earliest.getFullYear(), earliest.getMonth(), earliest.getDate(), 0, 0, 0, 0);
    endInclusive = new Date(latest.getFullYear(), latest.getMonth(), latest.getDate(), 0, 0, 0, 0);
    if (start.getTime() > endInclusive.getTime()) {
      start = endInclusive;
    }
    periodKey = 'all-time';
    label = 'All Time';
    labelVi = 'Toàn thời gian';
  }

  const startDate = formatLocalDateKey(start);
  const endDate = formatLocalDateKey(endInclusive);
  const startAtMs = start.getTime();
  const endAtMsExclusive = new Date(
    endInclusive.getFullYear(),
    endInclusive.getMonth(),
    endInclusive.getDate() + 1,
    0,
    0,
    0,
    0,
  ).getTime();
  const calendarDays = Math.max(
    1,
    Math.round((endAtMsExclusive - startAtMs) / 86_400_000),
  );
  const isPartialPeriod = endDate >= todayKey && query.type !== 'all-time';
  const isYearToDate = query.type === 'yearly' && (query.year ?? currentYear) === currentYear && endDate > todayKey;

  return {
    type: query.type,
    periodKey,
    label,
    labelVi: isYearToDate ? `${labelVi} (Từ đầu năm)` : labelVi,
    startDate,
    endDate,
    startAtMs,
    endAtMsExclusive,
    calendarDays,
    isPartialPeriod,
    isYearToDate,
  };
}

function computeLongestStreakDays(sortedDates: string[]): number {
  if (sortedDates.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < sortedDates.length; i += 1) {
    const prevMs = parseLocalDateKey(sortedDates[i - 1]).getTime();
    const currMs = parseLocalDateKey(sortedDates[i]).getTime();
    const diffDays = Math.round((currMs - prevMs) / 86_400_000);
    if (diffDays === 1) {
      current += 1;
      if (current > longest) longest = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return longest;
}

function toDistributionList(
  map: Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>,
  totalMs: number,
): RecapDistributionItem[] {
  return Array.from(map.entries())
    .map(([key, item]) => ({
      key,
      label: item.label,
      listenedMs: item.listenedMs,
      qualifiedPlays: item.qualifiedPlays,
      pct: totalMs > 0 ? Math.round((item.listenedMs / totalMs) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.listenedMs - a.listenedMs || b.qualifiedPlays - a.qualifiedPlays || a.key.localeCompare(b.key));
}

export function computeRecapStatistics(input: {
  query: RecapPeriodQuery;
  events: RecapEventInputRow[];
  buckets: RecapDailyBucketRow[];
  earliestAtMs: number | null;
  latestAtMs: number | null;
  priorFirstSeen?: RecapPriorFirstSeen;
  now?: Date;
}): RecapStatisticsResult {
  const period = resolveRecapPeriod(input.query, {
    now: input.now,
    earliestAtMs: input.earliestAtMs,
    latestAtMs: input.latestAtMs,
  });

  // Group buckets by eventId and filter buckets within [startDate, endDate]
  const eventBucketMsInPeriod = new Map<string, number>();
  const dailyTotalsMs = new Map<string, number>();
  const monthlyTotalsMs = new Map<string, number>();
  const hourlyTotalsMs = new Array<number>(24).fill(0);
  const weekdayTotalsMs = new Array<number>(7).fill(0);

  for (const b of input.buckets) {
    if (b.listenedMs <= 0) continue;
    if (b.localDate < period.startDate || b.localDate > period.endDate) continue;
    eventBucketMsInPeriod.set(b.eventId, (eventBucketMsInPeriod.get(b.eventId) ?? 0) + b.listenedMs);
    dailyTotalsMs.set(b.localDate, (dailyTotalsMs.get(b.localDate) ?? 0) + b.listenedMs);
    const monthKey = b.localDate.slice(0, 7);
    monthlyTotalsMs.set(monthKey, (monthlyTotalsMs.get(monthKey) ?? 0) + b.listenedMs);
    if (b.localHour >= 0 && b.localHour <= 23) {
      hourlyTotalsMs[b.localHour] += b.listenedMs;
    }
    const dow = parseLocalDateKey(b.localDate).getDay();
    weekdayTotalsMs[dow] += b.listenedMs;
  }

  let totalListenedMs = 0;
  let qualifiedPlays = 0;
  let playbackAttempts = 0;
  let longestSessionMs = 0;
  let v11EventCount = 0;
  let legacyBackfillCount = 0;

  let withArtist = 0;
  let withAlbum = 0;
  let withGenre = 0;
  let withReleaseYear = 0;
  let withCodec = 0;

  const uniqueTrackSet = new Set<string>();
  const uniqueArtistSet = new Set<string>();
  const uniqueAlbumSet = new Set<string>();
  const uniqueGenreSet = new Set<string>();

  const trackMap = new Map<string, RecapTrackRankItem>();
  const artistMap = new Map<string, RecapArtistRankItem & { tracks: Set<string> }>();
  const albumMap = new Map<string, RecapAlbumRankItem & { tracks: Set<string> }>();
  const genreMap = new Map<string, { genre: string; qualifiedPlays: number; listenedMs: number }>();
  const moodMap = new Map<string, { mood: string; qualifiedPlays: number; listenedMs: number }>();
  const decadeMap = new Map<number, RecapDecadeItem>();

  let losslessMs = 0;
  let lossyMs = 0;
  let unknownQualityMs = 0;
  let hiResMs = 0;
  let verifiedBitPerfectMs = 0;
  let verifiedBitPerfectPlays = 0;
  let unverifiedOutputMs = 0;
  let dspActiveMs = 0;
  let dspInactiveMs = 0;
  let dspUnknownMs = 0;

  const codecMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const containerMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const sampleRateMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const bitDepthMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const outputModeMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const outputDeviceMap = new Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>();
  const engineMap = new Map<ListeningPlaybackEngine, { listenedMs: number; qualifiedPlays: number }>();
  const sourceMap = new Map<ListeningSourceType, { listenedMs: number; qualifiedPlays: number }>();

  const newlyTracks = new Set<string>();
  const newlyArtists = new Set<string>();
  const newlyAlbums = new Set<string>();

  let eventsInPeriod = 0;

  for (const ev of input.events) {
    const startedInPeriod = ev.startedAtMs >= period.startAtMs && ev.startedAtMs < period.endAtMsExclusive;
    const bucketMs = eventBucketMsInPeriod.get(ev.id) ?? 0;
    const evMs = bucketMs > 0 ? bucketMs : startedInPeriod ? Math.max(0, ev.actualListenedMs) : 0;

    if (!startedInPeriod && evMs <= 0) {
      continue;
    }

    eventsInPeriod += 1;
    if (ev.provenance === 'legacy-v3-backfill') legacyBackfillCount += 1;
    else v11EventCount += 1;

    if (bucketMs === 0 && startedInPeriod && evMs > 0) {
      // Fallback if buckets were missing for a legacy row
      const d = new Date(ev.startedAtMs);
      const dk = formatLocalDateKey(d);
      dailyTotalsMs.set(dk, (dailyTotalsMs.get(dk) ?? 0) + evMs);
      const mk = dk.slice(0, 7);
      monthlyTotalsMs.set(mk, (monthlyTotalsMs.get(mk) ?? 0) + evMs);
      hourlyTotalsMs[d.getHours()] += evMs;
      weekdayTotalsMs[d.getDay()] += evMs;
    }

    totalListenedMs += evMs;
    if (evMs > longestSessionMs) longestSessionMs = evMs;

    // Single-period deterministic qualified play attribution: count only in the period containing startedAtMs
    const qp = startedInPeriod && ev.qualifiedPlay ? 1 : 0;
    if (startedInPeriod) {
      playbackAttempts += 1;
      qualifiedPlays += qp;
    }

    if (ev.artist) withArtist += 1;
    if (ev.album) withAlbum += 1;
    if (ev.genre) withGenre += 1;
    if (ev.releaseYear) withReleaseYear += 1;
    if (ev.sourceCodec && ev.sourceCodec !== 'unknown') withCodec += 1;

    if (evMs > 0 || qp > 0) {
      uniqueTrackSet.add(ev.canonicalTrackId);
      if (input.priorFirstSeen && !input.priorFirstSeen.tracksBeforePeriod.has(ev.canonicalTrackId)) {
        newlyTracks.add(ev.canonicalTrackId);
      }
    }

    const lossless = isLosslessCodec(ev.sourceCodec);
    const hiRes = lossless === true && isHiResAudio(ev.sourceSampleRateHz, ev.sourceBitDepth);

    // Track ranking
    const existingTrack = trackMap.get(ev.canonicalTrackId);
    if (existingTrack) {
      existingTrack.qualifiedPlays += qp;
      existingTrack.playbackAttempts += startedInPeriod ? 1 : 0;
      existingTrack.listenedMs += evMs;
      existingTrack.repeatCount += startedInPeriod ? ev.repeatCount : 0;
      existingTrack.isHiRes = existingTrack.isHiRes || hiRes;
      existingTrack.isLossless = existingTrack.isLossless || lossless === true;
    } else {
      trackMap.set(ev.canonicalTrackId, {
        canonicalTrackId: ev.canonicalTrackId,
        sourceTrackId: ev.sourceTrackId,
        title: ev.trackTitle,
        artist: ev.artist || 'Chưa rõ nghệ sĩ',
        album: ev.album,
        sourceType: ev.sourceType,
        qualifiedPlays: qp,
        playbackAttempts: startedInPeriod ? 1 : 0,
        listenedMs: evMs,
        repeatCount: startedInPeriod ? ev.repeatCount : 0,
        artworkTrackId: ev.sourceTrackId || ev.canonicalTrackId,
        isHiRes: hiRes,
        isLossless: lossless === true,
        available: ev.trackAvailable !== false,
      });
    }

    // Artist ranking (multi-artist credit attribution without inflating totalListenedMs)
    const artists = splitMultiValueCredits(ev.artist);
    for (const artistName of artists) {
      const artistKey = artistName.toLocaleLowerCase('vi');
      uniqueArtistSet.add(artistKey);
      if (input.priorFirstSeen && !input.priorFirstSeen.artistsBeforePeriod.has(artistKey)) {
        newlyArtists.add(artistKey);
      }
      const existingArtist = artistMap.get(artistKey);
      if (existingArtist) {
        existingArtist.qualifiedPlays += qp;
        existingArtist.listenedMs += evMs;
        existingArtist.tracks.add(ev.canonicalTrackId);
        existingArtist.uniqueTracks = existingArtist.tracks.size;
      } else {
        const tracks = new Set([ev.canonicalTrackId]);
        artistMap.set(artistKey, {
          artistKey,
          artistName,
          qualifiedPlays: qp,
          listenedMs: evMs,
          uniqueTracks: 1,
          artworkTrackId: ev.sourceTrackId || ev.canonicalTrackId,
          tracks,
        });
      }
    }

    // Album ranking
    if (ev.album) {
      const albumKey = `${ev.album.toLocaleLowerCase('vi')}::${(ev.artist || '').toLocaleLowerCase('vi')}`;
      uniqueAlbumSet.add(albumKey);
      if (input.priorFirstSeen && !input.priorFirstSeen.albumsBeforePeriod.has(albumKey)) {
        newlyAlbums.add(albumKey);
      }
      const existingAlbum = albumMap.get(albumKey);
      if (existingAlbum) {
        existingAlbum.qualifiedPlays += qp;
        existingAlbum.listenedMs += evMs;
        existingAlbum.tracks.add(ev.canonicalTrackId);
        existingAlbum.uniqueTracks = existingAlbum.tracks.size;
      } else {
        const tracks = new Set([ev.canonicalTrackId]);
        albumMap.set(albumKey, {
          albumKey,
          albumTitle: ev.album,
          artistName: ev.artist,
          qualifiedPlays: qp,
          listenedMs: evMs,
          uniqueTracks: 1,
          artworkTrackId: ev.sourceTrackId || ev.canonicalTrackId,
          tracks,
        });
      }
    }

    // Genre ranking
    const genres = splitMultiValueCredits(ev.genre);
    for (const g of genres) {
      const gKey = g.toLocaleLowerCase('vi');
      uniqueGenreSet.add(gKey);
      const existingGenre = genreMap.get(gKey);
      if (existingGenre) {
        existingGenre.qualifiedPlays += qp;
        existingGenre.listenedMs += evMs;
      } else {
        genreMap.set(gKey, { genre: g, qualifiedPlays: qp, listenedMs: evMs });
      }
    }

    // Mood ranking (strictly explicit mood metadata only)
    if (ev.mood && ev.mood.trim()) {
      const moodLabel = ev.mood.trim();
      const mKey = moodLabel.toLocaleLowerCase('vi');
      const existingMood = moodMap.get(mKey);
      if (existingMood) {
        existingMood.qualifiedPlays += qp;
        existingMood.listenedMs += evMs;
      } else {
        moodMap.set(mKey, { mood: moodLabel, qualifiedPlays: qp, listenedMs: evMs });
      }
    }

    // Release decade
    if (ev.releaseYear && ev.releaseYear >= 1900 && ev.releaseYear <= 2100) {
      const decade = Math.floor(ev.releaseYear / 10) * 10;
      const existingDecade = decadeMap.get(decade);
      if (existingDecade) {
        existingDecade.listenedMs += evMs;
        existingDecade.qualifiedPlays += qp;
      } else {
        decadeMap.set(decade, { decade, listenedMs: evMs, qualifiedPlays: qp });
      }
    }

    // Audiophile attribution
    if (lossless === true) losslessMs += evMs;
    else if (lossless === false) lossyMs += evMs;
    else unknownQualityMs += evMs;

    if (hiRes) hiResMs += evMs;

    if (ev.bitPerfectVerified === true) {
      verifiedBitPerfectMs += evMs;
      verifiedBitPerfectPlays += qp;
    } else {
      unverifiedOutputMs += evMs;
    }

    if (ev.dspActive === true) dspActiveMs += evMs;
    else if (ev.dspActive === false) dspInactiveMs += evMs;
    else dspUnknownMs += evMs;

    const addDist = (
      map: Map<string, { label: string; listenedMs: number; qualifiedPlays: number }>,
      key: string,
      label: string,
    ) => {
      const prev = map.get(key);
      if (prev) {
        prev.listenedMs += evMs;
        prev.qualifiedPlays += qp;
      } else {
        map.set(key, { label, listenedMs: evMs, qualifiedPlays: qp });
      }
    };

    const codecKey = ev.sourceCodec ? ev.sourceCodec.toUpperCase() : 'UNKNOWN';
    addDist(codecMap, codecKey, codecKey === 'UNKNOWN' ? 'Không rõ codec' : codecKey);

    const contKey = ev.sourceContainer ? ev.sourceContainer.toUpperCase() : 'UNKNOWN';
    addDist(containerMap, contKey, contKey === 'UNKNOWN' ? 'Không rõ container' : contKey);

    const srKey = ev.sourceSampleRateHz ? `${ev.sourceSampleRateHz}` : 'UNKNOWN';
    addDist(
      sampleRateMap,
      srKey,
      ev.sourceSampleRateHz ? `${(ev.sourceSampleRateHz / 1000).toFixed(ev.sourceSampleRateHz % 1000 === 0 ? 0 : 1)} kHz` : 'Không rõ',
    );

    const bdKey = ev.sourceBitDepth ? `${ev.sourceBitDepth}` : 'UNKNOWN';
    addDist(bitDepthMap, bdKey, ev.sourceBitDepth ? `${ev.sourceBitDepth}-bit` : 'Không rõ');

    addDist(outputModeMap, ev.outputMode, ev.outputMode);
    const devKey = ev.outputDeviceName || 'Không rõ thiết bị';
    addDist(outputDeviceMap, devKey, devKey);

    const engPrev = engineMap.get(ev.playbackEngine);
    if (engPrev) {
      engPrev.listenedMs += evMs;
      engPrev.qualifiedPlays += qp;
    } else {
      engineMap.set(ev.playbackEngine, { listenedMs: evMs, qualifiedPlays: qp });
    }

    const srcPrev = sourceMap.get(ev.sourceType);
    if (srcPrev) {
      srcPrev.listenedMs += evMs;
      srcPrev.qualifiedPlays += qp;
    } else {
      sourceMap.set(ev.sourceType, { listenedMs: evMs, qualifiedPlays: qp });
    }
  }

  // Sort daily & monthly totals
  const activeDatesSorted = Array.from(dailyTotalsMs.entries())
    .filter(([, ms]) => ms > 0)
    .map(([d]) => d)
    .sort();
  const activeDays = activeDatesSorted.length;
  const longestStreakDays = computeLongestStreakDays(activeDatesSorted);

  let mostActiveDate: string | null = null;
  let mostActiveDateMs = 0;
  for (const [d, ms] of dailyTotalsMs.entries()) {
    if (ms > mostActiveDateMs || (ms === mostActiveDateMs && mostActiveDate && d < mostActiveDate)) {
      mostActiveDate = d;
      mostActiveDateMs = ms;
    }
  }

  let mostActiveMonth: string | null = null;
  let mostActiveMonthMs = 0;
  for (const [m, ms] of monthlyTotalsMs.entries()) {
    if (ms > mostActiveMonthMs) {
      mostActiveMonth = m;
      mostActiveMonthMs = ms;
    }
  }

  let mostActiveHour: number | null = null;
  let mostActiveHourMs = 0;
  hourlyTotalsMs.forEach((ms, hr) => {
    if (ms > mostActiveHourMs) {
      mostActiveHour = hr;
      mostActiveHourMs = ms;
    }
  });

  const topTracks = Array.from(trackMap.values()).sort(
    (a, b) =>
      b.qualifiedPlays - a.qualifiedPlays ||
      b.listenedMs - a.listenedMs ||
      a.canonicalTrackId.localeCompare(b.canonicalTrackId),
  );

  const mostRepeatedTrack =
    [...topTracks].sort(
      (a, b) =>
        b.qualifiedPlays - a.qualifiedPlays ||
        b.repeatCount - a.repeatCount ||
        b.listenedMs - a.listenedMs ||
        a.canonicalTrackId.localeCompare(b.canonicalTrackId),
    )[0] ?? null;

  const topArtists: RecapArtistRankItem[] = Array.from(artistMap.values())
    .map(({ tracks: _t, ...rest }) => rest)
    .sort(
      (a, b) =>
        b.qualifiedPlays - a.qualifiedPlays ||
        b.listenedMs - a.listenedMs ||
        a.artistKey.localeCompare(b.artistKey),
    );

  const topAlbums: RecapAlbumRankItem[] = Array.from(albumMap.values())
    .map(({ tracks: _t, ...rest }) => rest)
    .sort(
      (a, b) =>
        b.qualifiedPlays - a.qualifiedPlays ||
        b.listenedMs - a.listenedMs ||
        a.albumKey.localeCompare(b.albumKey),
    );

  const taggedGenreTotalMs = Array.from(genreMap.values()).reduce((sum, g) => sum + g.listenedMs, 0);
  const topGenres: RecapGenreRankItem[] = Array.from(genreMap.values())
    .map((g) => ({
      ...g,
      pctOfTaggedMs: taggedGenreTotalMs > 0 ? Math.round((g.listenedMs / taggedGenreTotalMs) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.listenedMs - a.listenedMs || b.qualifiedPlays - a.qualifiedPlays || a.genre.localeCompare(b.genre));

  const topMoods = Array.from(moodMap.values()).sort(
    (a, b) => b.listenedMs - a.listenedMs || b.qualifiedPlays - a.qualifiedPlays || a.mood.localeCompare(b.mood),
  );

  const morningMs = hourlyTotalsMs.slice(6, 12).reduce((s, v) => s + v, 0);
  const afternoonMs = hourlyTotalsMs.slice(12, 18).reduce((s, v) => s + v, 0);
  const eveningMs = hourlyTotalsMs.slice(18, 23).reduce((s, v) => s + v, 0);
  const lateNightMs = hourlyTotalsMs[23] + hourlyTotalsMs.slice(0, 6).reduce((s, v) => s + v, 0);

  const weekendMs = weekdayTotalsMs[0] + weekdayTotalsMs[6];
  const weekdayMs = totalListenedMs - weekendMs;

  const top1ArtistMs = topArtists[0]?.listenedMs ?? 0;
  const artistConcentrationPct =
    totalListenedMs > 0 ? Math.min(100, Math.round((top1ArtistMs / totalListenedMs) * 1000) / 10) : 0;

  const decadeDistribution = Array.from(decadeMap.values()).sort(
    (a, b) => b.listenedMs - a.listenedMs || b.decade - a.decade,
  );

  const codecDistribution = toDistributionList(codecMap, totalListenedMs);
  const containerDistribution = toDistributionList(containerMap, totalListenedMs);
  const sampleRateDistribution = toDistributionList(sampleRateMap, totalListenedMs);
  const bitDepthDistribution = toDistributionList(bitDepthMap, totalListenedMs);
  const outputModeDistribution = toDistributionList(outputModeMap, totalListenedMs);
  const outputDeviceDistribution = toDistributionList(outputDeviceMap, totalListenedMs);

  const engineDistribution = Array.from(engineMap.entries())
    .map(([engine, v]) => ({
      engine,
      listenedMs: v.listenedMs,
      qualifiedPlays: v.qualifiedPlays,
      pct: totalListenedMs > 0 ? Math.round((v.listenedMs / totalListenedMs) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.listenedMs - a.listenedMs);

  const sourceDistribution = Array.from(sourceMap.entries())
    .map(([sourceType, v]) => ({
      sourceType,
      listenedMs: v.listenedMs,
      qualifiedPlays: v.qualifiedPlays,
      pct: totalListenedMs > 0 ? Math.round((v.listenedMs / totalListenedMs) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.listenedMs - a.listenedMs);

  const earliestDate = input.earliestAtMs ? formatLocalDateKey(new Date(input.earliestAtMs)) : null;
  const latestDate = input.latestAtMs ? formatLocalDateKey(new Date(input.latestAtMs)) : null;
  const isIncompleteCoverage =
    earliestDate === null || earliestDate > period.startDate || period.isPartialPeriod;

  const limitations: string[] = [];
  if (eventsInPeriod === 0) {
    limitations.push('Chưa có lịch sử nghe hợp lệ trong khoảng thời gian đã chọn.');
  }
  if (period.isPartialPeriod) {
    limitations.push('Khoảng thời gian này chưa kết thúc (số liệu tính đến hiện tại).');
  }
  if (earliestDate && earliestDate > period.startDate) {
    limitations.push(`Dữ liệu được ghi nhận từ ${earliestDate}; khoảng thời gian trước đó không có lịch sử.`);
  }
  if (legacyBackfillCount > 0) {
    limitations.push(`${legacyBackfillCount} phiên cũ được chuyển đổi từ lịch sử v3 (không có thông số codec/sample-rate gốc).`);
  }
  if (topMoods.length === 0 && eventsInPeriod > 0) {
    limitations.push('Chưa có dữ liệu tâm trạng (Mood) trong metadata; thẻ Top Moods được ẩn để tránh suy đoán.');
  }
  if (verifiedBitPerfectMs === 0 && eventsInPeriod > 0) {
    limitations.push('Chưa có phiên nào được xác minh Bit-Perfect ở tầng thiết bị đầu ra.');
  }

  const pctCompleteness = (count: number) =>
    eventsInPeriod > 0 ? Math.round((count / eventsInPeriod) * 1000) / 10 : 0;

  const coverage: RecapDataCoverage = {
    earliestAtMs: input.earliestAtMs,
    latestAtMs: input.latestAtMs,
    earliestDate,
    latestDate,
    v11EventCount,
    legacyBackfillCount,
    totalEventsInPeriod: eventsInPeriod,
    isIncompleteCoverage,
    metadataCompleteness: {
      artistPct: pctCompleteness(withArtist),
      albumPct: pctCompleteness(withAlbum),
      genrePct: pctCompleteness(withGenre),
      releaseYearPct: pctCompleteness(withReleaseYear),
      codecPct: pctCompleteness(withCodec),
    },
    limitations,
  };

  const core: RecapCoreMetrics = {
    totalListenedMs,
    totalMinutes: Math.round(totalListenedMs / 60_000),
    totalHours: Math.round((totalListenedMs / 3_600_000) * 10) / 10,
    qualifiedPlays,
    playbackAttempts,
    uniqueTracks: uniqueTrackSet.size,
    uniqueArtists: uniqueArtistSet.size,
    uniqueAlbums: uniqueAlbumSet.size,
    activeDays,
    calendarDaysInPeriod: period.calendarDays,
    avgDailyMsActiveDays: activeDays > 0 ? Math.round(totalListenedMs / activeDays) : 0,
    avgDailyMsCalendarDays: Math.round(totalListenedMs / period.calendarDays),
    longestSessionMs,
    longestStreakDays,
    mostActiveDate,
    mostActiveDateMs,
    mostActiveMonth,
    mostActiveMonthMs,
    mostActiveHour,
    mostActiveHourMs,
    mostRepeatedTrack,
  };

  const habits: RecapHabitMetrics = {
    timeOfDay: { morningMs, afternoonMs, eveningMs, lateNightMs },
    weekdayMs,
    weekendMs,
    repeatRatio:
      uniqueTrackSet.size > 0
        ? Math.round((qualifiedPlays / uniqueTrackSet.size) * 100) / 100
        : 0,
    artistConcentrationPct,
    albumExplorationRatio:
      uniqueTrackSet.size > 0
        ? Math.round((uniqueAlbumSet.size / uniqueTrackSet.size) * 100) / 100
        : 0,
    trackDiversityRatio:
      qualifiedPlays > 0
        ? Math.round((uniqueTrackSet.size / qualifiedPlays) * 100) / 100
        : 0,
    hourlyDistributionMs: hourlyTotalsMs,
    weekdayDistributionMs: weekdayTotalsMs,
  };

  const discovery: RecapDiscoveryMetrics = {
    newlyEncounteredTracks: newlyTracks.size,
    newlyEncounteredArtists: newlyArtists.size,
    newlyEncounteredAlbums: newlyAlbums.size,
    artistDiversityCount: uniqueArtistSet.size,
    genreDiversityCount: uniqueGenreSet.size,
    topDecade: decadeDistribution[0] ?? null,
    decadeDistribution,
    coverageSufficient: qualifiedPlays > 0 && Boolean(input.priorFirstSeen),
  };

  const audiophile: RecapAudiophileMetrics = {
    losslessMs,
    lossyMs,
    unknownQualityMs,
    hiResMs,
    losslessPct: totalListenedMs > 0 ? Math.round((losslessMs / totalListenedMs) * 1000) / 10 : 0,
    lossyPct: totalListenedMs > 0 ? Math.round((lossyMs / totalListenedMs) * 1000) / 10 : 0,
    unknownQualityPct: totalListenedMs > 0 ? Math.round((unknownQualityMs / totalListenedMs) * 1000) / 10 : 0,
    hiResPctOfTotal: totalListenedMs > 0 ? Math.round((hiResMs / totalListenedMs) * 1000) / 10 : 0,
    topCodec: codecDistribution.find((c) => c.key !== 'UNKNOWN')?.key ?? null,
    topSampleRateHz: (() => {
      const top = sampleRateDistribution.find((s) => s.key !== 'UNKNOWN');
      return top ? Number(top.key) : null;
    })(),
    topOutputMode: (outputModeDistribution[0]?.key as ListeningOutputMode | undefined) ?? null,
    codecDistribution,
    containerDistribution,
    sampleRateDistribution,
    bitDepthDistribution,
    outputModeDistribution,
    outputDeviceDistribution,
    engineDistribution,
    sourceDistribution,
    verifiedBitPerfectMs,
    verifiedBitPerfectPlays,
    unverifiedOutputMs,
    dspActiveMs,
    dspInactiveMs,
    dspUnknownMs,
  };

  return {
    period,
    coverage,
    core,
    habits,
    discovery,
    audiophile,
    topTracks,
    topArtists,
    topAlbums,
    topGenres,
    topMoods,
  };
}

/**
 * ECU-11.6: Formula-injection safe CSV cell escaping (`=`, `+`, `-`, `@`, `\t`, `\r`).
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function formatRecapCsv(snapshot: RecapSnapshot): string {
  const lines: string[] = [];
  lines.push(['section', 'rank', 'name', 'secondary', 'qualified_plays', 'listened_minutes', 'notes'].map(escapeCsvCell).join(','));
  lines.push(['summary', '', snapshot.period.labelVi, snapshot.period.periodKey, snapshot.core.qualifiedPlays, snapshot.core.totalMinutes, `generated=${snapshot.generatedAt}`].map(escapeCsvCell).join(','));
  snapshot.topTracks.slice(0, 100).forEach((t, idx) => {
    lines.push(['top_track', idx + 1, t.title, t.artist, t.qualifiedPlays, Math.round(t.listenedMs / 60_000), t.sourceType].map(escapeCsvCell).join(','));
  });
  snapshot.topArtists.slice(0, 50).forEach((a, idx) => {
    lines.push(['top_artist', idx + 1, a.artistName, `${a.uniqueTracks} tracks`, a.qualifiedPlays, Math.round(a.listenedMs / 60_000), ''].map(escapeCsvCell).join(','));
  });
  snapshot.topAlbums.slice(0, 50).forEach((al, idx) => {
    lines.push(['top_album', idx + 1, al.albumTitle, al.artistName ?? '', al.qualifiedPlays, Math.round(al.listenedMs / 60_000), ''].map(escapeCsvCell).join(','));
  });
  snapshot.topGenres.slice(0, 30).forEach((g, idx) => {
    lines.push(['top_genre', idx + 1, g.genre, `${g.pctOfTaggedMs}%`, g.qualifiedPlays, Math.round(g.listenedMs / 60_000), ''].map(escapeCsvCell).join(','));
  });
  lines.push(['audiophile', '', 'Lossless %', `${snapshot.audiophile.losslessPct}%`, '', Math.round(snapshot.audiophile.losslessMs / 60_000), `Hi-Res=${snapshot.audiophile.hiResPctOfTotal}%`].map(escapeCsvCell).join(','));
  return '\uFEFF' + lines.join('\r\n');
}
