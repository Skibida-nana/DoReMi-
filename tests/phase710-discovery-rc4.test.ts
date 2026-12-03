import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { StoredListeningSession } from '../src/shared/types/stage5';
import {
  buildHomeDiscoverySnapshot,
  buildListeningSignalMap,
  formatLocalDateKey,
  type DiscoveryTrackCandidate,
} from '../src/shared/utils/discovery-engine';

const DAY_MS = 24 * 60 * 60 * 1000;

function makeCandidate(
  id: string,
  overrides: Partial<DiscoveryTrackCandidate> = {},
): DiscoveryTrackCandidate {
  return {
    id,
    source: 'local',
    title: `Bài hát ${id}`,
    artist: 'Ngọt',
    album: 'Gieo',
    albumArtist: 'Ngọt',
    genre: 'Indie',
    year: 2022,
    codec: 'flac',
    bitDepth: 24,
    sampleRateHz: 48_000,
    folderPath: 'C:/Music/Ngot/Gieo',
    addedAtMs: 1_700_000_000_000,
    hasArtwork: true,
    available: true,
    ...overrides,
  };
}

function makeSession(
  trackId: string,
  endedAtMs: number,
  qualifiedPlay = true,
  listenedMs = 150_000,
): StoredListeningSession {
  return {
    sessionId: `sess-${trackId}-${endedAtMs}`,
    trackId,
    trackTitle: trackId,
    artist: 'Ngọt',
    album: 'Gieo',
    durationMs: 200_000,
    startedAtMs: endedAtMs - listenedMs,
    endedAtMs,
    listenedMs,
    qualifiedPlay,
    updatedAt: new Date(endedAtMs).toISOString(),
  };
}

test('RC4 Discovery: empty, single-track, and sparse metadata libraries behave gracefully', () => {
  const empty = buildHomeDiscoverySnapshot([], new Map(), {
    source: 'local',
    personalizationEnabled: true,
  });
  assert.equal(empty.trackCount, 0);
  assert.equal(empty.isColdStart, true);
  assert.equal(empty.featuredMix, null);
  assert.deepEqual(empty.quickPicks, []);
  assert.deepEqual(empty.mixes, []);
  assert.deepEqual(empty.recommendedAlbums, []);
  assert.deepEqual(empty.recommendedArtists, []);

  const single = buildHomeDiscoverySnapshot(
    [
      makeCandidate('only-1', {
        album: '',
        artist: 'Unknown Artist',
        genre: null,
        hasArtwork: false,
      }),
      makeCandidate('unavail-2', { available: false }),
    ],
    new Map(),
    { source: 'local', personalizationEnabled: true },
  );
  assert.equal(single.trackCount, 1);
  assert.deepEqual(single.quickPicks, ['only-1']);
  assert.equal(single.mixes.length, 1);
  assert.equal(single.mixes[0].isPersonalized, false);
  assert.deepEqual(single.recommendedAlbums, []);
  assert.deepEqual(single.recommendedArtists, []);
});

test('RC4 Discovery: cold-start uses honest non-personalized labels and respects personalizationEnabled=false', () => {
  const now = 1_800_000_000_000;
  const pool: DiscoveryTrackCandidate[] = [
    makeCandidate('t1', { artist: 'Ngọt', album: 'Gieo', genre: 'Indie', addedAtMs: now - 1000 }),
    makeCandidate('t2', { artist: 'Cá Hồi Hoang', album: 'Hiệu Ứng Trốn Chạy', genre: 'Indie', addedAtMs: now - 2000 }),
    makeCandidate('t3', { artist: 'Đen', album: 'Show Của Đen', genre: 'Rap', addedAtMs: now - 3000 }),
    makeCandidate('t4', { artist: 'Mỹ Tâm', album: 'Tâm 9', genre: 'Pop', addedAtMs: now - 4000 }),
    makeCandidate('t5', { artist: 'Vũ.', album: 'Một Vạn Năm', genre: 'Indie', addedAtMs: now - 5000 }),
  ];

  // No history -> cold start
  const cold = buildHomeDiscoverySnapshot(pool, new Map(), {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now,
  });
  assert.equal(cold.isColdStart, true);
  assert.ok(cold.featuredMix);
  assert.equal(cold.featuredMix.isPersonalized, false);
  assert.equal(cold.featuredMix.title, 'Khám phá thư viện của bạn');

  // Rich history but personalizationEnabled=false -> must NOT personalize
  const signals = buildListeningSignalMap(
    [
      makeSession('t3', now - DAY_MS),
      makeSession('t3', now - 2 * DAY_MS),
      makeSession('t3', now - 20 * DAY_MS),
    ],
    ['t3'],
  );
  const disabled = buildHomeDiscoverySnapshot(pool, signals, {
    source: 'local',
    personalizationEnabled: false,
    nowMs: now,
    recentTrackIds: ['t3', 't4'],
  });
  const disabledNoHistory = buildHomeDiscoverySnapshot(
    pool,
    buildListeningSignalMap([], ['t3']),
    {
      source: 'local',
      personalizationEnabled: false,
      nowMs: now,
    },
  );
  assert.deepEqual(disabled, disabledNoHistory);
  assert.equal(disabled.isColdStart, true);
  assert.deepEqual(disabled.recentlyPlayedTrackIds, []);
  assert.deepEqual(disabled.rediscoverTrackIds, []);
  assert.deepEqual(disabled.unplayedTrackIds, []);
  assert.ok(disabled.mixes.every((m) => !m.isPersonalized));
});

test('RC4 Discovery: distinct album editions with explicit albumKey are never merged', () => {
  const pool: DiscoveryTrackCandidate[] = [
    makeCandidate('ed1-1', { album: 'Gieo', albumKey: 'alb-original', artist: 'Ngọt', year: 2022 }),
    makeCandidate('ed2-1', { album: 'Gieo', albumKey: 'alb-deluxe', artist: 'Ngọt', year: 2022 }),
  ];
  const snap = buildHomeDiscoverySnapshot(pool, new Map(), {
    source: 'local',
    personalizationEnabled: false,
  });
  assert.equal(snap.recommendedAlbums.length, 2);
  assert.deepEqual(
    snap.recommendedAlbums.map((a) => a.albumKey).sort(),
    ['alb-deluxe', 'alb-original'],
  );
});

test('RC4 Discovery: personalized ranking, artist/album diversification, rediscover, and deterministic daily mixes', () => {
  const now = 1_800_000_000_000;
  const artists = ['Ngọt', 'Cá Hồi Hoang', 'Đen', 'Mỹ Tâm', 'Vũ.', 'Chillies'];
  const pool: DiscoveryTrackCandidate[] = [];
  for (let a = 0; a < artists.length; a += 1) {
    for (let k = 1; k <= 4; k += 1) {
      pool.push(
        makeCandidate(`a${a}-t${k}`, {
          artist: artists[a],
          albumArtist: artists[a],
          album: `Album ${a}-${k <= 2 ? '1' : '2'}`,
          genre: a % 2 === 0 ? 'Indie' : 'Pop',
          addedAtMs: now - (a * 10 + k) * 1000,
        }),
      );
    }
  }

  // Heavy plays on a0-t1..t4, plus old plays on a2-t1..t3 (>14d ago)
  const sessions: StoredListeningSession[] = [
    makeSession('a0-t1', now - DAY_MS),
    makeSession('a0-t1', now - 2 * DAY_MS),
    makeSession('a0-t2', now - DAY_MS),
    makeSession('a0-t3', now - 2 * DAY_MS),
    makeSession('a2-t1', now - 20 * DAY_MS),
    makeSession('a2-t2', now - 25 * DAY_MS),
    makeSession('a2-t3', now - 30 * DAY_MS),
  ];
  const signals = buildListeningSignalMap(sessions, ['a0-t1', 'a1-t1']);

  const snap1 = buildHomeDiscoverySnapshot(pool, signals, {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now,
    recentTrackIds: ['a0-t2'],
  });
  const snap2 = buildHomeDiscoverySnapshot(pool, signals, {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now,
    recentTrackIds: ['a0-t2'],
  });

  // Deterministic within same day & state
  assert.deepEqual(snap1, snap2);
  assert.equal(snap1.isColdStart, false);
  assert.ok(snap1.quickPicks.length >= 8);

  // Diversification: single artist cannot take >2 slots in quickPicks
  const artistCounts = new Map<string, number>();
  for (const id of snap1.quickPicks) {
    const c = pool.find((p) => p.id === id)!;
    artistCounts.set(c.artist, (artistCounts.get(c.artist) ?? 0) + 1);
  }
  for (const count of artistCounts.values()) {
    assert.ok(count <= 2, `Expected artist cap <= 2 in Quick Picks, got ${count}`);
  }

  // Rediscover contains old tracks >= 14 days
  assert.deepEqual(snap1.rediscoverTrackIds.sort(), ['a2-t1', 'a2-t2', 'a2-t3']);

  // Daily Mixes include personal-daily and rediscover-mix without near-duplicate mixes
  assert.ok(snap1.mixes.some((m) => m.kind === 'personal-daily'));
  assert.ok(snap1.mixes.some((m) => m.kind === 'rediscover-mix'));

  // Date boundary refreshes mix IDs deterministically
  const nextDayKey = formatLocalDateKey(now + DAY_MS);
  const snapNextDay = buildHomeDiscoverySnapshot(pool, signals, {
    source: 'local',
    personalizationEnabled: true,
    nowMs: now + DAY_MS,
    dateKey: nextDayKey,
  });
  assert.notEqual(snapNextDay.featuredMix?.id, snap1.featuredMix?.id);
});

test('RC4 Discovery: strict source isolation between Local and Remote Connect hosts', () => {
  const hostA = 'connect:11111111-1111-4111-8111-111111111111';
  const pool: DiscoveryTrackCandidate[] = [
    makeCandidate('local-1', { source: 'local', artist: 'Local Artist' }),
    makeCandidate(`remote::host::r1`, { source: hostA, artist: 'Host Artist', album: 'Host Album' }),
    makeCandidate(`remote::host::r2`, { source: hostA, artist: 'Host Artist', album: 'Host Album' }),
  ];

  const localSnap = buildHomeDiscoverySnapshot(pool, new Map(), {
    source: 'local',
    personalizationEnabled: true,
  });
  assert.deepEqual(localSnap.quickPicks, ['local-1']);

  const remoteSnap = buildHomeDiscoverySnapshot(pool, new Map(), {
    source: hostA,
    personalizationEnabled: false,
  });
  assert.equal(remoteSnap.trackCount, 2);
  assert.ok(remoteSnap.quickPicks.every((id) => id.startsWith('remote::')));
});

test('RC4 Discovery: performance scales cleanly for 100, 1,000, 10,000, and 50,000 tracks', () => {
  const sizes = [100, 1_000, 10_000, 50_000];
  const timings: Record<number, number> = {};

  for (const n of sizes) {
    const pool: DiscoveryTrackCandidate[] = new Array(n);
    for (let i = 0; i < n; i += 1) {
      const a = i % 200;
      const alb = i % 500;
      pool[i] = makeCandidate(`t-${i}`, {
        artist: `Artist ${a}`,
        albumArtist: `Artist ${a}`,
        album: `Album ${alb}`,
        genre: `Genre ${i % 15}`,
        addedAtMs: 1_700_000_000_000 + i,
      });
    }
    const sessions = [
      makeSession('t-0', 1_799_000_000_000),
      makeSession('t-1', 1_798_000_000_000),
      makeSession('t-2', 1_790_000_000_000),
    ];
    const signals = buildListeningSignalMap(sessions, ['t-0', 't-5']);

    const start = performance.now();
    const snap = buildHomeDiscoverySnapshot(pool, signals, {
      source: 'local',
      personalizationEnabled: true,
      nowMs: 1_800_000_000_000,
    });
    const elapsedMs = performance.now() - start;
    timings[n] = Number(elapsedMs.toFixed(2));

    assert.ok(snap.quickPicks.length === 10);
    assert.ok(snap.mixes.length >= 3);
    assert.ok(elapsedMs < 3000, `50k discovery snapshot took too long: ${elapsedMs}ms`);
  }

  console.log('[RC4 Discovery Perf ms]', JSON.stringify(timings));
});

test('RC4 IA & Protection: EditorialPlaylistGallery preserved on /playlists and HomePage is Discovery', () => {
  const sidebarSrc = fs.readFileSync(
    path.resolve('src/renderer/src/components/Sidebar.tsx'),
    'utf8',
  );
  const appSrc = fs.readFileSync(
    path.resolve('src/renderer/src/app/App.tsx'),
    'utf8',
  );
  const playlistsPageSrc = fs.readFileSync(
    path.resolve('src/renderer/src/pages/PlaylistsPage.tsx'),
    'utf8',
  );
  const homePageSrc = fs.readFileSync(
    path.resolve('src/renderer/src/pages/HomePage.tsx'),
    'utf8',
  );

  assert.match(sidebarSrc, /id:\s*'playlists'/);
  assert.match(appSrc, /case 'playlists':/);
  assert.match(appSrc, /case 'mix-detail':/);
  assert.match(playlistsPageSrc, /EditorialPlaylistGallery/);
  assert.match(homePageSrc, /home-discovery-page/);
  assert.doesNotMatch(homePageSrc, /EditorialPlaylistGallery/);
});
