import type Database from 'better-sqlite3';
import type {
  ListeningEventInput,
  ListeningEventRecordResult,
  ListeningHistoryDiagnosticRow,
  ListeningHistoryDiagnosticsSnapshot,
  ListeningOutputMode,
  ListeningPlaybackEngine,
  ListeningPrivacyState,
  ListeningSourceType,
  StoredListeningEvent,
} from '../../shared/types/listening-history';
import {
  isQualifiedPlay,
  splitListeningIntoLocalBuckets,
} from '../../shared/utils/statistics-engine';

const PRIVATE_LISTENING_PREF_KEY = 'ecu.private_listening.v1';

const VALID_SOURCE_TYPES = new Set<ListeningSourceType>([
  'local',
  'lan',
  'remote-https',
  'gdrive',
  'unknown',
]);

const VALID_ENGINES = new Set<ListeningPlaybackEngine>(['webaudio', 'native', 'unknown']);

const VALID_OUTPUT_MODES = new Set<ListeningOutputMode>([
  'webaudio-shared',
  'wasapi-shared',
  'wasapi-exclusive',
  'unknown',
]);

interface ExistingEventRow {
  actual_listened_ms: number;
  ended_at_ms: number;
  qualified_play: number;
  is_finalized: number;
}

export class ListeningHistoryService {
  private readonly db: Database.Database;

  constructor(options: { db: Database.Database }) {
    this.db = options.db;
  }

  getPrivacyState(): ListeningPrivacyState {
    let ecuEnabled = false;
    let ecuUpdatedAt: string | null = null;
    const row = this.db
      .prepare('SELECT value_json, updated_at FROM app_preferences WHERE key = ?')
      .get(PRIVATE_LISTENING_PREF_KEY) as
      | { value_json: string; updated_at: string }
      | undefined;

    if (row) {
      try {
        const parsed = JSON.parse(row.value_json) as { enabled?: boolean };
        ecuEnabled = Boolean(parsed.enabled);
        ecuUpdatedAt = row.updated_at ?? null;
      } catch {
        // ignore malformed json
      }
    }

    let legacyOptOut = false;
    let legacyUpdatedAt: string | null = null;
    const legacyPref = this.db
      .prepare('SELECT value_json, updated_at FROM app_preferences WHERE key = ?')
      .get('personalization') as
      | { value_json: string; updated_at: string }
      | undefined;
    if (legacyPref) {
      try {
        const parsed = JSON.parse(legacyPref.value_json) as {
          historyPersonalizationEnabled?: boolean;
        };
        if (parsed.historyPersonalizationEnabled === false) {
          legacyOptOut = true;
          legacyUpdatedAt = legacyPref.updated_at ?? null;
        }
      } catch {
        // Ignore malformed legacy pref
      }
    }

    return {
      privateListeningEnabled: ecuEnabled || legacyOptOut,
      updatedAt: legacyOptOut ? (legacyUpdatedAt ?? ecuUpdatedAt) : ecuUpdatedAt,
    };
  }

  isPrivateListeningEnabled(): boolean {
    return this.getPrivacyState().privateListeningEnabled;
  }

  setPrivateListeningEnabled(enabled: boolean): ListeningPrivacyState {
    const nowIso = new Date().toISOString();
    const valueJson = JSON.stringify({ enabled: Boolean(enabled) });
    this.db
      .prepare(
        `INSERT INTO app_preferences (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = excluded.updated_at`,
      )
      .run(PRIVATE_LISTENING_PREF_KEY, valueJson, nowIso);

    return {
      privateListeningEnabled: Boolean(enabled),
      updatedAt: nowIso,
    };
  }

  /**
   * Idempotently persists or updates a v11 listening event.
   * Enforces Private Listening in Main, rejects stale/regressive out-of-order checkpoints,
   * and splits cross-midnight active intervals into `listening_event_daily_buckets`.
   */
  recordEvent(input: ListeningEventInput): ListeningEventRecordResult {
    if (this.isPrivateListeningEnabled()) {
      return {
        recorded: false,
        qualifiedPlay: false,
        suppressedByPrivacy: true,
        ignoredStale: false,
      };
    }

    if (!input.eventId || !input.canonicalTrackId || !input.sourceTrackId) {
      throw new Error('eventId, canonicalTrackId, and sourceTrackId are required.');
    }

    const safeListenedMs = Math.max(0, Math.round(input.actualListenedMs));
    const safeStartedAt = Math.round(input.startedAtMs);
    const safeEndedAt = Math.max(safeStartedAt, Math.round(input.endedAtMs));

    if (input.activeIntervals !== undefined) {
      if (!Array.isArray(input.activeIntervals) || input.activeIntervals.length > 500) {
        throw new Error('activeIntervals must be a bounded array.');
      }
      for (const seg of input.activeIntervals) {
        if (
          !seg ||
          typeof seg.startMs !== 'number' ||
          typeof seg.endMs !== 'number' ||
          !Number.isFinite(seg.startMs) ||
          !Number.isFinite(seg.endMs) ||
          seg.endMs < seg.startMs ||
          seg.startMs < safeStartedAt ||
          seg.endMs > safeEndedAt
        ) {
          throw new Error('activeIntervals entry is out of event window bounds.');
        }
      }
    }
    const safeDurationMs =
      typeof input.trackDurationMs === 'number' && Number.isFinite(input.trackDurationMs)
        ? Math.max(0, Math.round(input.trackDurationMs))
        : null;
    const isFinalizedInt = input.isFinalized ? 1 : 0;

    const sourceType: ListeningSourceType = VALID_SOURCE_TYPES.has(input.sourceType)
      ? input.sourceType
      : 'unknown';
    const playbackEngine: ListeningPlaybackEngine =
      input.playbackEngine && VALID_ENGINES.has(input.playbackEngine)
        ? input.playbackEngine
        : 'unknown';
    const outputMode: ListeningOutputMode =
      input.outputMode && VALID_OUTPUT_MODES.has(input.outputMode)
        ? input.outputMode
        : 'unknown';

    const existing = this.db
      .prepare(
        'SELECT actual_listened_ms, ended_at_ms, qualified_play, is_finalized FROM listening_events WHERE id = ?',
      )
      .get(input.eventId) as ExistingEventRow | undefined;

    if (existing) {
      // Finalized is terminal: never mutate after finalization
      if (existing.is_finalized === 1) {
        return {
          recorded: false,
          qualifiedPlay: Boolean(existing.qualified_play),
          suppressedByPrivacy: false,
          ignoredStale: true,
        };
      }
      const regressiveDuration = safeListenedMs < existing.actual_listened_ms;
      const staleEqualOpen =
        isFinalizedInt === 0 &&
        safeListenedMs === existing.actual_listened_ms &&
        safeEndedAt <= existing.ended_at_ms;
      if (regressiveDuration || staleEqualOpen) {
        return {
          recorded: false,
          qualifiedPlay: Boolean(existing.qualified_play),
          suppressedByPrivacy: false,
          ignoredStale: true,
        };
      }
    }

    // Server-side bit-perfect honesty: never persist true without native + exclusive + dspBypassed
    const sanitizedBitPerfect: number | null =
      input.bitPerfectVerified === true
        ? playbackEngine === 'native' &&
          outputMode === 'wasapi-exclusive' &&
          input.dspActive === false
          ? 1
          : null
        : input.bitPerfectVerified === false
          ? 0
          : null;

    const qualified = isQualifiedPlay(safeListenedMs, safeDurationMs);
    const completionPct =
      safeDurationMs && safeDurationMs > 0
        ? Math.min(1, Math.max(0, safeListenedMs / safeDurationMs))
        : null;
    const nowIso = new Date().toISOString();

    const buckets = splitListeningIntoLocalBuckets({
      startedAtMs: safeStartedAt,
      endedAtMs: safeEndedAt,
      listenedMs: safeListenedMs,
      activeIntervals: input.activeIntervals,
    });

    const writeTx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO listening_events (
            id, schema_version, playback_session_id, device_id,
            canonical_track_id, source_track_id, source_type,
            track_title_snapshot, artist_snapshot, album_snapshot, genre_snapshot, release_year,
            started_at_ms, ended_at_ms, actual_listened_ms, track_duration_ms,
            qualified_play, completion_pct, skip_reason, seek_count, repeat_count,
            shuffle_active, tz_offset_min, active_intervals_json,
            source_codec, source_container, source_sample_rate_hz, source_bit_depth, source_channels,
            playback_engine, output_mode, output_sample_rate_hz, output_bit_depth, output_device_name,
            dsp_active, bit_perfect_verified, provenance, is_finalized, created_at, updated_at
          ) VALUES (
            ?, 1, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, 'ecu-v11', ?, ?, ?
          )
          ON CONFLICT(id) DO UPDATE SET
            ended_at_ms = MAX(listening_events.ended_at_ms, excluded.ended_at_ms),
            actual_listened_ms = MAX(listening_events.actual_listened_ms, excluded.actual_listened_ms),
            qualified_play = MAX(listening_events.qualified_play, excluded.qualified_play),
            completion_pct = COALESCE(excluded.completion_pct, listening_events.completion_pct),
            skip_reason = COALESCE(excluded.skip_reason, listening_events.skip_reason),
            seek_count = MAX(listening_events.seek_count, excluded.seek_count),
            repeat_count = MAX(listening_events.repeat_count, excluded.repeat_count),
            active_intervals_json = COALESCE(excluded.active_intervals_json, listening_events.active_intervals_json),
            playback_engine = CASE WHEN excluded.playback_engine != 'unknown' THEN excluded.playback_engine ELSE listening_events.playback_engine END,
            output_mode = CASE WHEN excluded.output_mode != 'unknown' THEN excluded.output_mode ELSE listening_events.output_mode END,
            output_sample_rate_hz = COALESCE(excluded.output_sample_rate_hz, listening_events.output_sample_rate_hz),
            output_bit_depth = COALESCE(excluded.output_bit_depth, listening_events.output_bit_depth),
            output_device_name = COALESCE(excluded.output_device_name, listening_events.output_device_name),
            dsp_active = COALESCE(excluded.dsp_active, listening_events.dsp_active),
            bit_perfect_verified = excluded.bit_perfect_verified,
            is_finalized = MAX(listening_events.is_finalized, excluded.is_finalized),
            updated_at = excluded.updated_at`,
        )
        .run(
          input.eventId,
          input.playbackSessionId || input.eventId,
          input.deviceId || 'windows-desktop',
          input.canonicalTrackId,
          input.sourceTrackId,
          sourceType,
          input.trackTitle || 'Bài hát chưa đặt tên',
          input.artist ?? null,
          input.album ?? null,
          input.genre ?? null,
          input.releaseYear ?? null,
          safeStartedAt,
          safeEndedAt,
          safeListenedMs,
          safeDurationMs,
          qualified ? 1 : 0,
          completionPct,
          input.skipReason ?? null,
          Math.max(0, Math.round(input.seekCount ?? 0)),
          Math.max(0, Math.round(input.repeatCount ?? 0)),
          input.shuffleActive === undefined || input.shuffleActive === null
            ? null
            : input.shuffleActive
              ? 1
              : 0,
          input.tzOffsetMin ?? -new Date(safeStartedAt).getTimezoneOffset(),
          input.activeIntervals ? JSON.stringify(input.activeIntervals) : null,
          input.sourceCodec ?? null,
          input.sourceContainer ?? null,
          input.sourceSampleRateHz ?? null,
          input.sourceBitDepth ?? null,
          input.sourceChannels ?? null,
          playbackEngine,
          outputMode,
          input.outputSampleRateHz ?? null,
          input.outputBitDepth ?? null,
          input.outputDeviceName ?? null,
          input.dspActive === undefined || input.dspActive === null
            ? null
            : input.dspActive
              ? 1
              : 0,
          sanitizedBitPerfect,
          isFinalizedInt,
          nowIso,
          nowIso,
        );

      this.db
        .prepare('DELETE FROM listening_event_daily_buckets WHERE event_id = ?')
        .run(input.eventId);

      const insertBucket = this.db.prepare(
        `INSERT INTO listening_event_daily_buckets (event_id, local_date, local_hour, listened_ms)
         VALUES (?, ?, ?, ?)`,
      );
      for (const bucket of buckets) {
        insertBucket.run(input.eventId, bucket.localDate, bucket.localHour, bucket.listenedMs);
      }
    });

    writeTx();

    return {
      recorded: true,
      qualifiedPlay: qualified,
      suppressedByPrivacy: false,
      ignoredStale: false,
    };
  }

  getDiagnosticsSnapshot(limit = 25): ListeningHistoryDiagnosticsSnapshot {
    const safeLimit = Math.max(1, Math.min(100, Math.round(limit)));
    const counts = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total,
           SUM(CASE WHEN provenance = 'ecu-v11' THEN 1 ELSE 0 END) AS ecu_count,
           SUM(CASE WHEN provenance = 'legacy-v3-backfill' THEN 1 ELSE 0 END) AS legacy_count,
           MIN(started_at_ms) AS earliest_ms,
           MAX(ended_at_ms) AS latest_ms
         FROM listening_events`,
      )
      .get() as {
      total: number;
      ecu_count: number | null;
      legacy_count: number | null;
      earliest_ms: number | null;
      latest_ms: number | null;
    };

    const rows = this.db
      .prepare(
        `SELECT
           id, playback_session_id, track_title_snapshot, artist_snapshot,
           source_type, playback_engine, actual_listened_ms, track_duration_ms,
           qualified_play, is_finalized, provenance,
           source_codec, source_sample_rate_hz, source_bit_depth,
           output_mode, output_sample_rate_hz, output_bit_depth, bit_perfect_verified,
           started_at_ms, ended_at_ms
         FROM listening_events
         ORDER BY ended_at_ms DESC, updated_at DESC
         LIMIT ?`,
      )
      .all(safeLimit) as Array<{
      id: string;
      playback_session_id: string;
      track_title_snapshot: string;
      artist_snapshot: string | null;
      source_type: ListeningSourceType;
      playback_engine: ListeningPlaybackEngine;
      actual_listened_ms: number;
      track_duration_ms: number | null;
      qualified_play: number;
      is_finalized: number;
      provenance: 'ecu-v11' | 'legacy-v3-backfill';
      source_codec: string | null;
      source_sample_rate_hz: number | null;
      source_bit_depth: number | null;
      output_mode: ListeningOutputMode;
      output_sample_rate_hz: number | null;
      output_bit_depth: number | null;
      bit_perfect_verified: number | null;
      started_at_ms: number;
      ended_at_ms: number;
    }>;

    const recentEvents: ListeningHistoryDiagnosticRow[] = rows.map((row) => ({
      eventId: row.id,
      playbackSessionId: row.playback_session_id,
      trackTitle: row.track_title_snapshot,
      artist: row.artist_snapshot,
      sourceType: row.source_type,
      playbackEngine: row.playback_engine,
      actualListenedMs: row.actual_listened_ms,
      trackDurationMs: row.track_duration_ms,
      qualifiedPlay: row.qualified_play === 1,
      isFinalized: row.is_finalized === 1,
      provenance: row.provenance,
      sourceCodec: row.source_codec,
      sourceSampleRateHz: row.source_sample_rate_hz,
      sourceBitDepth: row.source_bit_depth,
      outputMode: row.output_mode,
      outputSampleRateHz: row.output_sample_rate_hz,
      outputBitDepth: row.output_bit_depth,
      bitPerfectVerified:
        row.bit_perfect_verified === null ? null : row.bit_perfect_verified === 1,
      startedAtMs: row.started_at_ms,
      endedAtMs: row.ended_at_ms,
    }));

    return {
      privateListeningEnabled: this.isPrivateListeningEnabled(),
      totalEventsCount: Number(counts?.total ?? 0),
      ecuV11EventsCount: Number(counts?.ecu_count ?? 0),
      legacyBackfillCount: Number(counts?.legacy_count ?? 0),
      earliestEventAtMs: counts?.earliest_ms ?? null,
      latestEventAtMs: counts?.latest_ms ?? null,
      recentEvents,
    };
  }

  clearHistory(scope: 'all' | { startMs: number; endMs: number }): {
    deletedEvents: number;
    invalidatedArchives: number;
  } {
    return this.db.transaction(() => {
      if (scope === 'all') {
        const res = this.db.prepare('DELETE FROM listening_events').run();
        this.db.prepare('DELETE FROM listening_sessions').run();
        const arch = this.db.prepare('DELETE FROM recap_archives').run();
        return {
          deletedEvents: res.changes,
          invalidatedArchives: arch.changes,
        };
      }
      const res = this.db
        .prepare('DELETE FROM listening_events WHERE started_at_ms >= ? AND started_at_ms <= ?')
        .run(Math.round(scope.startMs), Math.round(scope.endMs));
      this.db
        .prepare('DELETE FROM listening_sessions WHERE started_at_ms >= ? AND started_at_ms <= ?')
        .run(Math.round(scope.startMs), Math.round(scope.endMs));
      const arch = this.db.prepare('DELETE FROM recap_archives').run();
      return {
        deletedEvents: res.changes,
        invalidatedArchives: arch.changes,
      };
    })();
  }

  /**
   * Lists stored events ordered chronologically (used by Statistics & tests).
   */
  listEvents(): StoredListeningEvent[] {
    const rows = this.db
      .prepare('SELECT * FROM listening_events ORDER BY started_at_ms ASC')
      .all() as Array<Record<string, unknown>>;

    return rows.map((row) => {
      let activeIntervals: Array<{ startMs: number; endMs: number }> | undefined;
      if (typeof row.active_intervals_json === 'string') {
        try {
          activeIntervals = JSON.parse(row.active_intervals_json);
        } catch {
          activeIntervals = undefined;
        }
      }
      return {
        eventId: String(row.id),
        schemaVersion: Number(row.schema_version ?? 1),
        playbackSessionId: String(row.playback_session_id),
        deviceId: String(row.device_id),
        canonicalTrackId: String(row.canonical_track_id),
        sourceTrackId: String(row.source_track_id),
        sourceType: (row.source_type as ListeningSourceType) ?? 'unknown',
        trackTitle: String(row.track_title_snapshot),
        artist: (row.artist_snapshot as string | null) ?? null,
        album: (row.album_snapshot as string | null) ?? null,
        genre: (row.genre_snapshot as string | null) ?? null,
        releaseYear: (row.release_year as number | null) ?? null,
        startedAtMs: Number(row.started_at_ms),
        endedAtMs: Number(row.ended_at_ms),
        actualListenedMs: Number(row.actual_listened_ms),
        trackDurationMs: (row.track_duration_ms as number | null) ?? null,
        qualifiedPlay: Number(row.qualified_play) === 1,
        completionPct: (row.completion_pct as number | null) ?? null,
        skipReason: (row.skip_reason as ListeningEventInput['skipReason']) ?? null,
        seekCount: Number(row.seek_count ?? 0),
        repeatCount: Number(row.repeat_count ?? 0),
        shuffleActive:
          row.shuffle_active === null || row.shuffle_active === undefined
            ? null
            : Number(row.shuffle_active) === 1,
        tzOffsetMin: (row.tz_offset_min as number | null) ?? null,
        activeIntervals,
        sourceCodec: (row.source_codec as string | null) ?? null,
        sourceContainer: (row.source_container as string | null) ?? null,
        sourceSampleRateHz: (row.source_sample_rate_hz as number | null) ?? null,
        sourceBitDepth: (row.source_bit_depth as number | null) ?? null,
        sourceChannels: (row.source_channels as number | null) ?? null,
        playbackEngine: (row.playback_engine as ListeningPlaybackEngine) ?? 'unknown',
        outputMode: (row.output_mode as ListeningOutputMode) ?? 'unknown',
        outputSampleRateHz: (row.output_sample_rate_hz as number | null) ?? null,
        outputBitDepth: (row.output_bit_depth as number | null) ?? null,
        outputDeviceName: (row.output_device_name as string | null) ?? null,
        dspActive:
          row.dsp_active === null || row.dsp_active === undefined
            ? null
            : Number(row.dsp_active) === 1,
        bitPerfectVerified:
          row.bit_perfect_verified === null || row.bit_perfect_verified === undefined
            ? null
            : Number(row.bit_perfect_verified) === 1,
        provenance:
          row.provenance === 'legacy-v3-backfill' ? 'legacy-v3-backfill' : 'ecu-v11',
        isFinalized: Number(row.is_finalized) === 1,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
      };
    });
  }
}
