import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import v8 from 'node:v8';
import { openLibraryDatabase } from '../../src/main/database/connection';
import { TrackRepository } from '../../src/main/database/track-repository';
import { LibraryRootRepository } from '../../src/main/database/library-root-repository';
import { ArtworkRepository } from '../../src/main/database/artwork-repository';
import { ArtworkService } from '../../src/main/services/artwork-service';
import { LibraryService } from '../../src/main/services/library-service';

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

interface BenchmarkRow {
  datasetSize: number;
  fullSnapshotMs: number;
  fullSnapshotBytes: number;
  summaryMs: number;
  summaryBytes: number;
  page100Ms: number;
  page100Bytes: number;
  searchVnMs: number;
  searchVnMatches: number;
  queryIdsMs: number;
  queryIdsCount: number;
  ipcReductionPct: number;
}

async function runForSize(size: number): Promise<BenchmarkRow> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), `nali-bench-${size}-`));
  let conn: ReturnType<typeof openLibraryDatabase> | undefined;
  try {
    const dbPath = path.join(tmpDir, 'library.db');
    conn = openLibraryDatabase(dbPath);
    seedSyntheticTracks(conn.db, size);

    const trackRepo = new TrackRepository(conn.db);
    const rootRepo = new LibraryRootRepository(conn.db);
    const artworkRepo = new ArtworkRepository(conn.db);
    const artworkService = new ArtworkService({
      userDataDir: tmpDir,
      artworkRepo,
      trackRepo,
    });
    const libraryService = new LibraryService({
      databasePath: dbPath,
      trackRepo,
      rootRepo,
      artworkService,
      platform: 'win32',
    });

    const t0 = performance.now();
    const snapshot = libraryService.getSnapshot();
    const fullSnapshotMs = Number((performance.now() - t0).toFixed(2));
    const fullSnapshotBytes = v8.serialize(snapshot).byteLength;

    const t1 = performance.now();
    const summary = libraryService.getLibrarySummary();
    const summaryMs = Number((performance.now() - t1).toFixed(2));
    const summaryBytes = v8.serialize(summary).byteLength;

    const t2 = performance.now();
    const page100 = libraryService.queryLibraryPage({
      offset: 0,
      limit: 100,
      sortBy: 'added_at',
      sortDir: 'desc',
      filterMode: 'all',
    });
    const page100Ms = Number((performance.now() - t2).toFixed(2));
    const page100Bytes = v8.serialize(page100).byteLength;

    const t3 = performance.now();
    const searchVn = libraryService.queryLibraryPage({
      offset: 0,
      limit: 100,
      searchQuery: 'thuong nho',
      filterMode: 'all',
    });
    const searchVnMs = Number((performance.now() - t3).toFixed(2));

    const t4 = performance.now();
    const ids = libraryService.queryLibraryIds({ filterMode: 'available' });
    const queryIdsMs = Number((performance.now() - t4).toFixed(2));

    const ipcReductionPct = Number(
      (((fullSnapshotBytes - (summaryBytes + page100Bytes)) / fullSnapshotBytes) * 100).toFixed(2),
    );

    return {
      datasetSize: size,
      fullSnapshotMs,
      fullSnapshotBytes,
      summaryMs,
      summaryBytes,
      page100Ms,
      page100Bytes,
      searchVnMs,
      searchVnMatches: searchVn.totalMatching,
      queryIdsMs,
      queryIdsCount: ids.trackIds.length,
      ipcReductionPct,
    };
  } finally {
    conn?.db.close();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function main(): Promise<void> {
  const sizes = [1_000, 10_000, 25_000, 50_000];
  const results: BenchmarkRow[] = [];
  for (const size of sizes) {
    results.push(await runForSize(size));
  }
  const outPath = path.resolve('qa/logs/nali/library-benchmark.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    results,
  };
  await fs.writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
