import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import v8 from 'node:v8';
import { openLibraryDatabase } from '../src/main/database/connection';
import { TrackRepository } from '../src/main/database/track-repository';
import { LibraryRootRepository } from '../src/main/database/library-root-repository';
import { ArtworkRepository } from '../src/main/database/artwork-repository';
import { ArtworkService } from '../src/main/services/artwork-service';
import { LibraryService } from '../src/main/services/library-service';

function seedSyntheticTracks(db: ReturnType<typeof openLibraryDatabase>['db'], count: number): void {
  const insert = db.prepare(`
    INSERT INTO tracks (
      id, original_path, normalized_path, title, artist, album,
      duration_ms, codec, container, sample_rate_hz, bit_depth, bitrate_bps,
      file_size_bytes, modified_at_ms, status, availability_state, added_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  const tx = db.transaction(() => {
    for (let i = 0; i < count; i += 1) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
      const isVn = i % 10 === 0;
      const title = isVn ? `Thương Nhớ ${i}` : `Track Title ${i}`;
      const artist = `Artist ${i % 200}`;
      const album = `Album ${i % 500}`;
      const status = i % 25 === 0 ? 'missing' : 'available';
      const avail = status === 'missing' ? 'missing' : 'available';
      insert.run(
        id,
        `D:\\Music\\${album}\\${i}.flac`,
        `d:\\music\\${album.toLowerCase()}\\${i}.flac`,
        title,
        artist,
        album,
        180_000 + (i % 120) * 1000,
        i % 3 === 0 ? 'ALAC' : 'FLAC',
        i % 3 === 0 ? 'M4A' : 'FLAC',
        44100,
        16,
        900_000,
        25_000_000,
        1_700_000_000_000 + i,
        status,
        avail,
        now,
        now,
      );
    }
  });
  tx();
}

test('NRC-09: Bounded Library Query API (50k tracks) reduces IPC payload >95% and preserves full playback scope', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nali-lib-bench-'));
  try {
    const dbPath = path.join(tmpDir, 'library.db');
    const conn = openLibraryDatabase(dbPath);
    seedSyntheticTracks(conn.db, 50_000);

    const trackRepo = new TrackRepository(conn.db);
    const rootRepo = new LibraryRootRepository(conn.db);
    const artworkRepo = new ArtworkRepository(conn.db);
    const artworkService = new ArtworkService({ trackRepo, artworkRepo, userDataDir: tmpDir });
    const libraryService = new LibraryService({ trackRepo, rootRepo, databasePath: dbPath, artworkService });

    const tSnap0 = performance.now();
    const fullSnapshot = libraryService.getSnapshot();
    const fullMs = performance.now() - tSnap0;
    const fullPayloadBytes = v8.serialize(fullSnapshot).byteLength;

    const tSum0 = performance.now();
    const summary = libraryService.getLibrarySummary();
    const sumMs = performance.now() - tSum0;
    assert.equal(summary.totalCount, 50_000);
    assert.equal(summary.availableCount, 48_000);
    assert.equal(summary.missingCount, 2_000);

    const tPage0 = performance.now();
    const page1 = libraryService.queryLibraryPage({ offset: 0, limit: 100, sortBy: 'title', sortDir: 'asc' });
    const pageMs = performance.now() - tPage0;
    const pagePayloadBytes = v8.serialize(page1).byteLength;

    assert.equal(page1.items.length, 100);
    assert.equal(page1.totalMatching, 50_000);
    // Verify >95% IPC payload reduction
    const reductionPct = ((fullPayloadBytes - pagePayloadBytes) / fullPayloadBytes) * 100;
    assert.ok(reductionPct > 95, `Expected >95% payload reduction, got ${reductionPct.toFixed(2)}%`);

    // Verify stable pagination across boundary (no duplicates, no missing)
    const page2 = libraryService.queryLibraryPage({ offset: 100, limit: 100, sortBy: 'title', sortDir: 'asc' });
    const ids1 = new Set(page1.items.map((x) => x.id));
    for (const item of page2.items) {
      assert.equal(ids1.has(item.id), false, 'Page 2 must not overlap Page 1');
    }

    // Verify Vietnamese diacritic-insensitive search via SQLite norm_search
    const searchPage = libraryService.queryLibraryPage({
      offset: 0,
      limit: 50,
      searchQuery: 'thuong nho',
      filterMode: 'available',
    });
    assert.ok(searchPage.totalMatching > 0);
    assert.ok(searchPage.items.every((item) => item.title.includes('Thương Nhớ') && item.status === 'available'));

    // Verify full Playback Scope is NOT truncated to page size (100)
    const scopeIds = libraryService.queryLibraryIds({ filterMode: 'available', sortBy: 'title', sortDir: 'asc' });
    assert.equal(scopeIds.totalMatching, 48_000);
    assert.equal(scopeIds.trackIds.length, 48_000);

    console.log(
      JSON.stringify({
        dataset: 50_000,
        fullSnapshotMs: Number(fullMs.toFixed(2)),
        fullPayloadMiB: Number((fullPayloadBytes / (1024 * 1024)).toFixed(2)),
        summaryMs: Number(sumMs.toFixed(2)),
        page100Ms: Number(pageMs.toFixed(2)),
        page100KiB: Number((pagePayloadBytes / 1024).toFixed(2)),
        ipcReductionPct: Number(reductionPct.toFixed(2)),
      }),
    );

    conn.db.close();
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('IRO-UAT-01 Automated: Artwork revisit after LRU pressure eviction serves exact bytes without mismatch', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nali-art-revisit-'));
  let conn: ReturnType<typeof openLibraryDatabase> | undefined;
  try {
    const dbPath = path.join(tmpDir, 'library.db');
    conn = openLibraryDatabase(dbPath);
    seedSyntheticTracks(conn.db, 2);

    const trackRepo = new TrackRepository(conn.db);
    const artworkRepo = new ArtworkRepository(conn.db);
    const artworkService = new ArtworkService({ trackRepo, artworkRepo, userDataDir: tmpDir });

    const trackId = '00000000-0000-4000-8000-000000000000';
    // Valid minimal 1x1 PNG
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    const thumbDir = path.join(tmpDir, 'artwork-thumbs');
    const customDir = path.join(tmpDir, 'artwork-custom');
    await fs.mkdir(thumbDir, { recursive: true });
    await fs.mkdir(customDir, { recursive: true });
    await fs.writeFile(path.join(customDir, 'c1.png'), pngBytes);
    await fs.writeFile(path.join(thumbDir, 'h1.png'), pngBytes);
    conn.db
      .prepare(
        `INSERT INTO track_artwork (track_id, custom_file, custom_mime, custom_hash, updated_at) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(trackId, 'c1.png', 'image/png', 'h1', new Date().toISOString());

    const url = `lossless-media://artwork/${trackId}?size=thumb&v=h1`;
    const res1 = await artworkService.resolveArtworkHttpResponse(new Request(url));
    assert.equal(res1.status, 200);
    const buf1 = Buffer.from(await res1.arrayBuffer());
    assert.ok(buf1.equals(pngBytes));
    assert.equal(artworkService.getThumbCacheStats().entries, 1);

    // Trigger pressure eviction -> cache drops to 0 bytes
    artworkService.reclaimThumbCache(0);
    assert.equal(artworkService.getThumbCacheStats().bytes, 0);

    // Revisit album -> serves exact bytes cleanly from disk and re-populates cache
    const res2 = await artworkService.resolveArtworkHttpResponse(new Request(url));
    assert.equal(res2.status, 200);
    const buf2 = Buffer.from(await res2.arrayBuffer());
    assert.ok(buf2.equals(pngBytes));
    assert.equal(artworkService.getThumbCacheStats().entries, 1);
  } finally {
    conn?.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
