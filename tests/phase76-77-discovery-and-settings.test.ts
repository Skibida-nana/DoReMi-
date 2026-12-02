import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { ProfileService } from '../src/main/services/profile-service';
import type { StoredListeningSession } from '../src/shared/types/stage5';
import {
  buildArtistMix,
  buildGenreMix,
  buildListeningSignalMap,
  buildSmartCollection,
  rankDiscoveryCandidates,
  type DiscoveryTrackCandidate,
} from '../src/shared/utils/discovery-engine';

const DAY_MS = 24 * 60 * 60 * 1000;

function candidate(
  id: string,
  overrides: Partial<DiscoveryTrackCandidate> = {},
): DiscoveryTrackCandidate {
  return {
    id,
    source: 'local',
    title: `Track ${id}`,
    artist: 'Ngọt',
    album: 'Gieo',
    albumArtist: 'Ngọt',
    genre: 'Indie',
    year: 2022,
    codec: 'flac',
    bitDepth: 16,
    sampleRateHz: 44_100,
    folderPath: 'C:/Music/Ngot/Gieo',
    addedAtMs: 1_700_000_000_000,
    available: true,
    ...overrides,
  };
}

function session(
  trackId: string,
  endedAtMs: number,
  qualifiedPlay = true,
  listenedMs = 120_000,
): StoredListeningSession {
  return {
    sessionId: `s-${trackId}-${endedAtMs}`,
    trackId,
    trackTitle: trackId,
    artist: 'Ngọt',
    album: 'Gieo',
    durationMs: 180_000,
    startedAtMs: endedAtMs - listenedMs,
    endedAtMs,
    listenedMs,
    qualifiedPlay,
    updatedAt: new Date(endedAtMs).toISOString(),
  };
}

test('Discovery hard constraints enforce source isolation, codec filters, folder scope, and availability', () => {
  const hostId = '1a111111-1111-4111-8111-111111111111';
  const pool: DiscoveryTrackCandidate[] = [
    candidate('seed'),
    candidate('local-flac', { codec: 'flac' }),
    candidate('local-mp3', { codec: 'mp3' }),
    candidate('local-missing', { available: false }),
    candidate(`connect:${hostId}:r1`, { source: `connect:${hostId}` }),
    candidate('other-folder', { folderPath: 'D:/Other/Pop' }),
  ];

  const flacOnly = rankDiscoveryCandidates(pool, new Map(), {
    seedTrackId: 'seed',
    source: 'local',
    intent: 'auto-continue',
    filters: { codec: 'flac', folderPrefix: 'C:/Music' },
    personalizationEnabled: true,
  });

  assert.deepEqual(flacOnly.trackIds, ['local-flac']);
  assert.equal(flacOnly.totalEligible, 1);

  const empty = rankDiscoveryCandidates(pool, new Map(), {
    seedTrackId: 'seed',
    source: 'local',
    intent: 'auto-continue',
    filters: { codec: 'wav' },
    personalizationEnabled: true,
  });
  assert.deepEqual(empty.trackIds, []);
});

test('Personalization toggle controls history influence while preserving metadata discovery and history', () => {
  const now = 1_800_000_000_000;
  const pool: DiscoveryTrackCandidate[] = [
    candidate('seed', { artist: 'Ngọt', genre: 'Indie', album: 'A1' }),
    candidate('meta-match', { artist: 'Ngọt', genre: 'Indie', album: 'A2' }),
    candidate('fav-other', { artist: 'Đen', genre: 'Rap', album: 'B1' }),
    candidate('other-indie', { artist: 'Cá Hồi Hoang', genre: 'Indie', album: 'C1' }),
  ];

  // Unqualified play must NOT be counted
  const signals = buildListeningSignalMap(
    [
      session('fav-other', now - DAY_MS, true, 180_000),
      session('fav-other', now - 2 * DAY_MS, true, 180_000),
      session('fav-other', now - 3 * DAY_MS, true, 180_000),
      session('other-indie', now - DAY_MS, false, 5_000),
    ],
    ['fav-other'],
  );
  assert.equal(signals.get('fav-other')?.playCount, 3);
  assert.equal(signals.get('fav-other')?.favorite, true);
  assert.equal(signals.get('other-indie'), undefined);

  const withPersonalization = rankDiscoveryCandidates(pool, signals, {
    seedTrackId: 'seed',
    source: 'local',
    intent: 'similar-music',
    personalizationEnabled: true,
    nowMs: now,
  });
  assert.equal(withPersonalization.usedPersonalization, true);
  assert.equal(withPersonalization.trackIds[0], 'meta-match');
  assert.equal(withPersonalization.trackIds[1], 'fav-other');

  // With personalization disabled, fav-other loses its history/favorite boost and ranks behind other-indie (same genre)
  const metadataOnly = rankDiscoveryCandidates(pool, signals, {
    seedTrackId: 'seed',
    source: 'local',
    intent: 'similar-music',
    personalizationEnabled: false,
    nowMs: now,
  });
  assert.equal(metadataOnly.usedPersonalization, false);
  assert.deepEqual(metadataOnly.trackIds, ['meta-match', 'other-indie', 'fav-other']);
});

test('Anti-repeat excludes recent tracks and diversity avoids artist/album clustering', () => {
  const pool: DiscoveryTrackCandidate[] = [
    candidate('seed', { artist: 'A1', album: 'Alb1', genre: 'Rock' }),
    candidate('a1-1', { artist: 'A1', album: 'Alb1', genre: 'Rock' }),
    candidate('a1-2', { artist: 'A1', album: 'Alb1', genre: 'Rock' }),
    candidate('a1-3', { artist: 'A1', album: 'Alb1', genre: 'Rock' }),
    candidate('a2-1', { artist: 'A2', album: 'Alb2', genre: 'Rock' }),
  ];

  const ranked = rankDiscoveryCandidates(pool, new Map(), {
    seedTrackId: 'seed',
    source: 'local',
    intent: 'similar-music',
    recentTrackIds: ['a1-3'],
    personalizationEnabled: false,
  });

  assert.equal(ranked.trackIds.includes('a1-3'), false);
  assert.equal(ranked.trackIds.length, 3);
  // After two consecutive A1/Alb1 tracks, diversity penalty promotes A2 ahead of the third A1
  assert.equal(ranked.trackIds[2], 'a2-1');
});

test('Smart Collections, Artist Mix, and Genre Mix derive accurate bounded views without creating playlists', () => {
  const now = 1_800_000_000_000;
  const pool: DiscoveryTrackCandidate[] = [
    candidate('t-recent', { addedAtMs: now - 1000, artist: 'Đen', genre: 'Rap' }),
    candidate('t-freq', { addedAtMs: now - 5000, artist: 'Den', genre: 'Pop' }),
    candidate('t-old', { addedAtMs: now - 30 * DAY_MS, artist: 'Đen', genre: 'Rap' }),
    candidate('t-unplayed', { addedAtMs: now - 500, artist: 'Ngọt', genre: 'Indie' }),
  ];

  const signals = buildListeningSignalMap(
    [
      session('t-recent', now - 1000, true),
      session('t-freq', now - 2 * DAY_MS, true),
      session('t-freq', now - 3 * DAY_MS, true),
      session('t-old', now - 20 * DAY_MS, true),
    ],
    [],
  );

  assert.deepEqual(
    buildSmartCollection(pool, signals, 'recently-played', { source: 'local', nowMs: now }),
    ['t-recent', 't-freq', 't-old'],
  );
  assert.deepEqual(
    buildSmartCollection(pool, signals, 'recently-added', { source: 'local', nowMs: now }),
    ['t-unplayed', 't-recent', 't-freq', 't-old'],
  );
  assert.deepEqual(
    buildSmartCollection(pool, signals, 'frequently-played', { source: 'local', nowMs: now }),
    ['t-freq', 't-recent', 't-old'],
  );
  assert.deepEqual(
    buildSmartCollection(pool, signals, 'rediscover', { source: 'local', nowMs: now }),
    ['t-old'],
  );
  assert.deepEqual(
    buildSmartCollection(pool, signals, 'unplayed', { source: 'local', nowMs: now }),
    ['t-unplayed'],
  );

  // Artist Mix preserves Vietnamese đ distinction (Đen !== Den)
  const artistMix = buildArtistMix(pool, signals, 'Đen', {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now,
  });
  assert.deepEqual(artistMix.trackIds.sort(), ['t-old', 't-recent']);

  const genreMix = buildGenreMix(pool, signals, 'Indie', {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now,
  });
  assert.deepEqual(genreMix.trackIds, ['t-unplayed']);
});

test('ProfileService persists historyPersonalizationEnabled across SQLite v10 restarts and keeps existing preferences', (t: TestContext) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-p77-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, 'library.db');

  const first = openLibraryDatabase(dbPath);
  const service1 = new ProfileService({ db: first.db, userDataDir: dir });
  assert.equal(service1.getPreferences().historyPersonalizationEnabled, true);

  service1.updatePreferences({
    themeMode: 'light',
    historyPersonalizationEnabled: false,
    autoContinueEnabled: false,
  });
  first.close();

  const second = openLibraryDatabase(dbPath);
  const service2 = new ProfileService({ db: second.db, userDataDir: dir });
  const loaded = service2.getPreferences();
  second.close();
  assert.equal(loaded.themeMode, 'light');
  assert.equal(loaded.historyPersonalizationEnabled, false);
  assert.equal(loaded.autoContinueEnabled, false);
});

test('Discovery ranking stays bounded and responsive up to 10,000 synthetic tracks', () => {
  const pool: DiscoveryTrackCandidate[] = Array.from({ length: 10_000 }, (_, i) =>
    candidate(`t-${i}`, {
      artist: `Artist ${i % 120}`,
      album: `Album ${i % 400}`,
      genre: i % 5 === 0 ? 'Indie' : 'Jazz',
      year: 2000 + (i % 25),
      addedAtMs: 1_700_000_000_000 + i,
    }),
  );
  const t0 = performance.now();
  const result = rankDiscoveryCandidates(pool, new Map(), {
    seedTrackId: 't-0',
    source: 'local',
    intent: 'auto-continue',
    personalizationEnabled: true,
    limit: 64,
  });
  const rankMs = performance.now() - t0;
  assert.equal(result.trackIds.length, 64);
  assert.ok(rankMs < 500, `Expected < 500ms, got ${rankMs.toFixed(2)}ms`);
});
