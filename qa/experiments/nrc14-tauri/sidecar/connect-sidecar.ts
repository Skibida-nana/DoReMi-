import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';
import Database from 'better-sqlite3';
import { CONNECT_API_VERSION } from '../../../../src/shared/contracts/connect-api';
import { ConnectClientService } from '../../../../src/main/services/connect/connect-client';
import { ConnectRepository } from '../../../../src/main/services/connect/connect-repository';
import { ConnectWorkBarrier } from '../../../../src/main/services/connect/connect-work-barrier';
import type { PowerPlatformAdapter } from '../../../../src/main/services/connect/host-power-manager';
import { ConnectHostService } from '../../../../src/main/services/connect/host-service';
import { ConnectSecretStorage } from '../../../../src/main/services/connect/secret-storage';
import type { ArtworkRow, TrackRecord, ResolvedTrackLyrics } from '../../../../src/shared/types/track';
import type { TrackRepository } from '../../../../src/main/database/track-repository';
import type { ArtworkService } from '../../../../src/main/services/artwork-service';
import type { LyricsService } from '../../../../src/main/services/lyrics-service';

interface SidecarRpcRequest {
  id: number;
  method: string;
  params?: unknown[];
}

const PROTOCOL_VERSION = 1;

function emitMessage(msg: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function initConnectDatabase(connectDbPath: string, libraryDbPath: string | null): Database.Database {
  fs.mkdirSync(path.dirname(connectDbPath), { recursive: true });
  const db = new Database(connectDbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_preferences (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_host_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled INTEGER NOT NULL DEFAULT 0,
      auto_start INTEGER NOT NULL DEFAULT 0,
      display_name TEXT NOT NULL DEFAULT 'NỐT Desktop',
      port INTEGER NOT NULL DEFAULT 48620,
      bind_address TEXT NOT NULL DEFAULT 'auto-private',
      max_active_clients INTEGER NOT NULL DEFAULT 3,
      max_requests_per_device INTEGER NOT NULL DEFAULT 16,
      max_global_requests INTEGER NOT NULL DEFAULT 48,
      remote_provider TEXT NOT NULL DEFAULT 'tailscale-funnel',
      remote_public_port INTEGER NOT NULL DEFAULT 443,
      remote_mount_path TEXT NOT NULL DEFAULT '/doremi-connect',
      remote_endpoint_generation INTEGER NOT NULL DEFAULT 1,
      remote_owned_route_json TEXT,
      remote_user_acknowledged INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_shared_sources (
      id TEXT PRIMARY KEY,
      root_id TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 1,
      added_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_connect_shared_sources_root
      ON connect_shared_sources(root_id);

    CREATE TABLE IF NOT EXISTS connect_authorized_devices (
      device_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      auth_state TEXT NOT NULL DEFAULT 'authorized'
        CHECK (auth_state IN ('authorized', 'revoked')),
      token_hash TEXT NOT NULL,
      token_salt TEXT NOT NULL,
      enrolled_at TEXT NOT NULL,
      last_activity_at TEXT,
      last_ip TEXT,
      revoked_at TEXT,
      remote_access_enabled INTEGER NOT NULL DEFAULT 0,
      remote_token_hash TEXT NOT NULL DEFAULT '',
      remote_token_salt TEXT NOT NULL DEFAULT '',
      remote_granted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_connect_authorized_devices_state
      ON connect_authorized_devices(auth_state);

    CREATE TABLE IF NOT EXISTS connect_remembered_hosts (
      host_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      last_address TEXT NOT NULL,
      port INTEGER NOT NULL,
      pinned_fingerprint TEXT NOT NULL,
      short_fingerprint TEXT NOT NULL,
      device_id TEXT NOT NULL,
      api_version TEXT NOT NULL DEFAULT '1',
      credential_ref TEXT NOT NULL,
      preferred_transport TEXT NOT NULL DEFAULT 'lan-direct',
      remote_descriptor_json TEXT,
      remote_credential_ref TEXT,
      last_remote_connected_at TEXT,
      last_connected_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  if (libraryDbPath && fs.existsSync(libraryDbPath)) {
    db.exec(`ATTACH DATABASE ${JSON.stringify(libraryDbPath)} AS lib`);
  } else {
    // Fallback empty read-only tables if started standalone without library.db
    db.exec(`
      CREATE TEMP TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY,
        original_path TEXT NOT NULL,
        normalized_path TEXT NOT NULL,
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
      CREATE TEMP TABLE IF NOT EXISTS library_roots (
        id TEXT PRIMARY KEY,
        original_path TEXT NOT NULL,
        normalized_path TEXT NOT NULL,
        added_at TEXT NOT NULL,
        last_scanned_at TEXT,
        status TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
      );
      CREATE TEMP TABLE IF NOT EXISTS track_lyrics (
        track_id TEXT PRIMARY KEY,
        custom_content TEXT,
        custom_format TEXT,
        embedded_content TEXT,
        embedded_mtime_ms INTEGER,
        updated_at TEXT NOT NULL DEFAULT ''
      );
    `);
  }

  return db;
}

interface TauriTrackRow {
  id: string;
  original_path: string;
  normalized_path: string;
  title: string;
  artist: string;
  album: string | null;
  album_artist: string | null;
  track_number: number | null;
  disc_number: number | null;
  year: number | null;
  genre: string | null;
  duration_ms: number | null;
  codec: string | null;
  container: string | null;
  sample_rate_hz: number | null;
  bit_depth: number | null;
  channels: number | null;
  file_size_bytes: number | null;
  modified_at_ms: number | null;
  status: 'available' | 'missing';
  added_at: string;
  updated_at: string;
  artwork_hash: string | null;
  artwork_ext: string | null;
  artwork_source: string | null;
}

function mapTauriRowToTrackRecord(row: TauriTrackRow): TrackRecord {
  const available = row.status === 'available';
  return {
    id: row.id,
    original_path: row.original_path,
    normalized_path: row.normalized_path,
    title: row.title,
    artist: row.artist,
    album: row.album,
    album_artist: row.album_artist,
    genre: row.genre,
    year: row.year,
    track_number: row.track_number,
    track_total: null,
    disc_number: row.disc_number,
    disc_total: null,
    channels: row.channels,
    duration_ms: row.duration_ms,
    codec: row.codec,
    container: row.container,
    sample_rate_hz: row.sample_rate_hz,
    bit_depth: row.bit_depth,
    bitrate_bps: null,
    file_size_bytes: row.file_size_bytes,
    modified_at_ms: row.modified_at_ms,
    status: row.status,
    availability_state: available ? 'available' : 'missing',
    availability_reason: available ? null : 'File âm thanh gốc không còn tồn tại.',
    added_at: row.added_at,
    updated_at: row.updated_at,
    artwork_url: null,
    artwork_thumb_url: null,
    artwork_source: (row.artwork_source as TrackRecord['artwork_source']) ?? 'default',
    has_custom_artwork: false,
  };
}

function createReadOnlyTrackRepoAdapter(db: Database.Database): TrackRepository {
  return {
    getDatabase: () => db,
    findAll: () => {
      const rows = db.prepare('SELECT * FROM tracks ORDER BY title COLLATE NOCASE ASC').all() as TauriTrackRow[];
      return rows.map(mapTauriRowToTrackRecord);
    },
    findById: (id: string) => {
      const row = db.prepare('SELECT * FROM tracks WHERE id = ?').get(id) as TauriTrackRow | undefined;
      return row ? mapTauriRowToTrackRecord(row) : null;
    },
  } as unknown as TrackRepository;
}

function createReadOnlyArtworkAdapter(db: Database.Database, artworkCacheDir: string): ArtworkService {
  const extToMime = (ext: string | null): string => {
    const clean = (ext ?? '').toLowerCase();
    if (clean === 'png' || clean === '.png') return 'image/png';
    if (clean === 'webp' || clean === '.webp') return 'image/webp';
    return 'image/jpeg';
  };

  return {
    getAllRowsMap: () => {
      const rows = db
        .prepare(
          "SELECT id, artwork_hash, artwork_ext, artwork_source, updated_at FROM tracks WHERE COALESCE(artwork_hash, '') <> ''",
        )
        .all() as Array<{
        id: string;
        artwork_hash: string;
        artwork_ext: string | null;
        artwork_source: string | null;
        updated_at: string;
      }>;
      const map = new Map<string, ArtworkRow>();
      for (const r of rows) {
        const ext = (r.artwork_ext ?? 'jpg').replace(/^\./, '');
        const fileName = `${r.artwork_hash}.${ext}`;
        map.set(r.id, {
          track_id: r.id,
          source_type: r.artwork_source === 'folder' ? 'folder' : 'embedded',
          embedded_cache_file: fileName,
          embedded_mime: extToMime(ext),
          folder_source_path: null,
          custom_file: null,
          custom_mime: null,
          thumb_file: fileName,
          thumb_mime: extToMime(ext),
          artwork_hash: r.artwork_hash,
          updated_at: r.updated_at,
        });
      }
      return map;
    },
    resolveArtworkHttpResponse: async (request: Request) => {
      try {
        const parsed = new URL(request.url);
        const trackId = parsed.pathname.replace(/^\/+/, '').split('/')[0]?.toLowerCase() ?? '';
        const row = db
          .prepare('SELECT artwork_hash, artwork_ext FROM tracks WHERE id = ?')
          .get(trackId) as { artwork_hash: string | null; artwork_ext: string | null } | undefined;
        if (!row?.artwork_hash) {
          return new Response('Not Found', { status: 404 });
        }
        const ext = (row.artwork_ext ?? 'jpg').replace(/^\./, '');
        const artPath = path.join(artworkCacheDir, `${row.artwork_hash}.${ext}`);
        if (!fs.existsSync(artPath)) {
          return new Response('Not Found', { status: 404 });
        }
        const buf = await fs.promises.readFile(artPath);
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': extToMime(ext),
            'Content-Length': String(buf.length),
          },
        });
      } catch {
        return new Response('Internal Error', { status: 500 });
      }
    },
  } as unknown as ArtworkService;
}

function createReadOnlyLyricsAdapter(db: Database.Database): LyricsService {
  return {
    resolveTrackLyrics: async (trackId: string): Promise<ResolvedTrackLyrics> => {
      const cleanId = trackId.trim().toLowerCase();
      const row = db
        .prepare('SELECT custom_content, custom_format, embedded_content, updated_at FROM track_lyrics WHERE track_id = ?')
        .get(cleanId) as
        | {
            custom_content: string | null;
            custom_format: string | null;
            embedded_content: string | null;
            updated_at: string | null;
          }
        | undefined;
      const trackRow = db.prepare('SELECT original_path FROM tracks WHERE id = ?').get(cleanId) as
        | { original_path: string }
        | undefined;

      if (row?.custom_content && row.custom_content.trim().length > 0) {
        return {
          trackId: cleanId,
          source: 'custom',
          format: row.custom_format === 'lrc' ? 'lrc' : 'plain',
          rawText: row.custom_content,
          lines: [],
          hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(row.custom_content),
          sidecarPath: null,
          updatedAt: row.updated_at ?? null,
        } as unknown as ResolvedTrackLyrics;
      }

      if (trackRow?.original_path) {
        const parsed = path.parse(trackRow.original_path);
        const lrcPath = path.join(parsed.dir, `${parsed.name}.lrc`);
        if (fs.existsSync(lrcPath)) {
          const text = await fs.promises.readFile(lrcPath, 'utf8');
          if (text.trim().length > 0) {
            return {
              trackId: cleanId,
              source: 'sidecar-lrc',
              format: 'lrc',
              rawText: text,
              lines: [],
              hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(text),
              sidecarPath: lrcPath,
              updatedAt: null,
            } as unknown as ResolvedTrackLyrics;
          }
        }
      }

      if (row?.embedded_content && row.embedded_content.trim().length > 0) {
        return {
          trackId: cleanId,
          source: 'embedded',
          format: /\[\d{1,2}:\d{2}/.test(row.embedded_content) ? 'lrc' : 'plain',
          rawText: row.embedded_content,
          lines: [],
          hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(row.embedded_content),
          sidecarPath: null,
          updatedAt: row.updated_at ?? null,
        } as unknown as ResolvedTrackLyrics;
      }

      return {
        trackId: cleanId,
        source: 'none',
        format: 'plain',
        rawText: '',
        lines: [],
        hasSyncedTimestamps: false,
        sidecarPath: null,
        updatedAt: null,
      } as unknown as ResolvedTrackLyrics;
    },
  } as unknown as LyricsService;
}

function createSidecarPowerAdapter(): {
  adapter: PowerPlatformAdapter;
  emitPowerEvent: (kind: 'suspend' | 'resume' | 'on-ac' | 'on-battery') => void;
} {
  let nextId = 1;
  const activeIds = new Set<number>();
  let onBattery: boolean | null = null;
  const subscribers = new Set<{
    onSuspend: () => void;
    onResume: () => void;
    onAc: () => void;
    onBattery: () => void;
  }>();

  return {
    adapter: {
      startBlocker: () => {
        nextId += 1;
        activeIds.add(nextId);
        return nextId;
      },
      stopBlocker: (id: number) => {
        activeIds.delete(id);
      },
      isBlockerStarted: (id: number) => activeIds.has(id),
      isOnBatteryPower: () => onBattery,
      subscribePowerEvents: (handlers) => {
        subscribers.add(handlers);
        return () => {
          subscribers.delete(handlers);
        };
      },
    },
    emitPowerEvent: (kind) => {
      if (kind === 'on-ac') onBattery = false;
      if (kind === 'on-battery') onBattery = true;
      for (const sub of subscribers) {
        if (kind === 'suspend') sub.onSuspend();
        else if (kind === 'resume') sub.onResume();
        else if (kind === 'on-ac') sub.onAc();
        else if (kind === 'on-battery') sub.onBattery();
      }
    },
  };
}

async function startLoopbackMediaBridge(
  mediaToken: string,
  clientService: ConnectClientService,
): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer(async (req, res) => {
    const token = req.headers['x-not-media-token'];
    if (!mediaToken || token !== mediaToken) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code: 'FORBIDDEN' }));
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.writeHead(405);
      res.end();
      return;
    }

    const reqUrl = req.url || '/';
    const headers = new Headers();
    if (typeof req.headers.range === 'string') {
      headers.set('range', req.headers.range);
    }

    try {
      let webResp: Response;
      if (reqUrl.startsWith('/remote-track/')) {
        const rest = reqUrl.slice('/remote-track/'.length);
        const internalUrl = `lossless-media://remote-track/${rest}`;
        webResp = await clientService.resolveRemoteTrackMediaResponse(
          new Request(internalUrl, { method, headers }),
        );
      } else if (reqUrl.startsWith('/remote-artwork/')) {
        const rest = reqUrl.slice('/remote-artwork/'.length);
        const internalUrl = `lossless-media://remote-artwork/${rest}`;
        webResp = await clientService.resolveRemoteArtworkMediaResponse(
          new Request(internalUrl, { method, headers }),
        );
      } else {
        res.writeHead(404);
        res.end();
        return;
      }

      const outHeaders: Record<string, string> = {};
      webResp.headers.forEach((value, key) => {
        outHeaders[key] = value;
      });
      res.writeHead(webResp.status, outHeaders);

      if (method === 'HEAD' || !webResp.body) {
        res.end();
        return;
      }

      const reader = webResp.body.getReader();
      req.on('close', () => {
        void reader.cancel().catch(() => {});
      });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (res.destroyed) break;
        if (!res.write(value)) {
          await new Promise<void>((resolve) => res.once('drain', resolve));
        }
      }
      res.end();
    } catch {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      if (!res.destroyed) {
        res.end();
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { server, port };
}

async function main(): Promise<void> {
  const userDataDir = process.env.NOT_CONNECT_USER_DATA_DIR || path.join(process.cwd(), '.tmp-connect-sidecar');
  const libraryDbPath = process.env.NOT_CONNECT_LIBRARY_DB || null;
  const artworkDir = process.env.NOT_CONNECT_ARTWORK_DIR || path.join(userDataDir, 'artwork-cache');
  const mediaToken = process.env.NOT_CONNECT_MEDIA_TOKEN || '';
  const appVersion = process.env.NOT_CONNECT_APP_VERSION || '1.0.0-nrc14-cca';
  const enableMdns = process.env.NOT_CONNECT_ENABLE_MDNS !== '0';

  const connectDbPath = path.join(userDataDir, 'cca-connect.db');
  const db = initConnectDatabase(connectDbPath, libraryDbPath);

  const connectRepo = new ConnectRepository(db);
  const secrets = new ConnectSecretStorage({ userDataDir, allowFileFallback: true });
  const trackRepo = createReadOnlyTrackRepoAdapter(db);
  const artworkService = createReadOnlyArtworkAdapter(db, artworkDir);
  const lyricsService = createReadOnlyLyricsAdapter(db);
  const power = createSidecarPowerAdapter();
  const connectWork = new ConnectWorkBarrier();

  const hostService = new ConnectHostService({
    appVersion,
    userDataDir,
    connectRepo,
    trackRepo,
    artworkService,
    lyricsService,
    secrets,
    enableMdns,
    powerAdapter: power.adapter,
  });

  const clientService = new ConnectClientService({
    connectRepo,
    secrets,
    enableMdns,
  });

  const mediaBridge = await startLoopbackMediaBridge(mediaToken, clientService);

  hostService.subscribe((snapshot) => {
    emitMessage({ event: 'connect:host-state-changed', payload: snapshot });
  });
  clientService.subscribe((snapshot) => {
    emitMessage({ event: 'connect:client-state-changed', payload: snapshot });
  });

  const capabilities = [
    'host.lifecycle',
    'client.lifecycle',
    'discovery.mdns',
    'pairing.qr',
    'tls.spki',
    'streaming.range',
    'streaming.alac-wasm',
    'remote.tailscale-funnel',
    'smart-connection',
    'power-policy',
  ];

  const handlers: Record<string, (...args: unknown[]) => unknown> = {
    handshake: () => ({
      protocolVersion: PROTOCOL_VERSION,
      apiVersion: CONNECT_API_VERSION,
      pid: process.pid,
      mediaBridgePort: mediaBridge.port,
      capabilities,
    }),
    ping: () => ({ ok: true, pid: process.pid }),
    'library.invalidated': () => {
      hostService.invalidateLibraryCache();
      return { ok: true };
    },
    'power.event': (kind: unknown) => {
      if (kind === 'suspend' || kind === 'resume' || kind === 'on-ac' || kind === 'on-battery') {
        power.emitPowerEvent(kind);
        if (kind === 'suspend') clientService.handleSystemSuspend();
        if (kind === 'resume') clientService.handleSystemResume();
      }
      return { ok: true };
    },

    // Host APIs
    'connect.getHostSnapshot': () => hostService.getSnapshot(),
    'connect.startHost': () => hostService.start(),
    'connect.stopHost': () => hostService.stop(),
    'connect.updateHostConfig': (patch: unknown) =>
      hostService.updateConfig((patch && typeof patch === 'object' ? patch : {}) as Record<string, unknown>),
    'connect.addSharedSource': (rootId: unknown) => hostService.addSharedSource(String(rootId)),
    'connect.removeSharedSource': (rootId: unknown) => hostService.removeSharedSource(String(rootId)),
    'connect.createInvitation': (opts: unknown) =>
      hostService.createInvitation((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),
    'connect.revokeInvitation': () => hostService.revokeInvitation(),
    'connect.approveEnrollment': (reqId: unknown) => hostService.approveEnrollment(String(reqId)),
    'connect.rejectEnrollment': (reqId: unknown) => hostService.rejectEnrollment(String(reqId)),
    'connect.renameDevice': (deviceId: unknown, name: unknown) =>
      hostService.renameDevice(String(deviceId), String(name)),
    'connect.disconnectDevice': (deviceId: unknown) => hostService.disconnectDevice(String(deviceId)),
    'connect.revokeDevice': (deviceId: unknown) => hostService.revokeDevice(String(deviceId)),
    'connect.removeDevice': (deviceId: unknown) => hostService.removeDevice(String(deviceId)),
    'connect.setDeviceRemoteAccess': (deviceId: unknown, enabled: unknown) =>
      hostService.setDeviceRemoteAccess(String(deviceId), Boolean(enabled)),
    'connect.checkRemoteProvider': () => hostService.checkRemoteProvider(),
    'connect.enableRemoteAccess': (opts: unknown) =>
      hostService.enableRemoteAccess((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),
    'connect.disableRemoteAccess': () => hostService.disableRemoteAccess(),
    'connect.rotateHostIdentity': () => hostService.rotateIdentity(),
    'connect.setHostPowerPolicy': (policy: unknown) =>
      hostService.setPowerPolicy(
        policy === 'keep-awake-streaming' || policy === 'keep-awake-host-on'
          ? policy
          : 'follow-system',
      ),
    'connect.getHostResourceBreakdown': (opts: unknown) =>
      hostService.getResourceBreakdown((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),

    // Client APIs
    'connect.getClientSnapshot': () => clientService.getSnapshot(),
    'connect.discoverHosts': (timeoutMs: unknown) =>
      clientService.discoverHosts(typeof timeoutMs === 'number' ? timeoutMs : 1500),
    'connect.probeHost': (address: unknown, port: unknown) =>
      clientService.probeHost(String(address), Number(port)),
    'connect.enrollWithHost': (input: unknown) =>
      clientService.enrollWithHost(input as Parameters<ConnectClientService['enrollWithHost']>[0]),
    'connect.enrollFromPairingPayload': (input: unknown) =>
      clientService.enrollFromPairingPayload(
        input as Parameters<ConnectClientService['enrollFromPairingPayload']>[0],
      ),
    'connect.toRememberedHost': (hostId: unknown, addr?: unknown, port?: unknown, mode?: unknown) =>
      clientService.connectToRememberedHost(
        String(hostId),
        typeof addr === 'string' ? addr : undefined,
        typeof port === 'number' ? port : undefined,
        mode === 'lan-direct' || mode === 'remote-https' ? mode : undefined,
      ),
    'connect.syncRemoteAccess': (hostId: unknown) =>
      clientService.syncRemoteAccessOverLan(String(hostId)),
    'connect.setPreferredTransport': (hostId: unknown, mode: unknown) =>
      clientService.setPreferredTransport(
        String(hostId),
        mode === 'remote-https' ? 'remote-https' : 'lan-direct',
      ),
    'connect.setConnectionMode': (hostId: unknown, mode: unknown) =>
      clientService.setConnectionMode(
        String(hostId),
        mode === 'automatic' || mode === 'remote-only' ? mode : 'lan-only',
      ),
    'connect.manualReconnect': () => clientService.manualReconnect(),
    'connect.notifyNetworkHint': (hint: unknown) => {
      const h = hint === 'online' || hint === 'offline' ? hint : 'recheck';
      clientService.notifyNetworkHint(h);
      return { ok: true };
    },
    'connect.verifyTrackSource': (params: unknown) =>
      clientService.verifyTrackSourceConsistency(
        params as Parameters<ConnectClientService['verifyTrackSourceConsistency']>[0],
      ),
    'connect.recordHandoverOutcome': (params: unknown) => {
      clientService.recordHandoverPlaybackOutcome(
        params as Parameters<ConnectClientService['recordHandoverPlaybackOutcome']>[0],
      );
      return { ok: true };
    },
    'connect.rotateHostToken': () => clientService.rotateActiveHostCredential(),
    'connect.disconnectClient': () => clientService.disconnect(),
    'connect.removeRememberedHost': (hostId: unknown) =>
      clientService.removeRememberedHost(String(hostId)),
    'connect.listRemoteTracks': (opts: unknown) =>
      clientService.listRemoteTracks((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),
    'connect.listRemoteAlbums': (opts: unknown) =>
      clientService.listRemoteAlbums((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),
    'connect.listRemoteArtists': (opts: unknown) =>
      clientService.listRemoteArtists((opts && typeof opts === 'object' ? opts : {}) as Record<string, unknown>),
    'connect.getRemoteLyrics': (hostId: unknown, trackId: unknown) =>
      clientService.getRemoteLyrics(String(hostId), String(trackId)),
    'connect.getClientDiagnostics': () => clientService.getClientDiagnosticsSnapshot(),
    'connect.setPlaybackContext': (ctx: unknown) => {
      clientService.setPlaybackContext(
        ctx as Parameters<ConnectClientService['setPlaybackContext']>[0],
        'tauri-renderer-main',
      );
      return { ok: true };
    },
  };

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    connectWork.close();
    await connectWork.drain();
    await Promise.resolve(clientService.disconnect()).catch(() => {});
    await Promise.resolve(hostService.stop()).catch(() => {});
    mediaBridge.server.closeAllConnections?.();
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 1000);
      mediaBridge.server.close(() => {
        clearTimeout(t);
        resolve();
      });
    });
    try {
      db.close();
    } catch {
      // ignore
    }
  };

  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req: SidecarRpcRequest;
    try {
      req = JSON.parse(trimmed) as SidecarRpcRequest;
    } catch {
      emitMessage({ id: null, ok: false, error: { code: 'INVALID_JSON', message: 'Malformed JSON request' } });
      return;
    }

    if (typeof req.id !== 'number' || typeof req.method !== 'string') {
      emitMessage({ id: req.id ?? null, ok: false, error: { code: 'INVALID_REQUEST', message: 'Missing id or method' } });
      return;
    }

    if (req.method === 'shutdown') {
      await shutdown();
      emitMessage({ id: req.id, ok: true, result: { stopped: true } });
      process.exit(0);
    }

    const handler = handlers[req.method];
    if (!handler) {
      emitMessage({
        id: req.id,
        ok: false,
        error: { code: 'UNKNOWN_METHOD', message: `Unknown Connect method: ${req.method}` },
      });
      return;
    }

    try {
      const args = Array.isArray(req.params) ? req.params : [];
      const result = await connectWork.run(() => handler(...args));
      emitMessage({ id: req.id, ok: true, result: result === undefined ? null : result });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : 'CONNECT_RPC_ERROR';
      emitMessage({ id: req.id, ok: false, error: { code, message } });
    }
  });

  rl.on('close', () => {
    void shutdown().finally(() => process.exit(0));
  });

  emitMessage({
    event: 'ready',
    payload: {
      protocolVersion: PROTOCOL_VERSION,
      pid: process.pid,
      mediaBridgePort: mediaBridge.port,
      capabilities,
    },
  });
}

void main().catch((err) => {
  emitMessage({
    event: 'fatal',
    payload: { message: err instanceof Error ? err.message : String(err) },
  });
  process.exit(1);
});
