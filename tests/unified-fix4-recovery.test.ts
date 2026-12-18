import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/main/database/migrations';
import { CloudDriveManager } from '../src/main/services/cloud/cloud-drive-manager';
import {
  makeGdriveTrackId,
  sanitizeExportFilename,
  type CloudDownloadJobRecord,
  type CloudProviderAdapter,
} from '../src/shared/contracts/cloud-drive';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createMockProvider(payload: Buffer): CloudProviderAdapter {
  const md5 = crypto.createHash('md5').update(payload).digest('hex');
  return {
    async listFolderChildren() {
      return {
        files: [
          {
            id: 'file-flac-1',
            name: 'Track One.flac',
            mimeType: 'audio/flac',
            sizeBytes: payload.length,
            md5Checksum: md5,
            headRevisionId: 'rev-1',
          },
        ],
      };
    },
    async getFileMetadata() {
      return {
        id: 'file-flac-1',
        name: 'Track One.flac',
        mimeType: 'audio/flac',
        sizeBytes: payload.length,
        md5Checksum: md5,
        headRevisionId: 'rev-1',
      };
    },
    async getChangesStartPageToken() {
      return 'tok-1';
    },
    async listChanges() {
      return { changes: [], newStartPageToken: 'tok-2' };
    },
    async fetchMediaRange(_accountId, _fileId, rangeHeader) {
      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = Number(startStr);
        const end = endStr ? Math.min(payload.length - 1, Number(endStr)) : payload.length - 1;
        const slice = payload.subarray(start, end + 1);
        const headers: Record<string, string> = {
          'content-type': 'audio/flac',
          'content-length': String(slice.length),
          'content-range': `bytes ${start}-${end}/${payload.length}`,
        };
        return {
          status: 206,
          headers,
          body: slice,
        };
      }
      const headers: Record<string, string> = {
        'content-type': 'audio/flac',
        'content-length': String(payload.length),
      };
      return {
        status: 200,
        headers,
        body: payload,
      };
    },
  };
}

test('UNIFIED-FIX4: Download Manager progress, offline playback, removal, export collision, and safe storage migration', async () => {
  const userDataDir = makeTempDir('not-fix4-ud-');
  const exportDir = makeTempDir('not-fix4-exp-');
  const migratedDir = makeTempDir('not-fix4-mig-');
  const dbPath = path.join(userDataDir, 'test.sqlite');
  const db = new Database(dbPath);

  try {
    runMigrations(db);
    const now = new Date().toISOString();
    const accountId = 'acc-1';
    const fileId = 'file-flac-1';
    const trackId = makeGdriveTrackId(accountId, fileId);
    const payload = Buffer.from('fLaC' + 'A'.repeat(4096));
    const md5 = crypto.createHash('md5').update(payload).digest('hex');

    db.prepare(
      "INSERT INTO cloud_accounts (account_id, provider, email, display_name, status, created_at, updated_at) VALUES (?, 'gdrive', 'u@example.com', 'User', 'connected', ?, ?)",
    ).run(accountId, now, now);
    db.prepare(
      "INSERT INTO cloud_folders (id, account_id, folder_id, folder_name) VALUES ('f1', ?, 'root', 'Music')",
    ).run(accountId);
    db.prepare(
      `INSERT INTO cloud_tracks (
         track_id, account_id, file_id, folder_id, revision_id, title, artist,
         file_size_bytes, md5_checksum, mime_type, status, updated_at
       ) VALUES (?, ?, ?, 'root', 'rev-1', 'Song One', 'Artist', ?, ?, 'audio/flac', 'available', ?)`,
    ).run(trackId, accountId, fileId, payload.length, md5, now);

    const exportedCallbacks: CloudDownloadJobRecord[] = [];
    const manager = new CloudDriveManager({
      db,
      userDataDir,
      defaultExportDir: exportDir,
      provider: createMockProvider(payload),
      onExportCompleted: (job) => exportedCallbacks.push(job),
    });

    // 1. Offline download with progress events
    const statuses: string[] = [];
    const unsub = manager.downloads.onProgress((job) => statuses.push(job.status));
    const offlineJob = manager.downloads.enqueueDownload({ trackId, mode: 'offline' });
    // Wait for completion
    for (let i = 0; i < 40; i += 1) {
      const latest = manager.downloads.getJob(offlineJob.jobId);
      if (latest?.status === 'completed' || latest?.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 25));
    }
    unsub();

    const completedOffline = manager.downloads.getJob(offlineJob.jobId);
    assert.equal(completedOffline?.status, 'completed');
    assert.equal(completedOffline?.downloadedBytes, payload.length);
    assert.ok(statuses.includes('verifying'));
    assert.ok(completedOffline?.finalPath && fs.existsSync(completedOffline.finalPath));

    // 2. Cached offline file serves HTTP 206 & records sanitized diagnostics
    const rangeResp = await manager.media.resolveMediaHttpResponse(
      new Request(`lossless-media://gdrive-track/${accountId}/${fileId}`, {
        headers: { range: 'bytes=0-15' },
      }),
    );
    assert.equal(rangeResp.status, 206);
    assert.equal(rangeResp.headers.get('X-NOT-Cloud-Source'), 'offline');
    const diags = manager.media.getDiagnostics();
    assert.equal(diags.length, 1);
    assert.equal(diags[0]?.transport, 'offline_cache');

    // 3. Safe offline storage migration to another directory
    const oldPath = completedOffline!.finalPath!;
    const migSnap = await manager.migrateOfflineStorage(migratedDir);
    assert.equal(migSnap.downloadPreferences?.offlineStorageDir, path.resolve(migratedDir));
    assert.ok(!fs.existsSync(oldPath), 'Old offline file should be removed after verification');
    const cachedAfterMig = manager.cache.getCompleteCachedFile(accountId, fileId, 'rev-1');
    assert.ok(cachedAfterMig && cachedAfterMig.localPath.startsWith(path.resolve(migratedDir)));
    assert.ok(fs.existsSync(cachedAfterMig.localPath));

    // 4. Remove offline download preserves Google Drive track record
    const afterRemove = await manager.removeOfflineTrack(trackId);
    assert.equal(afterRemove.tracks.length, 1);
    assert.equal(afterRemove.tracks[0]?.isPinnedOffline, false);
    assert.ok(!fs.existsSync(cachedAfterMig.localPath));

    // 5. Original file export with filename collision & optional Local import
    const exportJob1 = manager.downloads.enqueueDownload({
      trackId,
      mode: 'export',
      destinationDir: exportDir,
      collisionPolicy: 'rename',
      importToLocal: false,
    });
    for (let i = 0; i < 40; i += 1) {
      const latest = manager.downloads.getJob(exportJob1.jobId);
      if (latest?.status === 'completed' || latest?.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 25));
    }
    const doneExp1 = manager.downloads.getJob(exportJob1.jobId);
    assert.equal(doneExp1?.status, 'completed');
    assert.equal(exportedCallbacks.length, 0);
    assert.ok(doneExp1?.finalPath && fs.existsSync(doneExp1.finalPath));

    const exportJob2 = manager.downloads.enqueueDownload({
      trackId,
      mode: 'export',
      destinationDir: exportDir,
      collisionPolicy: 'rename',
      importToLocal: true,
    });
    for (let i = 0; i < 40; i += 1) {
      const latest = manager.downloads.getJob(exportJob2.jobId);
      if (latest?.status === 'completed' || latest?.status === 'failed') break;
      await new Promise((r) => setTimeout(r, 25));
    }
    const doneExp2 = manager.downloads.getJob(exportJob2.jobId);
    assert.equal(doneExp2?.status, 'completed');
    assert.notEqual(doneExp2?.finalPath, doneExp1?.finalPath);
    assert.equal(exportedCallbacks.length, 1);

    // Filename sanitization for Windows reserved names & unsafe chars
    assert.equal(sanitizeExportFilename('CON.flac'), 'CON_file.flac');
    assert.equal(sanitizeExportFilename('a?b.flac'), 'a_b.flac');
  } finally {
    db.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
    fs.rmSync(exportDir, { recursive: true, force: true });
    fs.rmSync(migratedDir, { recursive: true, force: true });
  }
});

test('UNIFIED-FIX4: Source separation, uiStore playTrack gdrive routing, and Mini Player live waveform recovery', () => {
  const uiStoreSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'stores', 'ui-store.ts'),
    'utf8',
  );
  assert.ok(uiStoreSrc.includes("safeReadJson<LibrarySourceId>('doremi_library_source_v1', 'local')"));
  assert.ok(uiStoreSrc.includes('if (isGdriveTrackId(trackId))'));
  assert.ok(uiStoreSrc.includes('cloudStore.subscribe('));

  const libPageSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'pages', 'LibraryPage.tsx'),
    'utf8',
  );
  assert.ok(libPageSrc.includes('<LibrarySourceHub'));
  assert.ok(libPageSrc.includes('<DownloadDestinationModal'));
  assert.ok(libPageSrc.includes('<DownloadManagerModal'));

  const bridgeSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'player', 'mini-player-bridge.ts'),
    'utf8',
  );
  assert.ok(bridgeSrc.includes('ensureWaveformAnalyzed'));
  assert.ok(bridgeSrc.includes('liveEnergy: 0'));
});
