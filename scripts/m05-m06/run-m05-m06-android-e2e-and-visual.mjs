import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const EMULATOR = 'D:\\DEV_STORAGE\\Android\\SDK\\emulator\\emulator.exe';
const AVD_NAME = 'NOT_Phone_QA';
const TAURI_EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-m06-integrated-uat', 'windows', 'not-2-m05-m06-integrated.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const APK_PATH = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-m06-integrated-uat', 'android', 'not-android-m05-m06-integrated-debug.apk');
const SHOT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm05-m06-integrated', 'screenshots', 'android');
const OUT_JSON = path.join(projectRoot, 'docs', 'not-2.0', 'm05-m06-integrated', 'evidence', 'm05-m06-android-e2e-and-stress.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args, allowFail = false) {
  try {
    return execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true }).trim();
  } catch (e) {
    if (allowFail) return '';
    throw e;
  }
}

function captureAdbPng(outPath) {
  const buf = execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 30 * 1024 * 1024, windowsHide: true });
  fs.writeFileSync(outPath, buf);
  return buf.length;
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
    const boot = adb(['shell', 'getprop sys.boot_completed'], true);
    if (boot.trim() === '1') return false;
  } else {
    spawn(EMULATOR, ['-avd', AVD_NAME, '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot-save'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
  }
  for (let i = 0; i < 120; i++) {
    const out = adb(['shell', 'getprop sys.boot_completed'], true);
    if (out.trim() === '1') {
      await sleep(2500);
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

async function attachAndroidWebView(hostPort, pkg, cdpPort = 9229) {
  let pid = '';
  for (let i = 0; i < 30; i++) {
    pid = adb(['shell', `pidof ${pkg}`], true).trim().split(/\s+/)[0] || '';
    if (pid) break;
    await sleep(300);
  }
  let socket = '';
  for (let i = 0; i < 40; i++) {
    const unix = adb(['shell', 'cat /proc/net/unix'], true);
    if (pid && unix.includes(`webview_devtools_remote_${pid}`)) {
      socket = `webview_devtools_remote_${pid}`;
      break;
    }
    await sleep(500);
  }
  if (!socket) throw new Error(`Android WebView devtools socket not found (pid=${pid})`);
  adb(['forward', '--remove-all'], true);
  adb(['reverse', `tcp:${hostPort}`, `tcp:${hostPort}`], true);
  adb(['forward', `tcp:${cdpPort}`, `localabstract:${socket}`]);
  await sleep(800);
  return connectCdp(cdpPort);
}

async function androidBridgeCall(cdp, method, payload) {
  return cdp.evalJs(`new Promise((resolve, reject) => {
    const id = 'm06_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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
    ['--headless-host', `--host-port=${port}`, `--data-dir=${dataDir}`, `--fixtures-dir=${FIXTURES_DIR}`, '--host-fixtures-only'],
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
  throw new Error(`Rust Host did not start. stderr=${stderr}`);
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-m06-android-e2e-'));
  const controlFile = path.join(dataDir, 'host-control.cmd');
  const statusFile = path.join(dataDir, 'host-status.json');
  const HOST_PORT = 48627;

  let hostProc = null;
  let cdp = null;
  let bootedHere = false;

  const evidence = {
    startedAt: new Date().toISOString(),
    tauriExe: TAURI_EXE,
    apkPath: APK_PATH,
    emulator: AVD_NAME,
    steps: {},
    screenshots: [],
  };

  try {
    bootedHere = await ensureEmulatorBooted();
    adb(['shell', 'settings put system accelerometer_rotation 0'], true);
    adb(['shell', 'settings put system user_rotation 0'], true);

    const h1 = await startRustHost(dataDir, HOST_PORT);
    hostProc = h1.proc;
    const hostId = h1.status.hostId;
    assert.ok(hostId);

    adb(['install', '-r', '-d', APK_PATH]);
    const pkg = adb(['shell', 'pm list packages com.losslessplayer.android']).includes('.debug')
      ? 'com.losslessplayer.android.debug'
      : 'com.losslessplayer.android';
    adb(['shell', 'pm', 'clear', pkg]);
    await sleep(300);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.POST_NOTIFICATIONS'], true);
    await sleep(200);
    adb(['shell', 'am', 'start', '-W', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);
    await sleep(2000);

    cdp = await attachAndroidWebView(HOST_PORT, pkg);
    await cdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectEnrollFromPairingPayload) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);

    // 1. Pair with Rust Host
    const qrPayload = {
      ...h1.status.qrPayload,
      endpoints: [{ transport: 'lan-https', address: '127.0.0.1', port: HOST_PORT }],
    };
    const paired = await cdp.evalJs(`window.losslessApi.connectEnrollFromPairingPayload({ rawPayload: ${JSON.stringify(JSON.stringify(qrPayload))}, deviceName: 'QA-Emulator-M06' })`);
    assert.equal(paired.status, 'connected');
    evidence.steps.pairing = { pass: true, hostId, status: paired.status };

    // 2. Load Catalog (FLAC + ALAC)
    const tracksRes = await cdp.evalJs(`window.losslessApi.connectListRemoteTracks({ hostId: ${JSON.stringify(hostId)}, offset: 0, limit: 50 })`);
    const items = tracksRes.items || [];
    const isValid = (t) => !/corrupt|invalid|broken/i.test(`${t.title || ''} ${t.fileName || ''}`);
    const flac = items.find((t) => isValid(t) && (String(t.codec || '').toUpperCase() === 'FLAC' || String(t.fileName || '').toLowerCase().endsWith('.flac')));
    const alac = items.find((t) => isValid(t) && (String(t.codec || '').toUpperCase() === 'ALAC' || String(t.fileName || '').toLowerCase().endsWith('.m4a')));
    assert.ok(flac && alac, `Expected FLAC & ALAC fixtures, got ${items.length} items`);
    evidence.steps.catalog = { pass: true, total: items.length, flacId: flac.trackId, alacId: alac.trackId };

    // 3. R01 Stress: 20x disconnect / reconnect + zero auto-reconnect after explicit disconnect
    for (let i = 0; i < 20; i++) {
      const d = await cdp.evalJs(`window.losslessApi.connectDisconnectClient()`);
      assert.equal(d.status, 'disconnected', `Disconnect failed at cycle ${i}`);
      if (i === 0) {
        // Simulate network bounce while explicitly disconnected
        await cdp.evalJs(`window.dispatchEvent(new Event('online'))`);
        await sleep(800);
        const stillDisc = await cdp.evalJs(`window.losslessApi.connectGetClientSnapshot()`);
        assert.equal(stillDisc.status, 'disconnected', 'Auto-reconnected after explicit disconnect!');
      }
      const r = await cdp.evalJs(`window.losslessApi.connectToRememberedHost(${JSON.stringify(hostId)})`);
      assert.equal(r.status, 'connected', `Reconnect failed at cycle ${i}`);
    }
    const auditFile = path.join(dataDir, 'host-audit.json');
    if (fs.existsSync(auditFile)) fs.unlinkSync(auditFile);
    fs.writeFileSync(controlFile, JSON.stringify({ action: 'audit' }));
    let auditAfter20 = null;
    for (let k = 0; k < 20; k++) {
      if (fs.existsSync(auditFile)) {
        try { auditAfter20 = JSON.parse(fs.readFileSync(auditFile, 'utf8')); break; } catch {}
      }
      await sleep(150);
    }
    const pairedDevices = (auditAfter20?.status?.devices || []).filter((d) => d.deviceName === 'QA-Emulator-M06');
    assert.equal(pairedDevices.length, 1, `Duplicate device created! count=${pairedDevices.length}`);
    evidence.steps.reconnectStress20x = { pass: true, cycles: 20, zeroAutoReconnectAfterDisconnect: true, pairedDeviceCount: pairedDevices.length };

    // 4. Switch to Host source on Home (wait for sync) & capture Home + start UI playback + MiniPlayer
    await sleep(1200);
    await cdp.evalJs(`(() => {
      const sel = document.querySelector('[data-testid="library-source-picker"] select, select[aria-label*="nguồn"], select');
      if (sel && sel.options.length > 1) {
        sel.selectedIndex = 1;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await sleep(1500);
    evidence.screenshots.push({ name: '01-android-home.png', bytes: captureAdbPng(path.join(SHOT_DIR, '01-android-home.png')) });

    // Start UI-backed playback so MiniPlayer & NowPlaying have full TrackRecord + Media3 stream
    const uiPlayed = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="home-featured-play-btn"]');
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    await sleep(1600);
    if (!uiPlayed) {
      // Fallback: navigate to library and click first track
      await cdp.evalJs(`document.querySelector('[data-testid="mobile-nav-library"]')?.click()`);
      await sleep(1000);
      await cdp.evalJs(`document.querySelector('[data-testid^="library-track-row"]')?.click()`);
      await sleep(1600);
    }

    // Also verify explicit FLAC & ALAC Media3 streaming + 100 ops
    const flacCompositeId = `remote::${hostId}::${flac.trackId}`;
    const alacCompositeId = `remote::${hostId}::${alac.trackId}`;
    const flacUri = `https://127.0.0.1:${HOST_PORT}/api/v1/stream/${flac.trackId}`;
    const alacUri = `https://127.0.0.1:${HOST_PORT}/api/v1/stream/${alac.trackId}`;

    await androidBridgeCall(cdp, 'playQueue', {
      tracks: [
        { id: flacCompositeId, title: flac.title, artist: flac.artist, album: flac.album, durationMs: flac.durationMs, sourceType: 'CONNECT', uri: flacUri },
        { id: alacCompositeId, title: alac.title, artist: alac.artist, album: alac.album, durationMs: alac.durationMs, sourceType: 'CONNECT', uri: alacUri },
      ],
      startIndex: 0,
      autoPlay: true,
    });
    await sleep(1500);
    const flacState = await androidBridgeCall(cdp, 'getPlaybackState', {});
    assert.equal(flacState.isPlaying, true, 'FLAC not playing: ' + JSON.stringify(flacState));
    assert.ok(flacState.positionMs > 150, 'FLAC position did not advance');

    await androidBridgeCall(cdp, 'seekTo', { positionMs: 1200 });
    await sleep(600);
    await androidBridgeCall(cdp, 'nextTrack', {});
    await sleep(1400);
    const alacState = await androidBridgeCall(cdp, 'getPlaybackState', {});
    assert.equal(alacState.currentTrack?.id, alacCompositeId);
    assert.ok(alacState.positionMs > 150, 'ALAC position did not advance');
    evidence.steps.flacAlacStreaming = { pass: true, flacPosMs: flacState.positionMs, alacPosMs: alacState.positionMs };

    // Live Host IP/SAN refresh while connected & playing
    fs.writeFileSync(controlFile, 'REFRESH_NET:192.168.0.188');
    await sleep(800);
    const stAfterRefresh = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
    assert.ok(stAfterRefresh.certSanIps.includes('192.168.0.188'));
    evidence.steps.liveSanRefresh = { pass: true, certSanIps: stAfterRefresh.certSanIps };

    evidence.screenshots.push({ name: '02-android-miniplayer.png', bytes: captureAdbPng(path.join(SHOT_DIR, '02-android-miniplayer.png')) });

    // 5. 100x Play/Seek/Next/Prev ops
    for (let i = 0; i < 25; i++) {
      await androidBridgeCall(cdp, 'seekTo', { positionMs: ((i % 5) + 1) * 400 });
      await androidBridgeCall(cdp, 'nextTrack', {});
      await androidBridgeCall(cdp, 'prevTrack', {});
      await androidBridgeCall(cdp, 'getPlaybackState', {});
    }
    evidence.steps.playbackStress100Ops = { pass: true, ops: 100 };

    // 6. Open Now Playing -> Standard Portrait -> Focus Vinyl (Lyrics OFF & ON) -> Orbital -> Standard Landscape
    const openedNp = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="mini-player-title"]')?.closest('button');
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    assert.equal(openedNp, true, 'MiniPlayer not visible to open NowPlaying');
    await sleep(900);
    evidence.screenshots.push({ name: '03-android-standard-portrait.png', bytes: captureAdbPng(path.join(SHOT_DIR, '03-android-standard-portrait.png')) });

    // Switch to Focus Vinyl
    const clickedFocus = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="btn-mode-focus"]');
      if (!btn) return false;
      btn.click();
      return true;
    })()`);
    assert.equal(clickedFocus, true, 'btn-mode-focus not found on NowPlaying');
    await sleep(1000);
    const discBeforeLyrics = await cdp.evalJs(`(() => {
      const v = document.querySelector('[data-testid="mobile-focus-vinyl-view"]');
      const d = document.querySelector('[data-testid="mobile-focus-disc-anchor"]')?.getBoundingClientRect();
      const s = document.querySelector('[data-testid="mobile-focus-arc-spectrum"]');
      return { viewMounted: Boolean(v), discW: d?.width ?? 0, discH: d?.height ?? 0, discTop: d?.top ?? 0, specMounted: Boolean(s) };
    })()`);
    assert.equal(discBeforeLyrics.viewMounted, true, 'MobileFocusVinylView not mounted');
    assert.equal(discBeforeLyrics.specMounted, true, 'Focus arc spectrum not mounted before lyrics: ' + JSON.stringify(discBeforeLyrics));
    evidence.screenshots.push({ name: '04-android-focus-vinyl-lyrics-off.png', bytes: captureAdbPng(path.join(SHOT_DIR, '04-android-focus-vinyl-lyrics-off.png')) });

    // Toggle Lyrics ON in Focus Vinyl -> assert disc size/position UNCHANGED and spectrum STILL MOUNTED!
    await cdp.evalJs(`document.querySelector('[data-testid="focus-mobile-lyrics"]')?.click()`);
    await sleep(700);
    const discAfterLyrics = await cdp.evalJs(`(() => {
      const d = document.querySelector('[data-testid="mobile-focus-disc-anchor"]')?.getBoundingClientRect();
      const s = document.querySelector('[data-testid="mobile-focus-arc-spectrum"]');
      const l = document.querySelector('[data-testid="mobile-focus-lyrics-region"]')?.getBoundingClientRect();
      const p = document.querySelector('[data-testid="mobile-focus-curved-progress"]')?.getBoundingClientRect();
      return { discW: d?.width ?? 0, discH: d?.height ?? 0, discTop: d?.top ?? 0, specMounted: Boolean(s), lyricsTop: l?.top ?? 0 };
    })()`);
    assert.equal(discAfterLyrics.specMounted, true, 'Focus arc spectrum unmounted when lyrics opened!');
    assert.equal(Math.round(discAfterLyrics.discW), Math.round(discBeforeLyrics.discW), 'Focus disc width changed on lyrics open!');
    assert.equal(Math.round(discAfterLyrics.discTop), Math.round(discBeforeLyrics.discTop), 'Focus disc top changed on lyrics open!');
    evidence.steps.focusLyricsVisualizerDecoupled = { pass: true, discBeforeLyrics, discAfterLyrics };
    evidence.screenshots.push({ name: '05-android-focus-vinyl-lyrics-on.png', bytes: captureAdbPng(path.join(SHOT_DIR, '05-android-focus-vinyl-lyrics-on.png')) });

    // Switch to Orbital
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-orbital"]')?.click()`);
    await sleep(900);
    evidence.screenshots.push({ name: '06-android-orbital.png', bytes: captureAdbPng(path.join(SHOT_DIR, '06-android-orbital.png')) });

    // Switch back to Standard & rotate to Landscape
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-standard"]')?.click()`);
    await sleep(500);
    adb(['shell', 'settings put system user_rotation 1']);
    await sleep(1200);
    evidence.screenshots.push({ name: '07-android-standard-landscape.png', bytes: captureAdbPng(path.join(SHOT_DIR, '07-android-standard-landscape.png')) });
    adb(['shell', 'settings put system user_rotation 0']);
    await sleep(900);

    // 7. Revoke check
    const devId = pairedDevices[0].deviceId;
    fs.writeFileSync(controlFile, `REVOKE:${devId}`);
    await sleep(900);
    const snapAfterRevoke = await cdp.evalJs(`window.losslessApi.connectGetClientSnapshot()`);
    assert.ok(
      snapAfterRevoke.status !== 'connected' && snapAfterRevoke.lastErrorCode === 'AUTH_REVOKED',
      `Revoke did not block client access: ${JSON.stringify(snapAfterRevoke)}`,
    );
    evidence.steps.revoke = { pass: true, status: snapAfterRevoke.status, lastErrorCode: snapAfterRevoke.lastErrorCode };

    evidence.finishedAt = new Date().toISOString();
    fs.writeFileSync(OUT_JSON, JSON.stringify(evidence, null, 2));
    console.log('M05-M06 ANDROID E2E & VISUAL PASS:', JSON.stringify(evidence, null, 2));
  } finally {
    if (cdp) cdp.close();
    killProc(hostProc);
    if (bootedHere) adb(['emu', 'kill'], true);
  }
}

main().catch((err) => {
  console.error('M05-M06 ANDROID E2E FAILED:', err);
  process.exit(1);
});
