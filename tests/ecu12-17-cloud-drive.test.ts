import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import {
  CloudAuthService,
  createPkcePair,
  parseGoogleOAuthClientJson,
  type SafeStorageAdapter,
} from '../src/main/services/cloud/cloud-auth-service';
import { CloudCacheService } from '../src/main/services/cloud/cloud-cache-service';
import { CloudLibraryService } from '../src/main/services/cloud/cloud-library-service';
import { CloudMediaService } from '../src/main/services/cloud/cloud-media-service';
import { MockGoogleDriveProvider } from '../src/main/services/cloud/google-drive-provider';
import { ListeningHistoryService } from '../src/main/services/listening-history-service';
import { RecapService } from '../src/main/services/recap-service';
import {
  isGdriveTrackId,
  makeGdriveTrackId,
  parseGdriveTrackId,
} from '../src/shared/contracts/cloud-drive';
import { trackLibrarySource } from '../src/shared/contracts/library-source';

function makeMockSafeStorage(available = true): SafeStorageAdapter {
  return {
    async isEncryptionAvailable() {
      return available;
    },
    async encryptString(plain) {
      return Buffer.from(`ENC:${Buffer.from(plain, 'utf8').toString('base64')}`, 'utf8');
    },
    async decryptString(buf) {
      const s = buf.toString('utf8');
      if (!s.startsWith('ENC:')) throw new Error('Corrupt encrypted blob');
      return Buffer.from(s.slice(4), 'base64').toString('utf8');
    },
  };
}

test('ECU-13: PKCE, safeStorage fail-closed, encrypted token persistence, single-flight refresh & disconnect', async () => {
  const { verifier, challenge } = createPkcePair();
  assert.ok(verifier.length >= 43 && challenge !== verifier);

  const client = parseGoogleOAuthClientJson(
    JSON.stringify({ installed: { client_id: 'cid-123.apps.googleusercontent.com', client_secret: 'sec' } }),
  );
  assert.equal(client.clientId, 'cid-123.apps.googleusercontent.com');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecu13-auth-'));
  const conn = openLibraryDatabase(':memory:');
  try {
    // Fail-closed when safeStorage unavailable
    const unsafeAuth = new CloudAuthService({
      db: conn.db,
      userDataDir: tmpDir,
      storage: makeMockSafeStorage(false),
    });
    await assert.rejects(() => unsafeAuth.importClientConfig('{"installed":{"client_id":"cid"}}'));

    // Normal encrypted flow + single-flight refresh
    let refreshCalls = 0;
    const auth = new CloudAuthService({
      db: conn.db,
      userDataDir: tmpDir,
      storage: makeMockSafeStorage(true),
      fetchImpl: async (url) => {
        if (String(url).includes('token')) {
          refreshCalls += 1;
          return new Response(
            JSON.stringify({ access_token: `fresh-tok-${refreshCalls}`, expires_in: 3600 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('', { status: 200 });
      },
    });

    await auth.importClientConfig('{"installed":{"client_id":"cid-123","client_secret":"sec"}}');
    auth.upsertAccountRecord({ accountId: 'acc-1', email: 'user@example.com', status: 'connected' });
    await auth.storeTokens('acc-1', {
      accessToken: 'expired-tok',
      refreshToken: 'ref-1',
      expiresAtMs: Date.now() - 10_000,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
    });

    // Verify no plaintext token on disk
    const tokenBytes = fs.readFileSync(path.join(tmpDir, 'cloud-secrets', 'token-acc-1.bin'), 'utf8');
    assert.equal(tokenBytes.includes('expired-tok'), false);

    // Concurrent calls share single-flight refresh
    const [t1, t2, t3] = await Promise.all([
      auth.getValidAccessToken('acc-1'),
      auth.getValidAccessToken('acc-1'),
      auth.getValidAccessToken('acc-1'),
    ]);
    assert.equal(refreshCalls, 1);
    assert.equal(t1, 'fresh-tok-1');
    assert.equal(t2, 'fresh-tok-1');
    assert.equal(t3, 'fresh-tok-1');

    await auth.disconnectAccount('acc-1', true);
    await assert.rejects(() => auth.getValidAccessToken('acc-1'));
  } finally {
    conn.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ECU-14, ECU-15 & ECU-16: Cloud Library scan, incremental sync, byte-exact Range streaming, LRU cache & offline pin', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecu14-16-cloud-'));
  const conn = openLibraryDatabase(':memory:');
  try {
    const schemaRow = conn.db.prepare('SELECT MAX(version) AS v FROM schema_migrations').get() as { v: number };
    assert.ok(schemaRow.v >= 12, `Expected schema v12+, got ${schemaRow.v}`);

    const auth = new CloudAuthService({
      db: conn.db,
      userDataDir: tmpDir,
      storage: makeMockSafeStorage(true),
    });
    auth.upsertAccountRecord({ accountId: 'acc-1', email: 'test@example.com', status: 'connected' });

    const provider = new MockGoogleDriveProvider();
    const flacBytes = crypto.randomBytes(320 * 1024); // 320 KiB synthetic audio bytes
    const expectedHash = crypto.createHash('sha256').update(flacBytes).digest('hex');

    // Folder with cycle + shortcut + audio file
    provider.seedFolder('folder-root', [
      { id: 'folder-sub', name: 'Lossless', mimeType: 'application/vnd.google-apps.folder' },
      { id: 'shortcut-1', name: 'Outside', mimeType: 'application/vnd.google-apps.shortcut', shortcutTargetId: 'outside-folder' },
    ]);
    provider.seedFolder('folder-sub', [
      { id: 'folder-root', name: 'CycleBack', mimeType: 'application/vnd.google-apps.folder' },
    ]);
    provider.seedAudioFile({
      id: 'file-flac-1',
      name: '01 - Bản Tình Ca.flac',
      mimeType: 'audio/flac',
      parents: ['folder-sub'],
      bytes: flacBytes,
      revisionId: 'rev-1',
    });

    const library = new CloudLibraryService({ db: conn.db, provider });
    library.addFolder('acc-1', 'folder-root', 'Nhạc Cá Nhân');
    const scanRes = await library.scanAccountFolders('acc-1', { extractMetadata: false });
    assert.equal(scanRes.scannedFolders, 2); // cycle prevented!
    assert.equal(scanRes.indexedTracks, 1);

    const tracks = library.listTracks('acc-1');
    assert.equal(tracks[0].trackId, makeGdriveTrackId('acc-1', 'file-flac-1'));
    assert.equal(isGdriveTrackId(tracks[0].trackId), true);
    assert.deepEqual(parseGdriveTrackId(tracks[0].trackId), { accountId: 'acc-1', fileId: 'file-flac-1' });
    assert.equal(trackLibrarySource(tracks[0].trackId), 'gdrive');

    // ECU-15: Streaming & Range parity
    const cache = new CloudCacheService({
      db: conn.db,
      userDataDir: tmpDir,
      maxTempCacheBytes: 400 * 1024, // small temp limit to test LRU
    });
    const media = new CloudMediaService({ db: conn.db, provider, cache });

    // Path traversal blocked
    const badResp = await media.resolveMediaHttpResponse(
      new Request('lossless-media://gdrive-track/acc-1/..%2Fsecret'),
    );
    assert.equal(badResp.status, 403);

    // Partial Range 206
    const rangeResp = await media.resolveMediaHttpResponse(
      new Request('lossless-media://gdrive-track/acc-1/file-flac-1', {
        headers: { Range: 'bytes=1024-2047' },
      }),
    );
    assert.equal(rangeResp.status, 206);
    assert.equal(rangeResp.headers.get('content-range'), `bytes 1024-2047/${flacBytes.length}`);
    const rangeBuf = Buffer.from(await rangeResp.arrayBuffer());
    assert.equal(Buffer.compare(rangeBuf, flacBytes.subarray(1024, 2048)), 0);

    // Full stream hash parity
    const fullResp = await media.resolveMediaHttpResponse(
      new Request('lossless-media://gdrive-track/acc-1/file-flac-1'),
    );
    assert.equal(fullResp.status, 200);
    const fullBuf = Buffer.from(await fullResp.arrayBuffer());
    assert.equal(crypto.createHash('sha256').update(fullBuf).digest('hex'), expectedHash);

    // ECU-16: Offline pin protected from temp cache clear & served from offline
    await cache.downloadForOffline({
      accountId: 'acc-1',
      fileId: 'file-flac-1',
      revisionId: 'rev-1',
      expectedSizeBytes: flacBytes.length,
      md5Checksum: crypto.createHash('md5').update(flacBytes).digest('hex'),
      provider,
    });
    assert.equal(cache.clearTempCache('acc-1'), 0); // Pinned offline protected!
    const offlineResp = await media.resolveMediaHttpResponse(
      new Request('lossless-media://gdrive-track/acc-1/file-flac-1'),
    );
    assert.equal(offlineResp.headers.get('x-not-cloud-source'), 'offline');

    // Incremental change marks file trashed
    provider.pushChange({ fileId: 'file-flac-1', removed: true });
    const syncRes = await library.syncIncrementalChanges('acc-1');
    assert.equal(syncRes.removed, 1);
    assert.equal(library.listTracks('acc-1')[0].status, 'trashed');

    // Disconnecting account blocks media access even for cached offline copy
    await auth.disconnectAccount('acc-1', false);
    const blockedResp = await media.resolveMediaHttpResponse(
      new Request('lossless-media://gdrive-track/acc-1/file-flac-1'),
    );
    assert.equal(blockedResp.status, 401);
  } finally {
    conn.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ECU-17: Google Drive Listening History integrates into RecapSourceDistribution', () => {
  const conn = openLibraryDatabase(':memory:');
  try {
    const history = new ListeningHistoryService({ db: conn.db });
    const recap = new RecapService({ db: conn.db });
    const trackId = makeGdriveTrackId('acc-1', 'file-99');
    const t0 = new Date(2026, 6, 1, 14, 0, 0).getTime();

    history.recordEvent({
      eventId: 'evt-gdrive-1',
      playbackSessionId: 'sess-gd-1',
      deviceId: 'dev-1',
      canonicalTrackId: trackId,
      sourceTrackId: trackId,
      sourceType: 'gdrive',
      trackTitle: 'Cloud Lossless Track',
      artist: 'Cloud Artist',
      album: 'Cloud Album',
      genre: 'Jazz',
      releaseYear: 2025,
      startedAtMs: t0,
      endedAtMs: t0 + 120_000,
      actualListenedMs: 120_000,
      trackDurationMs: 200_000,
      sourceCodec: 'flac',
      sourceContainer: 'flac',
      sourceSampleRateHz: 96_000,
      sourceBitDepth: 24,
      playbackEngine: 'native',
      outputMode: 'wasapi-exclusive',
      bitPerfectVerified: false,
      isFinalized: true,
    });

    const snap = recap.getRecapSnapshot({ type: 'yearly', year: 2026 });
    assert.equal(snap.core.qualifiedPlays, 1);
    assert.equal(snap.audiophile.sourceDistribution[0]?.sourceType, 'gdrive');
    assert.equal(snap.audiophile.sourceDistribution[0]?.pct, 100);
  } finally {
    conn.close();
  }
});
