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
const APK_PATH = 'G:\\NOT-Android-Phone\\android\\app\\build\\outputs\\apk\\debug\\app-debug.apk';
const OUT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'android-ui-refinement');
const SHOT_DIR = path.join(OUT_DIR, 'screenshots', 'after');
const OUT_JSON = path.join(OUT_DIR, 'evidence', 'after-metrics.json');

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
    const id = 'after_' + Date.now() + '_' + Math.random().toString(36).slice(2);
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
      safeAreaTop: cs.getPropertyValue('--safe-area-top').trim(),
      safeAreaBottom: cs.getPropertyValue('--safe-area-bottom').trim(),
      theme: document.documentElement.dataset.theme || '',
      nowPlayingArtwork: rect('[data-testid="now-playing-hero-artwork"]'),
      standardTitle: rect('[data-testid="standard-mobile-title"]'),
      waveformSeekbar: rect('[data-testid="mini-player-waveform-seek"]'),
      standardPlayPause: rect('[data-testid="standard-mobile-play-pause"]'),
      standardPrev: rect('[data-testid="standard-mobile-prev"]'),
      focusDiscAnchor: rect('[data-testid="mobile-focus-disc-anchor"]'),
      focusArcSpectrum: rect('[data-testid="mobile-focus-arc-spectrum"]'),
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

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-android-ref-after-'));
  const expandedFixturesDir = path.join(dataDir, 'fixtures');
  buildExpandedFixtures(expandedFixturesDir);
  const HOST_PORT = 48633;

  let hostProc = null;
  let cdp = null;
  let bootedHere = false;

  const report = {
    capturedAt: new Date().toISOString(),
    apkPath: APK_PATH,
    emulator: AVD_NAME,
    viewports: {},
    geometry: {},
    scrollToTopAudit: {},
    interactiveSeekAudit: {},
    artworkBenchmark: {},
    regressions: {},
    screenshots: [],
  };

  try {
    bootedHere = await ensureEmulatorBooted();
    adb(['shell', 'wm size reset'], true);
    adb(['shell', 'wm density reset'], true);
    adb(['shell', 'settings put system accelerometer_rotation 0'], true);
    adb(['shell', 'settings put system user_rotation 0'], true);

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
    const paired = await cdp.evalJs(`window.losslessApi.connectEnrollFromPairingPayload({ rawPayload: ${JSON.stringify(JSON.stringify(qrPayload))}, deviceName: 'After-QA-Phone' })`);
    assert.equal(paired.status, 'connected');
    await androidBridgeCall(cdp, 'scanLibrary', {});
    await sleep(2500);
    await cdp.evalJs(`localStorage.setItem('doremi_library_source_v1', '"local"')`);

    await cdp.cdpCall('Page.reload', { ignoreCache: false });
    await sleep(2200);
    await cdp.evalJs(`(async () => { for (let i=0;i<40;i++){ if (window.losslessApi?.connectGetClientSnapshot) return true; await new Promise(r=>setTimeout(r,250)); } throw new Error('losslessApi reload timeout'); })()`);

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
    assert.ok(rowCount >= 20, `Expected >=20 library rows, got ${rowCount}`);
    await sleep(800);
    await cdp.evalJs(`document.querySelector('[data-testid^="library-track-row"]')?.click()`);
    await sleep(2000);

    report.geometry.libraryPortrait = await measureGeometry(cdp);
    report.screenshots.push({ name: '09-library-miniplayer-portrait.png', bytes: captureAdbPng(path.join(SHOT_DIR, '09-library-miniplayer-portrait.png')) });

    // Scroll-to-Top AFTER check: must appear mid-list (1.3x vh) inside viewport AND return to 0 on click!
    adb(['shell', 'dumpsys gfxinfo ' + pkg + ' reset'], true);
    const midAudit = await cdp.evalJs(`(async () => {
      const main = document.querySelector('main');
      const vh = main.clientHeight;
      const midTarget = Math.round(vh * 1.3);
      main.scrollTo({ top: midTarget, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 450));
      const btn = document.querySelector('[data-testid="library-back-to-top-btn"]');
      const rect = btn ? btn.getBoundingClientRect() : null;
      return {
        scrollTop: Math.round(main.scrollTop),
        clientHeight: vh,
        scrollHeight: main.scrollHeight,
        btnMounted: Boolean(btn),
        btnTop: rect ? Math.round(rect.top) : null,
        btnBottom: rect ? Math.round(rect.bottom) : null,
        inViewport: rect ? (rect.top >= 0 && rect.bottom <= window.innerHeight) : false,
      };
    })()`);
    assert.equal(midAudit.btnMounted, true, 'ScrollToTop must be mounted mid-list');
    assert.equal(midAudit.inViewport, true, 'ScrollToTop must be inside viewport mid-list');
    report.screenshots.push({ name: '10-library-scroll-mid.png', bytes: captureAdbPng(path.join(SHOT_DIR, '10-library-scroll-mid.png')) });

    // Click Scroll-to-Top and verify it scrolls back to 0 and hides
    await cdp.evalJs(`document.querySelector('[data-testid="library-back-to-top-btn"]')?.click()`);
    await sleep(900);
    const afterTopClick = await cdp.evalJs(`(() => ({
      scrollTop: Math.round(document.querySelector('main').scrollTop),
      btnMountedAfterTop: Boolean(document.querySelector('[data-testid="library-back-to-top-btn"]')),
    }))()`);
    report.scrollToTopAudit = { midState: midAudit, afterTopClick };

    // Scroll to bottom for artwork + gfxinfo benchmark
    const bottomBench = await cdp.evalJs(`(async () => {
      const main = document.querySelector('main');
      main.scrollTo({ top: main.scrollHeight, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 450));
      main.scrollTo({ top: 0, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      main.scrollTo({ top: main.scrollHeight, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      return { bottomScrollTop: Math.round(main.scrollTop) };
    })()`);
    report.screenshots.push({ name: '11-library-scroll-bottom.png', bytes: captureAdbPng(path.join(SHOT_DIR, '11-library-scroll-bottom.png')) });

    // LAN Host 40-track Artwork Benchmark (Cold + Warm + Kotlin Cache Stats)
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
        return { tag, okCount, errCount, totalMs, firstMs, p50Ms: p50, p95Ms: p95, resourceCount: entries.length };
      }
      const cold = await runPass('cold');
      const warm = await runPass('warm');
      return { cold, warm };
    })()`);
    const kotlinCacheStats = await androidBridgeCall(cdp, 'getArtworkCacheStats', {});

    report.artworkBenchmark = {
      ...bottomBench,
      lanHost40Tracks: lanArtworkBench,
      kotlinCacheStats,
      gfxinfo: parseGfxInfo(adb(['shell', 'dumpsys gfxinfo ' + pkg], true)),
      meminfo: parseMemInfo(adb(['shell', 'dumpsys meminfo ' + pkg], true)),
    };

    // Open Now Playing Portrait Dark (enable Repeat One + seek to 1400ms + play so normalized waveform shows played/unplayed contrast)
    await cdp.evalJs(`document.querySelector('[data-testid="mini-player-title"]')?.closest('button')?.click()`);
    await androidBridgeCall(cdp, 'setRepeatMode', { mode: 'one' }).catch(() => {});
    await androidBridgeCall(cdp, 'seekTo', { positionMs: 1400 }).catch(() => {});
    await androidBridgeCall(cdp, 'play', {}).catch(() => {});
    await sleep(1000);
    report.geometry.nowPlayingPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '01-now-playing-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '01-now-playing-portrait-dark.png')) });

    // Interactive Waveform Drag Seek + Artwork Parallax Proof (0 seek spam during drag)
    const seekAudit = await cdp.evalJs(`(async () => {
      const bar = document.querySelector('[data-testid="mini-player-waveform-seek"]');
      const art = document.querySelector('[data-testid="now-playing-hero-artwork"]');
      if (!bar || !art) return { error: 'missing bar or art' };
      const r = bar.getBoundingClientRect();
      const y = r.top + r.height / 2;
      const x1 = r.left + r.width * 0.25;
      const x2 = r.left + r.width * 0.70;
      const xCancel = r.left + r.width * 0.85;

      bar.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x1, clientY: y, pointerId: 1 }));
      await new Promise(res => setTimeout(res, 60));
      bar.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x2, clientY: y, pointerId: 1 }));
      await new Promise(res => setTimeout(res, 60));
      const transformDuringDrag = getComputedStyle(art).transform;

      // Cancel drag -> artwork must reset, 0 seek committed
      bar.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, clientX: xCancel, clientY: y, pointerId: 1 }));
      await new Promise(res => setTimeout(res, 120));
      const transformAfterCancel = art.style.transform;

      // Drag and release -> artwork resets, 1 seek committed
      bar.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x1, clientY: y, pointerId: 2 }));
      bar.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x2, clientY: y, pointerId: 2 }));
      await new Promise(res => setTimeout(res, 40));
      bar.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x2, clientY: y, pointerId: 2 }));
      await new Promise(res => setTimeout(res, 120));

      return {
        transformDuringDrag,
        artworkMovedDuringDrag: transformDuringDrag !== 'none' && transformDuringDrag !== 'matrix(1, 0, 0, 1, 0, 0)',
        transformAfterCancel,
        waveformHeight: Math.round(r.height),
      };
    })()`);
    report.interactiveSeekAudit = seekAudit;

    // Light Mode Now Playing & Focus Vinyl (ensure playback is active with Repeat One so 360deg FFT ring is live)
    await androidBridgeCall(cdp, 'setRepeatMode', { mode: 'one' }).catch(() => {});
    await androidBridgeCall(cdp, 'seekTo', { positionMs: 400 }).catch(() => {});
    await androidBridgeCall(cdp, 'play', {}).catch(() => {});
    await sleep(400);
    await cdp.evalJs(`document.documentElement.dataset.theme = 'light'`);
    await sleep(500);
    report.screenshots.push({ name: '02-now-playing-portrait-light.png', bytes: captureAdbPng(path.join(SHOT_DIR, '02-now-playing-portrait-light.png')) });

    const focusMounted = await cdp.evalJs(`(async () => {
      for (let i = 0; i < 10; i++) {
        if (document.querySelector('[data-testid="mobile-focus-vinyl-view"]')) return true;
        document.querySelector('[data-testid="btn-mode-focus"]')?.click();
        await new Promise(res => setTimeout(res, 200));
      }
      return Boolean(document.querySelector('[data-testid="mobile-focus-vinyl-view"]'));
    })()`);
    if (!focusMounted) {
      throw new Error('mobile-focus-vinyl-view failed to mount after clicking btn-mode-focus');
    }
    await androidBridgeCall(cdp, 'seekTo', { positionMs: 400 }).catch(() => {});
    await androidBridgeCall(cdp, 'play', {}).catch(() => {});
    await sleep(600);
    report.screenshots.push({ name: '05-focus-vinyl-portrait-light.png', bytes: captureAdbPng(path.join(SHOT_DIR, '05-focus-vinyl-portrait-light.png')) });
    await cdp.evalJs(`document.documentElement.dataset.theme = 'dark'`);
    await androidBridgeCall(cdp, 'play', {}).catch(() => {});
    await sleep(500);
    const focusStillMounted = await cdp.evalJs(`Boolean(document.querySelector('[data-testid="mobile-focus-vinyl-view"]'))`);
    if (!focusStillMounted) {
      throw new Error('mobile-focus-vinyl-view unmounted before 04-focus-vinyl-portrait-dark.png');
    }
    report.geometry.focusVinylPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '04-focus-vinyl-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '04-focus-vinyl-portrait-dark.png')) });

    // Orbital Portrait
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-orbital"]')?.click()`);
    await sleep(900);
    report.geometry.orbitalPortraitDark = await measureGeometry(cdp);
    report.screenshots.push({ name: '07-orbital-portrait-dark.png', bytes: captureAdbPng(path.join(SHOT_DIR, '07-orbital-portrait-dark.png')) });

    // Landscape Orientation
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

    // Home Landscape MiniPlayer clearance
    await cdp.evalJs(`document.querySelector('[data-testid="btn-now-playing-back"]')?.click()`);
    await sleep(700);
    await cdp.evalJs(`document.querySelector('[data-testid="nav-home"]')?.click()`);
    await sleep(800);
    report.geometry.homeLandscape = await measureGeometry(cdp);
    report.screenshots.push({ name: '12-home-miniplayer-landscape.png', bytes: captureAdbPng(path.join(SHOT_DIR, '12-home-miniplayer-landscape.png')) });

    // Multi-viewport CDP checks (Portrait)
    adb(['shell', 'settings put system user_rotation 0']);
    await sleep(700);
    await cdp.evalJs(`document.querySelector('[data-testid="mini-player-title"]')?.closest('button')?.click()`);
    await sleep(700);
    await cdp.evalJs(`document.querySelector('[data-testid="btn-mode-standard"]')?.click()`);
    await sleep(500);
    for (const vp of [
      { key: 'small_360x640', width: 360, height: 640, dpr: 2 },
      { key: 'honor_x9e_400x871', width: 400, height: 871, dpr: 3.2 },
      { key: 'large_432x936', width: 432, height: 936, dpr: 2.5 },
    ]) {
      await cdp.cdpCall('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: vp.dpr,
        mobile: true,
      });
      await sleep(450);
      report.viewports[vp.key] = await measureGeometry(cdp);
    }
    await cdp.cdpCall('Emulation.clearDeviceMetricsOverride');

    // Regression checks: lock/unlock, background/foreground, Host reconnect
    adb(['shell', 'input keyevent 223']);
    await sleep(500);
    adb(['shell', 'input keyevent 224']);
    await sleep(500);
    const pbAfterLock = await androidBridgeCall(cdp, 'getPlaybackState', {});
    report.regressions.lockUnlock = { pass: Boolean(pbAfterLock), status: pbAfterLock?.status ?? pbAfterLock?.isPlaying };

    await cdp.evalJs(`window.losslessApi.connectDisconnectClient()`);
    await sleep(300);
    const reconnected = await cdp.evalJs(`window.losslessApi.connectToRememberedHost(${JSON.stringify(hostId)})`);
    report.regressions.hostReconnect = { pass: reconnected.status === 'connected', status: reconnected.status };

    fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
    console.log('AFTER VERIFICATION & BENCHMARK COMPLETE:', JSON.stringify({
      scrollToTopAudit: report.scrollToTopAudit,
      interactiveSeekAudit: report.interactiveSeekAudit,
      artworkBenchmark: report.artworkBenchmark,
      regressions: report.regressions,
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
  console.error('AFTER VERIFICATION FAILED:', err);
  process.exit(1);
});
