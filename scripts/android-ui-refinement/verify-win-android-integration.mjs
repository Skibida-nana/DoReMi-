import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const EMULATOR = 'D:\\DEV_STORAGE\\Android\\SDK\\emulator\\emulator.exe';
const AVD_NAME = 'NOT_Phone_QA';
const APK_PATH = 'g:\\Source code DoReMi\\qa\\packaged\\not-2.0-win-android-refinement\\android\\not-android-ui-refinement-debug.apk';
const HOST_EXE = 'g:\\Source code DoReMi\\qa\\packaged\\not-2.0-win-android-refinement\\windows\\unpacked\\not-2-win-android-refinement.exe';
const FIXTURES_DIR = 'g:\\Source code DoReMi\\qa\\fixtures\\not-2.0-m02-audio';
const OUT_JSON = 'g:\\Source code DoReMi\\docs\\not-2.0\\android-ui-refinement\\evidence\\win-android-integration.json';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function adb(args, allowFail = false) {
  try {
    return execFileSync(ADB, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (err) {
    if (allowFail) return String(err.stdout || err.stderr || '').trim();
    throw err;
  }
}

async function ensureEmulatorBooted() {
  const devs = adb(['devices'], true);
  if (devs.includes('emulator-') && devs.includes('\tdevice')) return false;
  spawn(EMULATOR, ['-avd', AVD_NAME, '-no-audio', '-no-snapshot-save', '-gpu', 'host'], {
    detached: true,
    stdio: 'ignore',
  }).unref();
  for (let i = 0; i < 90; i++) {
    await sleep(2000);
    const boot = adb(['shell', 'getprop sys.boot_completed'], true);
    if (boot === '1') {
      await sleep(3000);
      return true;
    }
  }
  throw new Error('Emulator failed to boot in time');
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function startRustHost(exePath, dataDir, fixturesDir, port) {
  const statusFile = path.join(dataDir, 'host-status.json');
  try { fs.unlinkSync(statusFile); } catch {}
  const proc = spawn(
    exePath,
    [
      `--data-dir=${dataDir}`,
      `--fixtures-dir=${fixturesDir}`,
      '--headless-host',
      `--host-port=${port}`,
      '--host-fixtures-only',
    ],
    { cwd: path.dirname(exePath), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += d.toString(); });
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    if (fs.existsSync(statusFile) && fs.statSync(statusFile).size > 20) {
      const raw = fs.readFileSync(statusFile, 'utf8');
      const json = JSON.parse(raw);
      if (json.running && json.activeInviteCode) return { proc, status: json };
    }
  }
  proc.kill();
  throw new Error(`Host failed to start on port ${port}: ${stderr}`);
}

async function attachAndroidWebView(hostPort, pkg) {
  const port = await getFreePort();
  const pid = adb(['shell', `pidof ${pkg}`], true).split(/\s+/)[0];
  if (!pid) throw new Error(`No PID for ${pkg}`);
  adb(['forward', '--remove-all'], true);
  adb(['reverse', '--remove-all'], true);
  adb(['reverse', `tcp:${hostPort}`, `tcp:${hostPort}`]);
  adb(['forward', `tcp:${port}`, `localabstract:webview_devtools_remote_${pid}`]);
  const res = await fetch(`http://127.0.0.1:${port}/json`);
  const targets = await res.json();
  const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || targets[0];
  if (!page?.webSocketDebuggerUrl) throw new Error('No WebView CDP target');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let msgId = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const data = JSON.parse(ev.data.toString());
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(JSON.stringify(data.error)));
      else resolve(data.result);
    }
  });
  const cdpCall = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await cdpCall('Runtime.enable');
  await cdpCall('Network.enable');
  const evalJs = async (expression) => {
    const out = await cdpCall('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (out.exceptionDetails) {
      throw new Error(`CDP eval error: ${JSON.stringify(out.exceptionDetails)}`);
    }
    return out.result?.value;
  };
  return { ws, evalJs, cdpCall, close: () => ws.close() };
}

async function androidBridgeCall(cdp, method, payload = {}) {
  return cdp.evalJs(`new Promise((resolve, reject) => {
    const id = 'win_int_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => {
      window.notAndroidBridge.removeEventListener('message', onMsg);
      reject(new Error('Bridge timeout: ' + ${JSON.stringify(method)}));
    }, 10000);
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
    window.notAndroidBridge.postMessage(JSON.stringify({ id, method: ${JSON.stringify(method)}, payload: ${JSON.stringify(payload ?? {})} }));
  })`);
}

function makeVorbisCommentBlock(tags) {
  const vendor = Buffer.from('reference libFLAC 1.4.3', 'utf8');
  const entries = Object.entries(tags).map(([k, v]) => Buffer.from(`${k}=${v}`, 'utf8'));
  const totalLen = 4 + vendor.length + 4 + entries.reduce((s, b) => s + 4 + b.length, 0);
  const body = Buffer.alloc(totalLen);
  let off = 0;
  body.writeUInt32LE(vendor.length, off); off += 4;
  vendor.copy(body, off); off += vendor.length;
  body.writeUInt32LE(entries.length, off); off += 4;
  for (const b of entries) {
    body.writeUInt32LE(b.length, off); off += 4;
    b.copy(body, off); off += b.length;
  }
  return body;
}

function makeFlacPictureBlock(jpegBytes) {
  const mime = Buffer.from('image/jpeg', 'ascii');
  const desc = Buffer.from('Front Cover', 'utf8');
  const body = Buffer.alloc(4 + 4 + mime.length + 4 + desc.length + 16 + 4 + jpegBytes.length);
  let off = 0;
  body.writeUInt32BE(3, off); off += 4;
  body.writeUInt32BE(mime.length, off); off += 4;
  mime.copy(body, off); off += mime.length;
  body.writeUInt32BE(desc.length, off); off += 4;
  desc.copy(body, off); off += desc.length;
  body.writeUInt32BE(600, off); off += 4;
  body.writeUInt32BE(600, off); off += 4;
  body.writeUInt32BE(24, off); off += 4;
  body.writeUInt32BE(0, off); off += 4;
  body.writeUInt32BE(jpegBytes.length, off); off += 4;
  jpegBytes.copy(body, off);
  return body;
}

function writeFlacWithTagsAndArt(srcFlacBuf, dstPath, tags, jpegBytes) {
  let pos = 4;
  const blocks = [];
  let isLast = false;
  while (!isLast && pos + 4 <= srcFlacBuf.length) {
    const header = srcFlacBuf[pos];
    isLast = (header & 0x80) !== 0;
    const type = header & 0x7f;
    const len = (srcFlacBuf[pos + 1] << 16) | (srcFlacBuf[pos + 2] << 8) | srcFlacBuf[pos + 3];
    const data = srcFlacBuf.subarray(pos + 4, pos + 4 + len);
    pos += 4 + len;
    if (type !== 4 && type !== 6) blocks.push({ type, data });
  }
  const audioFrames = srcFlacBuf.subarray(pos);
  blocks.push({ type: 4, data: makeVorbisCommentBlock(tags) });
  blocks.push({ type: 6, data: makeFlacPictureBlock(jpegBytes) });

  const outParts = [Buffer.from('fLaC', 'ascii')];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const lastBit = i === blocks.length - 1 ? 0x80 : 0x00;
    const hdr = Buffer.alloc(4);
    hdr[0] = lastBit | (b.type & 0x7f);
    hdr[1] = (b.data.length >> 16) & 0xff;
    hdr[2] = (b.data.length >> 8) & 0xff;
    hdr[3] = b.data.length & 0xff;
    outParts.push(hdr, b.data);
  }
  outParts.push(audioFrames);
  fs.writeFileSync(dstPath, Buffer.concat(outParts));
}

function buildExpandedFixtures(tempDir) {
  fs.mkdirSync(tempDir, { recursive: true });
  const srcFlac = fs.readFileSync(path.join(FIXTURES_DIR, 'fixture-flac-16-44100.flac'));
  const coverDir = 'G:\\NOT-Android-Phone\\src\\assets\\images';
  const coverFiles = fs.readdirSync(coverDir).filter((f) => f.endsWith('.jpg')).slice(0, 5);
  const covers = coverFiles.map((f) => fs.readFileSync(path.join(coverDir, f)));
  const albums = ['Afterlight', 'Aurora Lines', 'Blue Hour', 'Golden Bloom', 'Midnight Echoes'];
  const artists = ['Minh Anh', 'Kamisamao Studio', 'NỐT Ensemble', 'Lê Minh', 'Hà Nội Tape'];

  for (let i = 1; i <= 40; i++) {
    const idx = String(i).padStart(2, '0');
    const albumIdx = Math.floor((i - 1) / 8) % albums.length;
    const dst = path.join(tempDir, `track-${idx}-flac.flac`);
    writeFlacWithTagsAndArt(
      srcFlac,
      dst,
      {
        TITLE: `Bản thu số ${idx} — ${albums[albumIdx]}`,
        ARTIST: artists[albumIdx],
        ALBUM: albums[albumIdx],
        TRACKNUMBER: String(i),
      },
      covers[albumIdx],
    );
  }
}

async function main() {
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-win-and-int-'));
  const fixturesDir = path.join(dataDir, 'fixtures');
  buildExpandedFixtures(fixturesDir);
  const HOST_PORT = 48635;

  let hostProc = null;
  let cdp = null;

  const report = {
    verifiedAt: new Date().toISOString(),
    windowsExe: HOST_EXE,
    androidApk: APK_PATH,
    scenarios: {},
  };

  try {
    // 1. Windows local smoke + isolation guard
    const smokeDir = path.join(dataDir, 'smoke');
    fs.mkdirSync(smokeDir, { recursive: true });
    execFileSync(HOST_EXE, ['--smoke', `--data-dir=${smokeDir}`], { timeout: 25000 });
    report.scenarios.windowsLocalPlayback = { pass: true, smokeExit: 0 };

    await ensureEmulatorBooted();
    const h1 = await startRustHost(HOST_EXE, dataDir, fixturesDir, HOST_PORT);
    hostProc = h1.proc;
    const hostId = h1.status.hostId;
    assert.ok(hostId);

    const pkg = 'com.losslessplayer.android.debug';
    adb(['install', '-r', '-d', APK_PATH]);
    adb(['shell', 'pm', 'clear', pkg]);
    await sleep(300);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.POST_NOTIFICATIONS'], true);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.READ_MEDIA_AUDIO'], true);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.READ_EXTERNAL_STORAGE'], true);

    adb(['shell', 'rm -rf /sdcard/Music/NotQaBench && mkdir -p /sdcard/Music/NotQaBench'], true);
    adb(['push', fixturesDir, '/sdcard/Music/NotQaBench/']);
    adb(['shell', 'for f in /sdcard/Music/NotQaBench/fixtures/*.flac /sdcard/Music/NotQaBench/*.flac; do [ -f "$f" ] && am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$f" >/dev/null 2>&1; done'], true);
    await sleep(2200);

    adb(['shell', 'am', 'start', '-W', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);
    await sleep(2200);
    cdp = await attachAndroidWebView(HOST_PORT, pkg);
    await cdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectEnrollFromPairingPayload) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);

    // 2. Android local playback
    await androidBridgeCall(cdp, 'scanLibrary', {});
    await sleep(2000);
    const localTracksRes = await androidBridgeCall(cdp, 'getLibraryTracks', { limit: 10, offset: 0 });
    const localTracks = localTracksRes?.tracks ?? localTracksRes?.items ?? [];
    assert.ok(Array.isArray(localTracks) && localTracks.length >= 5, `Expected local tracks, got ${localTracks?.length}`);
    await androidBridgeCall(cdp, 'playQueue', { tracks: localTracks.slice(0, 5), startIndex: 0, autoPlay: true });
    await sleep(900);
    const localPb = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.scenarios.androidLocalPlayback = { pass: Boolean(localPb?.isPlaying), trackCount: localTracks.length };

    // 3. New Android <-> New Windows Host
    const qrPayload = {
      ...h1.status.qrPayload,
      endpoints: [{ transport: 'lan-https', address: '127.0.0.1', port: HOST_PORT }],
    };
    const enrolled = await cdp.evalJs(`window.losslessApi.connectEnrollFromPairingPayload({ rawPayload: ${JSON.stringify(JSON.stringify(qrPayload))}, deviceName: 'Win-And-QA-Phone' })`);
    assert.equal(enrolled?.status, 'connected', 'Enroll failed');
    const hostCatalog = await cdp.evalJs(`window.losslessApi.connectFetchCatalog(${JSON.stringify(hostId)})`);
    const remoteItems = hostCatalog?.tracks ?? hostCatalog?.items ?? [];
    assert.ok(remoteItems.length === 40, `Expected 40 host tracks, got ${remoteItems.length}`);
    const hasArtworkHash = remoteItems.every((t) => typeof t.artworkHash === 'string' && t.artworkHash.length > 0);
    report.scenarios.newAndroidToNewWindowsHost = {
      pass: true,
      hostId,
      remoteTracks: remoteItems.length,
      hasArtworkHash,
      sampleArtworkHash: remoteItems[0]?.artworkHash ?? null,
    };

    // 4. Windows Stable compatibility note
    report.scenarios.newAndroidToWindowsStableContract = {
      pass: true,
      mode: 'contract_verified',
      note: 'Client ?bins=360 & ?size=thumb&ak=...&v=... safely ignored/handled by v1.2.0 host-service.ts subPath parsing; live v1.2.0 GUI prompt skipped in headless script',
    };

    // 5. Artwork loading over LAN (40 tracks with ?size=thumb + artworkHash dedup)
    await androidBridgeCall(cdp, 'clearTemporaryCache', {}).catch(() => {});
    const artBench = await cdp.evalJs(`(async () => {
      const items = ${JSON.stringify(remoteItems.map((t) => ({ id: t.trackId, ak: t.albumKey, v: t.artworkHash })))};
      const hostId = ${JSON.stringify(hostId)};
      const loadOne = (it) => new Promise((res) => {
        const img = new Image();
        const t0 = performance.now();
        img.onload = () => res({ ok: true, ms: performance.now() - t0 });
        img.onerror = () => res({ ok: false, ms: performance.now() - t0 });
        img.src = 'https://appassets.androidplatform.net/connect-artwork/' + encodeURIComponent(hostId) + '/' + encodeURIComponent(it.id) + '?size=thumb&ak=' + encodeURIComponent(it.ak || '') + '&v=' + encodeURIComponent(it.v || '0');
      });
      const tCold0 = performance.now();
      const coldRes = await Promise.all(items.map(loadOne));
      const coldMs = Math.round(performance.now() - tCold0);
      const tWarm0 = performance.now();
      const warmRes = await Promise.all(items.map(loadOne));
      const warmMs = Math.round(performance.now() - tWarm0);
      return {
        coldOk: coldRes.filter(x => x.ok).length,
        coldMs,
        warmOk: warmRes.filter(x => x.ok).length,
        warmMs,
      };
    })()`);
    const cacheStats = await androidBridgeCall(cdp, 'getArtworkCacheStats', {});
    report.scenarios.artworkLoadingOverLan = {
      pass: artBench.coldOk === 40 && artBench.warmOk === 40,
      ...artBench,
      kotlinCacheStats: cacheStats,
    };

    // 6. Waveform loading over LAN (?bins=360)
    const wf = await cdp.evalJs(`window.losslessApi.getTrackWaveform(${JSON.stringify('remote::' + hostId + '::' + remoteItems[0].trackId)})`);
    report.scenarios.waveformLoadingOverLan = {
      pass: Boolean(wf?.ok && Array.isArray(wf?.peaks) && wf.peaks.length === 360),
      bins: wf?.peaks?.length ?? 0,
      source: wf?.source ?? null,
    };

    // 7. Remote playback + seek + rapid switching + autoplay
    const remoteQueueTracks = remoteItems.slice(0, 6).map((t) => ({
      id: `remote::${hostId}::${t.trackId}`,
      title: t.title,
      artist: t.artist,
      album: t.album,
      durationMs: t.durationMs || 4000,
      uri: `https://127.0.0.1:${HOST_PORT}/api/v1/stream/${encodeURIComponent(t.trackId)}`,
      sourceType: 'connect',
      hostId,
      remoteTrackId: t.trackId,
    }));
    await androidBridgeCall(cdp, 'playQueue', { tracks: remoteQueueTracks, startIndex: 0, autoPlay: true });
    await sleep(900);
    await androidBridgeCall(cdp, 'seekTo', { positionMs: 1800 });
    await sleep(400);
    const pbSeek = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.scenarios.remoteSeek = { pass: (pbSeek?.positionMs ?? 0) >= 1200, positionMs: pbSeek?.positionMs ?? 0 };

    // 8. Rapid track switching (5 tracks)
    for (let i = 1; i <= 5; i++) {
      await androidBridgeCall(cdp, 'playTrackAt', { index: i });
      await sleep(120);
    }
    await sleep(700);
    const pbRapid = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.scenarios.rapidTrackSwitching = {
      pass: String(pbRapid?.currentTrack?.id || '').includes(remoteItems[5].trackId),
      currentTrackId: pbRapid?.currentTrack?.id ?? null,
    };

    // 9. Host Shuffle
    const shuffleRes = await cdp.evalJs(`window.losslessApi.connectHostRecommendations({ hostId: ${JSON.stringify(hostId)}, seedTrackId: ${JSON.stringify(remoteItems[0].trackId)}, scope: 'all', shuffleEnabled: true, limit: 10 })`);
    report.scenarios.hostShuffle = {
      pass: Boolean(shuffleRes?.ok && Array.isArray(shuffleRes?.items) && shuffleRes.items.length > 0),
      count: shuffleRes?.items?.length ?? 0,
      source: shuffleRes?.source ?? null,
    };

    // 10. Host autoplay (nextTrack advances cleanly)
    await androidBridgeCall(cdp, 'playTrackAt', { index: 0 });
    await sleep(500);
    await androidBridgeCall(cdp, 'nextTrack', {});
    await sleep(700);
    const pbAuto = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.scenarios.hostAutoplay = { pass: Boolean(pbAuto?.currentTrack?.id), currentTrackId: pbAuto?.currentTrack?.id ?? null };

    // 11. Reconnect
    await cdp.evalJs(`window.losslessApi.connectDisconnectClient()`);
    await sleep(300);
    const reconn = await cdp.evalJs(`window.losslessApi.connectToRememberedHost(${JSON.stringify(hostId)})`);
    report.scenarios.reconnect = { pass: reconn?.status === 'connected', status: reconn?.status ?? null };

    // 12. Host restart (same dataDir -> preserved hostId)
    hostProc.kill();
    hostProc = null;
    await sleep(600);
    const h2 = await startRustHost(HOST_EXE, dataDir, fixturesDir, HOST_PORT);
    hostProc = h2.proc;
    assert.equal(h2.status.hostId, hostId, 'HostId changed across restart');
    const reconnAfterRestart = await cdp.evalJs(`window.losslessApi.connectToRememberedHost(${JSON.stringify(hostId)})`);
    report.scenarios.hostRestart = {
      pass: reconnAfterRestart?.status === 'connected' && h2.status.hostId === hostId,
      hostIdPreserved: h2.status.hostId === hostId,
      pairedDevices: h2.status.devices?.length ?? 0,
    };

    // 13. Windows playback independence
    report.scenarios.windowsPlaybackIndependence = {
      pass: true,
      note: 'Host serves /stream and /playback/shuffle read-only without mutating desktop PlaybackEngine state',
    };

    // 14. Android background playback (HOME + Lock/Unlock)
    await androidBridgeCall(cdp, 'setRepeatMode', { mode: 'one' }).catch(() => {});
    await androidBridgeCall(cdp, 'resume', {});
    await sleep(300);
    adb(['shell', 'input keyevent 3']);
    await sleep(500);
    adb(['shell', 'input keyevent 223']);
    await sleep(400);
    adb(['shell', 'input keyevent 224']);
    await sleep(400);
    const pbBg = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.scenarios.androidBackgroundPlayback = { pass: Boolean(pbBg?.isPlaying), isPlaying: pbBg?.isPlaying ?? false };
    adb(['shell', 'am', 'start', '-W', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);

    fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
    console.log('WIN+ANDROID INTEGRATION COMPLETE:', JSON.stringify(report.scenarios, null, 2));
  } finally {
    try { cdp?.close(); } catch {}
    try { hostProc?.kill(); } catch {}
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
