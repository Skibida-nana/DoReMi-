import type {
  ListeningOutputMode,
  ListeningPlaybackEngine,
  ListeningSourceType,
} from '../types/listening-history';

export type RecapPeriodType = 'monthly' | 'seasonal' | 'yearly' | 'custom' | 'all-time';

export interface RecapPeriodQuery {
  type: RecapPeriodType;
  year?: number;
  month?: number; // 1..12
  quarter?: 1 | 2 | 3 | 4;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export interface RecapResolvedPeriod {
  type: RecapPeriodType;
  periodKey: string;
  label: string;
  labelVi: string;
  startDate: string; // YYYY-MM-DD inclusive
  endDate: string; // YYYY-MM-DD inclusive
  startAtMs: number; // inclusive
  endAtMsExclusive: number; // exclusive
  calendarDays: number;
  isPartialPeriod: boolean;
  isYearToDate: boolean;
}

export interface RecapDataCoverage {
  earliestAtMs: number | null;
  latestAtMs: number | null;
  earliestDate: string | null;
  latestDate: string | null;
  v11EventCount: number;
  legacyBackfillCount: number;
  totalEventsInPeriod: number;
  isIncompleteCoverage: boolean;
  metadataCompleteness: {
    artistPct: number;
    albumPct: number;
    genrePct: number;
    releaseYearPct: number;
    codecPct: number;
  };
  limitations: string[];
}

export interface RecapCoreMetrics {
  totalListenedMs: number;
  totalMinutes: number;
  totalHours: number;
  qualifiedPlays: number;
  playbackAttempts: number;
  uniqueTracks: number;
  uniqueArtists: number;
  uniqueAlbums: number;
  activeDays: number;
  calendarDaysInPeriod: number;
  avgDailyMsActiveDays: number;
  avgDailyMsCalendarDays: number;
  longestSessionMs: number;
  longestStreakDays: number;
  mostActiveDate: string | null;
  mostActiveDateMs: number;
  mostActiveMonth: string | null;
  mostActiveMonthMs: number;
  mostActiveHour: number | null;
  mostActiveHourMs: number;
  mostRepeatedTrack: RecapTrackRankItem | null;
}

export interface RecapTrackRankItem {
  canonicalTrackId: string;
  sourceTrackId: string;
  title: string;
  artist: string;
  album: string | null;
  sourceType: ListeningSourceType;
  qualifiedPlays: number;
  playbackAttempts: number;
  listenedMs: number;
  repeatCount: number;
  artworkTrackId: string;
  isHiRes: boolean;
  isLossless: boolean;
  available: boolean;
}

export interface RecapArtistRankItem {
  artistKey: string;
  artistName: string;
  qualifiedPlays: number;
  listenedMs: number;
  uniqueTracks: number;
  artworkTrackId: string | null;
}

export interface RecapAlbumRankItem {
  albumKey: string;
  albumTitle: string;
  artistName: string | null;
  qualifiedPlays: number;
  listenedMs: number;
  uniqueTracks: number;
  artworkTrackId: string | null;
}

export interface RecapGenreRankItem {
  genre: string;
  qualifiedPlays: number;
  listenedMs: number;
  pctOfTaggedMs: number;
}

export interface RecapMoodRankItem {
  mood: string;
  qualifiedPlays: number;
  listenedMs: number;
}

export interface RecapHabitMetrics {
  timeOfDay: {
    morningMs: number; // 06:00 - 11:59
    afternoonMs: number; // 12:00 - 17:59
    eveningMs: number; // 18:00 - 22:59
    lateNightMs: number; // 23:00 - 05:59
  };
  weekdayMs: number;
  weekendMs: number;
  repeatRatio: number; // qualifiedPlays / max(1, uniqueTracks)
  artistConcentrationPct: number; // top 1 artist ms / total ms
  albumExplorationRatio: number; // uniqueAlbums / max(1, uniqueTracks)
  trackDiversityRatio: number; // uniqueTracks / max(1, qualifiedPlays)
  hourlyDistributionMs: number[]; // length 24
  weekdayDistributionMs: number[]; // length 7 (0=Sun..6=Sat)
}

export interface RecapDecadeItem {
  decade: number;
  listenedMs: number;
  qualifiedPlays: number;
}

export interface RecapDiscoveryMetrics {
  newlyEncounteredTracks: number;
  newlyEncounteredArtists: number;
  newlyEncounteredAlbums: number;
  artistDiversityCount: number;
  genreDiversityCount: number;
  topDecade: RecapDecadeItem | null;
  decadeDistribution: RecapDecadeItem[];
  coverageSufficient: boolean;
}

export interface RecapDistributionItem {
  key: string;
  label: string;
  listenedMs: number;
  qualifiedPlays: number;
  pct: number;
}

export interface RecapAudiophileMetrics {
  losslessMs: number;
  lossyMs: number;
  unknownQualityMs: number;
  hiResMs: number;
  losslessPct: number;
  lossyPct: number;
  unknownQualityPct: number;
  hiResPctOfTotal: number;
  topCodec: string | null;
  topSampleRateHz: number | null;
  topOutputMode: ListeningOutputMode | null;
  codecDistribution: RecapDistributionItem[];
  containerDistribution: RecapDistributionItem[];
  sampleRateDistribution: RecapDistributionItem[];
  bitDepthDistribution: RecapDistributionItem[];
  outputModeDistribution: RecapDistributionItem[];
  outputDeviceDistribution: RecapDistributionItem[];
  engineDistribution: Array<{
    engine: ListeningPlaybackEngine;
    listenedMs: number;
    qualifiedPlays: number;
    pct: number;
  }>;
  sourceDistribution: Array<{
    sourceType: ListeningSourceType;
    listenedMs: number;
    qualifiedPlays: number;
    pct: number;
  }>;
  verifiedBitPerfectMs: number;
  verifiedBitPerfectPlays: number;
  unverifiedOutputMs: number;
  dspActiveMs: number;
  dspInactiveMs: number;
  dspUnknownMs: number;
}

export interface RecapStatisticsResult {
  period: RecapResolvedPeriod;
  coverage: RecapDataCoverage;
  core: RecapCoreMetrics;
  habits: RecapHabitMetrics;
  discovery: RecapDiscoveryMetrics;
  audiophile: RecapAudiophileMetrics;
  topTracks: RecapTrackRankItem[];
  topArtists: RecapArtistRankItem[];
  topAlbums: RecapAlbumRankItem[];
  topGenres: RecapGenreRankItem[];
  topMoods: RecapMoodRankItem[];
}

export type ListeningPersonalityId =
  | 'explorer'
  | 'loyalist'
  | 'album-collector'
  | 'repeater'
  | 'night-listener'
  | 'genre-nomad'
  | 'audiophile'
  | 'all-rounder';

export interface ListeningPersonalityResult {
  eligible: boolean;
  id: ListeningPersonalityId | null;
  title: string;
  titleVi: string;
  tagline: string;
  explanation: string;
  scoreBreakdown: Record<string, number>;
  minimumThresholds: {
    minQualifiedPlays: 10;
    minMinutes: 60;
  };
}

export type RecapStoryType =
  | 'cover'
  | 'year-in-review'
  | 'total-time'
  | 'qualified-plays'
  | 'number-one-track'
  | 'top-tracks'
  | 'number-one-artist'
  | 'top-artists'
  | 'top-albums'
  | 'top-genres'
  | 'top-moods'
  | 'music-discovery'
  | 'most-repeated'
  | 'listening-streak'
  | 'listening-habits'
  | 'listening-personality'
  | 'audiophile-recap'
  | 'sources-devices'
  | 'recap-playlist'
  | 'final-summary';

export type RecapAccentVariant =
  | 'burnt-orange'
  | 'crimson'
  | 'gold'
  | 'slate-blue'
  | 'lavender'
  | 'sage';

export interface RecapStoryCard {
  id: string;
  type: RecapStoryType;
  index: number;
  total: number;
  eyebrow: string;
  heading: string;
  subtitle: string;
  accentVariant: RecapAccentVariant;
  eligibilityMet: boolean;
  exportEligible: boolean;
  artworkTrackIds: string[];
  metricPayload: Record<string, string | number | boolean | null>;
  rankingPayload?: Array<{
    rank: number;
    title: string;
    subtitle?: string | null;
    valueLabel: string;
    artworkTrackId?: string | null;
  }>;
}

export type RecapSmartPlaylistKind =
  | 'top-songs'
  | 'top-100'
  | 'monthly-favorites'
  | 'seasonal-favorites'
  | 'yearly-favorites'
  | 'most-repeated'
  | 'artist-favorites'
  | 'high-fidelity-favorites'
  | 'recap-soundtrack';

export interface RecapPlaylistDefinition {
  kind: RecapSmartPlaylistKind;
  name: string;
  description: string;
  trackIds: string[];
  unavailableSkippedCount: number;
}

export interface RecapSnapshot {
  recapId: string;
  schemaVersion: number;
  engineVersion: string;
  generatedAt: string;
  period: RecapResolvedPeriod;
  coverage: RecapDataCoverage;
  core: RecapCoreMetrics;
  habits: RecapHabitMetrics;
  discovery: RecapDiscoveryMetrics;
  audiophile: RecapAudiophileMetrics;
  topTracks: RecapTrackRankItem[];
  topArtists: RecapArtistRankItem[];
  topAlbums: RecapAlbumRankItem[];
  topGenres: RecapGenreRankItem[];
  topMoods: RecapMoodRankItem[];
  personality: ListeningPersonalityResult;
  stories: RecapStoryCard[];
  playlistDefinitions: RecapPlaylistDefinition[];
  isSyntheticPreview?: boolean;
}

export interface RecapArchiveSummary {
  id: string;
  periodType: RecapPeriodType;
  periodKey: string;
  labelVi: string;
  generatedAt: string;
  totalMinutes: number;
  qualifiedPlays: number;
  isPartialPeriod: boolean;
}

export type RecapExportImageFormat = 'png-vertical' | 'png-square' | 'png-landscape';
export type RecapExportDataFormat = 'json' | 'csv';
