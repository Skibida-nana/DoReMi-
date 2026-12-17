export type ListeningSourceType =
  | 'local'
  | 'lan'
  | 'remote-https'
  | 'gdrive'
  | 'unknown';

export type ListeningPlaybackEngine = 'webaudio' | 'native' | 'unknown';

export type ListeningOutputMode =
  | 'webaudio-shared'
  | 'wasapi-shared'
  | 'wasapi-exclusive'
  | 'unknown';

export type ListeningSkipReason =
  | 'completed'
  | 'user-next'
  | 'user-previous'
  | 'user-select'
  | 'user-stop'
  | 'app-shutdown'
  | 'error'
  | 'private-mode'
  | 'device-switch'
  | null;

export interface ListeningEventInput {
  eventId: string;
  playbackSessionId: string;
  deviceId: string;
  canonicalTrackId: string;
  sourceTrackId: string;
  sourceType: ListeningSourceType;
  trackTitle: string;
  artist: string | null;
  album: string | null;
  genre: string | null;
  releaseYear: number | null;
  startedAtMs: number;
  endedAtMs: number;
  /** Actual confirmed active playback milliseconds (excludes pause, buffering, seek, retry) */
  actualListenedMs: number;
  trackDurationMs: number | null;
  skipReason?: ListeningSkipReason;
  seekCount?: number;
  repeatCount?: number;
  shuffleActive?: boolean | null;
  tzOffsetMin?: number | null;
  activeIntervals?: Array<{ startMs: number; endMs: number }>;
  sourceCodec?: string | null;
  sourceContainer?: string | null;
  sourceSampleRateHz?: number | null;
  sourceBitDepth?: number | null;
  sourceChannels?: number | null;
  playbackEngine?: ListeningPlaybackEngine;
  outputMode?: ListeningOutputMode;
  outputSampleRateHz?: number | null;
  outputBitDepth?: number | null;
  outputDeviceName?: string | null;
  dspActive?: boolean | null;
  bitPerfectVerified?: boolean | null;
  isFinalized?: boolean;
}

export interface StoredListeningEvent extends ListeningEventInput {
  schemaVersion: number;
  qualifiedPlay: boolean;
  completionPct: number | null;
  provenance: 'ecu-v11' | 'legacy-v3-backfill';
  createdAt: string;
  updatedAt: string;
}

export interface ListeningEventRecordResult {
  recorded: boolean;
  qualifiedPlay: boolean;
  suppressedByPrivacy: boolean;
  ignoredStale: boolean;
}

export interface ListeningPrivacyState {
  privateListeningEnabled: boolean;
  updatedAt: string | null;
}

export interface ListeningHistoryDiagnosticRow {
  eventId: string;
  playbackSessionId: string;
  trackTitle: string;
  artist: string | null;
  sourceType: ListeningSourceType;
  playbackEngine: ListeningPlaybackEngine;
  actualListenedMs: number;
  trackDurationMs: number | null;
  qualifiedPlay: boolean;
  isFinalized: boolean;
  provenance: 'ecu-v11' | 'legacy-v3-backfill';
  sourceCodec: string | null;
  sourceSampleRateHz: number | null;
  sourceBitDepth: number | null;
  outputMode: ListeningOutputMode;
  outputSampleRateHz: number | null;
  outputBitDepth: number | null;
  bitPerfectVerified: boolean | null;
  startedAtMs: number;
  endedAtMs: number;
}

export interface ListeningHistoryDiagnosticsSnapshot {
  privateListeningEnabled: boolean;
  totalEventsCount: number;
  ecuV11EventsCount: number;
  legacyBackfillCount: number;
  earliestEventAtMs: number | null;
  latestEventAtMs: number | null;
  recentEvents: ListeningHistoryDiagnosticRow[];
}
