import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { ArtworkRepository } from '../src/main/database/artwork-repository';
import { openLibraryDatabase } from '../src/main/database/connection';
import { LibraryRootRepository } from '../src/main/database/library-root-repository';
import { LyricsRepository } from '../src/main/database/lyrics-repository';
import { TrackRepository } from '../src/main/database/track-repository';
import { ArtworkService } from '../src/main/services/artwork-service';
import { ConnectClientService } from '../src/main/services/connect/connect-client';
import { ConnectRepository } from '../src/main/services/connect/connect-repository';
import { ConnectHostService } from '../src/main/services/connect/host-service';
import { RemoteGatewayService } from '../src/main/services/connect/remote-gateway-service';
import { verifyRemoteHostIdentityProof } from '../src/main/services/connect/remote-trust';
import { ConnectSecretStorage } from '../src/main/services/connect/secret-storage';
import {
  parseServeConfigPortsStrict,
  type TailscaleCliExecResult,
  type TailscaleCommandExecutor,
} from '../src/main/services/connect/tailscale-cli';
import {
  createVettedPublicProbeLookup,
  isStrictlyPublicGlobalIp,
  TailscaleFunnelProvider,
} from '../src/main/services/connect/tailscale-funnel-provider';
import { LyricsService } from '../src/main/services/lyrics-service';
import { normalizeTrackPath } from '../src/main/services/path-utils';
import { ConnectStore } from '../src/renderer/src/stores/connect-store-core';
import {
  getUtf8ByteLength,
  PAIRING_PAYLOAD_MAX_BYTES,
  PAIRING_PAYLOAD_PROTOCOL,
  PAIRING_PAYLOAD_VERSION,
  type DoremipairPayloadV1,
} from '../src/shared/contracts/connect-pairing';
import {
  buildRemoteArtworkMediaUrl,
  buildRemoteTrackMediaUrl,
} from '../src/shared/contracts/media-protocol';
import type { HostSnapshot } from '../src/shared/types/connect';
import type { LosslessDesktopApi } from '../src/shared/types/ipc';
import {
  createIsolatedTestCa,
  createLoopbackLookup,
  rewriteFunnelMountRequestUrl,
  startSimulatedFunnelTlsProxy,
} from './helpers/test-ca-https';

const UAT_REMOTE_HOSTNAME = 'doremi-uat-host.tail9999.ts.net';
const VALID_FP =
  'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
const VALID_HOST_ID = '11111111-2222-4333-8444-555555555555';

function okCli(stdout: string): TailscaleCliExecResult {
  return { ok: true, exitCode: 0, stdout, stderr: '', timedOut: false, aborted: false };
}

function makeTailscaleStatusJson(dnsName = UAT_REMOTE_HOSTNAME): string {
  return JSON.stringify({
    BackendState: 'Running',
    Self: {
      DNSName: `${dnsName}.`,
      Capabilities: ['https://tailscale.com/cap/funnel'],
    },
    CurrentTailnet: {
      MagicDNSSuffix: 'tail9999.ts.net',
      MagicDNSEnabled: true,
    },
    CertDomains: [dnsName],
  });
}

function rawLoopbackHttpRequest(
  port: number,
  rawRequestTarget: string,
  method = 'GET',
  headers: Record<string, string> = {},
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => {
      const hdrLines = [
        `${method} ${rawRequestTarget} HTTP/1.1`,
        'Host: 127.0.0.1',
        'Connection: close',
        ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
        '',
        '',
      ];
      socket.write(hdrLines.join('\r\n'));
    });
    const chunks: Buffer[] = [];
    socket.on('data', (c: Buffer) => chunks.push(c));
    socket.on('error', reject);
    socket.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const sep = raw.indexOf('\r\n\r\n');
      const head = sep >= 0 ? raw.slice(0, sep) : raw;
      const bodyPart = sep >= 0 ? raw.slice(sep + 4) : '';
      const statusMatch = head.split('\r\n')[0]?.match(/^HTTP\/1\.[01]\s+(\d{3})/);
      resolve({
        status: statusMatch ? Number(statusMatch[1]) : 0,
        bodyText: bodyPart,
      });
    });
  });
}

function rawHttpsRequest(params: {
  port: number;
  hostname: string;
  caCertPem: string;
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
}): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer; text: string }> {
  return new Promise((resolve, reject) => {
    const rawBody =
      params.body !== undefined ? Buffer.from(JSON.stringify(params.body), 'utf8') : undefined;
    const req = https.request(
      {
        host: params.hostname,
        port: params.port,
        servername: params.hostname,
        path: params.path,
        method: params.method ?? 'GET',
        headers: {
          ...(params.headers ?? {}),
          ...(rawBody
            ? {
                'Content-Type': 'application/json',
                'Content-Length': String(rawBody.length),
              }
            : {}),
        },
        ca: params.caCertPem,
        rejectUnauthorized: true,
        lookup: createLoopbackLookup(params.hostname),
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: buf,
            text: buf.toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    if (rawBody) req.write(rawBody);
    req.end();
  });
}

// 1x1 valid PNG fixture for artwork route testing
const TINY_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

function createValidWavFixture(durationSec = 2, sampleRate = 44100): Buffer {
  const channels = 2;
  const bytesPerSample = 2;
  const frames = durationSec * sampleRate;
  const dataBytes = frames * channels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buf.writeUInt16LE(channels * bytesPerSample, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < frames; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 10000);
    buf.writeInt16LE(sample, 44 + i * 4);
    buf.writeInt16LE(sample, 46 + i * 4);
  }
  return buf;
}

test('BUG-UAT-006: Prefix-stripping Funnel routing, raw dot/encoded traversal rejection, and full allowlisted/blocked endpoint matrix', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-uat006-'));
  const hostDir = path.join(tmpRoot, 'host');
  const clientDir = path.join(tmpRoot, 'client');
  const musicDir = path.join(tmpRoot, 'music');
  await fs.mkdir(hostDir, { recursive: true });
  await fs.mkdir(clientDir, { recursive: true });
  await fs.mkdir(musicDir, { recursive: true });

  const wavBytes = createValidWavFixture(2, 44100);
  const songPath = path.join(musicDir, '01-AC-DC-Live.wav');
  const coverPath = path.join(musicDir, 'cover.png');
  const lrcPath = path.join(musicDir, '01-AC-DC-Live.lrc');
  await fs.writeFile(songPath, wavBytes);
  await fs.writeFile(coverPath, TINY_PNG_BYTES);
  await fs.writeFile(lrcPath, '[00:00.50] Line one\n[00:01.20] Line two\n', 'utf8');
  const songStat = await fs.stat(songPath);

  const hostConn = openLibraryDatabase(path.join(hostDir, 'library.db'));
  const trackRepo = new TrackRepository(hostConn.db);
  const rootRepo = new LibraryRootRepository(hostConn.db);
  const artworkRepo = new ArtworkRepository(hostConn.db);
  const lyricsRepo = new LyricsRepository(hostConn.db);
  const root = rootRepo.upsertRoot(musicDir, normalizeTrackPath(musicDir));

  trackRepo.upsertBatch([
    {
      original_path: songPath,
      normalized_path: normalizeTrackPath(songPath),
      title: 'AC/DC Live Test',
      artist: 'DoReMi Artist',
      album: 'Funnel UAT Album',
      duration_ms: 2000,
      codec: 'PCM',
      container: 'WAV',
      sample_rate_hz: 44100,
      bit_depth: 16,
      bitrate_bps: 1411200,
      file_size_bytes: songStat.size,
      modified_at_ms: Math.round(songStat.mtimeMs),
      status: 'available',
    },
  ]);
  const sharedTrack = trackRepo.findAll()[0]!;
  const artworkService = new ArtworkService({ trackRepo, artworkRepo, userDataDir: hostDir });
  await artworkService.syncAutoArtworkForTrack(sharedTrack);

  const ca = createIsolatedTestCa();
  const leaf = ca.issueLeafCert({ dnsNames: [UAT_REMOTE_HOSTNAME] });

  let activeTargetPort: number | null = null;
  const proxy = await startSimulatedFunnelTlsProxy({
    certPem: leaf.certPem,
    keyPem: leaf.keyPem,
    mountPath: '/doremi-connect',
    localGatewayPort: () => activeTargetPort,
    stripMountPrefix: true,
  });

  let funnelTarget = '';
  const cli: TailscaleCommandExecutor = {
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    async exec(args) {
      if (args[0] === 'version') return okCli('{"majorMinorPatch":"1.104.7"}');
      if (args[0] === 'status') return okCli(makeTailscaleStatusJson());
      if (args[0] === 'funnel' && args[1] === 'status') {
        return okCli(
          funnelTarget
            ? JSON.stringify({
                Web: {
                  [`${UAT_REMOTE_HOSTNAME}:443`]: {
                    Handlers: { '/doremi-connect': { Proxy: funnelTarget } },
                  },
                },
                AllowFunnel: { [`${UAT_REMOTE_HOSTNAME}:443`]: true },
              })
            : '{}',
        );
      }
      if (args[0] === 'funnel' && args[1] === '--bg') {
        funnelTarget = args[args.length - 1]!;
        const m = funnelTarget.match(/:(\d+)\/?$/);
        activeTargetPort = m ? Number(m[1]) : null;
        return okCli('');
      }
      if (args[0] === 'funnel' && args.includes('off')) {
        funnelTarget = '';
        activeTargetPort = null;
        return okCli('');
      }
      return okCli('');
    },
  };

  const hostRepo = new ConnectRepository(hostConn.db);
  hostRepo.updateHostConfig({ bindAddress: '127.0.0.1', port: 0, remotePublicPort: 443 });
  hostRepo.addSharedSource(root.id);
  const hostSecrets = new ConnectSecretStorage({ userDataDir: hostDir, allowFileFallback: true });

  const host = new ConnectHostService({
    appVersion: '1.0.0-rc.9',
    userDataDir: hostDir,
    connectRepo: hostRepo,
    trackRepo,
    artworkService,
    lyricsService: new LyricsService({ trackRepo, lyricsRepo }),
    secrets: hostSecrets,
    remoteProvider: new TailscaleFunnelProvider({
      cli,
      publicProbe: {
        ca: ca.caCertPem,
        lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
        connectOverridePort: proxy.port,
        attemptTimeoutMs: 2_000,
        retryDelaysMs: [40, 80],
      },
    }),
    enableMdns: false,
  });

  const clientConn = openLibraryDatabase(path.join(clientDir, 'library.db'));
  const clientRepo = new ConnectRepository(clientConn.db);
  const clientSecrets = new ConnectSecretStorage({ userDataDir: clientDir, allowFileFallback: true });
  const client = new ConnectClientService({
    connectRepo: clientRepo,
    secrets: clientSecrets,
    publicHttpsOptions: {
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
      connectOverridePort: proxy.port,
    },
  });

  try {
    await host.start();
    const enabled = await host.enableRemoteAccess({
      confirmPublicExposure: true,
      preferredPublicPort: 443,
    });
    assert.equal(enabled.remoteAccess?.state, 'READY');
    assert.equal(enabled.remoteAccess?.readinessStage, 'application_endpoint_verified');
    assert.equal(enabled.remoteAccess?.externalUatVerified, false);

    const gwPort = enabled.remoteAccess!.gatewayListeningPort!;
    const hostId = enabled.identity!.hostId;

    // Exact Physical UAT Test 1 reproduction: Public HTTPS `/doremi-connect/api/v1/capabilities` -> 200 OK!
    const pubCaps = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/capabilities',
    });
    assert.equal(pubCaps.status, 200);
    const pubCapsJson = JSON.parse(pubCaps.text);
    assert.equal(pubCapsJson.appName, 'DoReMi');
    assert.equal(pubCapsJson.hostId, hostId);
    assert.deepEqual(pubCapsJson.supportedTransports, ['remote-https']);
    assert.equal(pubCapsJson.enrollmentOpen, false);

    // Canonical stripped upstream `/api/v1/capabilities` -> 200 OK; double-mounted `/doremi-connect/api/v1/capabilities` on Gateway -> 404!
    const localCanonical = await rawLoopbackHttpRequest(gwPort, '/api/v1/capabilities');
    assert.equal(localCanonical.status, 200);
    const localDoubleMount = await rawLoopbackHttpRequest(
      gwPort,
      '/doremi-connect/api/v1/capabilities',
    );
    assert.equal(localDoubleMount.status, 404);
    const segBoundary = await rawLoopbackHttpRequest(gwPort, '/api/v10/capabilities');
    assert.equal(segBoundary.status, 404);

    // Raw socket path normalization & traversal defense BEFORE WHATWG `new URL()` collapses dot segments!
    for (const badRawPath of [
      '/api/v1/library/../capabilities',
      '/api/v1/./capabilities',
      '/api/v1/enrollment/../../api/v1/capabilities',
      '/api/v1//capabilities',
      '/api/v1/%2e%2e/capabilities',
      '/api/v1/%252e%252e/capabilities',
      '/api/v1/library%2ftracks',
      '/api/v1/library%5ctracks',
      '/api/v1/capabilities%00',
      '/api/v1/library/tracks?q=bad%00null',
      '/api/v1/capabilities#frag',
      '/api/v1/bad%ZZpercent',
      'http://127.0.0.1/api/v1/capabilities',
    ]) {
      const rejected = await rawLoopbackHttpRequest(gwPort, badRawPath);
      assert.equal(
        rejected.status,
        400,
        `Expected 400 INVALID_URL for raw path "${badRawPath}", got ${rejected.status}`,
      );
    }

    // Provider abstraction check: a provider with `upstreamMountBehavior: 'preserve-prefix'` keeps mounted prefix
    const preserveGw = new RemoteGatewayService();
    const pStarted = await preserveGw.start({
      port: 0,
      mountPath: '/custom-mount',
      upstreamMountBehavior: 'preserve-prefix',
      onAllowlistedRequest: async ({ res }) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      },
    });
    try {
      const okPreserved = await rawLoopbackHttpRequest(
        pStarted.port,
        '/custom-mount/api/v1/capabilities',
      );
      assert.equal(okPreserved.status, 200);
      const strippedRejected = await rawLoopbackHttpRequest(pStarted.port, '/api/v1/capabilities');
      assert.equal(strippedRejected.status, 404);
    } finally {
      await preserveGw.stop();
    }

    // Enroll Client over LAN, grant Remote Access, sync descriptor (existing descriptor format unchanged!)
    const lanPort = host.getSnapshot().listeningPort!;
    const lanProbe = await client.probeHost('127.0.0.1', lanPort);
    const inv = host.createInvitation({ autoApproveSingleUse: true });
    await client.enrollWithHost({
      address: '127.0.0.1',
      port: lanPort,
      expectedFingerprintSha256: lanProbe.observedFingerprintSha256!,
      inviteCode: inv.inviteCode,
      deviceName: 'UAT Client B',
    });
    const devId = host.getSnapshot().authorizedDevices[0]!.deviceId;
    host.setDeviceRemoteAccess(devId, true);
    await client.syncRemoteAccessOverLan(hostId);

    const remembered = clientRepo.findRememberedHost(hostId)!;
    assert.equal(remembered.remoteEndpoint?.apiBasePath, '/doremi-connect/api/v1');
    const lanToken = clientSecrets.getSecret(remembered.credentialRef)!;
    const remoteToken = clientSecrets.getSecret(remembered.remoteCredentialRef!)!;

    // Verify-host challenge-response over prefix-stripping Funnel proxy
    const nonce = crypto.randomBytes(24).toString('base64url');
    const verifyRes = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/remote/verify-host',
      method: 'POST',
      body: { clientNonce: nonce, expectedHostId: hostId },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(
      verifyRemoteHostIdentityProof(JSON.parse(verifyRes.text), {
        hostId,
        publicOrigin: `https://${UAT_REMOTE_HOSTNAME}`,
        apiBasePath: '/doremi-connect/api/v1',
        minGeneration: 1,
        clientNonce: nonce,
        pinnedFingerprintSha256: remembered.pinnedFingerprint,
      }).ok,
      true,
    );

    // Unauthorized & LAN-token isolation checks
    const unauthSummary = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/summary',
    });
    assert.equal(unauthSummary.status, 401);

    const lanOnRemote = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/summary',
      headers: { Authorization: `Bearer ${lanToken}` },
    });
    assert.equal(lanOnRemote.status, 403);

    // Connect Client in `remote-only` mode & verify ALL allowlisted Remote endpoints!
    await client.setConnectionMode(hostId, 'remote-only');
    const connectedSnap = await client.connectToRememberedHost(hostId);
    assert.equal(connectedSnap.status, 'connected');
    assert.equal(connectedSnap.activeTransport, 'remote-https');
    assert.equal(connectedSnap.smartState, 'CONNECTED_REMOTE');

    // Query parameter with `%2F` (`AC/DC`) works cleanly in query string while `%2F` in pathname stays blocked!
    const tracksFiltered = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/tracks?offset=0&limit=20&q=AC%2FDC',
      headers: { Authorization: `Bearer ${remoteToken}` },
    });
    assert.equal(tracksFiltered.status, 200);
    assert.equal(JSON.parse(tracksFiltered.text).items.length, 1);

    const albumsRes = await client.listRemoteAlbums({ offset: 0, limit: 20 });
    assert.equal(albumsRes.items.length, 1);
    const artistsRes = await client.listRemoteArtists({ offset: 0, limit: 20 });
    assert.equal(artistsRes.items.length, 1);

    // Track metadata endpoint
    const trackMetaRes = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: `/doremi-connect/api/v1/library/tracks/${sharedTrack.id}`,
      headers: { Authorization: `Bearer ${remoteToken}` },
    });
    assert.equal(trackMetaRes.status, 200);
    assert.equal(JSON.parse(trackMetaRes.text).trackId, sharedTrack.id);

    // Artwork endpoint (bothClient media handler & direct HTTPS)
    const artResp = await client.resolveRemoteArtworkMediaResponse(
      new Request(buildRemoteArtworkMediaUrl(hostId, sharedTrack.id, 'thumb', 'coverhash1')),
    );
    assert.equal(artResp.status, 200);
    assert.deepEqual(Buffer.from(await artResp.arrayBuffer()), TINY_PNG_BYTES);

    // Lyrics endpoint
    const lyrics = await client.getRemoteLyrics(hostId, sharedTrack.id);
    assert.equal(lyrics.source, 'sidecar');
    assert.equal(lyrics.sidecarPath, null);
    assert.equal(lyrics.timedLines.length, 2);

    // Full audio stream + HTTP 206 Range + HEAD stream
    const headStream = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: `/doremi-connect/api/v1/stream/${sharedTrack.id}`,
      method: 'HEAD',
      headers: { Authorization: `Bearer ${remoteToken}` },
    });
    assert.equal(headStream.status, 200);

    const fullAudio = await client.resolveRemoteTrackMediaResponse(
      new Request(buildRemoteTrackMediaUrl(hostId, sharedTrack.id)),
    );
    assert.equal(fullAudio.status, 200);
    assert.deepEqual(Buffer.from(await fullAudio.arrayBuffer()), wavBytes);

    const rangeAudio = await client.resolveRemoteTrackMediaResponse(
      new Request(buildRemoteTrackMediaUrl(hostId, sharedTrack.id), {
        headers: { Range: 'bytes=100-1099' },
      }),
    );
    assert.equal(rangeAudio.status, 206);
    assert.deepEqual(Buffer.from(await rangeAudio.arrayBuffer()), wavBytes.subarray(100, 1100));

    // Remote token rotation + old token invalidation
    await client.rotateActiveHostCredential();
    const newRemoteToken = clientSecrets.getSecret(remembered.remoteCredentialRef!)!;
    assert.notEqual(newRemoteToken, remoteToken);
    const oldTokenAfterUse = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/summary',
      headers: { Authorization: `Bearer ${remoteToken}` },
    });
    // Verify new token works and forces old grace token immediate invalidation
    const newTokenUse = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/summary',
      headers: { Authorization: `Bearer ${newRemoteToken}` },
    });
    assert.equal(newTokenUse.status, 200);
    const oldTokenRevoked = await rawHttpsRequest({
      port: proxy.port,
      hostname: UAT_REMOTE_HOSTNAME,
      caCertPem: ca.caCertPem,
      path: '/doremi-connect/api/v1/library/summary',
      headers: { Authorization: `Bearer ${remoteToken}` },
    });
    assert.equal(oldTokenRevoked.status, 401);
    void oldTokenAfterUse;

    // Disallowed routes & methods
    for (const check of [
      { path: '/doremi-connect/api/v1/enrollment/requests', method: 'POST', status: 403 },
      { path: '/doremi-connect/api/v1/remote/provision', method: 'POST', status: 403 },
      { path: '/doremi-connect/api/v1/auth/rotate-token', method: 'POST', status: 403 },
      { path: '/doremi-connect/api/v1/admin', method: 'GET', status: 403 },
      { path: '/doremi-connect/api/v1/diagnostics', method: 'GET', status: 403 },
      { path: '/doremi-connect/api/v1/not-allowlisted', method: 'GET', status: 404 },
      { path: '/doremi-connect/api/v1/library/summary', method: 'POST', status: 405 },
      { path: '/doremi-connect/api/v1/remote/verify-host', method: 'GET', status: 405 },
    ]) {
      const r = await rawHttpsRequest({
        port: proxy.port,
        hostname: UAT_REMOTE_HOSTNAME,
        caCertPem: ca.caCertPem,
        path: check.path,
        method: check.method,
        headers: { Authorization: `Bearer ${newRemoteToken}` },
      });
      assert.equal(r.status, check.status, `Expected ${check.status} on ${check.method} ${check.path}`);
    }

    // Disconnect over Remote HTTPS
    const disconnected = await client.disconnect();
    assert.equal(disconnected.status, 'disconnected');
  } finally {
    await client.shutdown().catch(() => {});
    await proxy.close().catch(() => {});
    await host.dispose().catch(() => {});
    clientConn.close();
    hostConn.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('BUG-UAT-007: Application readiness verification rejects 404/wrong-identity/TLS/timeout/DNS, handles propagation delay, cleans up owned route, and protects unrelated routes', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-uat007-'));
  const hostDir = path.join(tmpRoot, 'host');
  await fs.mkdir(hostDir, { recursive: true });

  const hostConn = openLibraryDatabase(path.join(hostDir, 'library.db'));
  const trackRepo = new TrackRepository(hostConn.db);
  const artworkRepo = new ArtworkRepository(hostConn.db);
  const lyricsRepo = new LyricsRepository(hostConn.db);
  const hostRepo = new ConnectRepository(hostConn.db);
  hostRepo.updateHostConfig({ bindAddress: '127.0.0.1', port: 0, remotePublicPort: 443 });
  const secrets = new ConnectSecretStorage({ userDataDir: hostDir, allowFileFallback: true });

  const ca = createIsolatedTestCa();
  const validLeaf = ca.issueLeafCert({ dnsNames: [UAT_REMOTE_HOSTNAME] });
  const wrongSanLeaf = ca.issueLeafCert({ dnsNames: ['impostor.tail9999.ts.net'] });

  let proxyMode: '404' | 'wrong_identity' | 'timeout' | 'flaky_then_ok' | 'ok' = '404';
  let flakyCounter = 0;
  let activeGatewayPort: number | null = null;
  let sawAuthHeaderInProbe = false;

  const customEdge = https.createServer(
    { cert: validLeaf.certPem, key: validLeaf.keyPem, minVersion: 'TLSv1.2' },
    (req, res) => {
      if (req.headers.authorization) {
        sawAuthHeaderInProbe = true;
      }
      if (proxyMode === 'timeout') {
        // Intentionally hang until probe deadline aborts
        return;
      }
      if (proxyMode === '404') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ code: 'NOT_FOUND', message: 'Endpoint not found.' }));
        return;
      }
      if (proxyMode === 'wrong_identity') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            apiVersion: '1',
            minSupportedApiVersion: '1',
            appName: 'DoReMi',
            appVersion: '1.0.0-rc.9',
            hostId: VALID_HOST_ID,
            hostDisplayName: 'Impostor Host',
            hostFingerprintSha256: VALID_FP,
            shortFingerprint: 'AA:BB:CC:DD',
            supportedTransports: ['remote-https'],
            authRequired: true,
            enrollmentOpen: false,
            directStreamOnly: true,
          }),
        );
        return;
      }
      if (proxyMode === 'flaky_then_ok') {
        flakyCounter += 1;
        if (flakyCounter <= 2) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ code: 'BAD_GATEWAY', message: 'Funnel edge propagating' }));
          return;
        }
      }
      const upstreamPath = rewriteFunnelMountRequestUrl(req.url, '/doremi-connect', true);
      if (!upstreamPath || !activeGatewayPort) {
        res.writeHead(404);
        res.end();
        return;
      }
      const up = http.request(
        {
          host: '127.0.0.1',
          port: activeGatewayPort,
          path: upstreamPath,
          method: req.method,
          agent: false,
        },
        (upRes) => {
          res.writeHead(upRes.statusCode ?? 502, upRes.headers);
          upRes.pipe(res);
        },
      );
      up.on('error', () => {
        res.writeHead(502);
        res.end();
      });
      req.pipe(up);
    },
  );
  await new Promise<void>((r) => customEdge.listen(0, '127.0.0.1', r));
  const edgePort = (customEdge.address() as { port: number }).port;

  const wrongTlsServer = https.createServer(
    { cert: wrongSanLeaf.certPem, key: wrongSanLeaf.keyPem, minVersion: 'TLSv1.2' },
    (_req, res) => {
      res.writeHead(200);
      res.end('{}');
    },
  );
  await new Promise<void>((r) => wrongTlsServer.listen(0, '127.0.0.1', r));
  const wrongTlsPort = (wrongTlsServer.address() as { port: number }).port;

  // Unrelated user route `/other-service` on Funnel :443 MUST NEVER be touched!
  let handlers443: Record<string, { Proxy: string }> = {
    '/other-service': { Proxy: 'http://127.0.0.1:9100' },
  };
  let offCalls = 0;

  const makeCli = (): TailscaleCommandExecutor => ({
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    async exec(args) {
      if (args[0] === 'version') return okCli('{"majorMinorPatch":"1.104.7"}');
      if (args[0] === 'status') return okCli(makeTailscaleStatusJson());
      if (args[0] === 'funnel' && args[1] === 'status') {
        return okCli(
          JSON.stringify({
            TCP: { '443': { HTTPS: true } },
            Web: { [`${UAT_REMOTE_HOSTNAME}:443`]: { Handlers: { ...handlers443 } } },
            AllowFunnel: { [`${UAT_REMOTE_HOSTNAME}:443`]: true },
          }),
        );
      }
      if (args[0] === 'funnel' && args[1] === '--bg') {
        const mount = args.find((a) => a.startsWith('--set-path='))!.split('=')[1]!;
        const target = args[args.length - 1]!;
        handlers443[mount] = { Proxy: target };
        const m = target.match(/:(\d+)\/?$/);
        activeGatewayPort = m ? Number(m[1]) : null;
        return okCli('');
      }
      if (args[0] === 'funnel' && args.includes('off')) {
        offCalls += 1;
        const mount = args.find((a) => a.startsWith('--set-path='))!.split('=')[1]!;
        delete handlers443[mount];
        activeGatewayPort = null;
        return okCli('');
      }
      return okCli('');
    },
  });

  const buildHostWithProbe = (probeOpts: NonNullable<ConstructorParameters<typeof TailscaleFunnelProvider>[0]>['publicProbe']) =>
    new ConnectHostService({
      appVersion: '1.0.0-rc.9',
      userDataDir: hostDir,
      connectRepo: hostRepo,
      trackRepo,
      artworkService: new ArtworkService({ trackRepo, artworkRepo, userDataDir: hostDir }),
      lyricsService: new LyricsService({ trackRepo, lyricsRepo }),
      secrets,
      remoteProvider: new TailscaleFunnelProvider({
        cli: makeCli(),
        statusCacheTtlMs: 0,
        publicProbe: probeOpts,
      }),
      enableMdns: false,
    });

  try {
    // 1. Route exists in Funnel, but public endpoint returns HTTP 404 -> MUST NOT claim READY!
    const host = buildHostWithProbe({
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
      connectOverridePort: edgePort,
      attemptTimeoutMs: 400,
      retryDelaysMs: [25, 40],
    });
    await host.start();

    proxyMode = '404';
    const res404 = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(res404.remoteAccess?.state, 'ERROR');
    assert.equal(res404.remoteAccess?.readinessStage, 'failed');
    assert.equal(res404.remoteAccess?.lastProbeFailureKind, 'http_routing');
    assert.equal(res404.remoteAccess?.gatewayListeningPort, null);
    assert.equal(res404.remoteAccess?.activeDescriptor, null);
    assert.equal(res404.diagnostics.remoteLastShutdownReason, 'activation_verification_failed');
    assert.ok(res404.diagnostics.remoteLastError?.includes('404'));
    assert.equal(handlers443['/doremi-connect'], undefined, 'Owned failed route must be cleaned up');
    assert.equal(
      handlers443['/other-service']?.Proxy,
      'http://127.0.0.1:9100',
      'Unrelated Tailscale route must remain untouched',
    );
    assert.equal(hostRepo.getOwnedRemoteRoute(), null);

    // 2. Public endpoint returns wrong Host identity -> immediate fail-closed without retries!
    proxyMode = 'wrong_identity';
    const offBeforeWrongId = offCalls;
    const resWrongId = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(resWrongId.remoteAccess?.state, 'ERROR');
    assert.equal(resWrongId.remoteAccess?.lastProbeFailureKind, 'identity_mismatch');
    assert.equal(resWrongId.remoteAccess?.activeDescriptor, null);
    assert.equal(offCalls, offBeforeWrongId + 1);
    assert.ok(
      resWrongId.diagnostics.recentSecurityEvents?.some((e) => e.category === 'identity_mismatch'),
    );

    // 3. Timeout -> bounded retry then fail-closed cleanup!
    proxyMode = 'timeout';
    const resTimeout = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(resTimeout.remoteAccess?.state, 'ERROR');
    assert.equal(resTimeout.remoteAccess?.lastProbeFailureKind, 'timeout');
    assert.equal(resTimeout.remoteAccess?.gatewayListeningPort, null);
    assert.equal(handlers443['/doremi-connect'], undefined);

    // 4. Temporary propagation delay (2x 502 then 200 OK) -> succeeds and enters READY!
    proxyMode = 'flaky_then_ok';
    flakyCounter = 0;
    const resRecovered = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(resRecovered.remoteAccess?.state, 'READY');
    assert.equal(resRecovered.remoteAccess?.readinessStage, 'application_endpoint_verified');
    assert.equal(resRecovered.remoteAccess?.externalUatVerified, false);
    assert.equal(sawAuthHeaderInProbe, false, 'Self-probe must send zero auth tokens/secrets');
    await host.disableRemoteAccess();
    await host.stop();

    // 5. TLS SAN mismatch failure -> immediate fail-closed classification `tls`!
    const hostBadTls = buildHostWithProbe({
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
      connectOverridePort: wrongTlsPort,
      attemptTimeoutMs: 500,
      retryDelaysMs: [25],
    });
    await hostBadTls.start();
    const resTls = await hostBadTls.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(resTls.remoteAccess?.state, 'ERROR');
    assert.equal(resTls.remoteAccess?.lastProbeFailureKind, 'tls');
    assert.equal(resTls.remoteAccess?.gatewayListeningPort, null);
    await hostBadTls.stop();

    // 6. DNS ENOTFOUND failure -> classified as `dns`!
    const hostBadDns = buildHostWithProbe({
      ca: ca.caCertPem,
      lookup: (_h, _o, cb) => {
        const callback = typeof _o === 'function' ? _o : cb;
        const err = Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' });
        (callback as (e: NodeJS.ErrnoException | null, addr: string, fam: number) => void)(err, '', 4);
      },
      attemptTimeoutMs: 400,
      retryDelaysMs: [20],
    });
    await hostBadDns.start();
    const resDns = await hostBadDns.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(resDns.remoteAccess?.state, 'ERROR');
    assert.equal(resDns.remoteAccess?.lastProbeFailureKind, 'dns');
    await hostBadDns.stop();

    // 7. Non-owned loopback service already occupying `/doremi-connect` on `:443` MUST be flagged as conflict & never deleted!
    handlers443['/doremi-connect'] = { Proxy: 'http://127.0.0.1:59999' };
    const hostConflict = buildHostWithProbe(false);
    await hostConflict.start();
    const conflictSnap = await hostConflict.enableRemoteAccess({
      confirmPublicExposure: true,
      preferredPublicPort: 443,
    });
    assert.equal(conflictSnap.remoteAccess?.state, 'CONFIGURATION_REQUIRED');
    assert.equal(handlers443['/doremi-connect']?.Proxy, 'http://127.0.0.1:59999');
    await hostConflict.stop();
  } finally {
    customEdge.closeAllConnections?.();
    await new Promise<void>((r) => customEdge.close(() => r()));
    wrongTlsServer.closeAllConnections?.();
    await new Promise<void>((r) => wrongTlsServer.close(() => r()));
    hostConn.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('BUG-UAT-003: Sandboxed Renderer (no Buffer) pairing payload UTF-8 validation, 2048-byte boundary, QR decode, and Electron sandboxed BrowserWindow check', async () => {
  const basePayload: DoremipairPayloadV1 = {
    protocol: PAIRING_PAYLOAD_PROTOCOL,
    version: PAIRING_PAYLOAD_VERSION,
    hostId: VALID_HOST_ID,
    hostName: 'DoReMi Studio 東京 — Phòng Nghe Nhạc',
    endpoints: [{ transport: 'lan-https', address: '192.168.1.25', port: 48620 }],
    identityAlgorithm: 'spki-sha256',
    identityFingerprint: VALID_FP,
    invitation: 'ABCD-1234-EFGH',
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  };

  // 1. Verify UTF-8 byte parity with Node Buffer across ASCII, Vietnamese, CJK, and astral emoji
  for (const sample of ['Hello ASCII', 'Tiếng Việt Lossless', '東京ハイレゾ音源', '🎵🎻🎧 DoReMi']) {
    assert.equal(getUtf8ByteLength(sample), Buffer.byteLength(sample, 'utf8'));
  }

  // 2. Execute connect-pairing contract in a strict VM sandbox where `Buffer`, `process`, and `require` are undefined
  const pairingSrc = await fs.readFile(
    path.resolve('src/shared/contracts/connect-pairing.ts'),
    'utf8',
  );
  const esbuild = await import('esbuild');
  const bundled = await esbuild.build({
    stdin: {
      contents: pairingSrc,
      resolveDir: path.resolve('src/shared/contracts'),
      loader: 'ts',
    },
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    write: false,
  });
  const code = bundled.outputFiles[0]!.text;
  const exportsObj: Record<string, unknown> = {};
  const sandbox = vm.createContext({
    exports: exportsObj,
    module: { exports: exportsObj },
    TextEncoder,
    Date,
    JSON,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    RegExp,
    Error,
    Buffer: undefined,
    process: undefined,
    require: undefined,
  });
  vm.runInContext(code, sandbox);

  const vmPairing = (sandbox as { module: { exports: typeof import('../src/shared/contracts/connect-pairing') } })
    .module.exports;

  // Valid ASCII & valid Unicode in Buffer-less runtime
  const asciiJson = vmPairing.serializePairingPayload({ ...basePayload, hostName: 'Desktop Host' });
  const parsedAscii = vmPairing.parseAndValidatePairingPayload(asciiJson);
  assert.equal(parsedAscii.ok, true);

  const unicodeJson = vmPairing.serializePairingPayload(basePayload);
  assert.ok(Buffer.byteLength(unicodeJson, 'utf8') > unicodeJson.length);
  const parsedUnicode = vmPairing.parseAndValidatePairingPayload(`  ${unicodeJson}\n`);
  assert.equal(parsedUnicode.ok, true);
  if (parsedUnicode.ok) {
    assert.equal(parsedUnicode.payload.hostName, basePayload.hostName);
  }

  // Exact 2048-byte UTF-8 boundary (accepted) vs 2049-byte UTF-8 (rejected even when string.length < 2048!)
  const extraEndpoints = [
    { transport: 'lan-https' as const, address: '192.168.1.25', port: 48620 },
    { transport: 'lan-https' as const, address: '192.168.1.26', port: 48620 },
    { transport: 'lan-https' as const, address: '192.168.1.27', port: 48620 },
    { transport: 'lan-https' as const, address: '192.168.1.28', port: 48620 },
  ];
  // Pad whitespace inside valid JSON array formatting up to exact 2048 UTF-8 bytes
  const compactBase = vmPairing.serializePairingPayload({
    ...basePayload,
    hostName: 'Tiếng Việt 🎵 Phòng Nghe',
    endpoints: extraEndpoints,
  });
  const padNeeded = PAIRING_PAYLOAD_MAX_BYTES - Buffer.byteLength(compactBase, 'utf8');
  assert.ok(padNeeded > 10);
  const exact2048Json = compactBase.replace(
    '"protocol":',
    `${' '.repeat(padNeeded)}"protocol":`,
  );
  assert.equal(Buffer.byteLength(exact2048Json, 'utf8'), PAIRING_PAYLOAD_MAX_BYTES);
  assert.equal(vmPairing.parseAndValidatePairingPayload(exact2048Json).ok, true);

  // 2049 UTF-8 bytes with multi-byte characters so `trimmed.length < 2048` while UTF-8 bytes === 2049!
  const over2049Json = compactBase.replace(
    '"protocol":',
    `${' '.repeat(padNeeded + 1)}"protocol":`,
  );
  assert.equal(Buffer.byteLength(over2049Json, 'utf8'), PAIRING_PAYLOAD_MAX_BYTES + 1);
  assert.ok(over2049Json.length < PAIRING_PAYLOAD_MAX_BYTES, 'String length is < 2048 due to UTF-8 multibyte');
  const rejectedOver = vmPairing.parseAndValidatePairingPayload(over2049Json);
  assert.equal(rejectedOver.ok, false);
  if (!rejectedOver.ok) {
    assert.equal(rejectedOver.code, 'PAYLOAD_TOO_LARGE');
  }

  // Malformed, prototype injection, URI scheme, and expired checks preserved
  const malformed = vmPairing.parseAndValidatePairingPayload('{broken json');
  assert.equal(malformed.ok, false);
  const protoInject = vmPairing.parseAndValidatePairingPayload('{"__proto__":{"polluted":true}}');
  assert.equal(protoInject.ok, false);
  if (!protoInject.ok) assert.equal(protoInject.code, 'INJECTION_REJECTED');
  const badScheme = vmPairing.parseAndValidatePairingPayload('https://evil.example/pair');
  assert.equal(badScheme.ok, false);
  if (!badScheme.ok) assert.equal(badScheme.code, 'UNSUPPORTED_URI_SCHEME');
  const expired = vmPairing.parseAndValidatePairingPayload(unicodeJson, {
    nowMs: Date.parse(basePayload.expiresAt) + 1000,
  });
  assert.equal(expired.ok, false);
  if (!expired.ok) assert.equal(expired.code, 'INVITATION_EXPIRED');

  // 3. Offline QR encode (`qrcode`) -> `jsQR` decode -> preview validation round-trip
  const qrBuffer = await QRCode.toBuffer(unicodeJson, { errorCorrectionLevel: 'M', margin: 2, width: 320 });
  // Verify raw RGBA matrix decode via QRCode.create + jsQR
  const qrMatrix = QRCode.create(unicodeJson, { errorCorrectionLevel: 'M' });
  const modSize = qrMatrix.modules.size;
  const scale = 4;
  const margin = 4;
  const imgDim = (modSize + margin * 2) * scale;
  const rgba = new Uint8ClampedArray(imgDim * imgDim * 4).fill(255);
  for (let y = 0; y < modSize; y += 1) {
    for (let x = 0; x < modSize; x += 1) {
      if (qrMatrix.modules.get(x, y)) {
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const px = (y + margin) * scale + dy;
            const py = (x + margin) * scale + dx;
            const idx = (px * imgDim + py) * 4;
            rgba[idx] = 0;
            rgba[idx + 1] = 0;
            rgba[idx + 2] = 0;
            rgba[idx + 3] = 255;
          }
        }
      }
    }
  }
  assert.ok(qrBuffer.length > 100);
  const decodedQr = jsQR(rgba, imgDim, imgDim);
  assert.ok(decodedQr?.data);
  const qrValidated = vmPairing.parseAndValidatePairingPayload(decodedQr!.data);
  assert.equal(qrValidated.ok, true);

  // 4. Real sandboxed Electron BrowserWindow (`nodeIntegration: false, contextIsolation: true, sandbox: true`) verification
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-uat003-win-'));
  try {
    const rendererBundle = await esbuild.build({
      stdin: {
        contents: `
          import { parseAndValidatePairingPayload } from ${JSON.stringify(path.resolve('src/shared/contracts/connect-pairing.ts'))};
          const hasBuffer = typeof (window as unknown as { Buffer?: unknown }).Buffer !== 'undefined';
          const okUnicode = parseAndValidatePairingPayload(${JSON.stringify(unicodeJson)});
          const okExact = parseAndValidatePairingPayload(${JSON.stringify(exact2048Json)});
          const badOver = parseAndValidatePairingPayload(${JSON.stringify(over2049Json)});
          (window as unknown as Record<string, unknown>).__pairingResult = {
            hasBuffer,
            okUnicode: okUnicode.ok,
            okExact: okExact.ok,
            badOverCode: badOver.ok ? null : badOver.code,
          };
        `,
        resolveDir: process.cwd(),
        loader: 'ts',
      },
      bundle: true,
      format: 'iife',
      platform: 'browser',
      write: false,
    });
    const htmlFile = path.join(tmpDir, 'sandbox-renderer.html');
    await fs.writeFile(
      htmlFile,
      `<!doctype html><html><body><script>${rendererBundle.outputFiles[0]!.text}</script></body></html>`,
      'utf8',
    );
    const outPath = path.join(tmpDir, 'win-out.json');
    const mainScript = path.join(tmpDir, 'main.cjs');
    await fs.writeFile(
      mainScript,
      `
      const { app, BrowserWindow } = require('electron');
      const fs = require('node:fs');
      setTimeout(() => app.exit(2), 12000).unref();
      app.setPath('userData', ${JSON.stringify(path.join(tmpDir, 'ud'))});
      app.whenReady().then(async () => {
        try {
          const win = new BrowserWindow({
            show: false,
            webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true },
          });
          await win.loadFile(${JSON.stringify(htmlFile)});
          const res = await win.webContents.executeJavaScript('window.__pairingResult');
          fs.writeFileSync(${JSON.stringify(outPath)}, JSON.stringify(res));
          win.destroy();
          app.exit(0);
        } catch (err) {
          console.error(err);
          app.exit(1);
        }
      });
      `,
      'utf8',
    );

    const childEnv = { ...process.env };
    delete childEnv.ELECTRON_RUN_AS_NODE;
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      const proc = spawn(
        path.join(process.cwd(), 'node_modules', 'electron', 'dist', 'electron.exe'),
        [mainScript],
        { cwd: process.cwd(), env: childEnv, windowsHide: true, stdio: 'ignore' },
      );
      proc.on('error', reject);
      proc.on('close', resolve);
    });
    assert.equal(exitCode, 0);
    const winRes = JSON.parse(await fs.readFile(outPath, 'utf8')) as {
      hasBuffer: boolean;
      okUnicode: boolean;
      okExact: boolean;
      badOverCode: string | null;
    };
    assert.equal(winRes.hasBuffer, false, 'Sandboxed BrowserWindow must NOT expose global Buffer');
    assert.equal(winRes.okUnicode, true);
    assert.equal(winRes.okExact, true);
    assert.equal(winRes.badOverCode, 'PAYLOAD_TOO_LARGE');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('BUG-UAT-001: ConnectStore silent poll race protection, rapid-click deduplication, idempotent READY enable preserving active streams, and shutdown reason diagnostics', async () => {
  // Part A: ConnectStore UI/Store race conditions (deferred stale poll + rapid double-clicks + accidental disable guard)
  const hostPushListeners: Array<(snap: HostSnapshot) => void> = [];
  let enableCalls = 0;
  let disableCalls = 0;

  const makeMockHostSnap = (
    remoteState: NonNullable<HostSnapshot['remoteAccess']>['state'],
    gwPort: number | null = null,
  ): HostSnapshot => ({
    config: {
      enabled: true,
      autoStart: false,
      displayName: 'UAT Host',
      port: 48620,
      bindAddress: '127.0.0.1',
      resourceLimits: { maxActiveClients: 3, maxRequestsPerDevice: 16, maxGlobalRequests: 48 },
      powerPolicy: 'follow-system',
      remoteProvider: 'tailscale-funnel',
      remotePublicPort: 443,
      remoteMountPath: '/doremi-connect',
      remoteEndpointGeneration: 1,
      remoteUserAcknowledged: true,
      updatedAt: new Date().toISOString(),
    },
    state: 'STANDBY',
    lastError: null,
    identity: {
      hostId: VALID_HOST_ID,
      fingerprintSha256: VALID_FP,
      shortFingerprint: 'AA:BB:CC:DD',
      createdAt: new Date().toISOString(),
      storageBackend: 'electron-safe-storage',
    },
    listenAddresses: ['127.0.0.1'],
    listeningPort: 48620,
    sharedSources: [],
    sharedTrackCount: 0,
    authorizedDevices: [],
    activeSessions: [],
    activeInvitation: null,
    pendingEnrollments: [],
    remoteAccess: {
      state: remoteState,
      readinessStage: remoteState === 'READY' ? 'application_endpoint_verified' : 'disabled',
      userAcknowledgedExposure: true,
      preferredPublicPort: 443,
      mountPath: '/doremi-connect',
      endpointGeneration: 1,
      gatewayListeningPort: gwPort,
      publicEndpointUrl: remoteState === 'READY' ? `https://${UAT_REMOTE_HOSTNAME}/doremi-connect` : null,
      activeDescriptor: null,
      providerStatus: {
        providerId: 'tailscale-funnel',
        detectionStatus: 'ready',
        executableDetected: true,
        cliVersion: '1.104.7',
        backendState: 'Running',
        dnsName: UAT_REMOTE_HOSTNAME,
        magicDnsEnabled: true,
        httpsCertEnabled: true,
        funnelAllowed: true,
        availablePublicPorts: [443, 8443, 10000],
        conflictingRoutes: [],
        downloadUrl: 'https://tailscale.com/download/windows',
        message: 'Ready',
      },
      staleRouteWarning: null,
      securityGatePassed: true,
      securityGateIssues: [],
      lastError: null,
      externalUatVerified: false,
    },
    metrics: {
      sampledAt: new Date().toISOString(),
      hostMetrics: {
        state: 'STANDBY',
        uptimeMs: 1000,
        sharedTrackCount: 0,
        authorizedDeviceCount: 0,
        connectedDeviceCount: 0,
        activePlaybackSessions: 0,
        activeHttpRequests: 0,
        totalBytesReadByStreamer: 0,
        totalBytesTransmitted: 0,
        currentThroughputBytesPerSec: 0,
        metadataCacheEntries: 0,
        artworkCacheEntries: 0,
      },
      appProcessMetrics: {
        processCpuPercent: 0,
        rssBytes: 50_000_000,
        heapUsedBytes: 15_000_000,
        heapTotalBytes: 25_000_000,
        externalBytes: 1_000_000,
      },
      systemMetrics: {
        totalMemoryBytes: 8_000_000_000,
        freeMemoryBytes: 4_000_000_000,
        logicalCpuCount: 8,
        loadAverageAvailable: false,
      },
    },
    diagnostics: {
      hostState: 'STANDBY',
      lastError: null,
      discoveryActive: false,
      discoveryState: 'stopped',
      networkAvailable: true,
      listenAddresses: ['127.0.0.1'],
      listeningPort: 48620,
      remoteState,
      apiVersion: '1',
      recentErrors: [],
      recentStreamTraces: [],
      firewallNote: '',
    },
  });

  let currentSnap = makeMockHostSnap('DISABLED', null);
  let resolveDeferredPoll: ((s: HostSnapshot) => void) | null = null;
  let resolveEnableIpc: ((s: HostSnapshot) => void) | null = null;
  let nextGetHostSnapshotDeferred = false;

  const mockApi: Partial<LosslessDesktopApi> = {
    onConnectHostStateChanged: (cb) => {
      hostPushListeners.push(cb);
      return () => {
        const idx = hostPushListeners.indexOf(cb);
        if (idx >= 0) hostPushListeners.splice(idx, 1);
      };
    },
    onConnectClientStateChanged: () => () => {},
    connectGetHostSnapshot: () => {
      if (nextGetHostSnapshotDeferred) {
        nextGetHostSnapshotDeferred = false;
        return new Promise<HostSnapshot>((r) => {
          resolveDeferredPoll = r;
        });
      }
      return Promise.resolve(currentSnap);
    },
    connectGetClientSnapshot: () =>
      Promise.resolve({
        status: 'disconnected',
        activeHost: null,
        summary: null,
        discoveredHosts: [],
        rememberedHosts: [],
        isDiscovering: false,
        lastError: null,
        lastErrorCode: null,
        reconnectAttempt: 0,
        enrollment: { status: 'idle' },
      }),
    connectEnableRemoteAccess: () => {
      enableCalls += 1;
      return new Promise<HostSnapshot>((r) => {
        resolveEnableIpc = r;
      });
    },
    connectDisableRemoteAccess: async () => {
      disableCalls += 1;
      currentSnap = makeMockHostSnap('DISABLED', null);
      for (const fn of hostPushListeners) fn(currentSnap);
      return currentSnap;
    },
  };

  const store = new ConnectStore({
    getApi: () => mockApi as LosslessDesktopApi,
    queueController: {
      getState: () => ({ currentEntry: null, upcoming: [], history: [] }) as never,
      playTrackInCurrentOrNewContext: () => ({}) as never,
      removeTracksFromQueue: () => {},
    },
    playbackActions: {
      playQueueEntry: async () => {},
      pauseSilently: () => {},
    },
  });

  await store.initialize();
  assert.equal(store.getSnapshot().hostSnapshot?.remoteAccess?.state, 'DISABLED');

  // Start a slow 3-second silent background poll BEFORE user clicks Enable
  nextGetHostSnapshotDeferred = true;
  const pendingPollPromise = store.refreshSnapshots({ silent: true });

  // User double-clicks Enable rapidly AND an accidental Disable click fires before Enable IPC settles!
  const enableP1 = store.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
  const enableP2 = store.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
  assert.equal(enableCalls, 1, 'Rapid consecutive enableRemoteAccess clicks must deduplicate to 1 IPC call');
  assert.equal(store.getSnapshot().isLoadingHost, true);
  assert.equal(store.getSnapshot().isMutatingRemoteAccess, true);

  // Fast silent poll runs mid-flight while `enableRemoteAccess` is still awaiting `tailscale.exe`
  await store.refreshSnapshots({ silent: true });
  assert.equal(
    store.getSnapshot().isLoadingHost,
    true,
    'Silent background polling must NEVER clobber isLoadingHost=false during an active mutation',
  );
  assert.equal(store.getSnapshot().isMutatingRemoteAccess, true);

  // Main emits `READY` push event just before IPC invoke resolves; accidental disable click during settlement must be blocked!
  const readySnap = makeMockHostSnap('READY', 53385);
  currentSnap = readySnap;
  for (const fn of hostPushListeners) fn(readySnap);
  await store.disableRemoteAccess();
  assert.equal(disableCalls, 0, 'Accidental disable while enableRemoteAccess is still settling must be ignored');

  // Now the old deferred poll (captured when state was DISABLED) resolves LATE — must NOT overwrite READY!
  resolveDeferredPoll!(makeMockHostSnap('DISABLED', null));
  await pendingPollPromise;
  assert.equal(
    store.getSnapshot().hostSnapshot?.remoteAccess?.state,
    'READY',
    'Late stale poll snapshot must NOT overwrite newer READY push state',
  );

  // Settle Enable IPC
  resolveEnableIpc!(readySnap);
  await Promise.all([enableP1, enableP2]);
  assert.equal(store.getSnapshot().isLoadingHost, false);
  assert.equal(store.getSnapshot().isMutatingRemoteAccess, false);
  assert.equal(store.getSnapshot().hostSnapshot?.remoteAccess?.state, 'READY');

  // Calling enableRemoteAccess again when already READY on port 443 is a client-side no-op
  await store.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
  assert.equal(enableCalls, 1);

  // Intentional user shutdown AFTER settlement works immediately!
  await store.disableRemoteAccess();
  assert.equal(disableCalls, 1);
  assert.equal(store.getSnapshot().hostSnapshot?.remoteAccess?.state, 'DISABLED');
  store.dispose();

  // Part B: Backend ConnectHostService idempotent duplicate enable with active stream + shutdown reason diagnostics
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-uat001-host-'));
  const hostDir = path.join(tmpRoot, 'host');
  const clientDir = path.join(tmpRoot, 'client');
  const musicDir = path.join(tmpRoot, 'music');
  await fs.mkdir(hostDir, { recursive: true });
  await fs.mkdir(clientDir, { recursive: true });
  await fs.mkdir(musicDir, { recursive: true });

  const wavBytes = createValidWavFixture(8, 44100);
  const songPath = path.join(musicDir, '01-KeepPlaying.wav');
  await fs.writeFile(songPath, wavBytes);
  const st = await fs.stat(songPath);

  const hostConn = openLibraryDatabase(path.join(hostDir, 'library.db'));
  const trackRepo = new TrackRepository(hostConn.db);
  const rootRepo = new LibraryRootRepository(hostConn.db);
  const artworkRepo = new ArtworkRepository(hostConn.db);
  const lyricsRepo = new LyricsRepository(hostConn.db);
  const root = rootRepo.upsertRoot(musicDir, normalizeTrackPath(musicDir));
  trackRepo.upsertBatch([
    {
      original_path: songPath,
      normalized_path: normalizeTrackPath(songPath),
      title: 'Keep Playing',
      artist: 'DoReMi',
      album: 'Lifecycle',
      duration_ms: 2000,
      codec: 'PCM',
      container: 'WAV',
      sample_rate_hz: 44100,
      bit_depth: 16,
      bitrate_bps: 1411200,
      file_size_bytes: st.size,
      modified_at_ms: Math.round(st.mtimeMs),
      status: 'available',
    },
  ]);
  const track = trackRepo.findAll()[0]!;

  let funnelHealthy = true;
  let funnelTarget = '';
  let funnelBgCount = 0;
  const cli: TailscaleCommandExecutor = {
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    async exec(args) {
      if (args[0] === 'version') return okCli('{"majorMinorPatch":"1.104.7"}');
      if (args[0] === 'status') {
        return funnelHealthy
          ? okCli(makeTailscaleStatusJson())
          : okCli(makeTailscaleStatusJson().replace('"Running"', '"Stopped"'));
      }
      if (args[0] === 'funnel' && args[1] === 'status') {
        return okCli(
          funnelHealthy && funnelTarget
            ? JSON.stringify({
                Web: {
                  [`${UAT_REMOTE_HOSTNAME}:443`]: {
                    Handlers: { '/doremi-connect': { Proxy: funnelTarget } },
                  },
                },
                AllowFunnel: { [`${UAT_REMOTE_HOSTNAME}:443`]: true },
              })
            : '{}',
        );
      }
      if (args[0] === 'funnel' && args[1] === '--bg') {
        funnelBgCount += 1;
        funnelTarget = args[args.length - 1]!;
        return okCli('');
      }
      if (args[0] === 'funnel' && args.includes('off')) {
        funnelTarget = '';
        return okCli('');
      }
      return okCli('');
    },
  };

  const hostRepo = new ConnectRepository(hostConn.db);
  hostRepo.updateHostConfig({ bindAddress: '127.0.0.1', port: 0, remotePublicPort: 443 });
  hostRepo.addSharedSource(root.id);
  const hostSecrets = new ConnectSecretStorage({ userDataDir: hostDir, allowFileFallback: true });
  const host = new ConnectHostService({
    appVersion: '1.0.0-rc.9',
    userDataDir: hostDir,
    connectRepo: hostRepo,
    trackRepo,
    artworkService: new ArtworkService({ trackRepo, artworkRepo, userDataDir: hostDir }),
    lyricsService: new LyricsService({ trackRepo, lyricsRepo }),
    secrets: hostSecrets,
    remoteProvider: new TailscaleFunnelProvider({ cli, statusCacheTtlMs: 0 }),
    enableMdns: false,
  });

  const ca = createIsolatedTestCa();
  const leaf = ca.issueLeafCert({ dnsNames: [UAT_REMOTE_HOSTNAME] });
  const proxy = await startSimulatedFunnelTlsProxy({
    certPem: leaf.certPem,
    keyPem: leaf.keyPem,
    mountPath: '/doremi-connect',
    localGatewayPort: () => host.getSnapshot().remoteAccess?.gatewayListeningPort ?? null,
    stripMountPrefix: true,
  });

  const clientConn = openLibraryDatabase(path.join(clientDir, 'library.db'));
  const client = new ConnectClientService({
    connectRepo: new ConnectRepository(clientConn.db),
    secrets: new ConnectSecretStorage({ userDataDir: clientDir, allowFileFallback: true }),
    publicHttpsOptions: {
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
      connectOverridePort: proxy.port,
    },
  });

  try {
    await host.start();
    const en1 = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(en1.remoteAccess?.state, 'READY');
    const firstGwPort = en1.remoteAccess!.gatewayListeningPort!;
    const firstSig = en1.remoteAccess!.activeDescriptor!.signatureBase64;
    assert.equal(funnelBgCount, 1);

    // Pair Client & start an active Remote HTTPS stream
    const lanPort = host.getSnapshot().listeningPort!;
    const hostId = en1.identity!.hostId;
    const probe = await client.probeHost('127.0.0.1', lanPort);
    const inv = host.createInvitation({ autoApproveSingleUse: true });
    await client.enrollWithHost({
      address: '127.0.0.1',
      port: lanPort,
      expectedFingerprintSha256: probe.observedFingerprintSha256!,
      inviteCode: inv.inviteCode,
      deviceName: 'Stream Survival Client',
    });
    const devId = host.getSnapshot().authorizedDevices[0]!.deviceId;
    host.setDeviceRemoteAccess(devId, true);
    await client.syncRemoteAccessOverLan(hostId);
    await client.setConnectionMode(hostId, 'remote-only');
    await client.connectToRememberedHost(hostId);

    // Hold a live Remote HTTPS stream open mid-flight across duplicate `enableRemoteAccess`!
    const inFlightResp = await client.resolveRemoteTrackMediaResponse(
      new Request(buildRemoteTrackMediaUrl(hostId, track.id)),
    );
    assert.equal(inFlightResp.status, 200);
    const reader = inFlightResp.body!.getReader();
    const firstChunk = await reader.read();
    assert.equal(firstChunk.done, false);
    assert.ok(firstChunk.value && firstChunk.value.byteLength > 0);

    // Duplicate backend `enableRemoteAccess` while READY & streaming: MUST preserve Gateway port, descriptor, and open stream!
    const en2 = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(en2.remoteAccess?.state, 'READY');
    assert.equal(en2.remoteAccess?.gatewayListeningPort, firstGwPort);
    assert.equal(en2.remoteAccess?.activeDescriptor?.signatureBase64, firstSig);
    assert.equal(funnelBgCount, 1, 'Idempotent enable must not re-run tailscale funnel --bg');

    const receivedChunks: Uint8Array[] = [firstChunk.value!];
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (next.value) receivedChunks.push(next.value);
    }
    assert.deepEqual(Buffer.concat(receivedChunks.map((u) => Buffer.from(u))), wavBytes);

    // Verify shutdown reason diagnostics:
    // 1) Intentional user disable -> `user_action`
    const disUser = await host.disableRemoteAccess();
    assert.equal(disUser.diagnostics.remoteLastShutdownReason, 'user_action');
    assert.ok(
      disUser.diagnostics.recentSecurityEvents?.some(
        (e) => e.category === 'remote_access_disabled' && e.detail.includes('[reason=user_action]'),
      ),
    );

    // 2) Re-enable then simulate broken Funnel on system resume -> `suspend_reconciliation` + `remoteLastError`
    await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    funnelHealthy = false;
    await host.handleSystemSuspend();
    await host.handleSystemResume();
    const afterResume = host.getSnapshot();
    assert.equal(afterResume.remoteAccess?.state, 'ERROR');
    assert.equal(afterResume.diagnostics.remoteLastShutdownReason, 'suspend_reconciliation');
    assert.ok(afterResume.diagnostics.remoteLastError);

    // 3) Re-enable then stop Host -> `host_stop`
    funnelHealthy = true;
    await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    const afterHostStop = await host.stop();
    assert.equal(afterHostStop.diagnostics.remoteLastShutdownReason, 'host_stop');
  } finally {
    await client.shutdown().catch(() => {});
    await proxy.close().catch(() => {});
    await host.dispose().catch(() => {});
    clientConn.close();
    hostConn.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});

test('Phase 6.5 UAT Security & Lifecycle Hardening: Public-DNS tailnet IP rejection, strict status JSON, stale route port-switch guard, LAN mid-stream rollback survival, and instant quit abort', async () => {
  const errCli = (stderr: string): TailscaleCliExecResult => ({
    ok: false,
    exitCode: 1,
    stdout: '',
    stderr,
    timedOut: false,
    aborted: false,
  });

  // 1. Strict global public IP validator & production public-DNS lookup guard
  assert.equal(isStrictlyPublicGlobalIp('199.165.136.10'), true);
  assert.equal(isStrictlyPublicGlobalIp('2606:4700:4700::1111'), true);
  assert.equal(isStrictlyPublicGlobalIp('100.100.100.100'), false, 'Reject MagicDNS');
  assert.equal(isStrictlyPublicGlobalIp('100.64.0.1'), false, 'Reject Tailscale CGNAT start');
  assert.equal(isStrictlyPublicGlobalIp('100.127.255.254'), false, 'Reject Tailscale CGNAT end');
  assert.equal(isStrictlyPublicGlobalIp('fd7a:115c:a1e0::1'), false, 'Reject Tailscale ULA IPv6');
  assert.equal(isStrictlyPublicGlobalIp('192.168.1.20'), false, 'Reject RFC1918');
  assert.equal(isStrictlyPublicGlobalIp('127.0.0.1'), false, 'Reject loopback');

  const lookupTailnetOnly = createVettedPublicProbeLookup({
    resolve4: async () => ['100.101.102.103'],
    resolve6: async () => ['fd7a:115c:a1e0::beef'],
  });
  const tailnetLookupErr = await new Promise<NodeJS.ErrnoException | null>((resolve) => {
    lookupTailnetOnly(UAT_REMOTE_HOSTNAME, { all: true }, (err) => resolve(err));
  });
  assert.equal(tailnetLookupErr?.code, 'UNSAFE_RESOLVED_IP');

  // Verify production `TailscaleFunnelProvider` (without `lookup` override) blocks tailnet-only DNS & unpropagated public DNS
  const dummyCli: TailscaleCommandExecutor = {
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    exec: async (args) => {
      if (args[0] === 'version') return okCli('{"majorMinorPatch":"1.104.7"}');
      if (args[0] === 'status') return okCli(makeTailscaleStatusJson(UAT_REMOTE_HOSTNAME));
      return okCli('{}');
    },
  };
  const tailnetOnlyProvider = new TailscaleFunnelProvider({
    cli: dummyCli,
    publicProbe: {
      publicDnsResolver: {
        resolve4: async () => ['100.88.99.11'],
        resolve6: async () => [],
      },
      attemptTimeoutMs: 500,
      retryDelaysMs: [],
    },
  });
  const unsafeProbe = await tailnetOnlyProvider.verifyPublicEndpointReadiness({
    ownedRoute: {
      providerId: 'tailscale-funnel',
      publicOrigin: `https://${UAT_REMOTE_HOSTNAME}`,
      publicPort: 443,
      mountPath: '/doremi-connect',
      localTarget: 'http://127.0.0.1:53385',
      createdAt: new Date().toISOString(),
    },
    expectedHostId: 'host-1',
    expectedFingerprintSha256: 'a'.repeat(64),
  });
  assert.equal(unsafeProbe.ok, false);
  if (!unsafeProbe.ok) {
    assert.equal(unsafeProbe.code, 'REMOTE_DNS_UNSAFE_ADDRESS');
    assert.equal(unsafeProbe.failureKind, 'dns');
  }

  const unpropagatedDnsProvider = new TailscaleFunnelProvider({
    cli: dummyCli,
    publicProbe: {
      publicDnsResolver: {
        resolve4: async () => {
          throw Object.assign(new Error('not found'), { code: 'ENOTFOUND' });
        },
        resolve6: async () => {
          throw Object.assign(new Error('not found'), { code: 'ENODATA' });
        },
      },
      attemptTimeoutMs: 500,
      retryDelaysMs: [],
    },
  });
  const missingDnsProbe = await unpropagatedDnsProvider.verifyPublicEndpointReadiness({
    ownedRoute: {
      providerId: 'tailscale-funnel',
      publicOrigin: `https://${UAT_REMOTE_HOSTNAME}`,
      publicPort: 443,
      mountPath: '/doremi-connect',
      localTarget: 'http://127.0.0.1:53385',
      createdAt: new Date().toISOString(),
    },
    expectedHostId: 'host-1',
    expectedFingerprintSha256: 'a'.repeat(64),
  });
  assert.equal(missingDnsProbe.ok, false);
  if (!missingDnsProbe.ok) {
    assert.equal(missingDnsProbe.code, 'REMOTE_DNS_FAILED');
    assert.equal(missingDnsProbe.failureKind, 'dns');
  }

  // 2. Strict `funnel status --json` parser & provider protection against malformed/failed status reads
  assert.equal(parseServeConfigPortsStrict('{truncated', UAT_REMOTE_HOSTNAME).ok, false);
  assert.equal(parseServeConfigPortsStrict('[]', UAT_REMOTE_HOSTNAME).ok, false);
  assert.equal(parseServeConfigPortsStrict('null', UAT_REMOTE_HOSTNAME).ok, true);
  assert.equal(parseServeConfigPortsStrict('{}', UAT_REMOTE_HOSTNAME).ok, true);
  const hp = `${UAT_REMOTE_HOSTNAME}:443`;
  for (const invalid of [
    '',
    'No serve config',
    'No serve config; unable to query',
    '{"TCP":{"443":{"HTTPS":true}},"TCP":{}}',
    '{"Web":{"' + hp + '":{"Handlers":{"/":"bad","\\/":{"Text":"ok"}}}}}',
    JSON.stringify({ TCP: { 443: null } }),
    JSON.stringify({ TCP: { 443: { HTTPS: 'true' } } }),
    JSON.stringify({ Web: { [hp]: [] } }),
    JSON.stringify({ Web: { [hp]: { Handlers: [] } } }),
    JSON.stringify({ Web: { [hp]: { Handlers: { '/doremi-connect': null } } } }),
    JSON.stringify({ Web: { [hp]: { Handlers: { '/doremi-connect': { Proxy: false } } } } }),
    JSON.stringify({ AllowFunnel: { [hp]: 'true' } }),
  ]) {
    assert.equal(parseServeConfigPortsStrict(invalid, UAT_REMOTE_HOSTNAME).ok, false, invalid);
  }
  assert.equal(isStrictlyPublicGlobalIp('febf::1'), false);
  assert.equal(isStrictlyPublicGlobalIp('2001:0db8:0:0:0:0:0:1'), false);

  let funnelStatusMode: 'empty' | 'malformed' | 'error' | 'active' = 'malformed';
  let allowFunnelOff = false;
  let activePortInCli: 443 | 8443 = 443;
  let activeTargetInCli = '';
  let probeHangMs = 0;
  let funnelEnableCalls = 0;
  let failAfterMutation = false;
  let failBeforeRouteVisible: 'TIMEOUT' | 'ABORTED' | null = null;
  let stallOffUntilAbort = false;
  let slowOffAborted = false;
  let onProbeLookup: (() => void) | undefined;

  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-uat-r2-'));
  const hostMusicDir = path.join(tmpRoot, 'music');
  const hostUserDir = path.join(tmpRoot, 'host-user');
  const clientUserDir = path.join(tmpRoot, 'client-user');
  await fs.mkdir(hostMusicDir, { recursive: true });
  await fs.mkdir(hostUserDir, { recursive: true });
  await fs.mkdir(clientUserDir, { recursive: true });

  // ~1.4 MB WAV fixture (8 seconds @ 44.1 kHz stereo 16-bit) so LAN stream stays open mid-read across Remote rollback
  const largeWavBytes = createValidWavFixture(8, 44100);
  const wavPath = path.join(hostMusicDir, 'LAN-Survival.wav');
  await fs.writeFile(wavPath, largeWavBytes);
  const st = await fs.stat(wavPath);

  const hostConn = openLibraryDatabase(path.join(hostUserDir, 'host.db'));
  const clientConn = openLibraryDatabase(path.join(clientUserDir, 'client.db'));
  const rootRepo = new LibraryRootRepository(hostConn.db);
  const trackRepo = new TrackRepository(hostConn.db);
  const artworkRepo = new ArtworkRepository(hostConn.db);
  const lyricsRepo = new LyricsRepository(hostConn.db);
  const connectRepo = new ConnectRepository(hostConn.db);
  const root = rootRepo.upsertRoot(hostMusicDir, normalizeTrackPath(hostMusicDir));
  trackRepo.upsertBatch([
    {
      original_path: wavPath,
      normalized_path: normalizeTrackPath(wavPath),
      title: 'LAN Survival',
      artist: 'DoReMi QA',
      album: 'Round 2 Suite',
      duration_ms: 8000,
      codec: 'PCM',
      container: 'WAV',
      sample_rate_hz: 44100,
      bit_depth: 16,
      bitrate_bps: 1411200,
      file_size_bytes: st.size,
      modified_at_ms: Math.round(st.mtimeMs),
      status: 'available',
    },
  ]);
  const track = trackRepo.findAll()[0]!;

  const strictCli: TailscaleCommandExecutor = {
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    exec: async (args, options) => {
      if (args[0] === 'version') return okCli('{"majorMinorPatch":"1.104.7"}');
      if (args[0] === 'status') return okCli(makeTailscaleStatusJson(UAT_REMOTE_HOSTNAME));
      if (args[0] === 'funnel' && args[1] === 'status') {
        if (funnelStatusMode === 'malformed') return okCli('{corrupted-json');
        if (funnelStatusMode === 'error') return errCli('tailscaled IPC broken');
        if (funnelStatusMode === 'empty') return okCli('{}');
        const hp = `${UAT_REMOTE_HOSTNAME}:${activePortInCli}`;
        return okCli(
          JSON.stringify({
            Web: {
              [hp]: {
                Handlers: { '/doremi-connect': { Proxy: activeTargetInCli } },
              },
            },
            AllowFunnel: { [hp]: true },
          }),
        );
      }
      if (args[0] === 'funnel' && args[1] === '--bg') {
        funnelEnableCalls += 1;
        const pArg = args.find((a) => a.startsWith('--https='));
        activePortInCli = Number(pArg?.split('=')[1] ?? 443) === 8443 ? 8443 : 443;
        activeTargetInCli = args[args.length - 1] ?? '';
        assert.equal(connectRepo.getOwnedRemoteRoute()?.localTarget, activeTargetInCli);
        assert.equal(connectRepo.getOwnedRemoteRoute()?.activationPending, true);
        if (failBeforeRouteVisible) {
          return {
            ...errCli(failBeforeRouteVisible),
            timedOut: failBeforeRouteVisible === 'TIMEOUT',
            aborted: failBeforeRouteVisible === 'ABORTED',
          };
        }
        funnelStatusMode = 'active';
        if (failAfterMutation) throw new Error('Interrupted after Funnel mutation');
        return okCli('Funnel started');
      }
      if (args[0] === 'funnel' && args.includes('off')) {
        if (stallOffUntilAbort) {
          const signal = options?.signal;
          assert.ok(signal, 'Funnel off must receive a teardown signal');
          if (!signal.aborted) {
            await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
          }
          slowOffAborted = true;
          return errCli('cleanup interrupted');
        }
        if (!allowFunnelOff) {
          return errCli('simulated off failure');
        }
        funnelStatusMode = 'empty';
        activeTargetInCli = '';
        return okCli('Funnel off');
      }
      return errCli('unexpected');
    },
  };

  let probeShouldFail = true;
  let hostRef: ConnectHostService | null = null;
  const ca = createIsolatedTestCa();
  const leaf = ca.issueLeafCert({ dnsNames: [UAT_REMOTE_HOSTNAME] });
  const proxy = await startSimulatedFunnelTlsProxy({
    certPem: leaf.certPem,
    keyPem: leaf.keyPem,
    mountPath: '/doremi-connect',
    localGatewayPort: () =>
      probeShouldFail ? null : hostRef?.getSnapshot().remoteAccess?.gatewayListeningPort ?? null,
    stripMountPrefix: true,
  });

  const provider = new TailscaleFunnelProvider({
    cli: strictCli,
    statusCacheTtlMs: 0,
    publicProbe: {
      ca: ca.caCertPem,
      connectOverridePort: proxy.port,
      lookup: (_h, opts, cb) => {
        onProbeLookup?.();
        const callback = typeof opts === 'function' ? opts : cb;
        const wantAll = typeof opts === 'object' && Boolean((opts as { all?: boolean }).all);
        const respond = () => {
          if (wantAll) {
            (callback as (e: null, a: Array<{ address: string; family: number }>) => void)(null, [
              { address: '127.0.0.1', family: 4 },
            ]);
          } else {
            (callback as (e: null, a: string, f: number) => void)(null, '127.0.0.1', 4);
          }
        };
        if (probeHangMs > 0) {
          const t = setTimeout(respond, probeHangMs);
          t.unref?.();
        } else {
          respond();
        }
      },
      attemptTimeoutMs: 4_000,
      retryDelaysMs: [2_000],
    },
  });

  const createHost = () => new ConnectHostService({
    appVersion: '1.0.0-rc.9',
    userDataDir: hostUserDir,
    connectRepo,
    trackRepo,
    artworkService: new ArtworkService({ trackRepo, artworkRepo, userDataDir: hostUserDir }),
    lyricsService: new LyricsService({ trackRepo, lyricsRepo }),
    secrets: new ConnectSecretStorage({ userDataDir: hostUserDir, allowFileFallback: true }),
    enableMdns: false,
    remoteProvider: provider,
  });
  let host = createHost();
  hostRef = host;

  const client = new ConnectClientService({
    connectRepo: new ConnectRepository(clientConn.db),
    secrets: new ConnectSecretStorage({ userDataDir: clientUserDir, allowFileFallback: true }),
    publicHttpsOptions: {
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(UAT_REMOTE_HOSTNAME),
      connectOverridePort: proxy.port,
    },
  });

  try {
    host.addSharedSource(root.id);
    await host.updateConfig({ bindAddress: '127.0.0.1', port: 0 });
    const started = await host.start();
    const lanPort = started.listeningPort!;
    const hostId = started.identity!.hostId;

    // Malformed `funnel status --json` MUST block activation (`ERROR`) rather than treating as empty config!
    funnelStatusMode = 'malformed';
    const malformedSnap = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(malformedSnap.remoteAccess?.state, 'ERROR');
    assert.equal(connectRepo.getOwnedRemoteRoute(), null);

    allowFunnelOff = true;
    for (const outcome of ['TIMEOUT', 'ABORTED'] as const) {
      failBeforeRouteVisible = outcome;
      funnelStatusMode = 'empty';
      const failed = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
      assert.equal(failed.remoteAccess?.state, 'ERROR');
      assert.equal(failed.remoteAccess?.gatewayListeningPort, null);
      const pending = connectRepo.getOwnedRemoteRoute();
      assert.equal(pending?.activationPending, true);
      await host.disableRemoteAccess();
      assert.deepEqual(connectRepo.getOwnedRemoteRoute(), pending);
      // The daemon applies the exact route after the earlier empty reads.
      funnelStatusMode = 'active';
      await host.disableRemoteAccess();
      assert.equal(connectRepo.getOwnedRemoteRoute(), null);
    }
    failBeforeRouteVisible = null;
    allowFunnelOff = false;

    funnelStatusMode = 'empty';
    failAfterMutation = true;
    const interrupted = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(interrupted.remoteAccess?.state, 'ERROR');
    assert.equal(interrupted.remoteAccess?.gatewayListeningPort, null);
    assert.equal(connectRepo.getOwnedRemoteRoute()?.localTarget, activeTargetInCli);
    failAfterMutation = false;
    allowFunnelOff = true;
    await host.disableRemoteAccess();
    assert.equal(connectRepo.getOwnedRemoteRoute(), null);
    allowFunnelOff = false;

    // Pair LAN Client & hold an active LAN stream open mid-flight while Remote public probe fails AND `off` fails!
    const probe = await client.probeHost('127.0.0.1', lanPort);
    const inv = host.createInvitation({ autoApproveSingleUse: true });
    await client.enrollWithHost({
      address: '127.0.0.1',
      port: lanPort,
      expectedFingerprintSha256: probe.observedFingerprintSha256!,
      inviteCode: inv.inviteCode,
      deviceName: 'LAN Mid-Stream Client',
    });
    await client.connectToRememberedHost(hostId);

    const lanResp = await client.resolveRemoteTrackMediaResponse(
      new Request(buildRemoteTrackMediaUrl(hostId, track.id)),
    );
    assert.equal(lanResp.status, 200);
    const lanReader = lanResp.body!.getReader();
    const lanFirst = await lanReader.read();
    assert.equal(lanFirst.done, false);

    // Trigger Remote activation where public probe gets 502 AND `funnel off` fails -> preserves `ownedRemoteRoute` on :443!
    funnelStatusMode = 'empty';
    probeShouldFail = true;
    const failedRemote = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(failedRemote.remoteAccess?.state, 'ERROR');
    const persisted443 = connectRepo.getOwnedRemoteRoute();
    assert.equal(persisted443?.publicPort, 443, 'Must preserve unconfirmed owned route on port 443');
    assert.ok(failedRemote.remoteAccess?.staleRouteWarning);

    // Finish reading the open LAN stream — 0 bytes lost during Remote rollback!
    const lanChunks: Uint8Array[] = [lanFirst.value!];
    while (true) {
      const next = await lanReader.read();
      if (next.done) break;
      if (next.value) lanChunks.push(next.value);
    }
    assert.deepEqual(Buffer.concat(lanChunks.map((u) => Buffer.from(u))), largeWavBytes);

    // 3. Retrying `enableRemoteAccess` on another port (`8443`) while `:443` cleanup is STILL unconfirmed MUST refuse & keep `:443` record!
    const blockedPortSwitch = await host.enableRemoteAccess({
      confirmPublicExposure: true,
      preferredPublicPort: 8443,
    });
    assert.equal(blockedPortSwitch.remoteAccess?.state, 'ERROR');
    assert.equal(
      connectRepo.getOwnedRemoteRoute()?.publicPort,
      443,
      'Must NOT overwrite unconfirmed port 443 record with port 8443',
    );

    // Once `funnel off` works again, retrying reconciles `:443` cleanly; test instant abort during hung probe:
    allowFunnelOff = true;
    probeShouldFail = false;
    probeHangMs = 3_500;
    const hungEnablePromise = host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    await new Promise((r) => setTimeout(r, 150));
    const callsBeforeDisposal = funnelEnableCalls;
    const queuedEnable = host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 8443 });
    const t0 = Date.now();
    await host.dispose();
    const abortElapsedMs = Date.now() - t0;
    await hungEnablePromise;
    await queuedEnable;
    assert.equal(funnelEnableCalls, callsBeforeDisposal, 'Queued activation must be cancelled before Funnel mutation');
    assert.ok(
      abortElapsedMs < 1_500,
      `host.dispose() must abort in-flight readiness probe promptly (took ${abortElapsedMs}ms)`,
    );
    assert.equal(host.getSnapshot().state, 'STOPPED');
    assert.equal(connectRepo.getOwnedRemoteRoute(), null, 'Owned route cleaned up before dispose finished');

    host = createHost();
    hostRef = host;
    await host.start();
    probeHangMs = 0;
    const ready = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
    assert.equal(ready.remoteAccess?.state, 'READY');

    // Funnel route ownership is still valid, but the public application fails after resume.
    probeShouldFail = true;
    await host.handleSystemResume();
    assert.equal(host.getSnapshot().remoteAccess?.state, 'ERROR');
    assert.equal(host.getSnapshot().remoteAccess?.gatewayListeningPort, null);
    assert.equal(connectRepo.getOwnedRemoteRoute(), null);

    probeShouldFail = false;
    assert.equal((await host.enableRemoteAccess({ confirmPublicExposure: true })).remoteAccess?.state, 'READY');
    probeHangMs = 20_000;
    const publicProbeStarted = new Promise<void>((resolve) => { onProbeLookup = resolve; });
    const slowResume = host.handleSystemResume();
    await publicProbeStarted;
    stallOffUntilAbort = true;
    const quitStarted = Date.now();
    await host.dispose();
    await slowResume;
    assert.ok(Date.now() - quitStarted < 8_000, 'Resume cancellation and slow Funnel off must honor teardown deadline');
    assert.equal(slowOffAborted, true);
    assert.equal(host.getSnapshot().state, 'STOPPED');
    assert.equal(connectRepo.getHostConfig().enabled, false);
    assert.equal(host.getSnapshot().remoteAccess?.gatewayListeningPort, null);
    assert.equal(connectRepo.getOwnedRemoteRoute()?.localTarget, activeTargetInCli);
  } finally {
    await client.shutdown().catch(() => {});
    await proxy.close().catch(() => {});
    await host.dispose().catch(() => {});
    clientConn.close();
    hostConn.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
