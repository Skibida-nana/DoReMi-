import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import Database from 'better-sqlite3';
import { ArtworkRepository } from '../src/main/database/artwork-repository';
import { openLibraryDatabase } from '../src/main/database/connection';
import { LibraryRootRepository } from '../src/main/database/library-root-repository';
import { LyricsRepository } from '../src/main/database/lyrics-repository';
import { TrackRepository } from '../src/main/database/track-repository';
import { ArtworkService } from '../src/main/services/artwork-service';
import { ConnectClientService } from '../src/main/services/connect/connect-client';
import { ConnectRepository } from '../src/main/services/connect/connect-repository';
import { ConnectHostService } from '../src/main/services/connect/host-service';
import { ConnectSecretStorage } from '../src/main/services/connect/secret-storage';
import { LyricsService } from '../src/main/services/lyrics-service';
import { normalizeTrackPath } from '../src/main/services/path-utils';

function resolveFfmpegBin(): string {
  const candidates = [
    process.env.FFMPEG_PATH,
    process.env.DOREMI_REAL_FFMPEG_DIR
      ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
      : undefined,
    path.join(os.tmpdir(), 'not-final-audit-ffmpeg', 'ffmpeg-9.1-essentials_build', 'bin', 'ffmpeg.exe'),
    'ffmpeg',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (c === 'ffmpeg' || fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

const FFMPEG_BIN = resolveFfmpegBin();
const SIDECAR_PATH = path.resolve(
  'qa/experiments/nrc14-tauri/src-tauri/resources/connect-sidecar.cjs',
);

async function runStep<T>(
  id: string,
  name: string,
  deadlineMs: number,
  fn: () => Promise<T>,
): Promise<T> {
  const start = Date.now();
  console.log(`[CCA-E2E][${id}] START ${name} deadline=${deadlineMs}ms`);
  const heartbeat = setInterval(() => {
    console.log(
      `[CCA-E2E][HEARTBEAT] stage=${id} elapsed=${Date.now() - start}ms deadline=${deadlineMs}ms status=waiting`,
    );
  }, 10_000);
  heartbeat.unref?.();

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`STEP_TIMEOUT(${id}): ${name} exceeded ${deadlineMs}ms`));
        }, deadlineMs);
      }),
    ]);
    console.log(`[CCA-E2E][${id}] PASS ${name} duration=${Date.now() - start}ms`);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[CCA-E2E][${id}] FAIL ${name} duration=${Date.now() - start}ms err=${msg}`);
    throw err;
  } finally {
    clearInterval(heartbeat);
    if (timer) clearTimeout(timer);
  }
}

interface SidecarHandle {
  child: ChildProcess;
  mediaBridgePort: number;
  mediaToken: string;
  rpc: (method: string, params?: unknown[], timeoutMs?: number) => Promise<unknown>;
  sendRaw: (rawLine: string) => void;
  shutdown: (timeoutMs?: number) => Promise<number | null>;
}

async function spawnSidecar(opts: {
  userDataDir: string;
  libraryDbPath?: string;
  artworkDir?: string;
}): Promise<SidecarHandle> {
  const mediaToken = crypto.randomBytes(32).toString('hex');
  const child = spawn(process.execPath, [SIDECAR_PATH], {
    env: {
      ...process.env,
      NOT_CONNECT_USER_DATA_DIR: opts.userDataDir,
      NOT_CONNECT_LIBRARY_DB: opts.libraryDbPath ?? '',
      NOT_CONNECT_ARTWORK_DIR: opts.artworkDir ?? path.join(opts.userDataDir, 'artwork-cache'),
      NOT_CONNECT_MEDIA_TOKEN: mediaToken,
      NOT_CONNECT_ENABLE_MDNS: '0',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });

  const pending = new Map<
    number,
    { resolve: (val: unknown) => void; reject: (err: Error) => void }
  >();
  let readyResolve!: (payload: { mediaBridgePort: number }) => void;
  let readyReject!: (err: Error) => void;
  const readyPromise = new Promise<{ mediaBridgePort: number }>((resolve, reject) => {
    readyResolve = resolve;
    readyReject = reject;
  });
  const readyTimer = setTimeout(() => {
    readyReject(new Error(`Sidecar ready timeout (${stderr})`));
  }, 15_000);

  let stderr = '';
  child.stderr?.on('data', (chunk) => {
    stderr += chunk.toString('utf8');
  });

  child.once('exit', (code) => {
    clearTimeout(readyTimer);
    readyReject(new Error(`Sidecar exited early (code=${code}, stderr=${stderr})`));
    for (const [id, p] of pending.entries()) {
      pending.delete(id);
      p.reject(new Error(`SIDECAR_EXITED: Process exited with code ${code}`));
    }
  });

  let buffer = '';
  child.stdout?.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        continue;
      }
      if (msg.event === 'ready') {
        clearTimeout(readyTimer);
        readyResolve(msg.payload as { mediaBridgePort: number });
      } else if (msg.event === 'fatal') {
        clearTimeout(readyTimer);
        readyReject(new Error(`Sidecar fatal: ${JSON.stringify(msg.payload)}`));
      } else if (typeof msg.id === 'number' && pending.has(msg.id)) {
        const p = pending.get(msg.id)!;
        pending.delete(msg.id);
        if (msg.ok) {
          p.resolve(msg.result);
        } else {
          const errObj = msg.error as { code?: string; message?: string } | undefined;
          p.reject(new Error(`${errObj?.code ?? 'ERR'}: ${errObj?.message ?? 'RPC failed'}`));
        }
      }
    }
  });

  let nextId = 1;
  const rpc = (method: string, params: unknown[] = [], timeoutMs = 15_000): Promise<unknown> =>
    new Promise((resolve, reject) => {
      if (child.exitCode !== null) {
        return reject(new Error(`SIDECAR_EXITED: Cannot call ${method}`));
      }
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`RPC_TIMEOUT(${method}, ${timeoutMs}ms)`));
      }, timeoutMs);
      pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      child.stdin?.write(`${JSON.stringify({ id, method, params })}\n`);
    });

  const sendRaw = (rawLine: string) => {
    child.stdin?.write(`${rawLine}\n`);
  };

  const shutdown = async (timeoutMs = 5_000): Promise<number | null> => {
    if (child.exitCode !== null) {
      return child.exitCode;
    }
    const exitP = new Promise<number | null>((resolve) => {
      const t = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve(child.exitCode);
      }, timeoutMs);
      child.once('exit', (code) => {
        clearTimeout(t);
        resolve(code);
      });
    });
    await rpc('shutdown', [], Math.min(timeoutMs, 3_000)).catch(() => {});
    return exitP;
  };

  const ready = await readyPromise;
  return {
    child,
    mediaBridgePort: ready.mediaBridgePort,
    mediaToken,
    rpc,
    sendRaw,
    shutdown,
  };
}

function createTauriLibraryFixture(
  dbPath: string,
  musicDir: string,
  artworkDir: string,
): {
  rootId: string;
  flacTrackId: string;
  alacTrackId: string;
  flacBytes: Buffer;
  artBytes: Buffer;
} {
  fs.mkdirSync(musicDir, { recursive: true });
  fs.mkdirSync(artworkDir, { recursive: true });

  const flacPath = path.join(musicDir, '01-test-lossless.flac');
  const alacPath = path.join(musicDir, '02-test-alac.m4a');
  const lrcPath = path.join(musicDir, '01-test-lossless.lrc');

  execFileSync(
    FFMPEG_BIN,
    [
      '-y', '-nostdin', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100:duration=1',
      '-c:a', 'flac', flacPath,
    ],
    { stdio: 'ignore', timeout: 30_000 },
  );
  execFileSync(
    FFMPEG_BIN,
    [
      '-y', '-nostdin', '-f', 'lavfi', '-i', 'sine=frequency=528:sample_rate=44100:duration=1',
      '-c:a', 'alac', alacPath,
    ],
    { stdio: 'ignore', timeout: 30_000 },
  );

  fs.writeFileSync(lrcPath, '[00:00.10]Xin chào NỐT Connect\n[00:00.50]Lossless Tauri CCA\n', 'utf8');
  const artBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const artHash = crypto.createHash('sha256').update(artBytes).digest('hex').slice(0, 16);
  fs.writeFileSync(path.join(artworkDir, `${artHash}.png`), artBytes);

  const flacBytes = fs.readFileSync(flacPath);
  const alacStat = fs.statSync(alacPath);
  const flacStat = fs.statSync(flacPath);

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS tracks(
      id TEXT PRIMARY KEY,
      original_path TEXT NOT NULL,
      normalized_path TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT,
      album_artist TEXT,
      track_number INTEGER,
      disc_number INTEGER,
      year INTEGER,
      genre TEXT,
      duration_ms INTEGER,
      codec TEXT,
      container TEXT,
      sample_rate_hz INTEGER,
      bit_depth INTEGER,
      channels INTEGER,
      file_size_bytes INTEGER,
      modified_at_ms INTEGER,
      status TEXT NOT NULL,
      added_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      artwork_hash TEXT,
      artwork_ext TEXT,
      artwork_source TEXT
    );
    CREATE TABLE IF NOT EXISTS library_roots(
      id TEXT PRIMARY KEY,
      original_path TEXT NOT NULL,
      normalized_path TEXT NOT NULL UNIQUE,
      added_at TEXT NOT NULL,
      last_scanned_at TEXT,
      status TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS track_lyrics(
      track_id TEXT PRIMARY KEY,
      custom_content TEXT,
      custom_format TEXT,
      embedded_content TEXT,
      embedded_mtime_ms INTEGER,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const rootId = '11111111-1111-4111-8111-111111111111';
  const flacTrackId = '22222222-2222-4222-8222-222222222221';
  const alacTrackId = '22222222-2222-4222-8222-222222222222';
  const now = new Date().toISOString();

  db.prepare(
    'INSERT INTO library_roots (id, original_path, normalized_path, added_at, status, enabled) VALUES (?, ?, ?, ?, ?, 1)',
  ).run(rootId, musicDir, normalizeTrackPath(musicDir), now, 'available');

  db.prepare(
    `INSERT INTO tracks (id, original_path, normalized_path, title, artist, album, track_number, duration_ms, codec, container, sample_rate_hz, bit_depth, channels, file_size_bytes, modified_at_ms, status, added_at, updated_at, artwork_hash, artwork_ext, artwork_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    flacTrackId,
    flacPath,
    normalizeTrackPath(flacPath),
    'CCA FLAC Test',
    'NỐT Lab',
    'CCA Album',
    1,
    1000,
    'FLAC',
    'flac',
    44100,
    16,
    2,
    flacStat.size,
    Math.floor(flacStat.mtimeMs),
    'available',
    now,
    now,
    artHash,
    'png',
    'embedded',
  );

  db.prepare(
    `INSERT INTO tracks (id, original_path, normalized_path, title, artist, album, track_number, duration_ms, codec, container, sample_rate_hz, bit_depth, channels, file_size_bytes, modified_at_ms, status, added_at, updated_at, artwork_hash, artwork_ext, artwork_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    alacTrackId,
    alacPath,
    normalizeTrackPath(alacPath),
    'CCA ALAC Test',
    'NỐT Lab',
    'CCA Album',
    2,
    1000,
    'ALAC',
    'm4a',
    44100,
    16,
    2,
    alacStat.size,
    Math.floor(alacStat.mtimeMs),
    'available',
    now,
    now,
    artHash,
    'png',
    'embedded',
  );

  db.close();
  return { rootId, flacTrackId, alacTrackId, flacBytes, artBytes };
}

async function fetchMediaBridge(
  port: number,
  token: string,
  reqPath: string,
  method = 'GET',
  rangeHeader?: string,
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        timeout: 10_000,
        headers: {
          'x-not-media-token': token,
          Connection: 'close',
          ...(rangeHeader ? { Range: rangeHeader } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`MediaBridge timeout: ${reqPath}`)));
    req.on('error', reject);
    req.end();
  });
}

test('Group A+C+D+E+F+G+H: Tauri Sidecar Host/Client <-> Electron Reference, Pairing, TLS/SPKI, FLAC/ALAC Streaming, Range, Lyrics, Artwork, Revocation', async () => {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cca-e2e-'));
  const tauriHostDir = path.join(baseDir, 'tauri-host');
  const tauriClientDir = path.join(baseDir, 'tauri-client');
  const electronDir = path.join(baseDir, 'electron-ref');
  const musicDir = path.join(baseDir, 'music');
  const artworkDir = path.join(tauriHostDir, 'artwork-cache');
  const tauriLibDb = path.join(tauriHostDir, 'cca-library.db');

  fs.mkdirSync(tauriHostDir, { recursive: true });
  fs.mkdirSync(tauriClientDir, { recursive: true });
  fs.mkdirSync(electronDir, { recursive: true });

  let tauriHost: SidecarHandle | null = null;
  let tauriClient: SidecarHandle | null = null;
  let electronClient: ConnectClientService | null = null;
  let electronDbConn: ReturnType<typeof openLibraryDatabase> | null = null;

  try {
    const fixture = await runStep('01/12', 'fixture-generation', 30_000, async () =>
      createTauriLibraryFixture(tauriLibDb, musicDir, artworkDir),
    );

    [tauriHost, tauriClient] = await runStep('02/12', 'sidecar-spawn', 20_000, async () =>
      Promise.all([
        spawnSidecar({ userDataDir: tauriHostDir, libraryDbPath: tauriLibDb, artworkDir }),
        spawnSidecar({ userDataDir: tauriClientDir }),
      ]),
    );

    electronDbConn = openLibraryDatabase(path.join(electronDir, 'library.db'));
    const electronConnectRepo = new ConnectRepository(electronDbConn.db);
    const electronSecrets = new ConnectSecretStorage({ userDataDir: electronDir, allowFileFallback: true });
    electronClient = new ConnectClientService({
      connectRepo: electronConnectRepo,
      secrets: electronSecrets,
    });

    await runStep('03/12', 'host-port-conflict-and-start', 15_000, async () => {
      const blocker = net.createServer();
      await new Promise<void>((r) => blocker.listen(0, '127.0.0.1', () => r()));
      try {
        const busyPort = (blocker.address() as net.AddressInfo).port;
        await tauriHost!.rpc('connect.updateHostConfig', [
          { bindAddress: '127.0.0.1', port: busyPort, displayName: 'Tauri Host CCA' },
        ]);
        const conflictSnap = (await tauriHost!.rpc('connect.startHost')) as {
          state: string;
          listeningPort: number | null;
          lastError: string | null;
        };
        assert.equal(conflictSnap.state, 'ERROR');
        assert.equal(conflictSnap.listeningPort, null);
        assert.ok(conflictSnap.lastError && conflictSnap.lastError.length > 0);
      } finally {
        await new Promise<void>((r) => blocker.close(() => r()));
      }
    });

    const startedHost = await runStep('04/12', 'host-start-and-share', 15_000, async () => {
      await tauriHost!.rpc('connect.updateHostConfig', [{ bindAddress: '127.0.0.1', port: 0 }]);
      await tauriHost!.rpc('connect.addSharedSource', [fixture.rootId]);
      const snap = (await tauriHost!.rpc('connect.startHost')) as {
        state: string;
        listeningPort: number;
        identity: { hostId: string; fingerprintSha256: string };
        sharedTrackCount: number;
      };
      assert.ok(snap.state === 'STANDBY' || snap.state === 'ACTIVE');
      assert.ok(snap.listeningPort > 0);
      assert.equal(snap.sharedTrackCount, 2);
      return snap;
    });

    const inv = await runStep('05/12', 'qr-invitation-and-spki-negative', 15_000, async () => {
      const created = (await tauriHost!.rpc('connect.createInvitation', [
        { autoApproveSingleUse: true },
      ])) as { pairingPayload: string; inviteCode: string; qrDataUrl: string };
      assert.ok(Buffer.byteLength(created.pairingPayload, 'utf8') <= 2048);
      assert.ok(created.qrDataUrl.startsWith('data:image/svg+xml'));

      const badEnroll = (await tauriClient!.rpc('connect.enrollWithHost', [
        {
          address: '127.0.0.1',
          port: startedHost.listeningPort,
          expectedFingerprintSha256: '00'.repeat(32),
          inviteCode: created.inviteCode,
          deviceName: 'Bad Pin Client',
        },
      ])) as { enrollment: { status: string; errorCode?: string } };
      assert.equal(badEnroll.enrollment.status, 'error');
      assert.equal(badEnroll.enrollment.errorCode, 'HOST_IDENTITY_MISMATCH');
      return created;
    });

    const enrolledTauri = await runStep('06/12', 'tauri-host-to-tauri-client-pairing', 15_000, async () => {
      const enrolled = (await tauriClient!.rpc('connect.enrollFromPairingPayload', [
        { rawPayload: inv.pairingPayload, deviceName: 'Tauri Client CCA' },
      ])) as {
        enrollment: { status: string; hostId?: string };
        rememberedHosts: Array<{ hostId: string; deviceId: string }>;
      };
      assert.equal(enrolled.enrollment.status, 'approved');
      const remembered = enrolled.rememberedHosts.find(
        (h) => h.hostId === startedHost.identity.hostId,
      );
      assert.ok(remembered, 'Host must be in rememberedHosts after pairing');

      const conn = (await tauriClient!.rpc('connect.toRememberedHost', [
        startedHost.identity.hostId,
        '127.0.0.1',
        startedHost.listeningPort,
        'lan-direct',
      ])) as { status: string };
      assert.equal(conn.status, 'connected');
      return { hostId: remembered.hostId, deviceId: remembered.deviceId };
    });

    await runStep('07/12', 'tauri-host-to-electron-client-pairing', 15_000, async () => {
      const inv2 = (await tauriHost!.rpc('connect.createInvitation', [
        { autoApproveSingleUse: true },
      ])) as { pairingPayload: string };
      const enrolledElectron = await electronClient!.enrollFromPairingPayload({
        rawPayload: inv2.pairingPayload,
        deviceName: 'Electron Reference Client',
      });
      assert.equal(enrolledElectron.enrollment.status, 'approved');
      const connElectron = await electronClient!.connectToRememberedHost(
        startedHost.identity.hostId,
        '127.0.0.1',
        startedHost.listeningPort,
        'lan-direct',
      );
      assert.equal(connElectron.status, 'connected');
    });

    await runStep('08/12', 'library-sync-and-lyrics', 15_000, async () => {
      const page = (await tauriClient!.rpc('connect.listRemoteTracks', [
        { expectedHostId: startedHost.identity.hostId, offset: 0, limit: 50 },
      ])) as { items: Array<Record<string, unknown>>; total: number };
      assert.equal(page.total, 2);
      assert.equal(JSON.stringify(page).includes(musicDir), false, 'Must not leak Host paths');

      const lyrics = (await tauriClient!.rpc('connect.getRemoteLyrics', [
        startedHost.identity.hostId,
        fixture.flacTrackId,
      ])) as { source: string; rawText: string };
      assert.equal(lyrics.source, 'sidecar-lrc');
      assert.ok(lyrics.rawText.includes('Xin chào NỐT Connect'));
    });

    await runStep('09/12', 'flac-alac-range-and-artwork-streaming', 20_000, async () => {
      const headFlac = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.flacTrackId}`,
        'HEAD',
      );
      assert.equal(headFlac.status, 200);
      assert.equal(Number(headFlac.headers['content-length']), fixture.flacBytes.length);

      const fullFlac = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.flacTrackId}`,
        'GET',
      );
      assert.equal(fullFlac.status, 200);
      assert.equal(Buffer.compare(fullFlac.body, fixture.flacBytes), 0);

      const rangeFlac = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.flacTrackId}`,
        'GET',
        'bytes=0-1023',
      );
      assert.equal(rangeFlac.status, 206);
      assert.equal(rangeFlac.body.length, 1024);
      assert.equal(Buffer.compare(rangeFlac.body, fixture.flacBytes.subarray(0, 1024)), 0);

      const badRange = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.flacTrackId}`,
        'GET',
        `bytes=${fixture.flacBytes.length + 100}-`,
      );
      assert.equal(badRange.status, 416);

      const alacResp = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.alacTrackId}`,
        'GET',
      );
      assert.equal(alacResp.status, 200);
      assert.equal(alacResp.body.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(alacResp.body.subarray(8, 12).toString('ascii'), 'WAVE');

      const artResp = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-artwork/${startedHost.identity.hostId}/${fixture.flacTrackId}?size=thumb`,
        'GET',
      );
      assert.equal(artResp.status, 200);
      assert.equal(Buffer.compare(artResp.body, fixture.artBytes), 0);
    });

    await runStep('10/12', 'power-policy-and-resource-breakdown', 15_000, async () => {
      const powerSnap = (await tauriHost!.rpc('connect.setHostPowerPolicy', [
        'keep-awake-host-on',
      ])) as { config: { powerPolicy: string }; power?: { blockerActive: boolean } };
      assert.equal(powerSnap.config.powerPolicy, 'keep-awake-host-on');
      assert.equal(powerSnap.power?.blockerActive, true);
      await tauriHost!.rpc('connect.setHostPowerPolicy', ['follow-system']);

      const breakdown = (await tauriHost!.rpc('connect.getHostResourceBreakdown', [
        { includeTailscaleProcesses: false },
      ])) as { serverCounters: { totalLanBytesSent: number } };
      assert.ok(breakdown.serverCounters.totalLanBytesSent >= fixture.flacBytes.length);
    });

    await runStep('11/12', 'device-revocation-enforcement', 15_000, async () => {
      await tauriHost!.rpc('connect.revokeDevice', [enrolledTauri.deviceId]);
      await assert.rejects(
        () =>
          tauriClient!.rpc('connect.listRemoteTracks', [
            { expectedHostId: startedHost.identity.hostId, offset: 0, limit: 10 },
          ]),
        /ACCESS_REVOKED|thu hồi|403/i,
      );
      const revokedMedia = await fetchMediaBridge(
        tauriClient!.mediaBridgePort,
        tauriClient!.mediaToken,
        `/remote-track/${startedHost.identity.hostId}/${fixture.flacTrackId}`,
        'GET',
      );
      assert.ok(revokedMedia.status === 401 || revokedMedia.status === 403);
    });

    await runStep('12/12', 'host-stop', 15_000, async () => {
      const stopped = (await tauriHost!.rpc('connect.stopHost')) as {
        state: string;
        listeningPort: number | null;
      };
      assert.equal(stopped.state, 'STOPPED');
      assert.equal(stopped.listeningPort, null);
    });
  } finally {
    await electronClient?.disconnect().catch(() => {});
    electronDbConn?.close();
    if (tauriClient) {
      const c1 = await tauriClient.shutdown();
      assert.equal(c1, 0);
    }
    if (tauriHost) {
      const c2 = await tauriHost.shutdown();
      assert.equal(c2, 0);
    }
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
});

test('Group H: Electron Host -> Tauri Sidecar Client cross-runtime compatibility', async () => {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cca-e2c-'));
  const electronHostDir = path.join(baseDir, 'electron-host');
  const tauriClientDir = path.join(baseDir, 'tauri-client');
  const musicDir = path.join(baseDir, 'music');
  fs.mkdirSync(electronHostDir, { recursive: true });
  fs.mkdirSync(tauriClientDir, { recursive: true });
  fs.mkdirSync(musicDir, { recursive: true });

  const flacPath = path.join(musicDir, 'electron-host-track.flac');
  execFileSync(
    FFMPEG_BIN,
    [
      '-y', '-nostdin', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=44100:duration=1',
      '-c:a', 'flac', flacPath,
    ],
    { stdio: 'ignore', timeout: 30_000 },
  );
  const flacBytes = fs.readFileSync(flacPath);

  const dbConn = openLibraryDatabase(path.join(electronHostDir, 'library.db'));
  const rootRepo = new LibraryRootRepository(dbConn.db);
  const trackRepo = new TrackRepository(dbConn.db);
  const root = rootRepo.upsertRoot(musicDir, normalizeTrackPath(musicDir));
  const trackId = '33333333-3333-4333-8333-333333333333';
  const now = new Date().toISOString();
  dbConn.db.prepare(
    `INSERT INTO tracks (id, original_path, normalized_path, title, artist, album, duration_ms, codec, container, sample_rate_hz, bit_depth, channels, file_size_bytes, modified_at_ms, status, added_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    trackId,
    flacPath,
    normalizeTrackPath(flacPath),
    'Electron Host FLAC',
    'Electron Artist',
    'Electron Album',
    1000,
    'FLAC',
    'flac',
    44100,
    16,
    2,
    flacBytes.length,
    Math.floor(fs.statSync(flacPath).mtimeMs),
    'available',
    now,
    now,
  );

  const connectRepo = new ConnectRepository(dbConn.db);
  const secrets = new ConnectSecretStorage({ userDataDir: electronHostDir, allowFileFallback: true });
  const artworkRepo = new ArtworkRepository(dbConn.db);
  const lyricsRepo = new LyricsRepository(dbConn.db);
  const artworkService = new ArtworkService({ trackRepo, artworkRepo, userDataDir: electronHostDir });
  const lyricsService = new LyricsService({ trackRepo, lyricsRepo });
  const electronHost = new ConnectHostService({
    appVersion: '1.0.0',
    userDataDir: electronHostDir,
    connectRepo,
    trackRepo,
    artworkService,
    lyricsService,
    secrets,
    enableMdns: false,
  });

  let tauriClient: SidecarHandle | null = null;
  try {
    tauriClient = await spawnSidecar({ userDataDir: tauriClientDir });
    await electronHost.updateConfig({ bindAddress: '127.0.0.1', port: 0, displayName: 'Electron Ref Host' });
    await electronHost.addSharedSource(root.id);
    const snap = await electronHost.start();
    assert.ok(snap.listeningPort && snap.listeningPort > 0);

    const inv = await electronHost.createInvitation({ autoApproveSingleUse: true });
    await tauriClient.rpc('connect.enrollFromPairingPayload', [
      { rawPayload: inv.pairingPayload, deviceName: 'Tauri Client' },
    ]);
    const conn = (await tauriClient.rpc('connect.toRememberedHost', [
      snap.identity!.hostId,
      '127.0.0.1',
      snap.listeningPort,
      'lan-direct',
    ])) as { status: string };
    assert.equal(conn.status, 'connected');

    const flacResp = await fetchMediaBridge(
      tauriClient.mediaBridgePort,
      tauriClient.mediaToken,
      `/remote-track/${snap.identity!.hostId}/${trackId}`,
      'GET',
    );
    assert.equal(flacResp.status, 200, `Expected 200, got ${flacResp.status}: ${flacResp.body.toString('utf8')}`);
    assert.equal(Buffer.compare(flacResp.body, flacBytes), 0);
  } finally {
    await electronHost.stop().catch(() => {});
    dbConn.close();
    if (tauriClient) {
      const c = await tauriClient.shutdown();
      assert.equal(c, 0);
    }
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
});

test('Group I: Sidecar fault-injection (malformed JSON, crash mid-RPC, 10x lifecycle repeatability)', async () => {
  const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cca-fault-'));
  try {
    // 1. Malformed JSON does not kill sidecar; subsequent RPC succeeds
    const sc = await spawnSidecar({ userDataDir: path.join(baseDir, 'malformed') });
    try {
      sc.sendRaw('{not-valid-json');
      const snap = (await sc.rpc('connect.getHostSnapshot')) as { state: string };
      assert.equal(snap.state, 'STOPPED');
    } finally {
      assert.equal(await sc.shutdown(), 0);
    }

    // 2. Sidecar killed mid-RPC rejects pending caller cleanly without hanging
    const scKill = await spawnSidecar({ userDataDir: path.join(baseDir, 'kill') });
    const pendingCall = scKill.rpc('connect.discoverHosts', [5_000]);
    scKill.child.kill('SIGKILL');
    await assert.rejects(() => pendingCall, /SIDECAR_EXITED|RPC_TIMEOUT/);

    // 3. 10x repeated start/stop Host lifecycle cycles in one Sidecar
    const scRepeat = await spawnSidecar({ userDataDir: path.join(baseDir, 'repeat') });
    try {
      await scRepeat.rpc('connect.updateHostConfig', [{ bindAddress: '127.0.0.1', port: 0 }]);
      for (let i = 0; i < 10; i += 1) {
        const s = (await scRepeat.rpc('connect.startHost')) as { state: string; listeningPort: number };
        assert.ok(s.state === 'STANDBY' || s.state === 'ACTIVE');
        assert.ok(s.listeningPort > 0);
        const st = (await scRepeat.rpc('connect.stopHost')) as { state: string; listeningPort: number | null };
        assert.equal(st.state, 'STOPPED');
        assert.equal(st.listeningPort, null);
      }
    } finally {
      assert.equal(await scRepeat.shutdown(), 0);
    }
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
});
