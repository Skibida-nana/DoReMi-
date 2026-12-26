import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const TAURI_EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m02-tauri-poc', 'not-2-m02-poc.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const ANDROID_APK = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m01-reference', 'android', 'not-android-m01-reference-debug.apk');
const LOG_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm02', 'logs', 'm02-r06-android-rust-host-e2e.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args) {
  return execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true }).trim();
}

function killProc(proc) {
  if (!proc?.pid) return;
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore', windowsHide: true });
  } catch {
    try { proc.kill(); } catch {}
  }
}

async function connectCdp(cdpPort) {
  let target = null;
  for (let i = 0; i < 40; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
      if (target?.webSocketDebuggerUrl) break;
    } catch {}
    await sleep(400);
  }
  if (!target?.webSocketDebuggerUrl) throw new Error(`CDP target not found on port ${cdpPort}`);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let idSeq = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const data = JSON.parse(String(ev.data));
    if (data.id && pending.has(data.id)) {
      const { res, rej } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) rej(new Error(data.error.message || JSON.stringify(data.error)));
      else res(data.result);
    }
  });
  return {
    async evalJs(expression) {
      const id = idSeq++;
      const p = new Promise((res, rej) => pending.set(id, { res, rej }));
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      const r = await p;
      if (r?.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
      return r?.result?.value;
    },
    close() { try { ws.close(); } catch {} },
  };
}

async function attachAndroidWebView(cdpPort = 9226) {
  let socket = '';
  for (let i = 0; i < 40; i++) {
    const unix = adb(['shell', 'cat /proc/net/unix']);
    const matches = unix.match(/webview_devtools_remote_\d+/g);
    if (matches?.length) {
      socket = matches[matches.length - 1];
      break;
    }
    await sleep(500);
  }
  if (!socket) throw new Error('Android WebView devtools socket not found');
  adb(['forward', `tcp:${cdpPort}`, `localabstract:${socket}`]);
  return connectCdp(cdpPort);
}

async function androidBridgeCall(cdp, method, payload) {
  return cdp.evalJs(`new Promise((resolve, reject) => {
    const id = 'm02_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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

async function startRustHost(dataDir, inviteFile, port) {
  if (fs.existsSync(inviteFile)) fs.unlinkSync(inviteFile);
  const proc = spawn(
    TAURI_EXE,
    [
      '--headless-host',
      `--start-host-port=${port}`,
      `--data-dir=${dataDir}`,
      `--fixtures-dir=${FIXTURES_DIR}`,
      `--invite-out=${inviteFile}`,
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += String(d); });
  for (let i = 0; i < 40; i++) {
    if (fs.existsSync(inviteFile) && fs.statSync(inviteFile).size > 20) {
      return { proc, status: JSON.parse(fs.readFileSync(inviteFile, 'utf8')) };
    }
    await sleep(250);
  }
  killProc(proc);
  throw new Error(`Rust Host did not become ready. stderr=${stderr}`);
}

async function main() {
  fs.mkdirSync(path.dirname(LOG_OUT), { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m02-rust-host-e2e-'));
  const inviteFile = path.join(dataDir, 'host-invite.json');
  const controlFile = path.join(dataDir, 'data', 'host-control.cmd');
  const auditFile = path.join(dataDir, 'data', 'host-audit.json');
  const HOST_PORT = 48620;

  let hostProc = null;
  let androidCdp = null;
  const evidence = {
    startedAt: new Date().toISOString(),
    tauriExe: TAURI_EXE,
    androidApk: ANDROID_APK,
    emulator: 'NOT_Phone_QA',
    steps: {},
  };

  try {
    // 1. Start packaged Pure-Rust Host POC
    const h1 = await startRustHost(dataDir, inviteFile, HOST_PORT);
    hostProc = h1.proc;
    const hostId = h1.status.hostId;
    const fp = h1.status.fingerprintSha256;
    const inviteCode = h1.status.activeInviteCode;
    assert.ok(hostId && fp && inviteCode, 'Rust Host missing identity or invite');
    evidence.steps.hostStart = { pass: true, hostId, shortFingerprint: h1.status.shortFingerprint, port: h1.status.port, sharedTracksCount: h1.status.sharedTracksCount };

    // 2. Install & launch unmodified Android M01-R11 APK (637f740)
    adb(['reverse', `tcp:${HOST_PORT}`, `tcp:${HOST_PORT}`]);
    adb(['install', '-r', '-d', ANDROID_APK]);
    const pkgList = adb(['shell', 'pm list packages com.losslessplayer.android']);
    const pkg = pkgList.includes('com.losslessplayer.android.debug')
      ? 'com.losslessplayer.android.debug'
      : 'com.losslessplayer.android';
    adb(['shell', 'pm', 'clear', pkg]);
    adb(['shell', 'am', 'start', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);
    androidCdp = await attachAndroidWebView(9226);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectEnrollWithHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);

    // 3. Invalid invite / credential rejection test BEFORE valid pairing
    const badPair = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: HOST_PORT,
      expectedFingerprintSha256: fp,
      inviteCode: 'WRONG-CODE-9999',
      deviceName: 'NOT_Phone_QA M02 BadCred',
    })}).catch(e => ({ rejected: true, message: String(e) }))`);
    assert.ok(badPair?.rejected || badPair?.status === 'error' || badPair?.ok === false, 'Invalid invite must be rejected: ' + JSON.stringify(badPair));
    evidence.steps.invalidCredential = { pass: true, response: badPair };

    // 4. Real TLS/SPKI pairing with valid invite code
    const pairRes = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: HOST_PORT,
      expectedFingerprintSha256: fp,
      inviteCode,
      deviceName: 'NOT_Phone_QA M02 RustHost',
    })})`);
    assert.equal(pairRes.status, 'connected', 'Android failed to pair with Rust Host: ' + JSON.stringify(pairRes));
    evidence.steps.pairing = { pass: true, status: pairRes.status, activeHostId: pairRes.activeHostId, transport: pairRes.activeTransport };

    // 5. Real Catalog load from Rust Host
    const catalog = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 50 })`);
    assert.equal(catalog.items.length, 5, 'Expected 5 lossless fixture tracks');
    const flacTrack = catalog.items.find((t) => t.codec === 'FLAC' && t.sampleRateHz === 44100);
    const alacTrack = catalog.items.find((t) => t.codec === 'ALAC');
    assert.ok(flacTrack && alacTrack, 'Missing FLAC or ALAC in Rust Host catalog');
    evidence.steps.catalogLoad = {
      pass: true,
      total: catalog.total,
      codecs: catalog.items.map((t) => `${t.codec} ${t.bitDepth}/${t.sampleRateHz}`),
    };

    // 6. Real FLAC Streaming + HTTP Range Seek + ALAC Streaming on Android Media3
    const flacCompositeId = `remote::${hostId}::${flacTrack.trackId}`;
    const alacCompositeId = `remote::${hostId}::${alacTrack.trackId}`;
    const flacUri = `https://127.0.0.1:${HOST_PORT}/api/v1/stream/${flacTrack.trackId}`;
    const alacUri = `https://127.0.0.1:${HOST_PORT}/api/v1/stream/${alacTrack.trackId}`;

    await androidBridgeCall(androidCdp, 'playQueue', {
      tracks: [
        { id: flacCompositeId, title: flacTrack.title, artist: flacTrack.artist, album: flacTrack.album, durationMs: flacTrack.durationMs, sourceType: 'CONNECT', uri: flacUri },
        { id: alacCompositeId, title: alacTrack.title, artist: alacTrack.artist, album: alacTrack.album, durationMs: alacTrack.durationMs, sourceType: 'CONNECT', uri: alacUri },
      ],
      startIndex: 0,
      autoPlay: true,
    });
    await sleep(1600);
    const flacState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(flacState.isPlaying, true, 'Android Media3 FLAC not playing: ' + JSON.stringify(flacState));
    assert.ok(flacState.positionMs > 250, 'FLAC position did not advance: ' + JSON.stringify(flacState));
    evidence.steps.flacStreaming = { pass: true, trackId: flacState.currentTrack?.id, isPlaying: flacState.isPlaying, positionMs: flacState.positionMs };

    // Seek FLAC
    await androidBridgeCall(androidCdp, 'seekTo', { positionMs: 2100 });
    await sleep(700);
    const seekState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.ok(seekState.positionMs >= 1800, 'Seek failed: ' + JSON.stringify(seekState));
    evidence.steps.httpRangeSeek = { pass: true, seekTargetMs: 2100, observedPositionMs: seekState.positionMs };

    // Switch to ALAC track
    await androidBridgeCall(androidCdp, 'nextTrack', {});
    await sleep(1600);
    const alacState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(alacState.currentTrack?.id, alacCompositeId, 'Did not switch to ALAC track: ' + JSON.stringify(alacState));
    assert.ok(alacState.positionMs > 200, 'ALAC position did not advance: ' + JSON.stringify(alacState));
    evidence.steps.alacStreaming = { pass: true, trackId: alacState.currentTrack?.id, isPlaying: alacState.isPlaying, positionMs: alacState.positionMs };

    await androidBridgeCall(androidCdp, 'pause', {});

    // Read pre-restart Host audit to confirm real HTTP 200/206 stream hits
    await sleep(400);
    const preRestartAudit = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
    const streamHits = preRestartAudit.audit.filter((a) => a.path.startsWith('/api/v1/stream/'));
    assert.ok(streamHits.length >= 2, 'Expected real /api/v1/stream hits on Rust Host');
    const pairedDeviceId = preRestartAudit.status.authorizedDevices[0]?.deviceId;
    assert.ok(pairedDeviceId, 'Missing authorized deviceId on Rust Host');
    evidence.steps.streamAuditBeforeRestart = { pass: true, streamRequests: streamHits };

    // 7. Host Restart -> Silent Reconnect without re-pairing!
    fs.writeFileSync(controlFile, 'STOP', 'utf8');
    await sleep(700);
    killProc(hostProc);
    hostProc = null;
    await sleep(600);

    const h2 = await startRustHost(dataDir, inviteFile, HOST_PORT);
    hostProc = h2.proc;
    assert.equal(h2.status.hostId, hostId, 'Host ID changed across restart!');
    assert.equal(h2.status.fingerprintSha256, fp, 'SPKI fingerprint changed across restart!');
    adb(['reverse', `tcp:${HOST_PORT}`, `tcp:${HOST_PORT}`]);

    const reconnRes = await androidCdp.evalJs(`window.losslessApi.connectManualReconnect()`);
    assert.equal(reconnRes.status, 'connected', 'Silent reconnect after Rust Host restart failed: ' + JSON.stringify(reconnRes));
    const catAfterRestart = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 10 })`);
    assert.equal(catAfterRestart.total, 5, 'Catalog after silent reconnect failed');
    evidence.steps.hostRestartAndSilentReconnect = {
      pass: true,
      sameHostId: h2.status.hostId === hostId,
      sameFingerprint: h2.status.fingerprintSha256 === fp,
      statusAfterReconnect: reconnRes.status,
      catalogTotalAfterReconnect: catAfterRestart.total,
    };

    // 8. Immediate Fail-Closed Device Revoke on Rust Host
    fs.writeFileSync(controlFile, `REVOKE:${pairedDeviceId}`, 'utf8');
    await sleep(600);
    const afterRevoke = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 10 }).catch(e => ({ revokedError: String(e) }))`);
    assert.ok(afterRevoke?.revokedError || afterRevoke?.ok === false, 'Revoked Android client should be blocked: ' + JSON.stringify(afterRevoke));
    await sleep(400);
    const postRevokeAudit = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
    const has403 = postRevokeAudit.audit.some((a) => a.status === 403);
    assert.equal(has403, true, 'Expected HTTP 403 ACCESS_REVOKED in Rust Host audit log');
    evidence.steps.revokeFailClosed = {
      pass: true,
      revokedDeviceId: pairedDeviceId,
      androidResponse: afterRevoke,
      hostAudit403Observed: has403,
      recentAudit: postRevokeAudit.audit.slice(-8),
    };

    evidence.overall = 'PASS';
    evidence.finishedAt = new Date().toISOString();
    fs.writeFileSync(LOG_OUT, JSON.stringify(evidence, null, 2), 'utf8');
    console.log(JSON.stringify(evidence, null, 2));
  } finally {
    if (androidCdp) androidCdp.close();
    if (hostProc) {
      try { fs.writeFileSync(controlFile, 'STOP', 'utf8'); } catch {}
      await sleep(300);
      killProc(hostProc);
    }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error('M02_ANDROID_RUST_HOST_E2E_FAILED:', err);
  process.exit(1);
});
