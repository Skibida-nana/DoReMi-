import assert from 'node:assert/strict';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { PlaylistRepository } from '../src/main/database/playlist-repository';
import { ListeningHistoryService } from '../src/main/services/listening-history-service';
import type { PlaylistService } from '../src/main/services/playlist-service';
import {
  buildExportStoryHtml,
  getExportImageDimensions,
  RecapService,
  sanitizeWindowsFilename,
} from '../src/main/services/recap-service';
import {
  evaluateListeningPersonality,
  generateRecapSnapshot,
} from '../src/shared/utils/recap-engine';
import {
  computeRecapStatistics,
  escapeCsvCell,
  formatRecapCsv,
  isHiResAudio,
  isLosslessCodec,
  resolveRecapPeriod,
  type RecapDailyBucketRow,
  type RecapEventInputRow,
} from '../src/shared/utils/recap-statistics-engine';
import { formatLocalDateKey } from '../src/shared/utils/statistics-engine';

test('ECU-08.1: Empty DB, single event, leap year, midnight & year-boundary conservation', () => {
  const emptyStats = computeRecapStatistics({
    query: { type: 'yearly', year: 2025 },
    events: [],
    buckets: [],
    earliestAtMs: null,
    latestAtMs: null,
    now: new Date(2026, 5, 1),
  });
  assert.equal(emptyStats.core.totalListenedMs, 0);
  assert.equal(emptyStats.core.qualifiedPlays, 0);
  assert.equal(emptyStats.coverage.isIncompleteCoverage, true);

  // Leap year Feb 2024 has 29 days
  const leap = resolveRecapPeriod({ type: 'monthly', year: 2024, month: 2 }, { now: new Date(2026, 0, 1) });
  assert.equal(leap.calendarDays, 29);
  assert.equal(leap.endDate, '2024-02-29');

  // Reversed custom date throws
  assert.throws(() =>
    resolveRecapPeriod({ type: 'custom', startDate: '2026-05-10', endDate: '2026-05-01' }),
  );

  // Cross-year session: Dec 31 2024 23:50 -> Jan 1 2025 00:10 (10 min in 2024, 10 min in 2025)
  const startMs = new Date(2024, 11, 31, 23, 50, 0).getTime();
  const endMs = new Date(2025, 0, 1, 0, 10, 0).getTime();
  const ev: RecapEventInputRow = {
    id: 'ev-cross-year',
    canonicalTrackId: 'c1',
    sourceTrackId: 't1',
    sourceType: 'local',
    trackTitle: 'Midnight Song',
    artist: 'Artist A',
    album: 'Album A',
    genre: 'Jazz',
    releaseYear: 2020,
    startedAtMs: startMs,
    endedAtMs: endMs,
    actualListenedMs: 1_200_000,
    trackDurationMs: 1_200_000,
    qualifiedPlay: true,
    repeatCount: 0,
    sourceCodec: 'flac',
    sourceContainer: 'flac',
    sourceSampleRateHz: 96_000,
    sourceBitDepth: 24,
    playbackEngine: 'native',
    outputMode: 'wasapi-exclusive',
    outputSampleRateHz: 96_000,
    outputBitDepth: 24,
    outputDeviceName: 'DAC',
    dspActive: false,
    bitPerfectVerified: false,
    provenance: 'ecu-v11',
  };
  const buckets: RecapDailyBucketRow[] = [
    { eventId: 'ev-cross-year', localDate: '2024-12-31', localHour: 23, listenedMs: 600_000 },
    { eventId: 'ev-cross-year', localDate: '2025-01-01', localHour: 0, listenedMs: 600_000 },
  ];

  const stats2024 = computeRecapStatistics({
    query: { type: 'yearly', year: 2024 },
    events: [ev],
    buckets,
    earliestAtMs: startMs,
    latestAtMs: endMs,
    now: new Date(2026, 0, 1),
  });
  const stats2025 = computeRecapStatistics({
    query: { type: 'yearly', year: 2025 },
    events: [ev],
    buckets,
    earliestAtMs: startMs,
    latestAtMs: endMs,
    now: new Date(2026, 0, 1),
  });

  // Duration conserved (600s + 600s = 1200s), qualifiedPlay attributed strictly to 2024 (start year)
  assert.equal(stats2024.core.totalListenedMs, 600_000);
  assert.equal(stats2025.core.totalListenedMs, 600_000);
  assert.equal(stats2024.core.qualifiedPlays, 1);
  assert.equal(stats2025.core.qualifiedPlays, 0);
});

test('ECU-08.2: Multi-artist/genre credit without inflating totals, Audiophile honesty & Mood suppression', () => {
  assert.equal(isLosslessCodec('flac'), true);
  assert.equal(isLosslessCodec('mp3'), false);
  assert.equal(isLosslessCodec('unknown'), null);
  assert.equal(isLosslessCodec(null), null);
  assert.equal(isHiResAudio(96_000, 16), true);
  assert.equal(isHiResAudio(44_100, 24), true);
  assert.equal(isHiResAudio(44_100, 16), false);

  const t0 = new Date(2026, 3, 10, 23, 30, 0).getTime();
  const events: RecapEventInputRow[] = [
    {
      id: 'e1',
      canonicalTrackId: 'c1',
      sourceTrackId: 's1',
      sourceType: 'lan',
      trackTitle: 'Song One',
      artist: 'Artist X, Artist Y',
      album: 'Album 1',
      genre: 'Pop / Indie',
      releaseYear: 2023,
      startedAtMs: t0,
      endedAtMs: t0 + 180_000,
      actualListenedMs: 180_000,
      trackDurationMs: 200_000,
      qualifiedPlay: true,
      repeatCount: 1,
      sourceCodec: null, // WAV container with unknown codec must stay unknown!
      sourceContainer: 'wav',
      sourceSampleRateHz: 44_100,
      sourceBitDepth: 16,
      playbackEngine: 'native',
      outputMode: 'wasapi-exclusive',
      outputSampleRateHz: 44_100,
      outputBitDepth: 16,
      outputDeviceName: 'Speakers',
      dspActive: false,
      bitPerfectVerified: false, // Exclusive mode alone does NOT verify bit-perfect!
      provenance: 'ecu-v11',
    },
  ];
  const buckets: RecapDailyBucketRow[] = [
    { eventId: 'e1', localDate: formatLocalDateKey(new Date(t0)), localHour: 23, listenedMs: 180_000 },
  ];

  const stats = computeRecapStatistics({
    query: { type: 'yearly', year: 2026 },
    events,
    buckets,
    earliestAtMs: t0,
    latestAtMs: t0 + 180_000,
    now: new Date(2026, 5, 1),
  });

  // Both Artist X and Artist Y credited, totalListenedMs NOT doubled
  assert.equal(stats.topArtists.length, 2);
  assert.equal(stats.core.totalListenedMs, 180_000);
  assert.equal(stats.core.qualifiedPlays, 1);
  assert.equal(stats.audiophile.unknownQualityMs, 180_000);
  assert.equal(stats.audiophile.losslessMs, 0);
  assert.equal(stats.audiophile.verifiedBitPerfectMs, 0);
  assert.equal(stats.topMoods.length, 0);
  assert.ok(stats.coverage.limitations.some((l) => l.includes('Mood')));
});

test('ECU-09: Personality threshold (>=10 plays & >=60 min) and deterministic Story generation', () => {
  const t0 = new Date(2026, 2, 1, 23, 30, 0).getTime();
  const makeEv = (idx: number): RecapEventInputRow => ({
    id: `ev-${idx}`,
    canonicalTrackId: `track-${idx % 3}`,
    sourceTrackId: `track-${idx % 3}`,
    sourceType: 'local',
    trackTitle: `Track ${idx % 3}`,
    artist: 'Artist Loyal',
    album: 'Album Main',
    genre: 'Electronic',
    releaseYear: 2022,
    startedAtMs: t0 + idx * 400_000,
    endedAtMs: t0 + idx * 400_000 + 360_000,
    actualListenedMs: 360_000, // 6 min each -> 12 events = 72 min >= 60 min
    trackDurationMs: 360_000,
    qualifiedPlay: true,
    repeatCount: 1,
    sourceCodec: 'flac',
    sourceContainer: 'flac',
    sourceSampleRateHz: 96_000,
    sourceBitDepth: 24,
    playbackEngine: 'native',
    outputMode: 'wasapi-exclusive',
    outputSampleRateHz: 96_000,
    outputBitDepth: 24,
    outputDeviceName: 'DAC',
    dspActive: false,
    bitPerfectVerified: true,
    provenance: 'ecu-v11',
  });

  const events = Array.from({ length: 12 }, (_, i) => makeEv(i));
  const buckets: RecapDailyBucketRow[] = events.map((e) => ({
    eventId: e.id,
    localDate: formatLocalDateKey(new Date(e.startedAtMs)),
    localHour: new Date(e.startedAtMs).getHours(),
    listenedMs: e.actualListenedMs,
  }));

  const stats = computeRecapStatistics({
    query: { type: 'yearly', year: 2026 },
    events,
    buckets,
    earliestAtMs: t0,
    latestAtMs: t0 + 12 * 400_000,
    now: new Date(2026, 5, 1),
  });

  const personality = evaluateListeningPersonality(stats);
  assert.equal(personality.eligible, true);
  assert.ok(personality.id !== null);

  const snapshot = generateRecapSnapshot(stats);
  assert.ok(snapshot.stories.length > 0 && snapshot.stories.length <= 20);
  assert.equal(snapshot.stories.some((s) => s.id === 'top-moods'), false);
  assert.equal(snapshot.stories.some((s) => s.id === 'audiophile-recap'), true);
});

test('ECU-11: SQLite RecapService Archive, Smart Playlist collision-safety, Private exclusion & CSV formula protection', () => {
  const conn = openLibraryDatabase(':memory:');
  try {
    const playlistRepo = new PlaylistRepository(conn.db);
    const playlistService = {
      createPlaylist: (i: Parameters<PlaylistRepository['createPlaylist']>[0]) => playlistRepo.createPlaylist(i),
      addTracksToPlaylist: (id: string, ids: readonly string[], opts?: Parameters<PlaylistRepository['addTracksToPlaylist']>[2]) =>
        playlistRepo.addTracksToPlaylist(id, ids, opts),
      getSnapshot: () => playlistRepo.getSnapshot(),
    } as unknown as PlaylistService;
    const historyService = new ListeningHistoryService({ db: conn.db });
    const recapService = new RecapService({ db: conn.db, playlistService });

    conn.db
      .prepare(
        `INSERT INTO tracks (id, original_path, normalized_path, title, artist, album, duration_ms, codec, container, sample_rate_hz, bit_depth, added_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'track-local-1',
        'C:\\Music\\sample.flac',
        'c:\\music\\sample.flac',
        '=HYPERLINK("http://evil","Click")',
        'Nghệ Sĩ Tiếng Việt',
        'Album Thử Nghiệm',
        200_000,
        'flac',
        'flac',
        96_000,
        24,
        new Date().toISOString(),
        new Date().toISOString(),
      );

    const t0 = new Date(2026, 4, 15, 20, 0, 0).getTime();
    historyService.recordEvent({
      eventId: 'evt-pub-1',
      playbackSessionId: 'sess-1',
      deviceId: 'dev-1',
      canonicalTrackId: 'track-local-1',
      sourceTrackId: 'track-local-1',
      sourceType: 'local',
      trackTitle: '=HYPERLINK("http://evil","Click")',
      artist: 'Nghệ Sĩ Tiếng Việt',
      album: 'Album Thử Nghiệm',
      genre: 'Acoustic',
      releaseYear: 2025,
      startedAtMs: t0,
      endedAtMs: t0 + 180_000,
      actualListenedMs: 180_000,
      trackDurationMs: 200_000,
      sourceCodec: 'flac',
      sourceContainer: 'flac',
      sourceSampleRateHz: 96_000,
      sourceBitDepth: 24,
      playbackEngine: 'native',
      outputMode: 'wasapi-exclusive',
      bitPerfectVerified: true,
      isFinalized: true,
    });

    // Enable Private Listening -> second event must NOT enter Recap
    historyService.setPrivateListeningEnabled(true);
    const privRes = historyService.recordEvent({
      eventId: 'evt-priv-2',
      playbackSessionId: 'sess-2',
      deviceId: 'dev-1',
      canonicalTrackId: 'track-local-1',
      sourceTrackId: 'track-local-1',
      sourceType: 'local',
      trackTitle: 'Secret Track',
      artist: 'Secret',
      album: null,
      genre: null,
      releaseYear: null,
      startedAtMs: t0 + 300_000,
      endedAtMs: t0 + 480_000,
      actualListenedMs: 180_000,
      trackDurationMs: 200_000,
      isFinalized: true,
    });
    assert.equal(privRes.suppressedByPrivacy, true);

    const snapshot = recapService.getRecapSnapshot({ type: 'yearly', year: 2026 });
    assert.equal(snapshot.core.qualifiedPlays, 1);
    assert.equal(snapshot.core.totalListenedMs, 180_000);

    // Archive save -> list -> reopen -> delete
    const saved = recapService.saveArchive(snapshot);
    assert.equal(recapService.listArchives().length, 1);
    const reopened = recapService.getArchive(saved.id);
    assert.ok(reopened && reopened.core.qualifiedPlays === 1);

    // Smart Playlist creation + collision safety (does not overwrite!)
    const p1 = recapService.createSmartPlaylist({ snapshot, kind: 'top-100' });
    assert.equal(p1.playlist.trackCount, 1);
    const p2 = recapService.createSmartPlaylist({ snapshot, kind: 'top-100' });
    assert.notEqual(p1.playlist.id, p2.playlist.id);
    assert.notEqual(p1.playlist.name, p2.playlist.name);

    // CSV formula-injection & UTF-8 preservation
    assert.equal(escapeCsvCell('=CMD()'), "'=CMD()");
    const csv = formatRecapCsv(snapshot);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes("'=HYPERLINK"));
    assert.ok(csv.includes('Nghệ Sĩ Tiếng Việt'));

    // HTML export dimensions & filename sanitization
    assert.deepEqual(getExportImageDimensions('png-vertical'), { width: 1080, height: 1920 });
    assert.deepEqual(getExportImageDimensions('png-square'), { width: 1080, height: 1080 });
    assert.deepEqual(getExportImageDimensions('png-landscape'), { width: 1920, height: 1080 });
    assert.equal(sanitizeWindowsFilename('NOT:Recap/2026?*'), 'NOT-Recap-2026--');
    const html = buildExportStoryHtml(snapshot, 'cover', 'png-vertical');
    assert.ok(html.includes('1080px') && html.includes('1920px'));

    assert.equal(recapService.deleteArchive(saved.id), true);
    assert.equal(recapService.listArchives().length, 0);
  } finally {
    conn.close();
  }
});

test('ECU-08.9: Large-history aggregation performance benchmark (1k, 10k, 100k events)', () => {
  const baseMs = new Date(2026, 0, 1, 10, 0, 0).getTime();
  for (const count of [1_000, 10_000, 100_000]) {
    const events: RecapEventInputRow[] = Array.from({ length: count }, (_, i) => ({
      id: `perf-${i}`,
      canonicalTrackId: `track-${i % 500}`,
      sourceTrackId: `track-${i % 500}`,
      sourceType: 'local',
      trackTitle: `Track ${i % 500}`,
      artist: `Artist ${i % 80}`,
      album: `Album ${i % 120}`,
      genre: `Genre ${i % 10}`,
      releaseYear: 2020 + (i % 6),
      startedAtMs: baseMs + i * 60_000,
      endedAtMs: baseMs + i * 60_000 + 45_000,
      actualListenedMs: 45_000,
      trackDurationMs: 180_000,
      qualifiedPlay: true,
      repeatCount: 0,
      sourceCodec: 'flac',
      sourceContainer: 'flac',
      sourceSampleRateHz: 44_100,
      sourceBitDepth: 16,
      playbackEngine: 'native',
      outputMode: 'wasapi-shared',
      outputSampleRateHz: null,
      outputBitDepth: null,
      outputDeviceName: 'Default',
      dspActive: false,
      bitPerfectVerified: false,
      provenance: 'ecu-v11',
    }));
    const buckets: RecapDailyBucketRow[] = events.map((e) => ({
      eventId: e.id,
      localDate: '2026-01-01',
      localHour: 10,
      listenedMs: 45_000,
    }));

    const t0 = performance.now();
    const stats = computeRecapStatistics({
      query: { type: 'yearly', year: 2026 },
      events,
      buckets,
      earliestAtMs: baseMs,
      latestAtMs: baseMs + count * 60_000,
      now: new Date(2026, 5, 1),
    });
    const elapsedMs = performance.now() - t0;
    assert.equal(stats.core.qualifiedPlays, count);
    console.log(`[ECU-08 PERF] events=${count} elapsed=${elapsedMs.toFixed(2)}ms`);
    assert.ok(elapsedMs < 3000, `Expected ${count} events aggregation < 3000ms, got ${elapsedMs.toFixed(2)}ms`);
  }
});
