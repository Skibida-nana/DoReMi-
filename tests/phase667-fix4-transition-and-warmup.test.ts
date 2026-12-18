import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from 'esbuild';
import { buildPcmWavHeader } from '../src/main/services/alac-decoder';
import { parseByteRangeHeader } from '../src/main/services/audio-stream-handler';
import { ConnectClientService } from '../src/main/services/connect/connect-client';
import type { StoredRememberedHost } from '../src/main/services/connect/connect-repository';
import { ConnectHostService } from '../src/main/services/connect/host-service';
import { RemoteAlacStreamManager } from '../src/main/services/connect/remote-alac-decoder';
import type { RemotePlaybackBuffer } from '../src/main/services/connect/remote-playback-buffer';
import { ResourceBudgetManager } from '../src/main/services/connect/resource-budget';
import {
  clearFlacSanitizerCache,
  getFlacSanitizerCacheStats,
  inspectFlacPlanHintFromSource,
  resolveFlacStreamPlanFromSource,
} from '../src/main/services/flac-stream-sanitizer';
import { buildRemoteArtworkMediaUrl, buildRemoteTrackMediaUrl } from '../src/shared/contracts/media-protocol';
import type { ConnectPlaybackContext, RemoteEndpointDescriptorV1, RemoteTrackDto } from '../src/shared/types/connect';
import { createIsolatedTestCa, createLoopbackLookup } from './helpers/test-ca-https';

const hostname = 'doremi-home.tail8888.ts.net';
const hostId = randomUUID();
const token = 'r1.fixture.remote';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6USrzkAAAAASUVORK5CYII=', 'base64');
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const versionOf = (bytes: Buffer, version = 10) => bytes.length + ':' + version;

interface Fixture {
  name: string;
  codec: string;
  container: string;
  bytes: Buffer;
  expected: Buffer;
  bits?: number;
  hint?: boolean;
  hasArtwork?: boolean;
  artwork?: Buffer;
  omitArtworkLength?: boolean;
  etag?: string;
  mtime?: number;
}

interface Call {
  trackId: string;
  kind: 'metadata' | 'audio' | 'artwork';
  method: string | undefined;
  range: string | undefined;
  intent: string | string[] | undefined;
  cancelled: boolean;
  bytes: number;
}

async function waitFor(predicate: () => boolean, message: string): Promise<void> {
  for (let i = 0; i < 500; i++) {
    if (predicate()) return;
    await sleep(5);
  }
  assert.fail(message);
}

async function fixtureServer(options: {
  rtt?: number;
  hints?: boolean;
  catalog?: (req: IncomingMessage, res: ServerResponse, url: URL) => Promise<void>;
} = {}) {
  const ca = createIsolatedTestCa();
  const { certPem, keyPem } = ca.issueLeafCert({ dnsNames: [hostname] });
  const tracks = new Map<string, Fixture>();
  const calls: Call[] = [];
  const revoked = new Set<string>();
  let holdKind: Call['kind'] | null = null;
  let holdTrack: string | null = null;
  let holdIntent: string | null = null;
  const server = createServer({ cert: certPem, key: keyPem }, (request, response) => {
    const url = new URL(request.url!, 'https://' + hostname);
    const trackId = url.pathname.split('/').at(url.pathname.endsWith('/artwork') ? -2 : -1)!;
    if (trackId === 'tracks' && options.catalog) {
      if (!request.headers.authorization?.startsWith('Bearer r1.')) {
        response.writeHead(403).end();
        return;
      }
      void options.catalog(request, response, url).catch(() => response.destroy());
      return;
    }
    const item = tracks.get(trackId);
    const kind = url.pathname.includes('/stream/') ? 'audio' : url.pathname.endsWith('/artwork') ? 'artwork' : 'metadata';
    if (trackId === 'disconnect') {
      response.writeHead(200).end('{}');
      return;
    }
    const entry: Call = {
      trackId, kind, method: request.method, range: request.headers.range,
      intent: request.headers['x-doremi-stream-intent'], cancelled: false, bytes: 0,
    };
    calls.push(entry);
    const respond = () => {
      if (!request.headers.authorization?.startsWith('Bearer r1.') || revoked.has(trackId)) {
        response.writeHead(403, { 'Content-Type': 'application/json' }).end('{"code":"ACCESS_REVOKED"}');
        return;
      }
      if (!item) {
        response.writeHead(404, { 'Content-Type': 'application/json' }).end('{"code":"TRACK_NOT_FOUND"}');
        return;
      }
      const revision = versionOf(item.bytes, item.mtime);
      if (kind === 'artwork') {
        const artwork = item.artwork ?? png;
        const headers: Record<string, string | number> = { 'Content-Type': 'image/png' };
        if (!item.omitArtworkLength) headers['Content-Length'] = artwork.length;
        response.writeHead(200, headers);
        entry.bytes = artwork.length;
        if (item.omitArtworkLength) {
          response.write(artwork.subarray(0, 1));
          response.end(artwork.subarray(1));
        } else response.end(artwork);
        return;
      }
      if (kind === 'metadata') {
        const meta: Partial<RemoteTrackDto> = {
          trackId, codec: item.codec, container: item.container, bitDepth: item.bits,
          fileSizeBytes: item.bytes.length, sourceRevision: revision, hasArtwork: item.hasArtwork === true,
          flacPlanHint: options.hints && item.hint ? { normalized: false, sourceRevision: revision } : undefined,
        };
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(meta));
        return;
      }
      const range = parseByteRangeHeader(request.headers.range ?? null, item.bytes.length);
      if (!range.ok) {
        response.writeHead(416).end();
        return;
      }
      const headers: Record<string, string | number> = {
        'Content-Type': item.container === 'flac' ? 'audio/flac' : item.container === 'wav' ? 'audio/wav' : 'audio/mp4',
        'Content-Length': range.end - range.start + 1, 'Accept-Ranges': 'bytes',
        'X-DoReMi-Source-Revision': revision, 'X-DoReMi-Transfer-Mode': 'direct-original',
        ETag: item.etag ?? '"test-' + trackId + '-' + revision + '"',
      };
      if (range.isPartial) headers['Content-Range'] = 'bytes ' + range.start + '-' + range.end + '/' + item.bytes.length;
      response.writeHead(range.isPartial ? 206 : 200, headers);
      if (request.method === 'HEAD') response.end();
      else {
        const data = item.bytes.subarray(range.start, range.end + 1);
        entry.bytes = data.length;
        response.end(data);
      }
    };
    const held = kind === holdKind && (!holdTrack || trackId === holdTrack) && (!holdIntent || entry.intent === holdIntent);
    const timer = held ? undefined : setTimeout(respond, options.rtt ?? 0);
    response.on('close', () => {
      clearTimeout(timer);
      entry.cancelled = !response.writableEnded;
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    calls, tracks, revoked,
    hold(kind: Call['kind'] | null, trackId: string | null = null, intent: string | null = null) {
      holdKind = kind;
      holdTrack = trackId;
      holdIntent = intent;
    },
    add(fixture: Fixture) {
      const id = randomUUID();
      tracks.set(id, fixture);
      return id;
    },
    client(Client = ConnectClientService) {
      const client = new Client({
        connectRepo: { listRememberedHosts: () => [] } as unknown as ConstructorParameters<typeof ConnectClientService>[0]['connectRepo'],
        secrets: {} as ConstructorParameters<typeof ConnectClientService>[0]['secrets'],
        publicHttpsOptions: { ca: ca.caCertPem, lookup: createLoopbackLookup(hostname), connectOverridePort: address.port },
      });
      const internal = client as unknown as {
        activeHost: StoredRememberedHost;
        activeToken: string;
        activeTransport: 'remote-https';
        activeRemoteDescriptor: RemoteEndpointDescriptorV1;
        status: 'connected';
        warmupAbort: AbortController | null;
        foregroundStartups: number;
        remoteAlac: RemoteAlacStreamManager;
        remoteBuffer: RemotePlaybackBuffer;
        preparedTrack: { trackId: string } | null;
        resetStreamingSessionCaches(): void;
        handleTerminalConnectionError(code: 'ACCESS_REVOKED', message: string): void;
      };
      const setHost = (id: string) => {
        internal.activeHost = {
          hostId: id, deviceId: 'fixture-client', pinnedFingerprint: 'a'.repeat(64),
        } as StoredRememberedHost;
        internal.activeRemoteDescriptor = {
          hostId: id, providerId: 'tailscale-funnel', publicOrigin: 'https://' + hostname,
          apiBasePath: '/doremi-connect/api/v1',
        } as RemoteEndpointDescriptorV1;
      };
      // Session admission is covered by Phase 6.3. Exercise the live HTTPS media adapter here.
      setHost(hostId);
      internal.activeTransport = 'remote-https';
      internal.activeToken = token;
      internal.status = 'connected';
      (client.smartManager as unknown as { smartState: string }).smartState = 'CONNECTED_REMOTE';
      return { client, internal, setHost };
    },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    },
  };
}

function audioRequest(id: string, signal?: AbortSignal, range = 'bytes=0-'): Request {
  return new Request(buildRemoteTrackMediaUrl(hostId, id), { signal, headers: { Range: range } });
}

function makeWav(seconds: number, sampleRate: number, bits: 16 | 24): Buffer {
  const data = Buffer.alloc(seconds * sampleRate * 2 * (bits / 8));
  for (let frame = 0; frame < seconds * sampleRate; frame++) {
    const sample = Math.round(11000 * Math.sin(2 * Math.PI * 439 * frame / sampleRate));
    for (let channel = 0; channel < 2; channel++) {
      const offset = (2 * frame + channel) * (bits / 8);
      if (bits === 16) data.writeInt16LE(sample, offset);
      else data.writeIntLE((sample << 8) + (frame % 17), offset, 3);
    }
  }
  return Buffer.concat([buildPcmWavHeader({ dataSize: data.length, bitsPerSample: bits, channels: 2, sampleRate }), data]);
}

function enlargeMoov(bytes: Buffer, newSize: number): Buffer {
  const start = bytes.indexOf('moov') - 4;
  assert.ok(start >= 0);
  const size = bytes.readUInt32BE(start);
  const moov = Buffer.alloc(newSize);
  bytes.copy(moov, 0, start, start + size);
  moov.writeUInt32BE(newSize);
  moov.writeUInt32BE(newSize - size, size);
  moov.write('free', size + 4);
  const stco = moov.indexOf('stco');
  assert.ok(stco > 0);
  const offsets = moov.readUInt32BE(stco + 8);
  for (let index = 0; index < offsets; index++) {
    const at = stco + 12 + index * 4;
    moov.writeUInt32BE(moov.readUInt32BE(at) + newSize - size, at);
  }
  return Buffer.concat([bytes.subarray(0, start), moov, bytes.subarray(start + size)]);
}

function addMalformedPicture(
  clean: Buffer,
  paddingBytes = 7000,
  id3BodyBytes = 0,
): { bytes: Buffer; expected: Buffer } {
  let audioOffset = 4;
  while (true) {
    const isLast = clean[audioOffset] & 0x80;
    audioOffset += 4 + clean.readUIntBE(audioOffset + 1, 3);
    if (isLast) break;
  }
  const streamInfo = Buffer.from(clean.subarray(0, 42));
  streamInfo[4] &= 0x7f;
  const padding = Buffer.alloc(paddingBytes + 4);
  padding[0] = 1;
  padding.writeUIntBE(paddingBytes, 1, 3);
  const picture = Buffer.alloc(70_000 + 4);
  picture[0] = 0x86;
  picture.writeUIntBE(70_000, 1, 3);
  const id3 = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0]);
  for (let index = 0; index < 4; index++) {
    id3[6 + index] = (id3BodyBytes >> (21 - 7 * index)) & 0x7f;
  }
  const audio = clean.subarray(audioOffset);
  const bytes = Buffer.concat([id3, Buffer.alloc(id3BodyBytes), streamInfo, padding, picture, audio]);
  padding[0] |= 0x80;
  return { bytes, expected: Buffer.concat([streamInfo, padding, audio]) };
}

async function audioFixtures(): Promise<Record<string, Fixture>> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'doremi-fix4-fixtures-'));
  try {
    const ffmpegDir = process.env.DOREMI_REAL_FFMPEG_DIR;
    const ffmpeg = ffmpegDir ? path.join(ffmpegDir, 'ffmpeg.exe') : 'ffmpeg';
    const wav16 = makeWav(8, 44_100, 16);
    const wav24 = makeWav(8, 48_000, 24);
    await writeFile(path.join(dir, '16.wav'), wav16);
    await writeFile(path.join(dir, '24.wav'), wav24);
    const encode = async (input: string, output: string, codec: string, flags: string[] = []) => {
      execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', input, '-c:a', codec, ...flags, output], { cwd: dir });
      return readFile(path.join(dir, output));
    };
    const flac = await encode('16.wav', '16.flac', 'flac');
    const fast = ['-movflags', '+faststart'];
    const alac16 = await encode('16.wav', '16.m4a', 'alac', fast);
    const alac24 = await encode('24.wav', '24.m4a', 'alac', fast);
    const eof = await encode('24.wav', 'eof.m4a', 'alac');
    return {
      flac: { name: 'FLAC', codec: 'flac', container: 'flac', bytes: flac, expected: flac, hint: true },
      picture: { name: 'FLAC+ID3+PICTURE', codec: 'flac', container: 'flac', ...addMalformedPicture(flac) },
      wav: { name: 'WAV', codec: 'pcm', container: 'wav', bytes: wav16, expected: wav16 },
      alac16: { name: 'ALAC 16-bit', codec: 'alac', container: 'm4a', bytes: alac16, expected: wav16, bits: 16 },
      alac24: { name: 'ALAC 24-bit', codec: 'alac', container: 'm4a', bytes: alac24, expected: wav24, bits: 24 },
      eof: { name: 'ALAC EOF-moov', codec: 'alac', container: 'm4a', bytes: eof, expected: wav24, bits: 24 },
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

let fixturePromise: Promise<Record<string, Fixture>> | undefined;
function fixtures() {
  return fixturePromise ??= audioFixtures();
}

test('FIX4 artwork shares a bounded scoped fetch across four callers and cancels only when the last caller leaves', async () => {
  const server = await fixtureServer({ rtt: 50 });
  const { client, setHost, internal } = server.client();
  const id = server.add({ name: 'art', codec: '', container: '', bytes: png, expected: png });
  const art = (signal?: AbortSignal, host = hostId) => client.resolveRemoteArtworkMediaResponse(
    new Request(buildRemoteArtworkMediaUrl(host, id, 'full'), { signal }),
  );
  try {
    const abort = new AbortController();
    const pending = [art(abort.signal), art(), art(), art()];
    await waitFor(() => server.calls.length === 1, 'shared fetch did not start');
    abort.abort();
    const [cancelled, ...others] = await Promise.all(pending);
    assert.equal(cancelled.status, 499);
    for (const response of others) assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(png));
    assert.equal(server.calls.length, 1);
    const repeat = await art();
    assert.equal(repeat.status, 200);
    assert.equal(repeat.headers.get('cache-control'), 'no-store');
    await repeat.arrayBuffer();
    assert.equal(server.calls.length, 2);
    const diagnostic = client.getClientDiagnosticsSnapshot();
    assert.equal(diagnostic.artworkInflightDedupHits, 2);
    assert.equal(diagnostic.artworkCacheHits, 0);
    assert.equal(diagnostic.artworkBytesSaved, png.length * 2);

    internal.activeToken = 'r1.fixture.rotated';
    await (await art()).arrayBuffer();
    assert.equal(server.calls.length, 3);
    const otherHost = randomUUID();
    internal.resetStreamingSessionCaches();
    setHost(otherHost);
    assert.equal((await art()).status, 403);
    const otherArt = await art(undefined, otherHost);
    assert.equal(otherArt.status, 200);
    await otherArt.arrayBuffer();
    assert.equal(server.calls.length, 4);
    server.revoked.add(id);
    assert.equal((await art(undefined, otherHost)).status, 403);
    assert.equal(server.calls.length, 5);
    server.revoked.delete(id);
    await client.disconnect();
    assert.equal((await art(undefined, otherHost)).status, 403);

    const second = server.client();
    server.hold('artwork');
    const all = [new AbortController(), new AbortController()];
    const work = all.map(({ signal }) => second.client.resolveRemoteArtworkMediaResponse(
      new Request(buildRemoteArtworkMediaUrl(hostId, id, 'full'), { signal }),
    ));
    await waitFor(() => server.calls.length === 6, 'cancellable upstream did not start');
    for (const ctrl of all) ctrl.abort();
    assert.deepEqual((await Promise.all(work)).map((response) => response.status), [499, 499]);
    await waitFor(() => server.calls[5].cancelled, 'last waiter did not abort upstream');
    await second.client.disconnect();
  } finally {
    await client.disconnect();
    await server.close();
  }
});

test('FIX4 streams large, unbounded and over-budget artwork without buffering or restarting the fetch', async () => {
  const server = await fixtureServer({ rtt: 40 });
  const { client, internal } = server.client();
  const large = Buffer.alloc(2 * 1024 * 1024, 0x5a);
  const addArtwork = (artwork: Buffer, omitArtworkLength = false) => server.add({
    name: 'art', codec: '', container: '', bytes: png, expected: png, artwork, omitArtworkLength,
  });
  const get = (id: string) => client.resolveRemoteArtworkMediaResponse(
    new Request(buildRemoteArtworkMediaUrl(hostId, id, 'full')),
  );
  try {
    const oversized = addArtwork(large);
    const unknown = addArtwork(large, true);
    const art = await Promise.all([get(oversized), get(oversized), get(unknown)]);
    assert.deepEqual(art.map((response) => response.status), [200, 200, 200]);
    assert.equal(internal.remoteBuffer.snapshot().peakReservedBytes, 0);
    assert.equal(server.calls.filter((call) => call.kind === 'artwork').length, 3);
    await Promise.all(art.map(async (response) => {
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(large));
    }));

    const small = Buffer.alloc(768 * 1024, 0x2b);
    const first = addArtwork(small);
    const second = addArtwork(small);
    // The first response retains its reservation until its consumer drains the body.
    const buffered = await get(first);
    assert.equal(internal.remoteBuffer.snapshot().reservedBytes, small.length * 2);
    const [streamed, duplicate] = await Promise.all([get(second), get(second)]);
    assert.equal(internal.remoteBuffer.snapshot().peakReservedBytes, small.length * 2);
    assert.equal(server.calls.filter((call) => call.trackId === second).length, 2);
    await Promise.all([buffered, streamed, duplicate].map(async (response) => {
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(small));
    }));
    assert.equal(internal.remoteBuffer.snapshot().reservedBytes, 0);
  } finally {
    await client.disconnect();
    await server.close();
  }
});

test('FIX4 prioritizes foreground startup while coalescing artwork and FLAC Range probes', async () => {
  const server = await fixtureServer({ rtt: 35, hints: true });
  const { client, internal } = server.client();
  try {
    const { flac, picture } = await fixtures();
    const clean = server.add(flac);
    const media = client.resolveRemoteTrackMediaResponse(audioRequest(clean));
    const artwork = Promise.all((['thumb', 'full'] as const).map(async (size) => {
      const response = await client.resolveRemoteArtworkMediaResponse(
        new Request(buildRemoteArtworkMediaUrl(hostId, clean, size)),
      );
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(png));
    }));
    const [cleanResponse] = await Promise.all([media, artwork]);
    assert.equal(hash(new Uint8Array(await cleanResponse.arrayBuffer())), hash(flac.expected));
    assert.deepEqual(server.calls.filter((call) => call.trackId === clean && call.kind === 'audio').map((call) => call.range), ['bytes=0-']);
    server.tracks.set(clean, picture);
    const afterRevision = await client.resolveRemoteTrackMediaResponse(audioRequest(clean));
    assert.equal(hash(new Uint8Array(await afterRevision.arrayBuffer())), hash(picture.expected));

    const broken = server.add(picture);
    server.hold('metadata', broken);
    const stop = new AbortController();
    const blocking = client.resolveRemoteTrackMediaResponse(audioRequest(broken, stop.signal));
    await waitFor(() => server.calls.some((call) => call.trackId === broken), 'foreground did not start');
    assert.equal(internal.foregroundStartups, 1);
    server.hold('artwork');
    const cancels = Array.from({ length: 4 }, () => new AbortController());
    const arts = cancels.map(({ signal }) => {
      const id = server.add(flac);
      return client.resolveRemoteArtworkMediaResponse(new Request(buildRemoteArtworkMediaUrl(hostId, id, 'thumb'), { signal }));
    });
    const queuedCalls = () => server.calls.filter((call) => call.kind === 'artwork' && call.trackId !== clean);
    await waitFor(() => queuedCalls().length === 1, 'artwork did not start');
    await sleep(25);
    assert.equal(queuedCalls().length, 1);
    for (const controller of cancels) controller.abort();
    await Promise.all(arts);
    stop.abort();
    await blocking;
    server.hold(null);

    const [complete, tail] = await Promise.all([
      client.resolveRemoteTrackMediaResponse(audioRequest(broken)),
      client.resolveRemoteTrackMediaResponse(audioRequest(broken, undefined, 'bytes=30000-45000')),
    ]);
    assert.equal(hash(new Uint8Array(await complete.arrayBuffer())), hash(picture.expected));
    assert.equal(hash(new Uint8Array(await tail.arrayBuffer())), hash(picture.expected.subarray(30000, 45001)));
    const probes = server.calls.filter((call) => call.trackId === broken && call.kind === 'audio');
    assert.equal(probes.filter((call) => call.range === 'bytes=0-32767').length, 1);
    assert.equal(probes.length, 3, 'one shared prefix and two frame ranges');
  } finally {
    await client.disconnect();
    await server.close();
  }
});

test('FIX4 catalog FLAC hints stay lightweight and stale clean hints are discarded after replacement', async () => {
  const { flac, picture } = await fixtures();
  const large = addMalformedPicture(flac.bytes, 4 * 1024 * 1024, 1024 * 1024);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'doremi-fix4-host-plan-'));
  try {
    const file = path.join(dir, 'track.flac');
    const largeFile = path.join(dir, 'large.flac');
    const dto = {
      trackId: randomUUID(), title: 'Verified FLAC', artist: 'Fixture',
      codec: 'flac', container: 'flac', sourceRevision: '0:0',
    } as RemoteTrackDto;
    const largeDto = { ...dto, trackId: randomUUID(), title: 'Large FLAC' };
    const host = Object.create(ConnectHostService.prototype) as {
      fsGuard: unknown;
      flacPlanHints: Map<string, unknown>;
      activeCatalogFlacInspections: number;
      getOrBuildLibraryView(): { tracks: RemoteTrackDto[]; summary: { updatedAt: string } };
      serveSharedProtectedContent(req: IncomingMessage, res: ServerResponse, url: URL, subPath: string): Promise<void>;
      withLiveTrackMetadata(dto: RemoteTrackDto): Promise<RemoteTrackDto>;
    };
    host.flacPlanHints = new Map();
    host.activeCatalogFlacInspections = 0;
    host.getOrBuildLibraryView = () => ({
      tracks: [dto, largeDto],
      summary: { updatedAt: '2026-12-02T00:00:00.000Z' },
    });
    let catalogHeaderBytes = 0;
    host.fsGuard = {
      async resolveAuthorizedAudioFile(trackId: string) {
        const realPath = trackId === largeDto.trackId ? largeFile : file;
        const fileHandle = await open(realPath, 'r');
        const stat = await fileHandle.stat();
        return {
          ok: true, realPath, size: stat.size, mtimeMs: stat.mtimeMs,
          handle: {
            get fd() {
              // Sample during reads and the post-inspection stat, before any cache cleanup.
              catalogHeaderBytes = Math.max(catalogHeaderBytes, getFlacSanitizerCacheStats().headerBytes);
              return fileHandle.fd;
            },
            close: () => fileHandle.close(),
          },
        };
      },
    };
    await Promise.all([writeFile(file, flac.bytes), writeFile(largeFile, large.bytes)]);
    clearFlacSanitizerCache();
    const server = await fixtureServer({
      catalog: (req, res, url) => host.serveSharedProtectedContent(req, res, url, '/library/tracks'),
    });
    const { client } = server.client();
    let healthy: RemoteTrackDto;
    try {
      const largePage = await client.listRemoteTracks({ query: 'Large', limit: 1 });
      assert.equal(largePage.items.length, 1);
      const largeHint = largePage.items[0].flacPlanHint;
      assert.ok(largeHint?.normalized);
      assert.equal(largeHint.virtualFileSize, large.expected.length);
      assert.equal(catalogHeaderBytes, 0);
      assert.equal(getFlacSanitizerCacheStats().headerBytes, 0);
      assert.equal(host.activeCatalogFlacInspections, 0);

      host.activeCatalogFlacInspections = 4;
      const [cachedPage, unhintedPage] = await Promise.all([
        client.listRemoteTracks({ query: 'Large', limit: 1 }),
        client.listRemoteTracks({ query: 'Verified', limit: 1 }),
      ]);
      assert.deepEqual(cachedPage.items[0].flacPlanHint, largeHint);
      assert.equal(unhintedPage.items[0].flacPlanHint, undefined);
      assert.equal(unhintedPage.items[0].fileSizeBytes, flac.bytes.length);
      assert.equal(host.activeCatalogFlacInspections, 4);
      host.activeCatalogFlacInspections = 0;

      const readLengths: number[] = [];
      const inspected = await inspectFlacPlanHintFromSource({
        fileSize: large.bytes.length,
        readAt: async (offset, length) => {
          readLengths.push(length);
          return large.bytes.subarray(offset, offset + length);
        },
      });
      assert.ok(inspected.normalized);
      assert.deepEqual(readLengths, [10, 4096, 4, 4, 4, 4, 128]);
      assert.equal(getFlacSanitizerCacheStats().headerBytes, 0);

      const page = await client.listRemoteTracks({ query: 'Verified', limit: 1 });
      assert.equal(page.items.length, 1);
      healthy = page.items[0];
      // Use the Host's actual revision for the media response as well.
      const { mtimeMs } = await stat(file);
      server.tracks.set(dto.trackId, { ...flac, mtime: Math.round(mtimeMs) });
      const response = await client.resolveRemoteTrackMediaResponse(audioRequest(dto.trackId));
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(flac.expected));
      assert.deepEqual(server.calls.map(({ kind, range }) => ({ kind, range })), [
        { kind: 'audio', range: 'bytes=0-' },
      ]);
      assert.equal(client.getClientDiagnosticsSnapshot().recentTraces.some((trace) => trace.kind === 'flac-sanitize'), false);

      await writeFile(file, picture.bytes);
      const replacementMtime = Math.round((await stat(file)).mtimeMs);
      server.tracks.set(dto.trackId, { ...picture, mtime: replacementMtime });
      const replaced = await client.resolveRemoteTrackMediaResponse(audioRequest(dto.trackId));
      assert.equal(replaced.headers.get('x-doremi-transfer-mode'), 'remote-flac-normalized');
      assert.equal(hash(new Uint8Array(await replaced.arrayBuffer())), hash(picture.expected));

      const beforeSeek = server.calls.length;
      const seekStart = picture.expected.length - 256;
      const seek = await client.resolveRemoteTrackMediaResponse(audioRequest(dto.trackId, undefined, `bytes=${seekStart}-`));
      assert.equal(seek.status, 206);
      assert.equal(seek.headers.get('x-doremi-transfer-mode'), 'remote-flac-normalized');
      assert.deepEqual(Buffer.from(await seek.arrayBuffer()), picture.expected.subarray(seekStart));
      assert.deepEqual(server.calls.slice(beforeSeek).map(({ kind, method, range }) => ({ kind, method, range })), [
        { kind: 'audio', method: 'GET', range: `bytes=${picture.bytes.length - 256}-${picture.bytes.length - 1}` },
      ]);
    } finally {
      await client.disconnect();
      await server.close();
    }
    assert.equal(healthy.fileSizeBytes, flac.bytes.length);
    assert.deepEqual(healthy.flacPlanHint, { normalized: false, sourceRevision: healthy.sourceRevision });
    const broken = await host.withLiveTrackMetadata(dto);
    assert.equal(broken.fileSizeBytes, picture.bytes.length);
    assert.ok(broken.flacPlanHint?.normalized);
    assert.equal(broken.flacPlanHint.strippedPictureBlocks, 1);
    assert.equal(broken.flacPlanHint.virtualFileSize, picture.expected.length);
    assert.notEqual(broken.sourceRevision, healthy.sourceRevision);
  } finally {
    clearFlacSanitizerCache();
    await rm(dir, { recursive: true, force: true });
  }
});

test('FIX4 FLAC shared work survives one caller abort and invalidation does not cache unfinished work', async () => {
  const { picture } = await fixtures();
  clearFlacSanitizerCache();
  let reads = 0;
  const first = new AbortController();
  const source = {
    fileSize: picture.bytes.length,
    async readAt(offset: number, length: number, signal?: AbortSignal) {
      reads++;
      await sleep(3, undefined, { signal });
      return picture.bytes.subarray(offset, offset + length);
    },
  };
  const abandoned = resolveFlacStreamPlanFromSource('shared-fixture', source, first.signal);
  const active = resolveFlacStreamPlanFromSource('shared-fixture', source);
  first.abort();
  await assert.rejects(abandoned, { name: 'AbortError' });
  const plan = await active;
  assert.ok(plan.normalized);
  assert.equal(hash(Buffer.concat([plan.headerBuffer, picture.bytes.subarray(plan.diskAudioOffset)])), hash(picture.expected));
  const prior = reads;
  await resolveFlacStreamPlanFromSource('shared-fixture', source);
  assert.equal(reads, prior);
  const invalidated = resolveFlacStreamPlanFromSource('invalidated-fixture', source);
  clearFlacSanitizerCache();
  await assert.rejects(invalidated, { name: 'AbortError' });
});

test('FIX4 ALAC shares probes, reads only the missing moov tail and reuses prefix PCM with exact output across seeks', async () => {
  const { alac16, alac24, eof } = await fixtures();
  const long = { ...alac16, bytes: enlargeMoov(alac16.bytes, 150_000) };
  for (const fixture of [long, alac16, alac24, eof]) {
    const manager = new RemoteAlacStreamManager();
    const spans: Array<[number, number]> = [];
    const fetch = async (start: number, end: number, signal?: AbortSignal) => {
      spans.push([start, end]);
      await sleep(2, undefined, { signal });
      return { status: 206, totalSize: fixture.bytes.length, buffer: fixture.bytes.subarray(start, end + 1) };
    };
    const abort = new AbortController();
    const cancelled = manager.resolveEntry('host::alac', fetch, abort.signal);
    const active = manager.resolveEntry('host::alac', fetch);
    abort.abort();
    await assert.rejects(cancelled, { name: 'AbortError' });
    const entry = await active;
    assert.ok(entry.codec === 'alac');
    assert.deepEqual(spans[0], [0, 131071]);
    assert.equal(spans.filter(([start]) => start === 0).length, 1);
    if (fixture === long) {
      assert.deepEqual(spans[1], [131072, fixture.bytes.indexOf('moov') - 4 + 150_000 - 1]);
      assert.equal(spans.length, 2);
    }
    if (fixture === alac16) assert.ok(entry.cachedWindow, 'small ALAC has startup packets in its initial prefix');
    const wav = (rangeHeader: string | null) => manager.createWavMediaResponse({
      entry, fetcher: fetch, method: 'GET', rangeHeader, corsHeaders: {},
    });
    const before = spans.length;
    const prefix = await wav('bytes=0-8191');
    assert.equal(hash(new Uint8Array(await prefix.arrayBuffer())), hash(fixture.expected.subarray(0, 8192)));
    if (fixture === alac16) assert.equal(spans.length, before, 'no mdat fetch to consume seeded PCM');
    assert.equal(hash(new Uint8Array(await (await wav(null)).arrayBuffer())), hash(fixture.expected));
    let seed = 667;
    for (let seek = 0; seek < 12; seek++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const start = 44 + seed % (fixture.expected.length - 8192 - 44);
      const end = start + 8191;
      assert.equal(hash(new Uint8Array(await (await wav('bytes=' + start + '-' + end)).arrayBuffer())),
        hash(fixture.expected.subarray(start, end + 1)));
    }
    manager.clear();
  }
});

test('FIX4 validates ordinary cached ALAC index and PCM on each new playback or seek', async () => {
  const server = await fixtureServer({ rtt: 15 });
  const { client, internal } = server.client();
  try {
    const { alac16, alac24 } = await fixtures();
    const media = (id: string) => client.resolveRemoteTrackMediaResponse(audioRequest(id, undefined, 'bytes=0-8191'));
    const expectPcm = async (id: string, fixture: Fixture) => {
      const response = await media(id);
      assert.equal(response.status, 206);
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(fixture.expected.subarray(0, 8192)));
    };
    const id = server.add(alac16);
    const oldKey = hostId + '::' + id + '::' + versionOf(alac16.bytes);
    await expectPcm(id, alac16);
    const original = internal.remoteAlac.getCachedAlac(oldKey);
    assert.ok(original?.cachedWindow);
    assert.equal(internal.preparedTrack, null);
    const before = server.calls.length;
    await Promise.all([expectPcm(id, alac16), expectPcm(id, alac16)]);
    assert.deepEqual(server.calls.slice(before).map((call) => call.method), ['HEAD']);

    server.tracks.set(id, { ...alac16, etag: '"replacement-etag"' });
    await expectPcm(id, alac16);
    assert.equal(original.cachedWindow === null, true, "ETag change should clear original PCM");
    const etagReplacement = internal.remoteAlac.getCachedAlac(oldKey);
    assert.equal(etagReplacement?.sourceIdentity?.etag, '"replacement-etag"');
    assert.ok(etagReplacement?.cachedWindow);

    server.tracks.set(id, alac24);
    await expectPcm(id, alac24);
    assert.equal(etagReplacement.cachedWindow === null, true, "revision change should clear prior PCM");
    assert.equal(Boolean(internal.remoteAlac.getCachedAlac(oldKey)), false, "prior index should be invalidated");
    const newKey = hostId + '::' + id + '::' + versionOf(alac24.bytes);
    const replacement = internal.remoteAlac.getCachedAlac(newKey);
    assert.ok(replacement?.cachedWindow);
    server.tracks.delete(id);
    assert.equal((await media(id)).status, 404);
    assert.equal(Boolean(internal.remoteAlac.getCachedAlac(newKey)), false, "prior index should be invalidated");
    assert.equal(replacement.cachedWindow === null, true, "unsharing should clear cached PCM");

    const revoked = server.add(alac16);
    await expectPcm(revoked, alac16);
    const revokedKey = hostId + '::' + revoked + '::' + versionOf(alac16.bytes);
    const revokedEntry = internal.remoteAlac.getCachedAlac(revokedKey);
    assert.ok(revokedEntry?.cachedWindow);
    server.revoked.add(revoked);
    assert.equal((await media(revoked)).status, 403);
    assert.equal(Boolean(internal.remoteAlac.getCachedAlac(revokedKey)), false, "prior index should be invalidated");
    assert.equal(revokedEntry.cachedWindow === null, true, "revocation should clear cached PCM");
  } finally {
    await client.disconnect();
    await server.close();
  }
});

test('FIX4 Host warmup admission reserves foreground capacity and preempts speculation', () => {
  const budget = new ResourceBudgetManager({ maxActiveClients: 2, maxRequestsPerDevice: 2, maxGlobalRequests: 2 });
  const device = 'fixture-client';
  const foreground = budget.tryEnterHttpRequest(device);
  assert.ok(foreground.ok);
  assert.equal(budget.tryEnterHttpRequest(device, 'default', true).ok, false);
  foreground.release();
  const metadata = budget.tryEnterHttpRequest(device, 'default', true);
  assert.ok(metadata.ok && metadata.signal);
  assert.equal(budget.tryEnterHttpRequest(device, 'default', true).ok, false);
  const startup = budget.tryEnterHttpRequest(device);
  assert.ok(startup.ok);
  assert.equal(metadata.signal.aborted, true);
  metadata.release();
  startup.release();

  const warmRange = budget.tryEnterHttpRequest(device, 'default', true);
  assert.ok(warmRange.ok && warmRange.signal);
  const stream = budget.registerStreamSession({
    deviceId: device, deviceName: device, trackId: 'next', rootId: 'root', isPartial: true,
    transport: 'remote-https', intent: 'warmup',
  });
  assert.ok(stream.accepted);
  const seek = budget.tryEnterHttpRequest(device);
  assert.ok(seek.ok);
  assert.equal(warmRange.signal.aborted, true);
  assert.equal(stream.signal.aborted, true);
  stream.finish();
  warmRange.release();
  seek.release();
});

test('FIX4 warmup gates, aborts on lifecycle changes, and consumes authenticated PCM with no foreground eviction', async () => {
  const server = await fixtureServer({ rtt: 15 });
  const { client, internal } = server.client();
  try {
    const { alac16, wav } = await fixtures();
    const current = server.add(wav);
    const next = server.add({ ...alac16, hasArtwork: true });
    let ctx: ConnectPlaybackContext = {
      hostId, trackId: current, nextTrackId: next, connectionGeneration: client.smartManager.getConnectionGeneration(),
      playbackGeneration: 1, queueGeneration: 1, state: 'active', activity: 'playing', intendsToPlay: true,
      remainingSeconds: 12,
    };
    const send = (partial: Partial<ConnectPlaybackContext>) => client.setPlaybackContext({ ...ctx, ...partial }, 'test-frame');
    for (const gate of [
      { remainingSeconds: 19 }, { remainingSeconds: 1 }, { activity: 'buffering' as const },
      { intendsToPlay: false }, { nextTrackId: null }, { hostId: randomUUID() },
    ]) send(gate);
    assert.equal(server.calls.length, 0);
    server.hold('metadata', current);
    const startupAbort = new AbortController();
    const startup = client.resolveRemoteTrackMediaResponse(audioRequest(current, startupAbort.signal));
    await waitFor(() => internal.foregroundStartups === 1, 'foreground startup did not enter');
    send({});
    assert.equal(internal.warmupAbort, null);
    startupAbort.abort();
    await startup;
    server.hold(null);

    const speculativeMetadata = server.add(alac16);
    ctx = { ...ctx, nextTrackId: speculativeMetadata, playbackGeneration: ctx.playbackGeneration + 1 };
    server.hold('metadata', speculativeMetadata, 'warmup');
    send({});
    await waitFor(() => server.calls.some((call) => call.trackId === speculativeMetadata && call.intent === 'warmup'),
      'warmup metadata did not start');
    const foreground = await client.resolveRemoteTrackMediaResponse(new Request(
      buildRemoteTrackMediaUrl(hostId, current), { method: 'HEAD' },
    ));
    assert.ok(foreground.ok);
    await waitFor(() => !internal.warmupAbort && server.calls.some((call) => call.trackId === speculativeMetadata && call.cancelled),
      'foreground HEAD did not cancel warmup metadata');
    assert.equal(server.calls.some((call) => call.trackId === speculativeMetadata && call.kind === 'audio'), false);
    server.hold(null);

    const mutations: Array<Partial<ConnectPlaybackContext>> = [
      { state: 'paused', intendsToPlay: false }, { state: 'inactive', activity: 'stopped' },
      { queueGeneration: 100, nextTrackId: null }, { activity: 'seeking' }, { activity: 'recovering' },
    ];
    for (const mutation of mutations) {
      const candidate = server.add(alac16);
      ctx = { ...ctx, nextTrackId: candidate, playbackGeneration: ctx.playbackGeneration + 1 };
      server.hold('audio', candidate, 'warmup');
      send({});
      await waitFor(() => server.calls.some((call) => call.trackId === candidate && call.kind === 'audio' && call.intent === 'warmup'), 'warmup did not open audio');
      const work = server.calls.find((call) => call.trackId === candidate && call.kind === 'audio' && call.intent === 'warmup')!;
      send(mutation);
      // The queue mutation above sends a larger generation only in the queue dimension.
      assert.notEqual((internal.warmupAbort as AbortController | null)?.signal.aborted, false);
      await waitFor(() => work.cancelled && !internal.warmupAbort, 'lifecycle change did not cancel warmup');
    }
    server.hold(null);
    ctx = { ...ctx, nextTrackId: next, playbackGeneration: ctx.playbackGeneration + 1 };
    send({});
    send({});
    await waitFor(() => internal.preparedTrack?.trackId === next && !internal.warmupAbort, 'warmup did not prepare next PCM');
    assert.equal(server.calls.filter((call) => call.trackId === next && call.intent === 'warmup').map((call) => call.kind).join(','), 'metadata,audio');
    assert.ok(internal.remoteAlac.getStats().windowBytes <= 512 * 1024);
    const nextResponse = await client.resolveRemoteTrackMediaResponse(audioRequest(next, undefined, 'bytes=0-8191'));
    assert.equal(hash(new Uint8Array(await nextResponse.arrayBuffer())), hash(alac16.expected.subarray(0, 8192)));
    const nextDemands = server.calls.filter((call) => call.trackId === next && call.kind === 'audio' && !call.intent);
    assert.deepEqual(nextDemands.map((call) => call.method), ['HEAD']);
    const stats = client.getClientDiagnosticsSnapshot();
    assert.equal(stats.warmupBytesConsumed, 8192 - 44);
    assert.ok((stats.warmupBytesDownloaded ?? 0) > 0);
    assert.equal(stats.warmupMetadataHits, 1);
    const artCalls = server.calls.filter((call) => call.trackId === next && call.kind === 'artwork').length;
    assert.equal(artCalls, 0);
    for (const size of ['thumb', 'full'] as const) {
      const response = await client.resolveRemoteArtworkMediaResponse(new Request(buildRemoteArtworkMediaUrl(hostId, next, size)));
      assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(png));
    }
    assert.equal(server.calls.filter((call) => call.trackId === next && call.kind === 'artwork').length, 2);
    assert.equal(client.getClientDiagnosticsSnapshot().warmupBytesConsumed, 8192 - 44);
    assert.equal(stats.warmupForegroundEvictions, 0);
    assert.equal(stats.warmupMemoryCapViolations, 0);
    assert.ok(stats.remoteBuffer!.peakReservedBytes <= 2 * 1024 * 1024);

    const playingWindowBytes = internal.remoteAlac.getStats().windowBytes;
    const stale = server.add(alac16);
    ctx = { ...ctx, trackId: next, nextTrackId: stale, playbackGeneration: ctx.playbackGeneration + 1 };
    send({ nextTrackId: null, remainingSeconds: null });
    send({ nextTrackId: null, state: 'paused', intendsToPlay: false });
    assert.equal(internal.remoteAlac.getStats().windowBytes, playingWindowBytes, 'pause preserves an already adopted window');
    ctx = { ...ctx, playbackGeneration: ctx.playbackGeneration + 1 };
    send({});
    await waitFor(() => internal.preparedTrack?.trackId === stale && !internal.warmupAbort, 'stale fixture did not prepare');
    server.tracks.set(stale, { ...alac16, bytes: enlargeMoov(alac16.bytes, 150_000) });
    const replacement = await client.resolveRemoteTrackMediaResponse(audioRequest(stale, undefined, 'bytes=0-8191'));
    assert.equal(hash(new Uint8Array(await replacement.arrayBuffer())), hash(alac16.expected.subarray(0, 8192)));
    assert.ok(server.calls.some((call) => call.trackId === stale && call.range === 'bytes=131072-150027' && !call.intent));
    assert.equal(client.getClientDiagnosticsSnapshot().warmupBytesConsumed, 8192 - 44);

    const denied = server.add(alac16);
    ctx = { ...ctx, nextTrackId: denied, playbackGeneration: ctx.playbackGeneration + 1 };
    send({});
    await waitFor(() => internal.preparedTrack?.trackId === denied && !internal.warmupAbort, 'revocation fixture did not prepare');
    server.revoked.add(denied);
    assert.equal((await client.resolveRemoteTrackMediaResponse(audioRequest(denied))).status, 403);
    assert.equal(client.getClientDiagnosticsSnapshot().warmupBytesConsumed, 8192 - 44);
    assert.equal(internal.preparedTrack, null);

    const overBudget = server.add(alac16);
    ctx = { ...ctx, nextTrackId: overBudget, playbackGeneration: ctx.playbackGeneration + 1 };
    const release = internal.remoteBuffer.reserveTemporary(1024 * 1024);
    assert.ok(release);
    try {
      send({});
      await waitFor(() => !internal.warmupAbort, 'over-budget warmup did not finish');
      assert.equal(client.getClientDiagnosticsSnapshot().warmupMemoryCapViolations, 1);
      assert.equal(server.calls.some((call) => call.trackId === overBudget && call.kind === 'audio'), false);
    } finally {
      release();
    }

    const revoking = server.client();
    const revoked = server.add(alac16);
    ctx = { ...ctx, nextTrackId: revoked, playbackGeneration: ctx.playbackGeneration + 1 };
    server.hold('audio', revoked, 'warmup');
    revoking.client.setPlaybackContext(ctx, 'revoking-window');
    await waitFor(() => server.calls.some((call) => call.trackId === revoked && call.kind === 'audio' && call.intent === 'warmup'), 'revocation warmup did not start');
    revoking.internal.handleTerminalConnectionError('ACCESS_REVOKED', 'fixture revocation');
    await waitFor(() => server.calls.some((call) => call.trackId === revoked && call.cancelled), 'revocation did not cancel socket');
    await revoking.client.disconnect();
    const other = server.client();
    const last = server.add(alac16);
    server.hold('audio', last, 'warmup');
    other.client.setPlaybackContext({ ...ctx, nextTrackId: last }, 'other-window');
    await waitFor(() => server.calls.some((call) => call.trackId === last && call.kind === 'audio' && call.intent === 'warmup'), 'disconnect warmup did not start');
    await other.client.disconnect();
    await waitFor(() => server.calls.some((call) => call.trackId === last && call.cancelled), 'disconnect did not cancel socket');
  } finally {
    await client.disconnect();
    await server.close();
  }
});

async function loadBenchmarkModule<T>(entry: string, mode: 'fix3' | '24-packet'): Promise<T> {
  const backup = path.resolve('backups/phase-6.6.7-pre-uat-fix4-checkpoint/working-tree-files');
  assert.ok(existsSync(backup), 'FIX3 checkpoint required for the benchmark');
  const sourceRoot = path.resolve('src') + path.sep;
  const result = await build({
    entryPoints: [path.resolve(entry)], write: false, bundle: true, platform: 'node', format: 'cjs',
    packages: 'external', logLevel: 'silent',
    plugins: [{
      name: 'benchmark-variant',
      setup(bundler) {
        bundler.onLoad({ filter: /\.ts$/ }, (args) => {
          if (!args.path.startsWith(sourceRoot)) return;
          const relative = path.relative(process.cwd(), args.path).split(path.sep).join('/');
          if (mode === 'fix3') {
            const overlay = path.join(backup, relative);
            const contents = existsSync(overlay) ? readFileSync(overlay, 'utf8')
              : execFileSync('git', ['show', '2ae4607:' + relative], { encoding: 'utf8' });
            return { contents, loader: 'ts' };
          }
          if (!args.path.endsWith('remote-alac-decoder.ts')) return;
          const source = readFileSync(args.path, 'utf8');
          const match = '? INITIAL_WINDOW_PACKET_COUNT : WINDOW_PACKET_COUNT;';
          assert.ok(source.includes(match));
          return { contents: source.replace(match, '? INITIAL_WINDOW_PACKET_COUNT : 24;'), loader: 'ts' };
        });
      },
    }],
  });
  const benchmarkExports = {};
  const module = { exports: benchmarkExports };
  new Function('require', 'module', 'exports', result.outputFiles[0].text)(
    createRequire(import.meta.url), module, benchmarkExports,
  );
  return module.exports as T;
}

if (process.env.DOREMI_FIX4_BENCHMARK === '1') {
  test('FIX4 transition benchmark over 160 ms HTTPS and ALAC startup candidate comparison', benchmark);
}

async function benchmark(): Promise<void> {
  const iterations = 10;
  const rttMs = 160;
  const { ConnectClientService: Fix3 } = await loadBenchmarkModule<{ ConnectClientService: typeof ConnectClientService }>(
    'src/main/services/connect/connect-client.ts', 'fix3',
  );
  const { RemoteAlacStreamManager: ShortAlac } = await loadBenchmarkModule<{ RemoteAlacStreamManager: typeof RemoteAlacStreamManager }>(
    'src/main/services/connect/remote-alac-decoder.ts', '24-packet',
  );
  const samples = [];
  const warmupSamples = [];
  const codecs = await fixtures();
  codecs.alac16 = { ...codecs.alac16, bytes: enlargeMoov(codecs.alac16.bytes, 71_007) };
  const setup = ['fix3', 'fix4'] as const;
  const servers = [];
  try {
    const fix3 = await fixtureServer({ rtt: rttMs });
    servers.push(fix3);
    const fix4 = await fixtureServer({ rtt: rttMs, hints: true });
    servers.push(fix4);
    const variants = { fix3, fix4 };
    for (const codec of Object.values(codecs)) {
      for (const artwork of [false, true]) {
        for (let iteration = 0; iteration < iterations; iteration++) {
          // Alternate build order to reduce timing bias between samples.
          for (const variant of iteration % 2 ? [...setup].reverse() : setup) {
            const server = variants[variant];
            server.calls.length = 0;
            const id = server.add(codec);
            const client = server.client(variant === 'fix3' ? Fix3 : ConnectClientService).client;
            try {
              const start = performance.now();
              const audio = client.resolveRemoteTrackMediaResponse(audioRequest(id));
              const wavHeader = codec.codec === 'alac' ? client.resolveRemoteTrackMediaResponse(
                audioRequest(id, undefined, 'bytes=0-43'),
              ).then(async (response) => {
                assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(codec.expected.subarray(0, 44)));
              }) : Promise.resolve();
              const art = artwork ? Promise.all(Array.from({ length: 4 }, async () => {
                const response = await client.resolveRemoteArtworkMediaResponse(
                  new Request(buildRemoteArtworkMediaUrl(hostId, id, 'full')),
                );
                assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(png));
              })) : Promise.resolve();
              void Promise.all([wavHeader, art]).catch(() => {});
              const response = await audio;
              assert.ok(response.ok, await (response.ok ? Promise.resolve('') : response.text()));
              const reader = response.body!.getReader();
              const headerLength = codec.codec === 'alac' ? 44 : codec.name.includes('PICTURE') ? 7046 : 0;
              let delivered = 0;
              const firstChunks = [];
              while (delivered <= headerLength) {
                const { done, value } = await reader.read();
                assert.ok(!done && value);
                firstChunks.push(value);
                delivered += value.length;
              }
              const startupMs = performance.now() - start;
              assert.equal(hash(Buffer.concat(firstChunks)), hash(codec.expected.subarray(0, delivered)));
              await reader.cancel();
              await Promise.all([wavHeader, art]);
              const requests = server.calls.map((call) => ({ ...call, trackId: undefined }));
              samples.push({ variant, codec: codec.name, artwork, iteration, startupMs, requests });
            } finally {
              await client.disconnect();
              server.tracks.delete(id);
            }
          }
        }
      }
    }
    const server = variants.fix4;
    for (let iteration = 0; iteration < iterations; iteration++) {
      for (const warm of iteration % 2 ? [true, false] : [false, true]) {
        server.calls.length = 0;
        const current = server.add(codecs.wav);
        const id = server.add({ ...codecs.alac16, hasArtwork: true });
        const { client, internal } = server.client();
        try {
          if (warm) {
            client.setPlaybackContext({
              hostId, trackId: current, nextTrackId: id, state: 'active', activity: 'playing',
              intendsToPlay: true, remainingSeconds: 13, connectionGeneration: client.smartManager.getConnectionGeneration(),
              playbackGeneration: 1, queueGeneration: 1,
            }, 'benchmark');
            await waitFor(() => internal.preparedTrack?.trackId === id && !internal.warmupAbort, 'ALAC warmup did not complete');
          }
          const beforeStartup = server.calls.length;
          const start = performance.now();
          const playing = client.resolveRemoteTrackMediaResponse(audioRequest(id, undefined, 'bytes=0-8191'));
          const artwork = Promise.all(['thumb', 'full'].map(async (size) => {
            const response = await client.resolveRemoteArtworkMediaResponse(
              new Request(buildRemoteArtworkMediaUrl(hostId, id, size as 'thumb' | 'full')),
            );
            assert.equal(hash(new Uint8Array(await response.arrayBuffer())), hash(png));
          }));
          void artwork.catch(() => {});
          const bytes = await (await playing).arrayBuffer();
          const startupMs = performance.now() - start;
          assert.equal(hash(new Uint8Array(bytes)), hash(codecs.alac16.expected.subarray(0, 8192)));
          await artwork;
          const {
            warmupRequests, warmupBytesDownloaded, warmupBytesConsumed, warmupMetadataHits,
            warmupForegroundEvictions, warmupMemoryCapViolations,
          } = client.getClientDiagnosticsSnapshot();
          if (warm) {
            assert.equal(warmupBytesConsumed, 8192 - 44 + png.byteLength * 2);
            assert.equal(warmupMetadataHits, 1);
          }
          const requests = server.calls.map((call) => ({ ...call, trackId: undefined }));
          warmupSamples.push({
            iteration, warm, startupMs, beforeStartup, requests, warmupRequests, warmupBytesDownloaded,
            warmupBytesConsumed, warmupMetadataHits, warmupForegroundEvictions, warmupMemoryCapViolations,
          });
        } finally {
          await client.disconnect();
          server.tracks.delete(current);
          server.tracks.delete(id);
        }
      }
    }
  } finally {
    await Promise.all(servers.map((server) => server.close()));
  }

  const profiles = [];
  for (const [startupPackets, Manager] of [[48, RemoteAlacStreamManager], [24, ShortAlac]] as const) {
    for (const [scenario, throughputBps] of [['stable', 5_000_000], ['constrained', 1_100_000]] as const) {
      for (let iteration = 0; iteration < iterations; iteration++) {
        const fixture = codecs.alac24;
        const manager = new Manager();
        let elapsedMs = 0;
        let requests = 0;
        const fetcher = async (start: number, end: number) => {
          const buffer = fixture.bytes.subarray(start, end + 1);
          const burst = scenario === 'constrained' && requests === 2 ? 2200 + iteration * 25 : 0;
          elapsedMs += rttMs + 8000 * buffer.length / throughputBps + burst;
          requests++;
          return { status: 206, totalSize: fixture.bytes.length, buffer };
        };
        try {
          const entry = await manager.resolveEntry('profile', fetcher);
          assert.ok(entry.codec === 'alac');
          const response = await manager.createWavMediaResponse({
            entry, fetcher, method: 'GET', corsHeaders: {}, rangeHeader: 'bytes=0-',
          });
          const reader = response.body!.getReader();
          let firstPcmMs: number | null = null;
          let playoutUntilMs = 0;
          let underrunMs = 0;
          let stallCount = 0;
          let offset = 0;
          const full = createHash('sha256');
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const pcmBytes = value.length - Math.max(0, 44 - offset);
            offset += value.length;
            full.update(value);
            if (pcmBytes <= 0) continue;
            if (firstPcmMs === null) firstPcmMs = elapsedMs;
            else if (elapsedMs > playoutUntilMs) {
              underrunMs += elapsedMs - playoutUntilMs;
              stallCount++;
            }
            playoutUntilMs = Math.max(playoutUntilMs, elapsedMs) + pcmBytes / (48_000 * 6) * 1000;
          }
          const sha256 = full.digest('hex');
          assert.equal(sha256, hash(fixture.expected));
          let seed = 667 + iteration;
          for (let i = 0; i < 5; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            const start = 44 + seed % (fixture.expected.length - 8236);
            const seek = await manager.createWavMediaResponse({
              entry, fetcher, method: 'GET', corsHeaders: {}, rangeHeader: 'bytes=' + start + '-' + (start + 8191),
            });
            assert.equal(hash(new Uint8Array(await seek.arrayBuffer())), hash(fixture.expected.subarray(start, start + 8192)));
          }
          profiles.push({ startupPackets, scenario, iteration, throughputBps, firstPcmMs, stallCount, underrunMs, sha256 });
        } finally {
          manager.clear();
        }
      }
    }
  }
  await writeFile(path.resolve('qa/logs/fix4-transition-benchmark.json'), JSON.stringify({
    rttMs, iterations, fix3: 'pre-UAT FIX4 checkpoint over 2ae4607', fix4: 'working tree',
    scope: 'Production media adapters over loopback HTTPS with isolated CA; session pre-admitted; RTT added per request. ' +
      'The 24-bit comparison uses virtual range arrival times with immediate downstream demand.',
    samples, warmupSamples, profiles,
  }, null, 2) + '\n');
}
