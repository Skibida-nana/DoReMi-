import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { openLibraryDatabase } from '../../src/main/database/connection';
import { ArtworkRepository } from '../../src/main/database/artwork-repository';
import { LibraryRootRepository } from '../../src/main/database/library-root-repository';
import { LyricsRepository } from '../../src/main/database/lyrics-repository';
import { TrackRepository } from '../../src/main/database/track-repository';
import { ArtworkService } from '../../src/main/services/artwork-service';
import { LyricsService } from '../../src/main/services/lyrics-service';
import { ConnectClientService } from '../../src/main/services/connect/connect-client';
import { ConnectRepository } from '../../src/main/services/connect/connect-repository';
import { ConnectHostService } from '../../src/main/services/connect/host-service';
import { ConnectSecretStorage } from '../../src/main/services/connect/secret-storage';
import { TailscaleFunnelProvider } from '../../src/main/services/connect/tailscale-funnel-provider';
import { normalizeTrackPath } from '../../src/main/services/path-utils';
import {
  createIsolatedTestCa,
  createLoopbackLookup,
  startSimulatedFunnelTlsProxy,
} from './test-ca-https';

export const REMOTE_HOSTNAME = 'doremi-home.tail7777.ts.net';

export async function createPhase63Env(funnelPortRef: { port: number }) {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-p63-sec-'));
  const hostDir = path.join(tmpRoot, 'host');
  const clientDir = path.join(tmpRoot, 'client');
  const musicDir = path.join(tmpRoot, 'music');
  await fs.mkdir(hostDir, { recursive: true });
  await fs.mkdir(clientDir, { recursive: true });
  await fs.mkdir(musicDir, { recursive: true });

  const songPath = path.join(musicDir, '01-Remote-Sec.flac');
  await fs.writeFile(songPath, Buffer.concat([Buffer.from('fLaC'), crypto.randomBytes(32 * 1024)]));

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
      title: 'Protected FLAC Track',
      artist: 'DoReMi',
      album: 'Remote Security',
      duration_ms: 90_000,
      codec: 'FLAC',
      container: 'FLAC',
      sample_rate_hz: 44100,
      bit_depth: 16,
      bitrate_bps: 900_000,
      file_size_bytes: 32772,
      modified_at_ms: Date.now(),
      status: 'available',
    },
  ]);

  const hostRepo = new ConnectRepository(hostConn.db);
  hostRepo.updateHostConfig({ bindAddress: '127.0.0.1', port: 0, remotePublicPort: 443 });
  hostRepo.addSharedSource(root.id);
  const hostSecrets = new ConnectSecretStorage({ userDataDir: hostDir });

  let routeTarget = '';
  const mockCli = {
    findExecutable: () => 'C:\\Program Files\\Tailscale\\tailscale.exe',
    async exec(args: readonly string[]) {
      if (args[0] === 'version') {
        return { ok: true, exitCode: 0, stdout: '{"majorMinorPatch":"1.78.1"}', stderr: '', timedOut: false, aborted: false };
      }
      if (args[0] === 'status') {
        return {
          ok: true,
          exitCode: 0,
          stdout: JSON.stringify({
            BackendState: 'Running',
            Self: { DNSName: `${REMOTE_HOSTNAME}.`, Capabilities: ['https://tailscale.com/cap/funnel'] },
            CurrentTailnet: { MagicDNSSuffix: 'tail7777.ts.net', MagicDNSEnabled: true },
            CertDomains: [REMOTE_HOSTNAME],
          }),
          stderr: '',
          timedOut: false,
          aborted: false,
        };
      }
      if (args[0] === 'funnel' && args[1] === 'status') {
        return {
          ok: true,
          exitCode: 0,
          stdout: routeTarget
            ? JSON.stringify({
                Web: { [`${REMOTE_HOSTNAME}:443`]: { Handlers: { '/doremi-connect': { Proxy: routeTarget } } } },
                AllowFunnel: { [`${REMOTE_HOSTNAME}:443`]: true },
              })
            : '{}',
          stderr: '',
          timedOut: false,
          aborted: false,
        };
      }
      if (args[0] === 'funnel' && args[1] === '--bg') {
        routeTarget = args[args.length - 1];
        return { ok: true, exitCode: 0, stdout: '', stderr: '', timedOut: false, aborted: false };
      }
      if (args[0] === 'funnel' && args.includes('off')) {
        routeTarget = '';
        return { ok: true, exitCode: 0, stdout: '', stderr: '', timedOut: false, aborted: false };
      }
      return { ok: true, exitCode: 0, stdout: '', stderr: '', timedOut: false, aborted: false };
    },
  };

  const host = new ConnectHostService({
    appVersion: '1.0.0-rc.7',
    userDataDir: hostDir,
    connectRepo: hostRepo,
    trackRepo,
    artworkService: new ArtworkService({ trackRepo, artworkRepo, userDataDir: hostDir }),
    lyricsService: new LyricsService({ trackRepo, lyricsRepo }),
    secrets: hostSecrets,
    remoteProvider: new TailscaleFunnelProvider({ cli: mockCli }),
    enableMdns: false,
  });

  const ca = createIsolatedTestCa();
  const leaf = ca.issueLeafCert({ dnsNames: [REMOTE_HOSTNAME] });

  await host.start();
  const enabled = await host.enableRemoteAccess({ confirmPublicExposure: true, preferredPublicPort: 443 });
  assert.equal(enabled.remoteAccess?.state, 'READY');
  const gwPort = enabled.remoteAccess!.gatewayListeningPort!;

  const proxy = await startSimulatedFunnelTlsProxy({
    certPem: leaf.certPem,
    keyPem: leaf.keyPem,
    mountPath: '/doremi-connect',
    localGatewayPort: gwPort,
  });
  funnelPortRef.port = proxy.port;

  const clientConn = openLibraryDatabase(path.join(clientDir, 'library.db'));
  const clientRepo = new ConnectRepository(clientConn.db);
  const clientSecrets = new ConnectSecretStorage({ userDataDir: clientDir });
  const client = new ConnectClientService({
    connectRepo: clientRepo,
    secrets: clientSecrets,
    publicHttpsOptions: {
      ca: ca.caCertPem,
      lookup: createLoopbackLookup(REMOTE_HOSTNAME),
      connectOverridePort: proxy.port,
    },
  });

  // Enroll client over trusted LAN
  const lanPort = host.getSnapshot().listeningPort!;
  const probe = await client.probeHost('127.0.0.1', lanPort);
  const inv = host.createInvitation({ autoApproveSingleUse: true });
  await client.enrollWithHost({
    address: '127.0.0.1',
    port: lanPort,
    expectedFingerprintSha256: probe.observedFingerprintSha256!,
    inviteCode: inv.inviteCode,
    deviceName: 'Test Remote Laptop',
  });

  return {
    tmpRoot,
    hostDir,
    musicDir,
    host,
    hostConn,
    hostRepo,
    hostSecrets,
    trackRepo,
    client,
    clientConn,
    clientRepo,
    clientSecrets,
    ca,
    proxy,
    gwPort,
    cleanup: async () => {
      await client.disconnect().catch(() => {});
      await proxy.close().catch(() => {});
      await host.stop();
      clientConn.close();
      hostConn.close();
      await fs.rm(tmpRoot, { recursive: true, force: true });
    },
  };
}

export function rawHttpsReq(
  port: number,
  caCertPem: string,
  reqPath: string,
  method: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : undefined;
    const req = https.request(
      {
        host: REMOTE_HOSTNAME,
        port,
        servername: REMOTE_HOSTNAME,
        path: reqPath,
        method,
        headers: {
          ...headers,
          ...(raw
            ? {
                'Content-Type': 'application/json',
                'Content-Length': String(raw.length),
              }
            : {}),
        },
        ca: caCertPem,
        rejectUnauthorized: true,
        lookup: createLoopbackLookup(REMOTE_HOSTNAME),
        agent: false,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') });
        });
      },
    );
    req.on('error', reject);
    if (raw) req.write(raw);
    req.end();
  });
}
