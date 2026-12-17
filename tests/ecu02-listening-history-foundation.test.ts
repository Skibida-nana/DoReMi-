import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { openLibraryDatabase } from '../src/main/database/connection';
import {
  createVerifiedSyncDatabaseBackup,
  restoreDatabaseBackupSafely,
} from '../src/main/database/integrity';
import { MIGRATIONS } from '../src/main/database/migrations';
import { TrackRepository } from '../src/main/database/track-repository';
import { ListeningHistoryService } from '../src/main/services/listening-history-service';
import { StatisticsService } from '../src/main/services/statistics-service';
import {
  assertIsolatedFromStableUserData,
  resolveEcuIsolatedUserDataPath,
  resolveSafeUserDataPath,
} from '../src/main/utils/user-data-path';
import { AudioEngine, type AudioElementLike } from '../src/renderer/src/player/audio-engine';
import type { ListeningEventInput } from '../src/shared/types/listening-history';
import type { TrackRecord } from '../src/shared/types/track';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createPopulatedV10Db(dbPath: string): void {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  const insertMig = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
  );
  const now = '2026-12-01T10:00:00.000Z';
  for (const m of MIGRATIONS.filter((item) => item.version <= 10)) {
    m.up(db);
    insertMig.run(m.version, m.name, now);
  }

  db.prepare(
    `INSERT INTO tracks (
      id, original_path, normalized_path, title, artist, album, duration_ms,
      codec, container, sample_rate_hz, bit_depth, bitrate_bps, file_size_bytes,
      modified_at_ms, status, added_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)`,
  ).run(
    't-v10-1',
    'C:\\Music\\Track1.flac',
    'c:\\music\\track1.flac',
    'Diễm Xưa',
    'Trịnh Công Sơn',
    'Tuyển Tập',
    240000,
    'FLAC',
    'FLAC',
    96000,
    24,
    2400000,
    45000000,
    1700000000000,
    now,
    now,
  );

  db.prepare('INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)').run(
    'pl-1',
    'Nhạc Trịnh',
    now,
    now,
  );
  db.prepare(
    'INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at) VALUES (?, ?, ?, ?)',
  ).run('pl-1', 't-v10-1', 0, now);
  db.prepare('INSERT INTO favorites (track_id, added_at) VALUES (?, ?)').run('t-v10-1', now);

  db.prepare(
    `INSERT INTO listening_sessions (
      id, track_id, track_title_snapshot, artist_snapshot, album_snapshot,
      duration_ms, started_at_ms, ended_at_ms, listened_ms, qualified_play,
      active_intervals_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    'ls-legacy-1',
    't-v10-1',
    'Diễm Xưa',
    'Trịnh Công Sơn',
    'Tuyển Tập',
    240000,
    1764580000000,
    1764580120000,
    120000,
    1,
    JSON.stringify([{ startMs: 1764580000000, endMs: 1764580120000 }]),
    now,
  );
  db.prepare(
    'INSERT INTO listening_daily_buckets (session_id, local_date, local_hour, listened_ms) VALUES (?, ?, ?, ?)',
  ).run('ls-legacy-1', '2025-12-01', 16, 120000);

  db.close();
}

type MutableAudioEl = { -readonly [K in keyof AudioElementLike]: AudioElementLike[K] };

function createFakeAudioElement(): MutableAudioEl & {
  fire(event: string): void;
} {
  const listeners = new Map<string, Array<() => void>>();
  const el: MutableAudioEl & { fire(event: string): void } = {
    src: '',
    currentTime: 0,
    duration: 240,
    volume: 1,
    muted: false,
    paused: true,
    ended: false,
    seeking: false,
    readyState: 4,
    preload: 'metadata',
    error: null,
    load() {},
    async play() {
      el.paused = false;
      el.ended = false;
      el.fire('loadedmetadata');
      el.fire('playing');
    },
    pause() {
      el.paused = true;
      el.fire('pause');
    },
    addEventListener(type: string, listener: () => void) {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
    removeEventListener(type: string, listener: () => void) {
      const list = listeners.get(type) ?? [];
      listeners.set(
        type,
        list.filter((fn) => fn !== listener),
      );
    },
    fire(event: string) {
      for (const fn of listeners.get(event) ?? []) {
        fn();
      }
    },
  };
  return el;
}

function makeTrack(overrides: Partial<TrackRecord> = {}): TrackRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    original_path: 'C:\\Music\\Sample.flac',
    normalized_path: 'c:\\music\\sample.flac',
    title: 'Sample Song',
    artist: 'Artist A',
    album: 'Album A',
    year: 2024,
    duration_ms: 240_000,
    codec: 'FLAC',
    container: 'FLAC',
    sample_rate_hz: 96_000,
    bit_depth: 24,
    bitrate_bps: 2_400_000,
    file_size_bytes: 30_000_000,
    modified_at_ms: 1700000000000,
    status: 'available',
    added_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

// ============================================================================
// A. Application Data Isolation
// ============================================================================
test('ECU-02.1: Isolates Dev, QA, and NOT_ECU_USER_DATA while rejecting Stable collisions', () => {
  const tempRoot = makeTempDir('ecu02-isolation-');
  try {
    const appData = path.join(tempRoot, 'AppData');
    fs.mkdirSync(path.join(appData, 'Lossless Player'), { recursive: true });

    const devRes = resolveEcuIsolatedUserDataPath({ mode: 'dev', appDataPath: appData });
    assert.equal(path.basename(devRes.targetUserDataPath), 'NOT-ECU-Dev');

    const qaRes = resolveEcuIsolatedUserDataPath({ mode: 'qa', appDataPath: appData });
    assert.equal(path.basename(qaRes.targetUserDataPath), 'NOT-ECU-QA');

    const customDir = path.join(tempRoot, 'CustomQA');
    const overrideRes = resolveEcuIsolatedUserDataPath({
      mode: 'qa',
      appDataPath: appData,
      explicitOverridePath: customDir,
    });
    assert.equal(path.resolve(overrideRes.targetUserDataPath), path.resolve(customDir));

    // Case-insensitive collision check (on Windows) and exact collision check
    assert.throws(
      () =>
        assertIsolatedFromStableUserData(
          path.join(appData, process.platform === 'win32' ? 'lossless player' : 'Lossless Player'),
          appData,
        ),
      /collides with/,
    );
    assert.throws(
      () => assertIsolatedFromStableUserData(path.join(appData, 'lossless-player'), appData),
      /collides with/,
    );
    assert.throws(
      () =>
        assertIsolatedFromStableUserData(
          path.join(appData, 'Lossless Player', 'nested-child'),
          appData,
        ),
      /collides with or is inside protected/,
    );
    assert.throws(() => assertIsolatedFromStableUserData('relative\\path', appData), /absolute/);

    // Stable packaged path helper remains intact
    const stablePackaged = resolveSafeUserDataPath({
      isPackaged: true,
      appDataPath: appData,
      currentUserDataPath: path.join(appData, 'NỐT'),
    });
    assert.equal(stablePackaged.shouldOverride, true);
    assert.equal(path.basename(stablePackaged.targetUserDataPath), 'Lossless Player');
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Best-effort Windows temp cleanup
    }
  }
});

// ============================================================================
// B. Verified SQLite Backup, Busy WAL, Migration v10 -> v11, & Recovery
// ============================================================================
test('ECU-02.2 & ECU-02.3: Verified VACUUM INTO backup with busy WAL, v10->v11 migration, and safe restore', () => {
  const tempRoot = makeTempDir('ecu02-sqlite-');
  try {
    const dbPath = path.join(tempRoot, 'library.db');
    createPopulatedV10Db(dbPath);

    // Simulate busy WAL with uncheckpointed committed write + concurrent reader
    const writer = new Database(dbPath);
    writer.pragma('journal_mode = WAL');
    const reader = new Database(dbPath, { readonly: true });
    writer
      .prepare('INSERT INTO app_preferences (key, value_json, updated_at) VALUES (?, ?, ?)')
      .run('ecu.wal.marker', JSON.stringify({ ok: true }), '2026-12-16T00:00:00.000Z');

    const snapshotPath = path.join(tempRoot, 'verified-v10-snapshot.db');
    const backup = createVerifiedSyncDatabaseBackup(writer, snapshotPath);
    assert.equal(backup.integrity.ok, true);
    assert.equal(backup.tableCounts.tracks, 1);
    assert.equal(backup.tableCounts.listening_sessions, 1);
    assert.equal(fs.existsSync(backup.provenancePath), true);

    reader.close();
    writer.close();

    // Verify snapshot contains WAL-committed row
    const verifySnap = new Database(snapshotPath, { readonly: true });
    const walRow = verifySnap
      .prepare('SELECT value_json FROM app_preferences WHERE key = ?')
      .get('ecu.wal.marker') as { value_json: string } | undefined;
    verifySnap.close();
    assert.ok(walRow);

    // Upgrade v10 -> v11 via openLibraryDatabase
    const conn = openLibraryDatabase(dbPath);
    try {
      assert.ok(conn.backupPath && fs.existsSync(conn.backupPath));
      assert.equal(conn.integrity.ok, true);

      const historyService = new ListeningHistoryService({ db: conn.db });
      const events = historyService.listEvents();
      assert.equal(events.length, 1);
      assert.equal(events[0].eventId, 'ls-legacy-1');
      assert.equal(events[0].provenance, 'legacy-v3-backfill');
      assert.equal(events[0].actualListenedMs, 120_000);
      assert.equal(events[0].bitPerfectVerified, null);
    } finally {
      conn.close();
    }

    // Re-open idempotently (no duplicate backfill, no redundant migration)
    const conn2 = openLibraryDatabase(dbPath);
    try {
      assert.equal(conn2.backupPath, null);
      const historyService2 = new ListeningHistoryService({ db: conn2.db });
      assert.equal(historyService2.listEvents().length, 1);
    } finally {
      conn2.close();
    }

    // Restore from verified v10 snapshot and verify rollback to v10
    const restoreRes = restoreDatabaseBackupSafely(snapshotPath, dbPath);
    assert.equal(restoreRes.integrity.ok, true);
    const restoredDb = new Database(dbPath, { readonly: true });
    const maxVer = restoredDb
      .prepare('SELECT MAX(version) AS v FROM schema_migrations')
      .get() as { v: number };
    restoredDb.close();
    assert.equal(maxVer.v, 10);
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Best-effort Windows temp cleanup
    }
  }
});

// ============================================================================
// C & D. Deterministic Duration (160s wall / 130s valid), Seek, Repeat, Source Attribution
// ============================================================================
test('ECU-02.5: Exact 160s wall / 130s valid listening duration, seek exclusion, short final interval & source attribution', async () => {
  let clockMs = 1_765_000_000_000;
  const fakeAudio = createFakeAudioElement();
  const recordedEvents: ListeningEventInput[] = [];

  const engine = new AudioEngine({
    createAudioElement: () => fakeAudio,
    createAudioContext: null,
    nowMs: () => clockMs,
    verifyTrack: async (trackId) => ({ trackId, exists: true, status: 'available' }),
    onListeningEvent: (ev) => recordedEvents.push(ev),
    externalTrackResolver: {
      ownsTrackId: (id) => id.startsWith('remote::'),
      getTrack: (id) =>
        id.startsWith('remote::')
          ? makeTrack({ id, original_path: '', normalized_path: '', title: 'Remote Song' })
          : null,
      resolveMediaUrl: (id) => `lossless-media://remote-track/${id}`,
      isTrackPlayable: () => true,
      getSourceType: () => 'remote-https',
    },
  });

  const localTrack = makeTrack();
  const remoteTrack = makeTrack({
    id: 'remote::host1::t2',
    original_path: '',
    normalized_path: '',
    title: 'Remote HiRes',
  });
  engine.setQueue([localTrack, remoteTrack]);
  await engine.play(localTrack.id);
  // Confirm playback started
  fakeAudio.fire('playing');

  // Play 60s
  clockMs += 60_000;
  // Pause 20s
  await engine.pause();
  clockMs += 20_000;
  // Resume 40s
  await engine.resume();
  fakeAudio.fire('playing');
  clockMs += 40_000;
  // Buffer (waiting) 10s
  fakeAudio.readyState = 1;
  fakeAudio.fire('waiting');
  clockMs += 10_000;
  // Resume 30s (total active = 60 + 40 + 30 = 130s; wall-clock = 160s)
  fakeAudio.readyState = 4;
  fakeAudio.fire('playing');
  clockMs += 30_000;
  // Finalize on natural end
  fakeAudio.ended = true;
  fakeAudio.paused = true;
  fakeAudio.fire('ended');

  const finalLocal = recordedEvents[recordedEvents.length - 1];
  assert.ok(finalLocal);
  assert.equal(finalLocal.actualListenedMs, 130_000);
  assert.equal(finalLocal.endedAtMs - finalLocal.startedAtMs, 160_000);
  assert.equal(finalLocal.isFinalized, true);
  assert.equal(finalLocal.sourceType, 'local');
  assert.equal(finalLocal.playbackEngine, 'webaudio');
  assert.equal(finalLocal.outputMode, 'webaudio-shared');
  assert.equal(finalLocal.bitPerfectVerified, null);

  // Remote HTTPS track with short 3s play + seek exclusion
  recordedEvents.length = 0;
  await engine.play(remoteTrack.id);
  fakeAudio.fire('playing');
  clockMs += 2_000;
  // Seek takes 5s (must NOT count)
  fakeAudio.seeking = true;
  fakeAudio.fire('seeking');
  clockMs += 5_000;
  fakeAudio.seeking = false;
  fakeAudio.fire('seeked');
  clockMs += 1_500;
  engine.stop();

  const finalRemote = recordedEvents[recordedEvents.length - 1];
  assert.ok(finalRemote);
  assert.equal(finalRemote.sourceType, 'remote-https');
  assert.equal(finalRemote.actualListenedMs, 3_500);
  assert.equal(finalRemote.seekCount, 1);
  assert.equal(finalRemote.isFinalized, true);
});

// ============================================================================
// E, F, & G. Idempotency, Cross-Year Calendar Attribution, & Private Listening
// ============================================================================
test('ECU-02.4 & ECU-02.6: Idempotency, cross-year calendar buckets, and Private Listening enforcement', () => {
  const tempRoot = makeTempDir('ecu02-service-');
  try {
    const dbPath = path.join(tempRoot, 'library.db');
    createPopulatedV10Db(dbPath);
    const conn = openLibraryDatabase(dbPath);
    try {
      const historyService = new ListeningHistoryService({ db: conn.db });
      const statsService = new StatisticsService({
        db: conn.db,
        trackRepo: new TrackRepository(conn.db),
      });

      // Cross-year session: 2026-12-31 23:55:00 -> 2027-01-01 00:05:00 local time
      const startCross = new Date(2026, 11, 31, 23, 55, 0, 0).getTime();
      const endCross = new Date(2027, 0, 1, 0, 5, 0, 0).getTime();

      const res = historyService.recordEvent({
        eventId: 'le-cross-year-1',
        playbackSessionId: 'le-cross-year-1',
        deviceId: 'windows-desktop',
        canonicalTrackId: 't-v10-1',
        sourceTrackId: 't-v10-1',
        sourceType: 'lan',
        trackTitle: 'Midnight Track',
        artist: 'Artist',
        album: 'Album',
        genre: null,
        releaseYear: 2026,
        startedAtMs: startCross,
        endedAtMs: endCross,
        actualListenedMs: 600_000,
        trackDurationMs: 600_000,
        activeIntervals: [{ startMs: startCross, endMs: endCross }],
        isFinalized: true,
      });
      assert.equal(res.recorded, true);
      assert.equal(res.qualifiedPlay, true);

      const buckets = conn.db
        .prepare(
          'SELECT local_date, local_hour, listened_ms FROM listening_event_daily_buckets WHERE event_id = ? ORDER BY local_date ASC',
        )
        .all('le-cross-year-1') as Array<{
        local_date: string;
        local_hour: number;
        listened_ms: number;
      }>;
      assert.equal(buckets.length, 2);
      assert.equal(buckets[0].local_date, '2026-12-31');
      assert.equal(buckets[0].listened_ms, 300_000);
      assert.equal(buckets[1].local_date, '2027-01-01');
      assert.equal(buckets[1].listened_ms, 300_000);

      // Stale/regressive AND terminal finalized mutations rejected
      const stale = historyService.recordEvent({
        eventId: 'le-cross-year-1',
        playbackSessionId: 'le-cross-year-1',
        deviceId: 'windows-desktop',
        canonicalTrackId: 't-v10-1',
        sourceTrackId: 't-v10-1',
        sourceType: 'lan',
        trackTitle: 'Midnight Track',
        artist: 'Artist',
        album: 'Album',
        genre: null,
        releaseYear: 2026,
        startedAtMs: startCross,
        endedAtMs: endCross,
        actualListenedMs: 900_000,
        trackDurationMs: 600_000,
        isFinalized: true,
      });
      assert.equal(stale.recorded, false);
      assert.equal(stale.ignoredStale, true);

      // Legacy StatisticsService.recordListeningSession + getDashboard read-after-write on v11
      const legacyCompat = statsService.recordListeningSession({
        sessionId: 'ls-compat-1',
        trackId: 't-v10-1',
        trackTitle: 'Diễm Xưa',
        artist: 'Trịnh Công Sơn',
        album: 'Tuyển Tập',
        durationMs: 240_000,
        startedAtMs: endCross - 40_000,
        endedAtMs: endCross,
        listenedMs: 40_000,
      });
      assert.equal(legacyCompat.qualifiedPlay, true);
      const dash = statsService.getDashboard({
        range: 'all',
        periodOffset: 0,
        nowMs: endCross + 1000,
      });
      assert.ok(dash.qualifiedPlays >= 2);

      // Authoritative legacy 'personalization' key opt-out enforced EVEN IF ecu.private_listening.v1 is false
      historyService.setPrivateListeningEnabled(false);
      conn.db
        .prepare(
          `INSERT INTO app_preferences (key, value_json, updated_at)
           VALUES ('personalization', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
        )
        .run(JSON.stringify({ historyPersonalizationEnabled: false }), '2026-12-16T00:00:00.000Z');
      assert.equal(historyService.isPrivateListeningEnabled(), true);
      const legacyOptOut = statsService.recordListeningSession({
        sessionId: 'ls-optout-blocked',
        trackId: 't-v10-1',
        trackTitle: 'Secret',
        artist: null,
        album: null,
        durationMs: 120_000,
        startedAtMs: endCross,
        endedAtMs: endCross + 40_000,
        listenedMs: 40_000,
      });
      assert.equal(legacyOptOut.qualifiedPlay, false);

      // Reset personalization opt-out and verify player-store dual callback sequence with 'le-*' ID
      conn.db
        .prepare("DELETE FROM app_preferences WHERE key = 'personalization'")
        .run();
      assert.equal(historyService.isPrivateListeningEnabled(), false);

      assert.throws(
        () =>
          historyService.recordEvent({
            eventId: 'le-bad-intervals-type',
            playbackSessionId: 'le-bad-intervals-type',
            deviceId: 'windows-desktop',
            canonicalTrackId: 't-v10-1',
            sourceTrackId: 't-v10-1',
            sourceType: 'local',
            trackTitle: 'Bad Intervals',
            artist: null,
            album: null,
            genre: null,
            releaseYear: null,
            startedAtMs: startCross,
            endedAtMs: endCross,
            actualListenedMs: 10_000,
            trackDurationMs: 120_000,
            activeIntervals: 'not-an-array' as unknown as Array<{ startMs: number; endMs: number }>,
          }),
        /bounded array/,
      );
      assert.throws(
        () =>
          historyService.recordEvent({
            eventId: 'le-bad-intervals-bounds',
            playbackSessionId: 'le-bad-intervals-bounds',
            deviceId: 'windows-desktop',
            canonicalTrackId: 't-v10-1',
            sourceTrackId: 't-v10-1',
            sourceType: 'local',
            trackTitle: 'Out of Bounds Intervals',
            artist: null,
            album: null,
            genre: null,
            releaseYear: null,
            startedAtMs: startCross,
            endedAtMs: endCross,
            actualListenedMs: 10_000,
            trackDurationMs: 120_000,
            activeIntervals: [{ startMs: startCross - 60_000, endMs: startCross + 10_000 }],
          }),
        /out of event window bounds/,
      );

      const leId = 'le-local-seq-1';
      statsService.recordListeningSession({
        sessionId: leId,
        trackId: 't-v10-1',
        trackTitle: 'Diễm Xưa',
        artist: 'Trịnh Công Sơn',
        album: 'Tuyển Tập',
        durationMs: 240_000,
        startedAtMs: endCross,
        endedAtMs: endCross + 20_000,
        listenedMs: 20_000,
      });
      const openEventRes = historyService.recordEvent({
        eventId: leId,
        playbackSessionId: leId,
        deviceId: 'windows-desktop',
        canonicalTrackId: 't-v10-1',
        sourceTrackId: 't-v10-1',
        sourceType: 'local',
        trackTitle: 'Diễm Xưa',
        artist: 'Trịnh Công Sơn',
        album: 'Tuyển Tập',
        genre: null,
        releaseYear: null,
        startedAtMs: endCross,
        endedAtMs: endCross + 20_000,
        actualListenedMs: 20_000,
        trackDurationMs: 240_000,
        playbackEngine: 'webaudio',
        outputMode: 'webaudio-shared',
        isFinalized: false,
      });
      assert.equal(openEventRes.recorded, true);
      assert.equal(openEventRes.ignoredStale, false);

      const finalEventRes = historyService.recordEvent({
        eventId: leId,
        playbackSessionId: leId,
        deviceId: 'windows-desktop',
        canonicalTrackId: 't-v10-1',
        sourceTrackId: 't-v10-1',
        sourceType: 'local',
        trackTitle: 'Diễm Xưa',
        artist: 'Trịnh Công Sơn',
        album: 'Tuyển Tập',
        genre: null,
        releaseYear: null,
        startedAtMs: endCross,
        endedAtMs: endCross + 45_000,
        actualListenedMs: 45_000,
        trackDurationMs: 240_000,
        playbackEngine: 'webaudio',
        outputMode: 'webaudio-shared',
        isFinalized: true,
      });
      assert.equal(finalEventRes.recorded, true);
      assert.equal(finalEventRes.qualifiedPlay, true);

      // Re-enable privacy for final assertion
      historyService.setPrivateListeningEnabled(true);

      // Enable Private Listening -> Main rejects both v11 and legacy session writes
      historyService.setPrivateListeningEnabled(true);
      historyService.setPrivateListeningEnabled(true);
      const privRes = historyService.recordEvent({
        eventId: 'le-private-1',
        playbackSessionId: 'le-private-1',
        deviceId: 'windows-desktop',
        canonicalTrackId: 't-v10-1',
        sourceTrackId: 't-v10-1',
        sourceType: 'local',
        trackTitle: 'Secret Song',
        artist: null,
        album: null,
        genre: null,
        releaseYear: null,
        startedAtMs: endCross,
        endedAtMs: endCross + 40_000,
        actualListenedMs: 40_000,
        trackDurationMs: 120_000,
        isFinalized: true,
      });
      assert.equal(privRes.recorded, false);
      assert.equal(privRes.suppressedByPrivacy, true);

      const legacyPriv = statsService.recordListeningSession({
        sessionId: 'ls-private-leak',
        trackId: 't-v10-1',
        trackTitle: 'Secret Song',
        artist: null,
        album: null,
        durationMs: 120_000,
        startedAtMs: endCross,
        endedAtMs: endCross + 40_000,
        listenedMs: 40_000,
      });
      assert.equal(legacyPriv.qualifiedPlay, false);

      const diag = historyService.getDiagnosticsSnapshot(10);
      assert.equal(diag.privateListeningEnabled, true);
      assert.equal(diag.totalEventsCount, 4); // 1 legacy backfill + 1 cross-year LAN + 1 compat + 1 seq
      assert.equal(diag.ecuV11EventsCount, 3);
      assert.equal(diag.legacyBackfillCount, 1);
    } finally {
      conn.close();
    }
  } finally {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Best-effort Windows temp cleanup
    }
  }
});
