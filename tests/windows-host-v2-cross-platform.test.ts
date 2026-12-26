import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import https from 'node:https';
import path from 'node:path';
import test from 'node:test';
import { LanDirectProvider } from '../src/main/services/connect/lan-direct-provider';
import { normalizeTrackPath } from '../src/main/services/path-utils';
import { createPhase63Env, rawHttpsReq } from './helpers/connect-remote-fixture';

function rawLanReq(
  port: number,
  reqPath: string,
  method: string,
  headers: Record<string, string>,
  body?: unknown,
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : undefined;
    const req = https.request(
      {
        host: '127.0.0.1',
        port,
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
        rejectUnauthorized: false,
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

test('Windows Host v2.0 Cross-Platform: Capabilities, Persistent Device Identity (NET-02), Remote Allowlist (NET-01), Host Shuffle & Recommendations', async () => {
  const ref = { port: 0 };
  const env = await createPhase63Env(ref);
  try {
    const lanPort = env.host.getSnapshot().listeningPort!;
    const proxyPort = env.proxy.port;
    const hostId = env.host.getSnapshot().identity!.hostId;

    // Seed multi-artist, multi-album, multi-genre catalog for Shuffle & Recommendation tests
    const extraFiles = [
      { file: '02-Alpha-Jazz.flac', title: 'Midnight Blue', artist: 'Alpha Quartet', album: 'Blue Note', genre: 'Jazz' },
      { file: '03-Alpha-Jazz-2.flac', title: 'Velvet Rain', artist: 'Alpha Quartet', album: 'Blue Note', genre: 'Jazz' },
      { file: '04-Alpha-Live.flac', title: 'Encore Live', artist: 'Alpha Quartet', album: 'Tokyo Live', genre: 'Jazz' },
      { file: '05-Beta-Jazz.flac', title: 'Autumn Leaves', artist: 'Beta Trio', album: 'Cafe Session', genre: 'Jazz' },
      { file: '06-Gamma-Rock.flac', title: 'Electric Dawn', artist: 'Gamma Band', album: 'Voltage', genre: 'Rock' },
    ];
    const nowMs = Date.now();
    const upsertRows = [];
    for (const item of extraFiles) {
      const p = path.join(env.musicDir, item.file);
      await fs.writeFile(p, Buffer.concat([Buffer.from('fLaC'), crypto.randomBytes(16 * 1024)]));
      upsertRows.push({
        original_path: p,
        normalized_path: normalizeTrackPath(p),
        title: item.title,
        artist: item.artist,
        album: item.album,
        genre: item.genre,
        duration_ms: 180_000,
        codec: 'FLAC',
        container: 'FLAC',
        sample_rate_hz: 44100,
        bit_depth: 16,
        bitrate_bps: 900_000,
        file_size_bytes: 16388,
        modified_at_ms: nowMs,
        status: 'available' as const,
      });
    }
    env.trackRepo.upsertBatch(upsertRows);
    env.host.invalidateLibraryCache();
    const allTracks = env.hostConn.db.prepare('SELECT id, title FROM tracks').all() as Array<{
      id: string;
      title: string;
    }>;
    const findTrackId = (title: string) => {
      const found = allTracks.find((t) => t.title === title);
      assert.ok(found, `Expected track ${title}`);
      return found.id;
    };
    const alphaBlue1 = findTrackId('Midnight Blue');
    const alphaBlue2 = findTrackId('Velvet Rain');
    const alphaLive = findTrackId('Encore Live');
    const betaJazz = findTrackId('Autumn Leaves');
    const gammaRock = findTrackId('Electric Dawn');

    // Seed favorites & playlist in SQLite
    env.hostConn.db.prepare('INSERT INTO favorites (track_id, added_at) VALUES (?, ?)').run(alphaBlue1, new Date().toISOString());
    env.hostConn.db.prepare('INSERT INTO favorites (track_id, added_at) VALUES (?, ?)').run(betaJazz, new Date().toISOString());
    const playlistId = crypto.randomUUID();
    env.hostConn.db
      .prepare('INSERT INTO playlists (id, name, description, sort_order, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)')
      .run(playlistId, 'Jazz Mix', '', new Date().toISOString(), new Date().toISOString());
    env.hostConn.db
      .prepare('INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?, ?, ?, 0, ?)')
      .run(crypto.randomUUID(), playlistId, alphaBlue1, new Date().toISOString());
    env.hostConn.db
      .prepare('INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?, ?, ?, 1, ?)')
      .run(crypto.randomUUID(), playlistId, alphaLive, new Date().toISOString());

    // -------------------------------------------------------------------------
    // 1. Capability Discovery (v2) & v1.2.0 Backward Compatibility
    // -------------------------------------------------------------------------
    const lanCapsRes = await rawLanReq(lanPort, '/api/v1/capabilities', 'GET', {});
    assert.equal(lanCapsRes.status, 200);
    const lanCaps = JSON.parse(lanCapsRes.text);
    assert.equal(lanCaps.apiVersion, 2);
    assert.equal(lanCaps.protocolVersion, 1);
    assert.equal(lanCaps.minSupportedApiVersion, '1');
    assert.deepEqual(lanCaps.features, {
      hostShuffle: true,
      hostRecommendation: true,
      persistentDeviceIdentity: true,
      trackWaveform: true,
      remoteAccess: true,
    });

    const remoteCapsRes = await rawHttpsReq(proxyPort, env.ca.caCertPem, '/doremi-connect/api/v1/capabilities', 'GET', {});
    assert.equal(remoteCapsRes.status, 200);
    const remoteCaps = JSON.parse(remoteCapsRes.text);
    assert.equal(remoteCaps.apiVersion, 2);
    assert.equal(remoteCaps.features.hostShuffle, true);
    assert.equal(remoteCaps.features.hostRecommendation, true);
    assert.equal(remoteCaps.features.persistentDeviceIdentity, true);

    const probe = await env.client.probeHost('127.0.0.1', lanPort);
    assert.equal(probe.reachable, true);
    assert.equal(probe.errorCode, undefined);

    // -------------------------------------------------------------------------
    // 2. NET-02: Persistent Device Identity & Duplicate Prevention
    // -------------------------------------------------------------------------
    const installId1 = crypto.randomUUID();
    const installId2 = crypto.randomUUID();
    const initialDeviceCount = env.host.getSnapshot().authorizedDevices.length;

    // Invalid clientInstallationId -> 400
    const badInv = env.host.createInvitation({ autoApproveSingleUse: true });
    const badInstallRes = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: badInv.inviteCode,
        deviceName: 'Bad Install Phone',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: 'bad id with spaces',
      },
    );
    assert.equal(badInstallRes.status, 400);
    assert.equal(JSON.parse(badInstallRes.text).code, 'INVALID_INSTALLATION_ID');

    // First enrollment with installId1
    const inv1 = env.host.createInvitation({ autoApproveSingleUse: true });
    const enroll1Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv1.inviteCode,
        deviceName: 'Honor X9e Pro',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: installId1,
      },
    );
    assert.equal(enroll1Res.status, 200);
    const enroll1 = JSON.parse(enroll1Res.text);
    assert.equal(enroll1.status, 'approved');
    const deviceId1 = enroll1.deviceId as string;
    const token1 = enroll1.deviceToken as string;
    assert.equal(env.host.getSnapshot().authorizedDevices.length, initialDeviceCount + 1);

    // Grant remote access on deviceId1 before re-enroll to verify reset on re-enrollment
    env.host.setDeviceRemoteAccess(deviceId1, true);
    assert.equal(env.hostRepo.findDeviceById(deviceId1)?.remoteAccessEnabled, true);

    // Re-enroll same installId1 (uppercase to verify normalization) -> NO duplicate row, supersedes token1
    const inv2 = env.host.createInvitation({ autoApproveSingleUse: true });
    const enroll2Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv2.inviteCode,
        deviceName: 'Honor X9e Pro Renamed',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: installId1.toUpperCase(),
      },
    );
    assert.equal(enroll2Res.status, 200);
    const enroll2 = JSON.parse(enroll2Res.text);
    assert.equal(enroll2.deviceId, deviceId1);
    const token2 = enroll2.deviceToken as string;
    assert.notEqual(token2, token1);
    assert.equal(env.host.getSnapshot().authorizedDevices.length, initialDeviceCount + 1);
    assert.equal(env.hostRepo.findDeviceById(deviceId1)?.remoteAccessEnabled, false);

    // Old token1 must be invalidated; new token2 must succeed
    const oldTokCheck = await rawLanReq(lanPort, '/api/v1/library/summary', 'GET', {
      Authorization: `Bearer ${token1}`,
    });
    assert.equal(oldTokCheck.status, 401);
    const newTokCheck = await rawLanReq(lanPort, '/api/v1/library/summary', 'GET', {
      Authorization: `Bearer ${token2}`,
    });
    assert.equal(newTokCheck.status, 200);

    // Revoke deviceId1 then re-enroll same installId1 -> restores existing row without duplicate
    env.host.revokeDevice(deviceId1);
    assert.equal(env.hostRepo.findDeviceById(deviceId1)?.authState, 'revoked');
    const inv3 = env.host.createInvitation({ autoApproveSingleUse: true });
    const enroll3Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv3.inviteCode,
        deviceName: 'Honor X9e Pro',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: installId1,
      },
    );
    assert.equal(enroll3Res.status, 200);
    const enroll3 = JSON.parse(enroll3Res.text);
    assert.equal(enroll3.deviceId, deviceId1);
    const token3 = enroll3.deviceToken as string;
    assert.equal(env.host.getSnapshot().authorizedDevices.length, initialDeviceCount + 1);
    assert.equal(env.hostRepo.findDeviceById(deviceId1)?.authState, 'authorized');

    // Second distinct installId2 creates a new row
    const inv4 = env.host.createInvitation({ autoApproveSingleUse: true });
    const enroll4Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv4.inviteCode,
        deviceName: 'Second Android Phone',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: installId2,
      },
    );
    assert.equal(enroll4Res.status, 200);
    const enroll4 = JSON.parse(enroll4Res.text);
    assert.notEqual(enroll4.deviceId, deviceId1);
    assert.equal(env.host.getSnapshot().authorizedDevices.length, initialDeviceCount + 2);

    // Legacy v1.2.0 clients omitting clientInstallationId -> multiple NULL rows allowed
    const inv5 = env.host.createInvitation({ autoApproveSingleUse: true });
    const legacy1Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv5.inviteCode,
        deviceName: 'Legacy v1.2.0 A',
        platform: 'windows',
        clientNonce: crypto.randomBytes(16).toString('hex'),
      },
    );
    assert.equal(legacy1Res.status, 200);
    const inv6 = env.host.createInvitation({ autoApproveSingleUse: true });
    const legacy2Res = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv6.inviteCode,
        deviceName: 'Legacy v1.2.0 B',
        platform: 'windows',
        clientNonce: crypto.randomBytes(16).toString('hex'),
      },
    );
    assert.equal(legacy2Res.status, 200);
    assert.notEqual(JSON.parse(legacy1Res.text).deviceId, JSON.parse(legacy2Res.text).deviceId);
    assert.equal(env.host.getSnapshot().authorizedDevices.length, initialDeviceCount + 4);

    // -------------------------------------------------------------------------
    // 3. NET-01: Remote Gateway Route Allowlist & Auth Enforcement
    // -------------------------------------------------------------------------
    const fixtureDevice = env.host.getSnapshot().authorizedDevices.find((d) => d.displayName === 'Test Remote Laptop')!;
    env.host.setDeviceRemoteAccess(fixtureDevice.deviceId, true);
    await env.client.syncRemoteAccessOverLan(hostId);
    const remembered = env.clientRepo.findRememberedHost(hostId)!;
    const remoteToken = env.clientSecrets.getSecret(remembered.remoteCredentialRef!)!;
    assert.ok(remoteToken.startsWith('r1.'));

    // Unauthenticated -> 401
    const unauthShuffle = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/playback/shuffle',
      'POST',
      {},
      { requestId: 'unauth-1', scope: 'library', excludeTrackIds: [], limit: 10 },
    );
    assert.equal(unauthShuffle.status, 401);

    // LAN token on Remote Gateway -> 403
    const lanOnRemoteShuffle = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'lan-on-rem-1', scope: 'library', excludeTrackIds: [], limit: 10 },
    );
    assert.equal(lanOnRemoteShuffle.status, 403);

    // Wrong HTTP method -> 405
    const getShuffle = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/playback/shuffle',
      'GET',
      { Authorization: `Bearer ${remoteToken}` },
    );
    assert.equal(getShuffle.status, 405);

    // Enrollment remains strictly blocked on Remote Gateway
    const enrollBlocked = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/enrollment/requests',
      'POST',
      { Authorization: `Bearer ${remoteToken}` },
      { inviteCode: 'AAAA-BBBB-CCCC' },
    );
    assert.equal(enrollBlocked.status, 403);
    assert.equal(JSON.parse(enrollBlocked.text).code, 'PUBLIC_ROUTE_FORBIDDEN');

    // Authorized Remote Gateway shuffle + recommendations succeed
    const remoteShuffleRes = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${remoteToken}` },
      { requestId: 'rem-shuf-1', scope: 'library', seedTrackId: alphaBlue1, excludeTrackIds: [], limit: 10 },
    );
    assert.equal(remoteShuffleRes.status, 200);
    const remoteShuffle = JSON.parse(remoteShuffleRes.text);
    assert.equal(remoteShuffle.requestId, 'rem-shuf-1');
    assert.equal(remoteShuffle.sourceId, hostId);
    assert.equal(remoteShuffle.apiVersion, 2);
    assert.ok(Array.isArray(remoteShuffle.trackIds));
    assert.ok(!remoteShuffle.trackIds.includes(alphaBlue1));

    const remoteRecRes = await rawHttpsReq(
      proxyPort,
      env.ca.caCertPem,
      '/doremi-connect/api/v1/playback/recommendations',
      'POST',
      { Authorization: `Bearer ${remoteToken}` },
      {
        requestId: 'rem-rec-1',
        seedTrackId: alphaBlue1,
        scope: 'library',
        recentTrackIds: [],
        excludeTrackIds: [],
        shuffleEnabled: false,
        limit: 5,
      },
    );
    assert.equal(remoteRecRes.status, 200);
    const remoteRec = JSON.parse(remoteRecRes.text);
    assert.equal(remoteRec.requestId, 'rem-rec-1');
    assert.equal(remoteRec.sourceId, hostId);
    assert.equal(remoteRec.apiVersion, 2);

    // -------------------------------------------------------------------------
    // 4. Host-Side Shuffle Scopes, ID Normalization & Client Isolation
    // -------------------------------------------------------------------------
    const shufAlbum = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      {
        scope: 'album',
        contextId: null,
        seedTrackId: `remote::${hostId}::${alphaBlue1}`,
        recentTrackIds: ['android-local-media-999'],
        excludeTrackIds: [`connect:${hostId}:${gammaRock}`],
        limit: 10,
      },
    );
    assert.equal(shufAlbum.status, 200);
    const shufAlbumBody = JSON.parse(shufAlbum.text);
    assert.ok(typeof shufAlbumBody.requestId === 'string' && shufAlbumBody.requestId.length > 0);
    assert.deepEqual(shufAlbumBody.trackIds, [`remote::${hostId}::${alphaBlue2}`]);
    assert.deepEqual(shufAlbumBody.rawTrackIds, [alphaBlue2]);

    const shufArtist = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'shuf-artist', scope: 'artist', contextId: 'Alpha Quartet', excludeTrackIds: [alphaBlue1], limit: 10, idFormat: 'raw' },
    );
    assert.equal(shufArtist.status, 200);
    const artistIds = JSON.parse(shufArtist.text).trackIds as string[];
    assert.equal(artistIds.length, 2);
    assert.ok(artistIds.includes(alphaBlue2));
    assert.ok(artistIds.includes(alphaLive));

    const shufPlaylist = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'shuf-pl', scope: 'playlist', contextId: playlistId, excludeTrackIds: [], limit: 10, idFormat: 'raw' },
    );
    assert.equal(shufPlaylist.status, 200);
    assert.equal(new Set(JSON.parse(shufPlaylist.text).trackIds).size, 2);

    const shufFav = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'shuf-fav', scope: 'favorites', excludeTrackIds: [], limit: 10, idFormat: 'raw' },
    );
    assert.equal(shufFav.status, 200);
    const favIds = JSON.parse(shufFav.text).trackIds as string[];
    assert.equal(favIds.length, 2);
    assert.ok(favIds.includes(alphaBlue1) && favIds.includes(betaJazz));

    const shufGenre = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'shuf-genre', scope: 'genre', contextId: 'Rock', excludeTrackIds: [], limit: 10, idFormat: 'raw' },
    );
    assert.equal(shufGenre.status, 200);
    assert.deepEqual(JSON.parse(shufGenre.text).trackIds, [gammaRock]);

    const shufSearch = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: 'shuf-search', scope: 'search', contextId: 'Electric', excludeTrackIds: [], limit: 10, idFormat: 'raw' },
    );
    assert.equal(shufSearch.status, 200);
    assert.deepEqual(JSON.parse(shufSearch.text).trackIds, [gammaRock]);

    const badProposal = await rawLanReq(
      lanPort,
      '/api/v1/playback/shuffle',
      'POST',
      { Authorization: `Bearer ${token3}` },
      { requestId: '', scope: 'invalid-scope', excludeTrackIds: [], limit: 10 },
    );
    assert.equal(badProposal.status, 400);

    // Concurrent client isolation
    const tok4 = enroll4.deviceToken as string;
    const [c1, c2] = await Promise.all([
      rawLanReq(lanPort, '/api/v1/playback/shuffle', 'POST', { Authorization: `Bearer ${token3}` }, {
        requestId: 'iso-1', scope: 'library', excludeTrackIds: [gammaRock], limit: 10, idFormat: 'raw',
      }),
      rawLanReq(lanPort, '/api/v1/playback/shuffle', 'POST', { Authorization: `Bearer ${tok4}` }, {
        requestId: 'iso-2', scope: 'genre', contextId: 'Rock', excludeTrackIds: [], limit: 10, idFormat: 'raw',
      }),
    ]);
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);
    assert.ok(!JSON.parse(c1.text).trackIds.includes(gammaRock));
    assert.deepEqual(JSON.parse(c2.text).trackIds, [gammaRock]);

    // -------------------------------------------------------------------------
    // 5. Host-Side Recommendation Ranking, Recency Penalty & Album-End Fallback
    // -------------------------------------------------------------------------
    const recRanked = await rawLanReq(
      lanPort,
      '/api/v1/playback/recommendations',
      'POST',
      { Authorization: `Bearer ${token3}` },
      {
        requestId: 'rec-rank-1',
        seedTrackId: alphaBlue1,
        scope: 'library',
        recentTrackIds: [alphaBlue2],
        excludeTrackIds: [],
        shuffleEnabled: false,
        limit: 10,
        idFormat: 'raw',
      },
    );
    assert.equal(recRanked.status, 200);
    const rankedIds = JSON.parse(recRanked.text).trackIds as string[];
    // alphaLive (same artist +4, same genre +1 = +5) must rank ahead of gammaRock (0) and recent alphaBlue2 (-10)
    assert.equal(rankedIds[0], alphaLive);
    assert.ok(rankedIds.indexOf(betaJazz) < rankedIds.indexOf(gammaRock));
    assert.ok(rankedIds.indexOf(gammaRock) < rankedIds.indexOf(alphaBlue2));

    // Album-end fallback: all album tracks excluded -> still returns library continuation
    const recAlbumEnd = await rawLanReq(
      lanPort,
      '/api/v1/playback/recommendations',
      'POST',
      { Authorization: `Bearer ${token3}` },
      {
        requestId: 'rec-album-end',
        seedTrackId: alphaBlue1,
        scope: 'album',
        recentTrackIds: [],
        excludeTrackIds: [alphaBlue2],
        shuffleEnabled: true,
        limit: 3,
      },
    );
    assert.equal(recAlbumEnd.status, 200);
    const recAlbumEndBody = JSON.parse(recAlbumEnd.text);
    const albumEndIds = recAlbumEndBody.trackIds as string[];
    assert.equal(albumEndIds.length, 3);
    assert.ok(albumEndIds.every((id) => id.startsWith(`remote::${hostId}::`)));
    assert.ok(!recAlbumEndBody.rawTrackIds.includes(alphaBlue1));
    assert.ok(!recAlbumEndBody.rawTrackIds.includes(alphaBlue2));
  } finally {
    await env.cleanup();
  }
});

test('M01-R02: LanDirectProvider.refreshListenAddresses refreshes active LAN addresses without server restart', () => {
  const provider = new LanDirectProvider();
  const refreshed = provider.refreshListenAddresses('0.0.0.0');
  assert.ok(Array.isArray(refreshed));
  assert.deepEqual(provider.getListenAddresses(), refreshed);
  assert.ok(refreshed.length >= 1, 'Expected at least 1 advertised LAN/loopback address');
});

test('M01-R04: Host exposes hardened trackWaveform capability & bounded endpoint without hardcoded dev paths', async () => {
  const hostSrc = await fs.readFile(path.join(process.cwd(), 'src/main/services/connect/host-service.ts'), 'utf8');
  assert.equal(/D:\\\\ffmpeg-/i.test(hostSrc), false, 'Hardcoded dev FFmpeg path must not exist');
  assert.match(hostSrc, /WAVEFORM_CACHE_MAX_FILES/);
  assert.match(hostSrc, /res\.headersSent \|\| res\.destroyed \|\| res\.writableEnded/);

  const ref = { port: 0 };
  const env = await createPhase63Env(ref);
  try {
    const lanPort = env.host.getSnapshot().listeningPort!;
    const capRes = await rawLanReq(lanPort, '/api/v1/capabilities', 'GET', {});
    assert.equal(capRes.status, 200);
    const cap = JSON.parse(capRes.text);
    assert.equal(cap.features?.trackWaveform, true);

    const inv = env.host.createInvitation({ autoApproveSingleUse: true });
    const enrollRes = await rawLanReq(
      lanPort,
      '/api/v1/enrollment/requests',
      'POST',
      {},
      {
        inviteCode: inv.inviteCode,
        deviceName: 'Waveform QA',
        platform: 'android',
        clientNonce: crypto.randomBytes(16).toString('hex'),
        clientInstallationId: 'm01-waveform-qa-device-001',
      },
    );
    assert.equal(enrollRes.status, 200);
    const token = JSON.parse(enrollRes.text).deviceToken as string;
    const wfRes = await rawLanReq(lanPort, '/api/v1/library/tracks/00000000-0000-4000-8000-000000000099/waveform', 'GET', {
      Authorization: `Bearer ${token}`,
    });
    assert.ok(wfRes.status === 404 || wfRes.status === 403 || wfRes.status === 503);
  } finally {
    await env.cleanup();
  }
});
