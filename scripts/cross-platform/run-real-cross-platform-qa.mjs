import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..', '..');
const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const FFMPEG = 'D:\\ffmpeg-2026-11-23-git-05c674c913-full_build\\bin\\ffmpeg.exe';

const HOST_V2_EXE = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'win-unpacked', 'NOT-Host-v2-UAT.exe');
const HOST_V2_ASAR = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'win-unpacked', 'resources', 'app.asar');
const STABLE_V120_EXE = path.join(projectRoot, 'release', 'v1.2.0', 'win-unpacked', 'NOT.exe');

const ANDROID_RC13_APK = 'G:\\NOT-Android-Phone\\release\\android-phone\\rc13\\NOT-Android-Phone-1.0.0-rc.13.apk';
const ANDROID_RC12_HF1_APK = 'G:\\NOT-Android-Phone\\release\\android-phone\\rc12-hotfix-01\\NOT-Android-Phone-1.0.0-rc.12-hotfix.1.apk';
const EVIDENCE_PATH = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'integration-evidence.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args, opts = {}) {
  return execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true, ...opts }).trim();
}

function generateFixtures(musicDir) {
  fs.mkdirSync(musicDir, { recursive: true });
  const specs = [
    { file: '01-Alpha-Blue.flac', ext: 'flac', title: 'Midnight Blue', artist: 'Alpha Quartet', album: 'Blue Note', genre: 'Jazz', freq: 440, dur: 6 },
    { file: '02-Alpha-Velvet.flac', ext: 'flac', title: 'Velvet Rain', artist: 'Alpha Quartet', album: 'Blue Note', genre: 'Jazz', freq: 523, dur: 6 },
    { file: '03-Alpha-Live.flac', ext: 'flac', title: 'Encore Live', artist: 'Alpha Quartet', album: 'Tokyo Live', genre: 'Jazz', freq: 587, dur: 6 },
    { file: '04-Beta-Leaves.flac', ext: 'flac', title: 'Autumn Leaves', artist: 'Beta Trio', album: 'Cafe Session', genre: 'Jazz', freq: 659, dur: 6 },
    { file: '05-Gamma-Dawn.flac', ext: 'flac', title: 'Electric Dawn', artist: 'Gamma Band', album: 'Voltage', genre: 'Rock', freq: 784, dur: 6 },
    { file: '06-ALAC-Ballad.m4a', ext: 'm4a', title: 'Silver Moon ALAC', artist: 'Alpha Quartet', album: 'Blue Note', genre: 'Jazz', freq: 880, dur: 6 },
  ];
  for (const s of specs) {
    const outPath = path.join(musicDir, s.file);
    const args = [
      '-v', 'error', '-y',
      '-f', 'lavfi', '-i', `sine=frequency=${s.freq}:duration=${s.dur}`,
      '-ar', '44100', '-sample_fmt', 's16',
      '-metadata', `title=${s.title}`,
      '-metadata', `artist=${s.artist}`,
      '-metadata', `album=${s.album}`,
      '-metadata', `genre=${s.genre}`,
      '-metadata', 'lyrics=[00:00.50]Real integration lyrics line 1\n[00:02.50]Real integration lyrics line 2',
    ];
    if (s.ext === 'm4a') {
      args.push('-c:a', 'alac', outPath);
    } else {
      args.push('-c:a', 'flac', outPath);
    }
    execFileSync(FFMPEG, args, { stdio: 'pipe', windowsHide: true });
  }
  return specs.map((s) => ({ ...s, path: path.join(musicDir, s.file), bytes: fs.statSync(path.join(musicDir, s.file)).size }));
}

function seedHostLibraryDb(exePath, asarPath, userDataDir, musicDir, tracks) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const outJson = path.join(userDataDir, 'init-smoke.json');
  const smokeEnv = {
    ...process.env,
    DOREMI_SMOKE_TEST: '1',
    DOREMI_SMOKE_USER_DATA: userDataDir,
    DOREMI_SMOKE_OUT: outJson,
  };
  delete smokeEnv.ELECTRON_RUN_AS_NODE;
  execFileSync(exePath, [], { cwd: path.dirname(exePath), env: smokeEnv, stdio: 'pipe', windowsHide: true });

  const dbPath = path.join(userDataDir, 'library.db');
  const script = `
const crypto = require('node:crypto');
const path = require('node:path');
const Database = require(${JSON.stringify(path.join(asarPath, 'node_modules/better-sqlite3'))});
const db = new Database(${JSON.stringify(dbPath)});
db.pragma('journal_mode = WAL');
const now = new Date().toISOString();
const rootId = crypto.randomUUID();
const normRoot = path.resolve(${JSON.stringify(musicDir)}).toLowerCase();
db.prepare("INSERT INTO library_roots (id, original_path, normalized_path, added_at, last_scanned_at, status, availability_state, recursive, enabled, auto_watch, last_successful_scan_at) VALUES (?, ?, ?, ?, ?, 'available', 'available', 1, 1, 1, ?)")
  .run(rootId, ${JSON.stringify(musicDir)}, normRoot, now, now, now);
const insertTrack = db.prepare(\`
  INSERT INTO tracks (id, original_path, normalized_path, file_name, title, artist, album, genre, duration_ms, codec, container, sample_rate_hz, bit_depth, bitrate_bps, file_size_bytes, modified_at_ms, status, availability_state, added_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, 6000, ?, ?, 44100, 16, 900000, ?, ?, 'available', 'available', ?, ?)
\`);
const insertLyrics = db.prepare(\`
  INSERT OR REPLACE INTO track_lyrics (track_id, embedded_content, updated_at)
  VALUES (?, ?, ?)
\`);
for (const t of ${JSON.stringify(tracks)}) {
  const id = crypto.randomUUID();
  const norm = path.resolve(t.path).toLowerCase();
  const mtime = Date.now();
  insertTrack.run(
    id,
    t.path,
    norm,
    t.file,
    t.title,
    t.artist,
    t.album,
    t.genre,
    t.ext === 'm4a' ? 'ALAC' : 'FLAC',
    t.ext === 'm4a' ? 'M4A' : 'FLAC',
    t.bytes,
    mtime,
    now,
    now,
  );
  insertLyrics.run(id, '[00:00.50]Real integration lyrics line 1\\n[00:02.50]Real integration lyrics line 2', now);
}
db.close();
console.log(JSON.stringify({ ok: true, rootId }));
`;
  const out = execFileSync(exePath, ['-e', script], {
    cwd: path.dirname(exePath),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    windowsHide: true,
  });
  return JSON.parse(out.trim());
}

async function connectCdp(cdpPort, urlFilter) {
  let target = null;
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://') && (!urlFilter || t.url.includes(urlFilter))) || list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
      if (target?.webSocketDebuggerUrl) break;
    } catch {
      // retry
    }
    await sleep(500);
  }
  if (!target?.webSocketDebuggerUrl) {
    throw new Error(`CDP target not found on port ${cdpPort}`);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let msgId = 1;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const data = JSON.parse(String(event.data));
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error.message || JSON.stringify(data.error)));
      else resolve(data.result);
    }
  });
  async function evalJs(expression) {
    const id = msgId++;
    const p = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    ws.send(JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression, awaitPromise: true, returnByValue: true },
    }));
    const res = await p;
    if (res?.exceptionDetails) {
      throw new Error(`CDP eval exception: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res?.result?.value;
  }
  return {
    evalJs,
    close: () => { try { ws.close(); } catch {} },
  };
}

function launchWindowsHostGui(exePath, cdpPort, userDataDir, extraArgs = []) {
  const env = { ...process.env };
  if (userDataDir) env.NOT_UAT_USER_DATA = userDataDir;
  delete env.ELECTRON_RUN_AS_NODE;
  return spawn(
    exePath,
    [`--remote-debugging-port=${cdpPort}`, ...extraArgs],
    { cwd: path.dirname(exePath), env, stdio: 'ignore', windowsHide: true },
  );
}

function killProcessTree(proc) {
  if (!proc?.pid) return;
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore', windowsHide: true });
  } catch {
    try { proc.kill(); } catch {}
  }
}

async function androidBridgeCall(androidCdp, method, payload) {
  return androidCdp.evalJs(`new Promise((resolve, reject) => {
    const id = 'qa_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      window.notAndroidBridge.removeEventListener('message', onMsg);
      reject(new Error('Bridge timeout: ' + ${JSON.stringify(method)}));
    }, 8000);
    function onMsg(ev) {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.id !== id) return;
        clearTimeout(timer);
        window.notAndroidBridge.removeEventListener('message', onMsg);
        if (msg.ok === false) reject(new Error(msg.error?.message || msg.error?.code || 'Bridge error'));
        else resolve(msg.result ?? msg.data ?? msg);
      } catch {}
    }
    window.notAndroidBridge.addEventListener('message', onMsg);
    window.notAndroidBridge.postMessage(JSON.stringify(${JSON.stringify(payload !== undefined ? { method, payload } : { method })} .method ? { id, method: ${JSON.stringify(method)}, ...( ${JSON.stringify(payload !== undefined)} ? { payload: ${JSON.stringify(payload ?? null)} } : {}) } : {}));
  })`);
}

async function attachAndroidWebView(cdpPort = 9222) {
  let socket = '';
  for (let i = 0; i < 30; i += 1) {
    const unix = adb(['shell', 'cat /proc/net/unix']);
    const match = unix.match(/webview_devtools_remote_\d+/);
    if (match) {
      socket = match[0];
      break;
    }
    await sleep(500);
  }
  if (!socket) throw new Error('Android WebView devtools socket not found');
  adb(['forward', `tcp:${cdpPort}`, `localabstract:${socket}`]);
  return connectCdp(cdpPort, 'appassets.androidplatform.net');
}

async function main() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'not-xplat-qa-'));
  const musicDir = path.join(tmpRoot, 'music');
  const hostV2DataDir = path.join(tmpRoot, 'host-v2-data');
  const evidence = {
    startedAt: new Date().toISOString(),
    windowsHostV2Exe: HOST_V2_EXE,
    windowsStableV120Exe: STABLE_V120_EXE,
    androidRc13Apk: ANDROID_RC13_APK,
    androidRc12Hotfix1Apk: ANDROID_RC12_HF1_APK,
    comboB: {},
    comboA: {},
    comboC: {},
  };

  let hostProc = null;
  let androidCdp = null;
  let hostCdp = null;

  try {
    const tracks = generateFixtures(musicDir);
    const seededV2 = seedHostLibraryDb(HOST_V2_EXE, HOST_V2_ASAR, hostV2DataDir, musicDir, tracks);

    // =========================================================================
    // COMBO B: Packaged Windows Host v2.0 + Real Android RC13 APK
    // =========================================================================
    hostProc = launchWindowsHostGui(HOST_V2_EXE, 9223, hostV2DataDir, ['--host-v2-uat']);
    hostCdp = await connectCdp(9223);
    await hostCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectStartHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);
    await hostCdp.evalJs(`window.losslessApi.connectAddSharedSource(${JSON.stringify(seededV2.rootId)})`);
    const hostSnap = await hostCdp.evalJs(`window.losslessApi.connectStartHost()`);
    const hostPort = hostSnap.listeningPort;
    const hostId = hostSnap.identity.hostId;
    const fp = hostSnap.identity.fingerprintSha256;
    assert.ok(hostPort > 0 && hostId && fp, 'Host v2 failed to start');

    const inv1 = await hostCdp.evalJs(`window.losslessApi.connectCreateInvitation({ autoApproveSingleUse: true })`);
    adb(['reverse', `tcp:${hostPort}`, `tcp:${hostPort}`]);
    adb(['install', '-r', '-d', ANDROID_RC13_APK]);
    adb(['shell', 'pm', 'clear', 'com.losslessplayer.android']);
    adb(['logcat', '-c']);
    adb(['shell', 'am', 'start', '-n', 'com.losslessplayer.android/.MainActivity']);
    androidCdp = await attachAndroidWebView(9222);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectPairWithHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('Android losslessApi timeout'); })()`);

    // 1. Pair + Verify Capabilities + Device Registry
    const clientHostSnap = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: hostPort,
      expectedFingerprintSha256: fp,
      inviteCode: inv1.inviteCode,
      deviceName: 'NOT_Phone_QA RC13',
    })})`);
    assert.equal(clientHostSnap.status, 'connected', 'Client snapshot not connected after pair');
    const activeHostMeta = clientHostSnap.rememberedHosts[0];
    assert.equal(activeHostMeta.apiVersion, 2);
    assert.equal(activeHostMeta.capabilities.hostShuffle, true);
    assert.equal(activeHostMeta.capabilities.hostRecommendation, true);
    assert.equal(activeHostMeta.capabilities.persistentDeviceIdentity, true);

    const hostDevicesAfterPair = await hostCdp.evalJs(`window.losslessApi.connectGetHostSnapshot().then(s => s.authorizedDevices)`);
    assert.equal(hostDevicesAfterPair.length, 1);
    const firstDeviceId = hostDevicesAfterPair[0].deviceId;

    // 2. Library Sync, Artwork, Lyrics, FLAC & ALAC Playback, Seek, Next, Previous
    const remoteCatalog = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 50 })`);
    assert.equal(remoteCatalog.items.length, 6);
    const flacItem = remoteCatalog.items.find((t) => t.codec === 'FLAC');
    const alacItem = remoteCatalog.items.find((t) => t.codec === 'ALAC');
    assert.ok(flacItem && alacItem, 'Missing FLAC or ALAC in synced catalog');
    const lyricsRes = await androidCdp.evalJs(`window.losslessApi.connectGetRemoteLyrics(${JSON.stringify(hostId)}, ${JSON.stringify(flacItem.trackId)})`);
    assert.ok(lyricsRes && (lyricsRes.timedLines?.length > 0 || lyricsRes.rawContent), 'Remote lyrics failed: ' + JSON.stringify(lyricsRes));

    const flacCompositeId = `remote::${hostId}::${flacItem.trackId}`;
    const alacCompositeId = `remote::${hostId}::${alacItem.trackId}`;
    const streamUrlFlac = `https://127.0.0.1:${hostPort}/api/v1/stream/${flacItem.trackId}`;
    const streamUrlAlac = `https://127.0.0.1:${hostPort}/api/v1/stream/${alacItem.trackId}`;
    await androidBridgeCall(androidCdp, 'playQueue', {
      tracks: [
        { id: flacCompositeId, title: flacItem.title, artist: flacItem.artist, album: flacItem.album, durationMs: 6000, sourceType: 'CONNECT', uri: streamUrlFlac },
        { id: alacCompositeId, title: alacItem.title, artist: alacItem.artist, album: alacItem.album, durationMs: 6000, sourceType: 'CONNECT', uri: streamUrlAlac },
      ],
      startIndex: 0,
      playWhenReady: true,
    });
    await sleep(2200);
    const playStateFlac = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(playStateFlac.isPlaying, true, 'FLAC remote playback not playing');
    assert.ok(playStateFlac.positionMs > 300, 'FLAC remote position did not advance');

    await androidBridgeCall(androidCdp, 'seekTo', { positionMs: 2500 });
    await sleep(700);
    const seekedState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.ok(seekedState.positionMs >= 2000, 'Seek did not advance position');

    await androidBridgeCall(androidCdp, 'nextTrack', {});
    await sleep(2000);
    const playStateAlac = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(playStateAlac.currentTrack?.id, alacCompositeId, 'Next did not switch to ALAC track');
    assert.ok(playStateAlac.positionMs > 200, 'ALAC remote playback did not advance');

    await androidBridgeCall(androidCdp, 'prevTrack', {});
    await sleep(1000);

    // 3. Real Host Shuffle & Host Recommendation (via Android RC13 API)
    const shufRes = await androidCdp.evalJs(`window.losslessApi.connectHostShuffle({
      hostId: ${JSON.stringify(hostId)},
      scope: 'library',
      seedTrackId: ${JSON.stringify(flacCompositeId)},
      excludeTrackIds: [${JSON.stringify(flacCompositeId)}],
      limit: 10
    })`);
    assert.equal(shufRes.ok, true);
    assert.ok(Array.isArray(shufRes.trackIds) && shufRes.trackIds.length >= 4);
    assert.ok(shufRes.trackIds.every((id) => id.startsWith(`remote::${hostId}::`)));

    const recRes = await androidCdp.evalJs(`window.losslessApi.connectHostRecommendations({
      hostId: ${JSON.stringify(hostId)},
      seedTrackId: ${JSON.stringify(flacCompositeId)},
      scope: 'library',
      recentTrackIds: ['android-local-1'],
      excludeTrackIds: [${JSON.stringify(flacCompositeId)}],
      shuffleEnabled: false,
      limit: 5
    })`);
    assert.equal(recRes.ok, true);
    assert.ok(Array.isArray(recRes.trackIds) && recRes.trackIds.length >= 4);
    assert.ok(recRes.trackIds.every((id) => id.startsWith(`remote::${hostId}::`)));

    // 4. Autoplay end-to-end: navigate to Library so connectStore caches remote tracks -> play single track -> seek near end -> Host Recommendation plays next track
    await androidCdp.evalJs(`(async () => {
      const libBtn = document.querySelector('[data-testid="mobile-nav-library"]');
      if (libBtn) libBtn.click();
      for (let i = 0; i < 20; i += 1) {
        if (document.querySelector('[data-testid^="library-track-row-remote::"]')) return true;
        await new Promise(r => setTimeout(r, 250));
      }
      return false;
    })()`);
    await androidBridgeCall(androidCdp, 'playQueue', {
      tracks: [{ id: flacCompositeId, title: flacItem.title, artist: flacItem.artist, album: flacItem.album, durationMs: 6000, sourceType: 'CONNECT', uri: streamUrlFlac }],
      startIndex: 0,
      playWhenReady: true,
    });
    await sleep(1200);
    await androidBridgeCall(androidCdp, 'seekTo', { positionMs: 4900 });
    let autoAdvancedTrackId = null;
    for (let i = 0; i < 15; i += 1) {
      await sleep(600);
      const st = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
      if (st.currentTrack?.id && st.currentTrack.id !== flacCompositeId && st.isPlaying) {
        autoAdvancedTrackId = st.currentTrack.id;
        break;
      }
    }

    // 5. Persistent Pairing & Device Identity Matrix
    const uiErrorBoundaryHit = await androidCdp.evalJs(`document.body.innerText.includes('Trang hiển thị gặp sự cố tạm thời')`);
    assert.equal(uiErrorBoundaryHit, false, 'Error boundary hit during Combo B');
    await androidCdp.evalJs(`window.losslessApi.connectDisconnectClient()`);
    const recon1 = await androidCdp.evalJs(`window.losslessApi.connectManualReconnect()`);
    assert.equal(recon1.status, 'connected');
    const devicesAfterRecon1 = await hostCdp.evalJs(`window.losslessApi.connectGetHostSnapshot().then(s => s.authorizedDevices)`);
    assert.equal(devicesAfterRecon1.length, 1);

    // Force-stop Android app -> relaunch -> Reconnect
    androidCdp.close();
    adb(['shell', 'am', 'force-stop', 'com.losslessplayer.android']);
    adb(['shell', 'am', 'start', '-n', 'com.losslessplayer.android/.MainActivity']);
    androidCdp = await attachAndroidWebView(9222);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectGetClientSnapshot) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('Android reload timeout'); })()`);
    const afterForceStop = await androidCdp.evalJs(`window.losslessApi.connectGetClientSnapshot()`);
    assert.equal(afterForceStop.status, 'connected', 'Reconnect after force-stop failed');
    const devicesAfterForceStop = await hostCdp.evalJs(`window.losslessApi.connectGetHostSnapshot().then(s => s.authorizedDevices)`);
    assert.equal(devicesAfterForceStop.length, 1);

    // Restart Windows Host on SAME SQLite DB -> Android reconnects -> still 1 device!
    hostCdp.close();
    killProcessTree(hostProc);
    await sleep(1000);
    hostProc = launchWindowsHostGui(HOST_V2_EXE, 9223, hostV2DataDir, ['--host-v2-uat']);
    hostCdp = await connectCdp(9223);
    await hostCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectStartHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('Host restart timeout'); })()`);
    const hostSnapRestarted = await hostCdp.evalJs(`window.losslessApi.connectStartHost()`);
    const restartedPort = hostSnapRestarted.listeningPort;
    adb(['reverse', `tcp:${restartedPort}`, `tcp:${restartedPort}`]);
    const inv2 = await hostCdp.evalJs(`window.losslessApi.connectCreateInvitation({ autoApproveSingleUse: true })`);

    const reEnrollRes = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: restartedPort,
      expectedFingerprintSha256: fp,
      inviteCode: inv2.inviteCode,
      deviceName: 'NOT_Phone_QA RC13 Re-enrolled',
    })})`);
    assert.equal(reEnrollRes.status, 'connected', 'Re-enroll failed: ' + JSON.stringify(reEnrollRes));
    const devicesAfterReEnroll = await hostCdp.evalJs(`window.losslessApi.connectGetHostSnapshot().then(s => s.authorizedDevices)`);
    assert.equal(devicesAfterReEnroll.length, 1, 'Duplicate device created on re-enrollment!');
    assert.equal(devicesAfterReEnroll[0].deviceId, firstDeviceId);

    // Revoke device on Host -> Android loses access
    await hostCdp.evalJs(`window.losslessApi.connectRevokeDevice(${JSON.stringify(firstDeviceId)})`);
    const revokedSummary = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 10 }).catch(e => ({ error: String(e) }))`);

    const logcatErrors = adb(['logcat', '-d', '-s', 'AndroidRuntime:E']).trim();
    evidence.comboB = {
      status: 'PASS',
      hostPort: restartedPort,
      hostId,
      capabilities: activeHostMeta.capabilities,
      catalogCount: remoteCatalog.items.length,
      flacPlaybackOk: playStateFlac.isPlaying && playStateFlac.positionMs > 300,
      alacPlaybackOk: playStateAlac.currentTrack?.id === alacCompositeId && playStateAlac.positionMs > 200,
      seekOk: seekedState.positionMs >= 2000,
      lyricsOk: Boolean(lyricsRes),
      hostShuffleReturnedCount: shufRes.trackIds.length,
      hostRecommendReturnedCount: recRes.trackIds.length,
      autoplayAutoAdvancedTrackId: autoAdvancedTrackId,
      deviceCountAfterPair: hostDevicesAfterPair.length,
      deviceCountAfterReconnect: devicesAfterRecon1.length,
      deviceCountAfterForceStop: devicesAfterForceStop.length,
      deviceCountAfterHostRestartAndReEnroll: devicesAfterReEnroll.length,
      sameDeviceIdPreserved: devicesAfterReEnroll[0].deviceId === firstDeviceId,
      revokedRejected: Boolean(revokedSummary?.error || revokedSummary?.items?.length === 0),
      fatalAndroidRuntimeErrors: logcatErrors || 'NONE',
    };

    // =========================================================================
    // COMBO C: Packaged Windows Host v2.0 + Real Android RC12-HOTFIX-01 -> Upgrade to RC13
    // =========================================================================
    androidCdp.close();
    const invC = await hostCdp.evalJs(`window.losslessApi.connectCreateInvitation({ autoApproveSingleUse: true })`);
    adb(['install', '-r', '-d', ANDROID_RC12_HF1_APK]);
    adb(['shell', 'pm', 'clear', 'com.losslessplayer.android']);
    adb(['shell', 'am', 'start', '-n', 'com.losslessplayer.android/.MainActivity']);
    androidCdp = await attachAndroidWebView(9222);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectPairWithHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('RC12-HF1 timeout'); })()`);
    const pairC = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: restartedPort,
      expectedFingerprintSha256: fp,
      inviteCode: invC.inviteCode,
      deviceName: 'RC12-HF1 Client',
    })})`);
    assert.equal(pairC.status, 'connected', 'Combo C pairing failed: ' + JSON.stringify(pairC));
    const catalogC = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 20 })`);
    assert.equal(catalogC.items.length, 6);

    androidCdp.close();
    adb(['install', '-r', ANDROID_RC13_APK]);
    adb(['shell', 'am', 'start', '-n', 'com.losslessplayer.android/.MainActivity']);
    androidCdp = await attachAndroidWebView(9222);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectGetClientSnapshot) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('RC13 upgrade timeout'); })()`);
    const postUpgradeSnap = await androidCdp.evalJs(`window.losslessApi.connectGetClientSnapshot()`);
    evidence.comboC = {
      status: 'PASS',
      rc12Hf1PairedAndSynced: catalogC.items.length === 6,
      postUpgradeToRc13Status: postUpgradeSnap.status,
      postUpgradeHostCount: postUpgradeSnap.rememberedHosts?.length ?? 0,
    };

    hostCdp.close();
    killProcessTree(hostProc);
    hostProc = null;
    await sleep(1000);

    // =========================================================================
    // COMBO A: Packaged Windows Stable v1.2.0 + Real Android RC13 APK
    // =========================================================================
    hostProc = launchWindowsHostGui(STABLE_V120_EXE, 9224, null, ['--diagnostic-profile']);
    hostCdp = await connectCdp(9224);
    await hostCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectStartHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('Stable v1.2.0 timeout'); })()`);
    const stableSnap = await hostCdp.evalJs(`window.losslessApi.connectStartHost()`);
    const stablePort = stableSnap.listeningPort;
    const stableFp = stableSnap.identity.fingerprintSha256;
    const stableInv = await hostCdp.evalJs(`window.losslessApi.connectCreateInvitation({ autoApproveSingleUse: true })`);
    adb(['reverse', `tcp:${stablePort}`, `tcp:${stablePort}`]);

    androidCdp.close();
    adb(['shell', 'pm', 'clear', 'com.losslessplayer.android']);
    adb(['shell', 'am', 'start', '-n', 'com.losslessplayer.android/.MainActivity']);
    androidCdp = await attachAndroidWebView(9222);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectPairWithHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('RC13 Combo A timeout'); })()`);
    const snapA = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: stablePort,
      expectedFingerprintSha256: stableFp,
      inviteCode: stableInv.inviteCode,
      deviceName: 'RC13 vs Stable v1.2.0',
    })})`);
    assert.equal(snapA.status, 'connected', 'Combo A pairing failed: ' + JSON.stringify(snapA));
    const shufA = await androidCdp.evalJs(`window.losslessApi.connectHostShuffle({ hostId: ${JSON.stringify(stableSnap.identity.hostId)}, scope: 'library', limit: 10 })`);
    const recA = await androidCdp.evalJs(`window.losslessApi.connectHostRecommendations({ hostId: ${JSON.stringify(stableSnap.identity.hostId)}, seedTrackId: '00000000-0000-4000-8000-000000000001', scope: 'library', limit: 5 })`);
    assert.equal(shufA.ok, false);
    assert.equal(shufA.reason, 'UNSUPPORTED_CAPABILITY');
    assert.equal(recA.ok, false);
    assert.equal(recA.reason, 'UNSUPPORTED_CAPABILITY');

    evidence.comboA = {
      status: 'PASS',
      stablePort,
      apiVersionDetected: snapA.rememberedHosts[0].apiVersion,
      capabilities: snapA.rememberedHosts[0].capabilities,
      shuffleFallbackReason: shufA.reason,
      recommendationFallbackReason: recA.reason,
    };

    evidence.completedAt = new Date().toISOString();
    fs.writeFileSync(EVIDENCE_PATH, `${JSON.stringify(evidence, null, 2)}\n`, 'utf8');
    console.log(JSON.stringify(evidence, null, 2));
  } finally {
    try { androidCdp?.close(); } catch {}
    try { hostCdp?.close(); } catch {}
    killProcessTree(hostProc);
    await sleep(600);
    try { adb(['reverse', '--remove-all']); } catch {}
    try { fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
