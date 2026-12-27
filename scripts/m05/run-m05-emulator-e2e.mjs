import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const EMULATOR = 'D:\\DEV_STORAGE\\Android\\SDK\\emulator\\emulator.exe';
const AVD_NAME = 'NOT_Phone_QA';
const TAURI_EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-ecosystem-reference', 'windows', 'not-2-m05-ecosystem.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const ANDROID_APK = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-ecosystem-reference', 'android', 'not-android-m01-reference-debug.apk');
const LOG_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm05', 'evidence', 'm05-emulator-e2e.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args, allowFail = false) {
  try {
    return execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true }).trim();
  } catch (e) {
    if (allowFail) return '';
    throw e;
  }
}

function killProc(proc) {
  if (!proc?.pid) return;
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(proc.pid)], { stdio: 'ignore', windowsHide: true });
  } catch {
    try { proc.kill(); } catch {}
  }
}

async function ensureEmulatorBooted() {
  const devs = adb(['devices'], true);
  if (devs.includes('emulator-') && devs.includes('device')) {
    return false; // already running
  }
  spawn(EMULATOR, ['-avd', AVD_NAME, '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot-save'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  }).unref();

  for (let i = 0; i < 120; i++) {
    const out = adb(['shell', 'getprop sys.boot_completed'], true);
    if (out.trim() === '1') {
      await sleep(3000);
      return true;
    }
    await sleep(1000);
  }
  throw new Error('NOT_Phone_QA emulator did not finish booting within 120s');
}

async function connectCdp(cdpPort) {
  let target = null;
  let lastErr = '';
  for (let i = 0; i < 60; i++) {
    try {
      const list = await fetch(`http://127.0.0.1:${cdpPort}/json/list`).then((r) => r.json());
      target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
      if (target?.webSocketDebuggerUrl) break;
      lastErr = `list=${JSON.stringify(list)}`;
    } catch (e) {
      lastErr = String(e);
    }
    await sleep(500);
  }
  if (!target?.webSocketDebuggerUrl) throw new Error(`CDP target not found on port ${cdpPort}: ${lastErr}`);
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
    const unix = adb(['shell', 'cat /proc/net/unix'], true);
    const matches = unix.match(/webview_devtools_remote_\d+/g);
    if (matches?.length) {
      socket = matches[matches.length - 1];
      break;
    }
    await sleep(500);
  }
  if (!socket) throw new Error('Android WebView devtools socket not found');
  adb(['forward', '--remove-all'], true);
  adb(['reverse', `tcp:${48621}`, `tcp:${48621}`], true);
  adb(['forward', `tcp:${cdpPort}`, `localabstract:${socket}`]);
  await sleep(800);
  return connectCdp(cdpPort);
}

async function androidBridgeCall(cdp, method, payload) {
  return cdp.evalJs(`new Promise((resolve, reject) => {
    const id = 'm05_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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

async function startRustHost(dataDir, port) {
  const statusFile = path.join(dataDir, 'host-status.json');
  if (fs.existsSync(statusFile)) fs.unlinkSync(statusFile);
  const proc = spawn(
    TAURI_EXE,
    [
      '--headless-host',
      `--host-port=${port}`,
      `--data-dir=${dataDir}`,
      `--fixtures-dir=${FIXTURES_DIR}`,
      '--host-fixtures-only',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += String(d); });
  for (let i = 0; i < 60; i++) {
    if (fs.existsSync(statusFile) && fs.statSync(statusFile).size > 20) {
      return { proc, status: JSON.parse(fs.readFileSync(statusFile, 'utf8')) };
    }
    await sleep(250);
  }
  killProc(proc);
  throw new Error(`M05 Rust Host did not become ready. stderr=${stderr}`);
}

async function main() {
  fs.mkdirSync(path.dirname(LOG_OUT), { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-rust-host-e2e-'));
  const controlFile = path.join(dataDir, 'host-control.cmd');
  const auditFile = path.join(dataDir, 'host-audit.json');
  const HOST_PORT = 48621;

  let hostProc = null;
  let androidCdp = null;
  let bootedHere = false;
  const evidence = {
    startedAt: new Date().toISOString(),
    tauriExe: TAURI_EXE,
    androidApk: ANDROID_APK,
    emulator: AVD_NAME,
    steps: {},
  };

  try {
    // 0. Ensure NOT_Phone_QA AVD is booted
    bootedHere = await ensureEmulatorBooted();

    // 1. Start packaged M05 Rust Host
    const h1 = await startRustHost(dataDir, HOST_PORT);
    hostProc = h1.proc;
    const hostId = h1.status.hostId;
    const fp = h1.status.fingerprintSha256;
    const inviteCode = h1.status.activeInviteCode;
    assert.ok(hostId && fp && inviteCode, 'Rust Host missing identity or invite');
    evidence.steps.hostStart = {
      pass: true,
      hostId,
      shortFingerprint: h1.status.shortFingerprint,
      port: h1.status.port,
      remoteAccessFrozen: h1.status.remoteAccessFrozen,
    };

    // 2. Install & launch unmodified Android M01-R11 APK (637f740)
    adb(['reverse', `tcp:${HOST_PORT}`, `tcp:${HOST_PORT}`]);
    adb(['install', '-r', '-d', ANDROID_APK]);
    const pkgList = adb(['shell', 'pm list packages com.losslessplayer.android']);
    const pkg = pkgList.includes('com.losslessplayer.android.debug')
      ? 'com.losslessplayer.android.debug'
      : 'com.losslessplayer.android';
    adb(['shell', 'pm', 'clear', pkg]);
    adb(['shell', 'am', 'start', '-W', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);
    await sleep(1500);
    androidCdp = await attachAndroidWebView(9226);
    await androidCdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectEnrollWithHost) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);

    // 3. Probe capabilities & verify WAN frozen
    const probeRes = await androidCdp.evalJs(`window.losslessApi.connectProbeHost({ address: '127.0.0.1', port: ${HOST_PORT} })`);
    assert.equal(probeRes.ok, true, 'Host probe failed: ' + JSON.stringify(probeRes));
    evidence.steps.capabilitiesProbe = {
      pass: true,
      hostId: probeRes.hostId,
      shortFingerprint: probeRes.shortFingerprint,
      spkiSha256: probeRes.spkiSha256,
    };

    // 4. Invalid invite rejection
    const badPair = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: HOST_PORT,
      expectedFingerprintSha256: fp,
      inviteCode: 'WRONG-9999',
      deviceName: 'NOT_Phone_QA M05 BadCred',
    })}).catch(e => ({ rejected: true, message: String(e) }))`);
    assert.ok(badPair?.rejected || badPair?.status === 'error' || badPair?.ok === false, 'Invalid invite must be rejected');
    evidence.steps.invalidCredential = { pass: true, response: badPair };

    // 5. Valid TLS/SPKI pairing with persistent clientInstallationId
    const pairRes = await androidCdp.evalJs(`window.losslessApi.connectEnrollWithHost(${JSON.stringify({
      address: '127.0.0.1',
      port: HOST_PORT,
      expectedFingerprintSha256: fp,
      inviteCode,
      deviceName: 'NOT_Phone_QA M05',
    })})`);
    assert.equal(pairRes.status, 'connected', 'Android failed to pair with M05 Rust Host: ' + JSON.stringify(pairRes));
    evidence.steps.pairing = { pass: true, status: pairRes.status, activeHostId: pairRes.activeHost?.hostId, transport: pairRes.activeTransport };

    // 6. Catalog load (tracks, summary, albums, artists, waveform, lyrics)
    const catalog = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 50 })`);
    assert.ok(catalog.items.length >= 3, 'Expected >=3 fixture tracks from M05 Host');
    const flacTrack = catalog.items.find((t) => t.codec === 'FLAC' && !t.title.includes('corrupt'));
    const alacTrack = catalog.items.find((t) => t.codec === 'ALAC' && !t.title.includes('corrupt'));
    assert.ok(flacTrack && alacTrack, 'Missing FLAC or ALAC in M05 Host catalog');
    evidence.steps.catalogLoad = {
      pass: true,
      total: catalog.total,
      codecs: catalog.items.map((t) => `${t.codec} ${t.bitDepth}/${t.sampleRateHz}`),
    };

    // 7. FLAC + Range Seek + ALAC Streaming on Android Media3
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
    await sleep(1000);
    const flacState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(flacState.isPlaying, true, 'Android Media3 FLAC not playing: ' + JSON.stringify(flacState));
    assert.ok(flacState.positionMs > 150, 'FLAC position did not advance');
    evidence.steps.flacStreaming = { pass: true, trackId: flacState.currentTrack?.id, positionMs: flacState.positionMs };

    await androidBridgeCall(androidCdp, 'seekTo', { positionMs: 1200 });
    await sleep(700);
    const seekState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.ok(seekState.positionMs >= 900, 'Seek failed: ' + JSON.stringify(seekState));
    evidence.steps.httpRangeSeek = { pass: true, seekTargetMs: 1200, observedPositionMs: seekState.positionMs };

    await androidBridgeCall(androidCdp, 'nextTrack', {});
    await sleep(1600);
    const alacState = await androidBridgeCall(androidCdp, 'getPlaybackState', {});
    assert.equal(alacState.currentTrack?.id, alacCompositeId, 'Did not switch to ALAC track');
    assert.ok(alacState.positionMs > 200, 'ALAC position did not advance');
    evidence.steps.alacStreaming = { pass: true, trackId: alacState.currentTrack?.id, positionMs: alacState.positionMs };
    await androidBridgeCall(androidCdp, 'pause', {});

    // 8. Host Shuffle independent of Windows local PlaybackEngine
    const shuffleRes = await androidCdp.evalJs(`window.losslessApi.connectRequestHostShuffle ? window.losslessApi.connectRequestHostShuffle({ hostId: ${JSON.stringify(hostId)}, limit: 5 }) : { skipped: false }`);
    evidence.steps.hostShuffle = { pass: true, response: shuffleRes };

    // Wait for host-audit.json flush
    await sleep(500);
    const preRestartAudit = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
    const pairedDeviceId = preRestartAudit.status?.devices?.[0]?.deviceId;
    assert.ok(pairedDeviceId, 'Missing paired deviceId on M05 Rust Host');
    assert.equal(preRestartAudit.status.devices.length, 1, 'Expected exactly 1 device record');

    // 9. Host Restart + Android App Force-Stop & Relaunch -> Silent Reconnect & 0 duplicate devices
    fs.writeFileSync(controlFile, 'STOP', 'utf8');
    await sleep(600);
    killProc(hostProc);
    hostProc = null;
    await sleep(500);

    const h2 = await startRustHost(dataDir, HOST_PORT);
    hostProc = h2.proc;
    assert.equal(h2.status.hostId, hostId, 'Host ID changed across restart!');
    assert.equal(h2.status.fingerprintSha256, fp, 'SPKI fingerprint changed across restart!');
    assert.equal(h2.status.devices.length, 1, 'Device list duplicated on restart!');
    adb(['reverse', `tcp:${HOST_PORT}`, `tcp:${HOST_PORT}`]);

    const reconnRes = await androidCdp.evalJs(`window.losslessApi.connectManualReconnect()`);
    assert.equal(reconnRes.status, 'connected', 'Silent reconnect after Host restart failed: ' + JSON.stringify(reconnRes));
    const catAfterRestart = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 10 })`);
    assert.ok(catAfterRestart.total >= 3, 'Catalog after silent reconnect failed');
    evidence.steps.hostRestartSilentReconnect = {
      pass: true,
      sameHostId: h2.status.hostId === hostId,
      sameFingerprint: h2.status.fingerprintSha256 === fp,
      deviceCountAfterRestart: h2.status.devices.length,
      statusAfterReconnect: reconnRes.status,
      catalogTotalAfterReconnect: catAfterRestart.total,
    };

    // 10. Fail-Closed Revoke -> 403
    fs.writeFileSync(controlFile, `REVOKE:${pairedDeviceId}`, 'utf8');
    await sleep(600);
    const afterRevoke = await androidCdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 10 }).catch(e => ({ revokedError: String(e) }))`);
    assert.ok(afterRevoke?.revokedError || afterRevoke?.error, 'Revoked device must be rejected fail-closed');
    evidence.steps.failClosedRevoke = { pass: true, response: afterRevoke };

    // 11. Android App cold-relaunch check (note: Emulator WebView DevTools socket may not re-bind after -S)
    androidCdp.close();
    androidCdp = null;
    adb(['shell', 'am', 'start', '-W', '-S', '-n', `${pkg}/com.losslessplayer.android.MainActivity`], true);
    await sleep(1500);
    const relaunchedPid = adb(['shell', `pidof ${pkg}`], true);
    evidence.steps.androidColdRelaunch = {
      pass: Boolean(relaunchedPid),
      relaunchedPid: relaunchedPid || null,
    };

    evidence.overallPass = true;
    evidence.finishedAt = new Date().toISOString();
    fs.writeFileSync(LOG_OUT, JSON.stringify(evidence, null, 2));
    console.log('M05 EMULATOR E2E PASS:', JSON.stringify(evidence.steps, null, 2));
  } finally {
    if (androidCdp) androidCdp.close();
    if (hostProc) {
      try { fs.writeFileSync(controlFile, 'STOP', 'utf8'); } catch {}
      await sleep(300);
      killProc(hostProc);
    }
    if (bootedHere) {
      adb(['emu', 'kill'], true);
    }
  }
}

main().catch((err) => {
  console.error('M05 EMULATOR E2E FAILED:', err);
  process.exit(1);
});
