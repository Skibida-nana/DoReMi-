import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ADB = 'D:\\DEV_STORAGE\\Android\\SDK\\platform-tools\\adb.exe';
const SERIAL = 'emulator-5554';
const SHOT_DIR = 'G:\\Source code DoReMi\\docs\\not-2.0\\playback-lyrics-gesture-hotfix\\screenshots\\android';
const OUT_JSON = 'G:\\Source code DoReMi\\docs\\not-2.0\\playback-lyrics-gesture-hotfix\\android-emulator-qa.json';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args) {
  return execFileSync(ADB, ['-s', SERIAL, ...args], { encoding: 'utf8', timeout: 15000 }).trim();
}

function screencap(name) {
  const out = path.join(SHOT_DIR, name);
  const buf = execFileSync(ADB, ['-s', SERIAL, 'exec-out', 'screencap', '-p'], {
    maxBuffer: 16 * 1024 * 1024,
    timeout: 15000,
  });
  fs.writeFileSync(out, buf);
  return out;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.seq = 0;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  call(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJs(expression) {
    const res = await this.call('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS error: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
  const target = pages.find((p) => p.url && p.url.includes('index.html')) || pages[0];
  assert.ok(target?.webSocketDebuggerUrl, 'Missing WebView CDP target');

  const cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.connect();

  const wmSize = adb(['shell', 'wm', 'size']);
  const m = /(\d+)x(\d+)/.exec(wmSize);
  const screenW = m ? Number(m[1]) : 1080;
  const screenH = m ? Number(m[2]) : 2400;

  // 1. Trigger library scan if needed, navigate to Library, play first track with lyrics, open Now Playing
  const initInfo = await cdp.evalJs(`(async () => {
    const api = window.losslessApi;
    if (!api) return { error: 'no losslessApi' };
    let data = await api.getLibrarySnapshot();
    let tracks = Array.isArray(data?.tracks) ? data.tracks : [];
    if (tracks.length === 0) {
      await api.rescanLibrary();
      data = await api.getLibrarySnapshot();
      tracks = Array.isArray(data?.tracks) ? data.tracks : [];
    }
    const flac = tracks.find(t => (t.title || '').includes('02_r11') || (t.filePath || '').includes('02_r11')) || tracks[0];
    return { count: tracks.length, chosenId: flac?.id || null, chosenTitle: flac?.title || null };
  })()`);
  console.log('LIBRARY_INIT:', initInfo);
  assert.ok(initInfo.chosenId, 'No track found in Android library');

  // Navigate to Library via bottom nav text, save & verify LRC lyrics, play track & open Now Playing
  await cdp.evalJs(`(async () => {
    const btns = Array.from(document.querySelectorAll('button, a'));
    const navLib = btns.find(b => /thư viện|library/i.test(b.textContent || ''));
    if (navLib) navLib.click();
    await new Promise(r => setTimeout(r, 500));
    const api = window.losslessApi;
    const sampleLrc = "[00:00.50]Line 1 - Opening verse\\n[00:02.00]Line 2 - Second verse\\n[00:04.00]Line 3 - Chorus rising\\n[00:06.00]Line 4 - Center active line\\n[00:08.00]Line 5 - Following lyric\\n[00:10.00]Line 6 - Outro verse";
    await api.saveCustomLyrics(${JSON.stringify(initInfo.chosenId)}, 'lrc', sampleLrc);
    const lyr = await api.getTrackLyrics(${JSON.stringify(initInfo.chosenId)});
    window.__QA_LYRICS__ = lyr;
  })()`);
  await sleep(600);

  // Tap first track or trigger play via UI store if needed, then open Now Playing
  const lyricsCheck = await cdp.evalJs(`(() => {
    return window.__QA_LYRICS__;
  })()`);
  console.log('R05_LOCAL_LYRICS:', {
    source: lyricsCheck?.source,
    format: lyricsCheck?.format,
    timedCount: lyricsCheck?.timedLines?.length ?? 0,
  });
  assert.equal(lyricsCheck?.format, 'lrc', 'Expected local LRC lyrics to load');
  assert.ok((lyricsCheck?.timedLines?.length ?? 0) >= 4, 'Expected parsed timedLines');

  // Play track & open Now Playing from Library
  await cdp.evalJs(`(() => {
    const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
    const songRow = btns.find(b => (b.textContent || '').includes('track-01-flac')) || document.querySelector('[data-testid^="track-row-"], [data-track-id]');
    if (songRow) songRow.click();
  })()`);
  await sleep(900);
  await cdp.evalJs(`(() => {
    const mini = document.querySelector('[aria-label="Trình phát thu gọn"], [data-testid="mini-player"], [aria-label="Mở màn hình đang phát"]');
    if (mini) {
      const openBtn = mini.querySelector('button[aria-label*="Mở"], button') || mini;
      openBtn.click();
    }
  })()`);
  await sleep(900);

  // If opened in Orbital/Focus from persisted preference, swipe right via real ADB touch to reach Standard
  for (let s = 0; s < 2; s++) {
    const cur = await cdp.evalJs(`document.querySelector('[data-testid="now-playing-screen"]')?.getAttribute('data-mode')`);
    if (cur === 'standard') break;
    adb(['shell', 'input', 'swipe', String(Math.round(screenW * 0.25)), String(Math.round(screenH * 0.18)), String(Math.round(screenW * 0.78)), String(Math.round(screenH * 0.18)), '220']);
    await sleep(650);
  }
  const stdState = await cdp.evalJs(`(() => {
    const np = document.querySelector('[data-testid="now-playing-screen"]');
    return { mode: np?.getAttribute('data-mode') || null, hasNp: Boolean(np) };
  })()`);
  console.log('STANDARD_OPEN:', stdState);
  assert.equal(stdState.hasNp, true, 'Now Playing screen did not open');
  assert.equal(stdState.mode, 'standard', 'Expected Standard mode after swipe right');
  screencap('02-android-standard.png');

  // 2. R07: Swipe left -> Focus Vinyl
  adb(['shell', 'input', 'swipe', String(Math.round(screenW * 0.82)), String(Math.round(screenH * 0.35)), String(Math.round(screenW * 0.18)), String(Math.round(screenH * 0.35)), '220']);
  await sleep(700);
  const focusState = await cdp.evalJs(`(() => {
    const np = document.querySelector('[data-testid="now-playing-screen"]');
    const spindle = document.querySelector('[data-testid="vinyl-center-spindle"]');
    return {
      mode: np?.getAttribute('data-mode'),
      spindlePct: spindle?.getAttribute('data-spindle-diameter-pct'),
    };
  })()`);
  console.log('R07_SWIPE_TO_FOCUS:', focusState);
  assert.equal(focusState.mode, 'focus', 'Expected swipe left to switch Standard -> Focus');
  assert.equal(focusState.spindlePct, '5', 'Expected 5% disc center spindle');

  // 3. R03: Open Up Next in Focus Vinyl & verify touchability
  await cdp.evalJs(`(() => {
    const btn = document.querySelector('[data-testid="focus-queue"]');
    if (btn) btn.click();
  })()`);
  await sleep(500);
  const upNextState = await cdp.evalJs(`(() => {
    const sheet = document.querySelector('[data-testid="now-playing-mobile-sheet"]');
    const panel = document.querySelector('[data-testid="playback-queue-panel"]');
    const firstDraggable = panel?.querySelector('li[draggable="true"]');
    return {
      sheetOpen: Boolean(sheet),
      noSwipeAttr: sheet?.getAttribute('data-no-swipe'),
      panelPresent: Boolean(panel),
      hasDraggableTrue: Boolean(firstDraggable),
    };
  })()`);
  console.log('R03_UP_NEXT_FOCUS:', upNextState);
  assert.equal(upNextState.sheetOpen, true, 'Up Next sheet did not open in Focus mode');
  assert.equal(upNextState.hasDraggableTrue, false, 'Queue rows must not be HTML5 draggable on touch');
  screencap('03-android-focus-upnext.png');

  // Close Up Next
  await cdp.evalJs(`(() => {
    const closeBtn = document.querySelector('[data-testid="now-playing-mobile-sheet"] button[aria-label="Đóng"]');
    if (closeBtn) closeBtn.click();
  })()`);
  await sleep(400);

  // 4. R07: Swipe left -> Orbital
  adb(['shell', 'input', 'swipe', String(Math.round(screenW * 0.78)), String(Math.round(screenH * 0.18)), String(Math.round(screenW * 0.22)), String(Math.round(screenH * 0.18)), '220']);
  await sleep(700);
  const orbitalState = await cdp.evalJs(`(() => {
    const np = document.querySelector('[data-testid="now-playing-screen"]');
    const spindle = document.querySelector('[data-testid="vinyl-center-spindle"]');
    const sliders = Array.from(document.querySelectorAll('[data-testid="orbital-mobile-progress"] input[type="range"]'));
    const circularRings = document.querySelectorAll('[data-testid="vinyl-circular-progress"]');
    const adaptiveRings = document.querySelectorAll('[data-testid="vinyl-adaptive-progress"]');
    return {
      mode: np?.getAttribute('data-mode'),
      spindlePct: spindle?.getAttribute('data-spindle-diameter-pct'),
      sliderCount: sliders.length,
      sliderClass: sliders[0]?.className || '',
      circularRingCount: circularRings.length,
      adaptiveRingCount: adaptiveRings.length,
    };
  })()`);
  console.log('R04_ORBITAL_SINGLE_PROGRESS:', orbitalState);
  assert.equal(orbitalState.mode, 'orbital', 'Expected swipe left to switch Focus -> Orbital');
  assert.equal(orbitalState.spindlePct, '5', 'Expected 5% disc center spindle in Orbital');
  assert.equal(orbitalState.sliderCount, 1, 'Expected strictly 1 slider in Orbital');
  assert.ok(orbitalState.sliderClass.includes('lp-slider-overlay'), 'Expected lp-slider-overlay');
  assert.equal(orbitalState.circularRingCount, 0, 'Expected 0 circular rings on VinylTurntable in Orbital');
  screencap('04-android-orbital.png');

  // 5. R08: Swipe down from upper area to dismiss Now Playing -> exact previous screen (Library)
  adb(['shell', 'input', 'swipe', String(Math.round(screenW * 0.5)), String(Math.round(screenH * 0.25)), String(Math.round(screenW * 0.5)), String(Math.round(screenH * 0.72)), '240']);
  await sleep(800);
  const afterDismiss = await cdp.evalJs(`(() => {
    const np = document.querySelector('[data-testid="now-playing-screen"]');
    const lib = document.querySelector('[data-testid="library-page"], h1');
    const mini = document.querySelector('[data-testid="mini-player"], [aria-label="Trình phát thu gọn"]');
    return {
      nowPlayingGone: !np,
      headerText: lib?.textContent?.trim()?.slice(0, 40) || null,
      miniVisible: Boolean(mini),
    };
  })()`);
  console.log('R08_SWIPE_DOWN_DISMISS:', afterDismiss);
  assert.equal(afterDismiss.nowPlayingGone, true, 'Expected swipe down to dismiss Now Playing');
  assert.equal(afterDismiss.miniVisible, true, 'Expected MiniBar visible after dismiss');
  screencap('05-android-dismissed-to-library.png');

  const summary = {
    capturedAt: new Date().toISOString(),
    device: SERIAL,
    screen: `${screenW}x${screenH}`,
    initInfo,
    lyricsCheck: {
      source: lyricsCheck.source,
      format: lyricsCheck.format,
      timedLinesCount: lyricsCheck.timedLines?.length ?? 0,
    },
    stdState,
    focusState,
    upNextState,
    orbitalState,
    afterDismiss,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2));
  cdp.close();
  console.log('ANDROID_EMULATOR_QA_PASS');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
