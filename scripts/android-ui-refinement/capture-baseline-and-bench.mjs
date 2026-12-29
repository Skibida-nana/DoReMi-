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
const OUT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'android-ui-refinement');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots', 'before');
const OUT_JSON = path.join(OUT_DIR, 'evidence', 'baseline-metrics.json');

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
      const p = new Promise((res, rej) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          rej(new Error('CDP evalJs timeout (15s)'));
        }, 15000);
        pending.set(id, {
          res: (v) => { clearTimeout(timer); res(v); },
          rej: (e) => { clearTimeout(timer); rej(e); },
        });
      });
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
      const r = await p;
      if (r?.exceptionDetails) throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails));
      return r?.result?.value;
    },
    async cdpCall(method, params = {}) {
      const id = idSeq++;
      const p = new Promise((res, rej) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          rej(new Error(`CDP ${method} timeout (15s)`));
        }, 15000);
        pending.set(id, {
          res: (v) => { clearTimeout(timer); res(v); },
          rej: (e) => { clearTimeout(timer); rej(e); },
        });
      });
      ws.send(JSON.stringify({ id, method, params }));
      return p;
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
    const id = 'base_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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
  body.writeUInt32BE(3, off); off += 4; // Front Cover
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
  // Parse FLAC metadata blocks after 'fLaC' (4 bytes)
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
    if (type !== 4 && type !== 6) {
      blocks.push({ type, data });
    }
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
        ALBUMARTIST: artists[albumIdx],
        TRACKNUMBER: String(((i - 1) % 8) + 1),
      },
      covers[albumIdx],
    );
  }
}

async function startRustHost(dataDir, fixturesDir, port) {
  const statusFile = path.join(dataDir, 'host-status.json');
  if (fs.existsSync(statusFile)) fs.unlinkSync(statusFile);
  const proc = spawn(
    TAURI_EXE,
    ['--headless-host', `--host-port=${port}`, `--data-dir=${dataDir}`, `--fixtures-dir=${fixturesDir}`, '--host-fixtures-only'],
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

function parseGfxInfo(raw) {
  const totalFrames = Number(raw.match(/Total frames rendered:\s*(\d+)/)?.[1] ?? 0);
  const jankyFrames = Number(raw.match(/Janky frames:\s*(\d+)/)?.[1] ?? 0);
  const p50 = Number(raw.match(/50th percentile:\s*(\d+)ms/)?.[1] ?? 0);
  const p90 = Number(raw.match(/90th percentile:\s*(\d+)ms/)?.[1] ?? 0);
  const p95 = Number(raw.match(/95th percentile:\s*(\d+)ms/)?.[1] ?? 0);
  const p99 = Number(raw.match(/99th percentile:\s*(\d+)ms/)?.[1] ?? 0);
  return { totalFrames, jankyFrames, jankyPct: totalFrames > 0 ? Number(((jankyFrames / totalFrames) * 100).toFixed(2)) : 0, p50Ms: p50, p90Ms: p90, p95Ms: p95, p99Ms: p99 };
}

function parseMemInfo(raw) {
  const totalPssKb = Number(raw.match(/TOTAL PSS:\s*(\d+)/)?.[1] ?? raw.match(/TOTAL\s+(\d+)/)?.[1] ?? 0);
  return { totalPssKb, totalPssMb: Number((totalPssKb / 1024).toFixed(2)) };
}

async function measureGeometry(cdp) {
  return cdp.evalJs(`(() => {
    const cs = getComputedStyle(document.documentElement);
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
    };
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      dpr: window.devicePixelRatio,
      fontSize: cs.fontSize,
      safeAreaTop: cs.getPropertyValue('--safe-area-top').trim(),
      safeAreaBottom: cs.getPropertyValue('--safe-area-bottom').trim(),
      safeAreaLeft: cs.getPropertyValue('--safe-area-left').trim(),
      safeAreaRight: cs.getPropertyValue('--safe-area-right').trim(),
      theme: document.documentElement.dataset.theme || '',
      viewportFamily: document.documentElement.dataset.viewportFamily || '',
      nowPlayingLayout: rect('[data-testid="now-playing-standard-layout"]'),
      nowPlayingArtwork: rect('[data-testid="now-playing-hero-artwork"]'),
      nowPlayingRightZone: rect('[data-testid="now-playing-right-zone"]'),
      waveformSeekbar: rect('[data-testid="mini-player-waveform-seek"]'),
      standardTitle: rect('[data-testid="standard-mobile-title"]'),
      standardTransport: rect('[data-testid="standard-mobile-transport"]'),
      standardPlayPause: rect('[data-testid="standard-mobile-play-pause"]'),
      standardPrev: rect('[data-testid="standard-mobile-prev"]'),
      focusDiscAnchor: rect('[data-testid="mobile-focus-disc-anchor"]'),
      focusArcSpectrum: rect('[data-testid="mobile-focus-arc-spectrum"]'),
      focusCurvedProgress: rect('[data-testid="mobile-focus-curved-progress"]'),
      miniPlayerWrapper: rect('[data-testid="mini-player-wrapper"]'),
      miniPlayerRegion: rect('[aria-label="Trình phát thu gọn"]'),
      miniPlayerArtwork: rect('[data-testid="mini-player-artwork"]'),
      miniPlayerPrev: rect('[data-testid="mini-player-prev-btn"]'),
      miniPlayerPlayPause: rect('[data-testid="mini-player-play-pause-btn"]'),
      miniPlayerNext: rect('[data-testid="mini-player-next-btn"]'),
      bottomNav: rect('[data-testid="mobile-bottom-nav"]'),
      backToTopBtn: rect('[data-testid="library-back-to-top-btn"]'),
    };
  })()`);
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-android-ref-base-'));
  const expandedFixturesDir = path.join(dataDir, 'fixtures');
  buildExpandedFixtures(expandedFixturesDir);
  const HOST_PORT = 48631;

  let hostProc = null;
  let cdp = null;
  let bootedHere = false;

  const report = {
    capturedAt: new Date().toISOString(),
    apkPath: APK_PATH,
    emulator: AVD_NAME,
    deviceInfo: {},
    viewports: {},
    geometry: {},
    scrollToTopAudit: {},
    artworkBenchmark: {},
    screenshots: [],
  };

  try {
    bootedHere = await ensureEmulatorBooted();
    adb(['shell', 'wm size reset'], true);
    adb(['shell', 'wm density reset'], true);
    adb(['shell', 'settings put system accelerometer_rotation 0'], true);
    adb(['shell', 'settings put system user_rotation 0'], true);

    report.deviceInfo = {
      wmSize: adb(['shell', 'wm size'], true),
      wmDensity: adb(['shell', 'wm density'], true),
      androidRelease: adb(['shell', 'getprop ro.build.version.release'], true),
      sdkInt: adb(['shell', 'getprop ro.build.version.sdk'], true),
      model: adb(['shell', 'getprop ro.product.model'], true),
    };

    const h1 = await startRustHost(dataDir, expandedFixturesDir, HOST_PORT);
    hostProc = h1.proc;
    const hostId = h1.status.hostId;
    assert.ok(hostId);

    adb(['install', '-r', '-d', APK_PATH]);
    const pkg = 'com.losslessplayer.android.debug';
    adb(['shell', 'pm', 'clear', pkg]);
    await sleep(300);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.POST_NOTIFICATIONS'], true);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.READ_MEDIA_AUDIO'], true);
    adb(['shell', 'pm', 'grant', pkg, 'android.permission.READ_EXTERNAL_STORAGE'], true);

    // Push 40 tagged+artwork FLAC fixtures to /sdcard/Music/NotQaBench/ and index via MediaStore
    adb(['shell', 'rm -rf /sdcard/Music/NotQaBench && mkdir -p /sdcard/Music/NotQaBench'], true);
    adb(['push', expandedFixturesDir, '/sdcard/Music/NotQaBench/']);
    adb(['shell', 'for f in /sdcard/Music/NotQaBench/fixtures/*.flac /sdcard/Music/NotQaBench/*.flac; do [ -f "$f" ] && am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$f" >/dev/null 2>&1; done'], true);
    await sleep(2500);

    adb(['shell', 'am', 'start', '-W', '-n', `${pkg}/com.losslessplayer.android.MainActivity`]);
    await sleep(2200);

    cdp = await attachAndroidWebView(HOST_PORT, pkg);
    await cdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectEnrollFromPairingPayload) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi timeout'); })()`);

    const qrPayload = {
      ...h1.status.qrPayload,
      endpoints: [{ transport: 'lan-https', address: '127.0.0.1', port: HOST_PORT }],
    };
    const paired = await cdp.evalJs(`window.losslessApi.connectEnrollFromPairingPayload({ rawPayload: ${JSON.stringify(JSON.stringify(qrPayload))}, deviceName: 'Baseline-QA-Phone' })`);
    assert.equal(paired.status, 'connected');
    await androidBridgeCall(cdp, 'scanLibrary', {});
    await sleep(2500);
    await cdp.evalJs(`localStorage.setItem('doremi_library_source_v1', '"local"')`);

    // Reload WebView so libraryStore hydrates the 40 local FLAC tracks
    await cdp.cdpCall('Page.reload', { ignoreCache: false });
    await sleep(2200);
    await cdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectGetClientSnapshot) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi reload timeout'); })()`);

    // Navigate to Library and wait until >= 20 track rows are rendered
    await cdp.evalJs(`document.querySelector('[data-testid="mobile-nav-library"]')?.click()`);
    const rowCount = await cdp.evalJs(`(async () => {
      for (let i = 0; i < 40; i++) {
        const rows = document.querySelectorAll('[data-testid^="library-track-row"]');
        if (rows.length >= 20) return rows.length;
        if (i === 10) document.querySelector('[data-testid="source-hub-local"]')?.click();
        await new Promise(r => setTimeout(r, 300));
      }
      return document.querySelectorAll('[data-testid^="library-track-row"]').length;
    })()`);
    if (rowCount < 20) {
      const diag = await cdp.evalJs(`JSON.stringify({
        hubText: document.querySelector('[data-testid="library-source-hub"]')?.innerText,
        lsSource: localStorage.getItem('doremi_library_source_v1'),
        pageText: document.querySelector('main')?.innerText?.slice(0, 300)
      })`);
      throw new Error(`Expected >=20 library rows after scan, got ${rowCount}. diag=${diag}`);
    }
    await sleep(800);
    await cdp.evalJs(`document.querySelector('[data-testid^="library-track-row"]')?.click()`);
    await sleep(2000);

    // Library + MiniPlayer Portrait
    report.geometry.libraryPortrait = await measureGeometry(cdp);
    report.screenshots.push({ name: '09-library-miniplayer-portrait.png', bytes: captureAdbPng(path.join(SHOT_DIR, '09-library-miniplayer-portrait.png')) });

    // Scroll-to-Top baseline audit + Artwork scroll benchmark
    adb(['shell', 'dumpsys gfxinfo ' + pkg + ' reset'], true);
    const scrollAudit = await cdp.evalJs(`(async () => {
      const main = document.querySelector('main');
      if (!main) return { error: 'no main' };
      const maxScroll = main.scrollHeight - main.clientHeight;
      const vh = main.clientHeight;
      const imgsBefore = Array.from(document.querySelectorAll('img')).length;
      const perfBefore = performance.getEntriesByType('resource').filter(e => e.name.includes('artwork')).length;

      // Scroll to 1.3x viewport height (mid-list)
      const midTarget = Math.min(maxScroll - 100, Math.round(vh * 1.3));
      main.scrollTo({ top: midTarget, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 450));
      const midBtn = document.querySelector('[data-testid="library-back-to-top-btn"]');
      const midRect = midBtn ? midBtn.getBoundingClientRect() : null;
      const midState = {
        scrollTop: Math.round(main.scrollTop),
        clientHeight: vh,
        scrollHeight: main.scrollHeight,
        btnMounted: Boolean(midBtn),
        btnTop: midRect ? Math.round(midRect.top) : null,
        btnBottom: midRect ? Math.round(midRect.bottom) : null,
        inViewport: midRect ? (midRect.top >= 0 && midRect.bottom <= window.innerHeight) : false,
      };
      return { maxScroll, vh, imgsBefore, perfBefore, midState };
    })()`);
    report.screenshots.push({ name: '10-library-scroll-mid.png', bytes: captureAdbPng(path.join(SHOT_DIR, '10-library-scroll-mid.png')) });

    // Scroll to bottom to verify where BackToTop actually sits
    const bottomAudit = await cdp.evalJs(`(async () => {
      const main = document.querySelector('main');
      main.scrollTo({ top: main.scrollHeight, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 450));
      const btn = document.querySelector('[data-testid="library-back-to-top-btn"]');
      const rect = btn ? btn.getBoundingClientRect() : null;
      const imgs = Array.from(document.querySelectorAll('img'));
      const artworkUrls = imgs.map(i => i.src).filter(s => s.includes('artwork'));
      const uniqueArtworkUrls = new Set(artworkUrls).size;
      const perfArtwork = performance.getEntriesByType('resource').filter(e => e.name.includes('artwork'));
      const durations = perfArtwork.map(e => Math.round(e.duration)).sort((a,b) => a - b);
      const p50 = durations.length ? durations[Math.floor(durations.length * 0.5)] : 0;
      const p95 = durations.length ? durations[Math.floor(durations.length * 0.95)] : 0;
      const totalBytes = perfArtwork.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), 0);

      // Scroll back up to measure warm scroll
      main.scrollTo({ top: 0, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      main.scrollTo({ top: main.scrollHeight, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      const perfAfterWarm = performance.getEntriesByType('resource').filter(e => e.name.includes('artwork')).length;

      return {
        bottomState: {
          scrollTop: Math.round(main.scrollTop),
          btnMounted: Boolean(btn),
          btnTop: rect ? Math.round(rect.top) : null,
          btnBottom: rect ? Math.round(rect.bottom) : null,
          inViewport: rect ? (rect.top >= 0 && rect.bottom <= window.innerHeight) : false,
        },
        artworkPerf: {
          imgCount: imgs.length,
          artworkImgCount: artworkUrls.length,
          uniqueArtworkUrls,
          resourceEntriesCold: perfArtwork.length,
          resourceEntriesAfterWarmScroll: perfAfterWarm,
          p50Ms: p50,
          p95Ms: p95,
          totalTransferBytes: totalBytes,
        }
      };
    })()`);
    report.screenshots.push({ name: '11-library-scroll-bottom.png', bytes: captureAdbPng(path.join(SHOT_DIR, '11-library-scroll-bottom.png')) });
    report.scrollToTopAudit = { ...scrollAudit, ...bottomAudit.bottomState };

    // Explicit LAN Host 40-track Artwork Benchmark (Cold pass + Warm pass)
    const lanArtworkBench = await cdp.evalJs(`(async () => {
      const hostId = ${JSON.stringify(hostId)};
      async function runPass(tag) {
        const div = document.createElement('div');
        div.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:200px;overflow:hidden;';
        document.body.appendChild(div);
        const startAll = performance.now();
        const latencies = [];
        let okCount = 0;
        let errCount = 0;
        await Promise.all(Array.from({ length: 40 }, (_, i) => new Promise((res) => {
          const t0 = performance.now();
          const img = document.createElement('img');
          img.onload = () => { okCount++; latencies.push(Math.round(performance.now() - t0)); res(); };
          img.onerror = () => { errCount++; latencies.push(Math.round(performance.now() - t0)); res(); };
          const ak = 'album-' + Math.floor(i / 8);
          img.src = 'https://appassets.androidplatform.net/connect-artwork/' + hostId + '/m05-fixture-' + (i + 1) + '?size=thumb&ak=' + ak;
          div.appendChild(img);
        })));
        const totalMs = Math.round(performance.now() - startAll);
        div.remove();
        latencies.sort((a, b) => a - b);
        const p50 = latencies.length ? latencies[Math.floor(latencies.length * 0.5)] : 0;
        const p95 = latencies.length ? latencies[Math.floor(latencies.length * 0.95)] : 0;
        const firstMs = latencies.length ? latencies[0] : 0;
        const entries = performance.getEntriesByType('resource').filter((e) => e.name.includes('connect-artwork'));
        const bytes = entries.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), 0);
        return { tag, okCount, errCount, totalMs, firstMs, p50Ms: p50, p95Ms: p95, resourceCount: entries.length, bytesTransferred: bytes };
      }
      const cold = await runPass('cold');
      const warm = await runPass('warm');
      return { cold, warm };
    })()`);

    report.artworkBenchmark = {
      ...bottomAudit.artworkPerf,
      lanHost40Tracks: lanArtworkBench,
      gfxinfo: parseGfxInfo(adb(['shell', 'dumpsys gfxinfo ' + pkg], true)),
      meminfo: parseMemInfo(adb(['shell', 'dumpsys meminfo ' + pkg], true)),
    };

    // Open Now Playing (Portrait Dark)
    const openedNp = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-testid="mini-player-title"]')?.closest('button');
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    assert.equal(openedNp, true, 'MiniPlayer failed to open Now Playing');
    await sleep(1000);
    const npArtVisible = await cdp.evalJs(`Boolean(document.querySelector('[data-testid="now-playing-hero-artwork"]'))`);
    assert.equal(npArtVisible, true, 'Now Playing hero artwork not visible!');
    report.geometry.nowPlayingPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '01-now-playing-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '01-now-playing-portrait-dark.png')) });

    // Switch to Light Theme
    await cdp.evalJs(`(() => {
      document.documentElement.dataset.theme = 'light';
    })()`);
    await sleep(500);
    report.screenshots.push({ name: '02-now-playing-portrait-light.png', bytes: captureAdbPng(path.join(SHOT_DIR, '02-now-playing-portrait-light.png')) });

    // Focus Vinyl Portrait Light & Dark
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-focus"]')?.click()`);
    await sleep(800);
    report.screenshots.push({ name: '05-focus-vinyl-portrait-light.png', bytes: captureAdbPng(path.join(SHOT_DIR, '05-focus-vinyl-portrait-light.png')) });
    await cdp.evalJs(`document.documentElement.dataset.theme = 'dark'`);
    await sleep(500);
    report.geometry.focusVinylPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '04-focus-vinyl-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '04-focus-vinyl-portrait-dark.png')) });

    // Orbital Portrait Dark
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-orbital"]')?.click()`);
    await sleep(800);
    report.geometry.orbitalPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '07-orbital-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '07-orbital-portrait-dark.png')) });

    // Rotate to Landscape & capture Standard / Focus / Orbital / Home
    adb(['shell', 'settings put system user_rotation 1']);
    await sleep(1200);
    report.geometry.orbitalLandscapeDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '08-orbital-landscape-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '08-orbital-landscape-dark.png')) });

    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-focus"]')?.click()`);
    await sleep(800);
    report.geometry.focusVinylLandscapeDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '06-focus-vinyl-landscape-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '06-focus-vinyl-landscape-dark.png')) });

    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-standard"]')?.click()`);
    await sleep(800);
    report.geometry.nowPlayingLandscapeDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '03-now-playing-landscape-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '03-now-playing-landscape-dark.png')) });

    // Navigate back to Home in Landscape to check MiniPlayer overlap
    await cdp.evalJs(`document.querySelector('[data-testid="now-playing-back-btn"], button[aria-label*="Quay"]')?.click()`);
    await sleep(700);
    await cdp.evalJs(`document.querySelector('[data-testid="nav-home"]')?.click()`);
    await sleep(800);
    report.geometry.homeLandscape = await measureGeometry(cdp);
    report.screenshots.push({ name: '12-home-miniplayer-landscape.png', bytes: captureAdbPng(path.join(SHOT_DIR, '12-home-miniplayer-landscape.png')) });

    // Test multi-viewport profiles (Small Portrait 720x1280@320, Honor X9e Pro-like 1200x2652@480, Large 1080x2340@400)
    adb(['shell', 'settings put system user_rotation 0']);
    await sleep(600);
    await cdp.evalJs(`document.querySelector('[data-testid="mini-player-title"]')?.closest('button')?.click()`);
    await sleep(700);
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-standard"]')?.click()`);
    await sleep(500);

    for (const vp of [
      { key: 'small_360x640', width: 360, height: 640, dpr: 2 },
      { key: 'honor_x9e_400x884', width: 400, height: 871, dpr: 3.2 },
      { key: 'large_432x936', width: 432, height: 936, dpr: 2.5 },
    ]) {
      await cdp.cdpCall('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.dpr,
        mobile: true,
      });
      await sleep(500);
      report.viewports[vp.key] = await measureGeometry(cdp);
    }
    await cdp.cdpCall('Emulation.clearDeviceMetricsOverride');

    adb(['shell', 'wm size reset'], true);
    adb(['shell', 'wm density reset'], true);
    await sleep(500);

    fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
    console.log('BASELINE CAPTURE & BENCHMARK COMPLETE:', JSON.stringify({
      deviceInfo: report.deviceInfo,
      scrollToTopAudit: report.scrollToTopAudit,
      artworkBenchmark: report.artworkBenchmark,
      screenshotsCount: report.screenshots.length,
    }, null, 2));
  } finally {
    adb(['shell', 'wm size reset'], true);
    adb(['shell', 'wm density reset'], true);
    adb(['shell', 'settings put system user_rotation 0'], true);
    if (cdp) cdp.close();
    killProc(hostProc);
    if (bootedHere) adb(['emu', 'kill'], true);
  }
}

main().catch((err) => {
  console.error('BASELINE CAPTURE FAILED:', err);
  process.exit(1);
});
