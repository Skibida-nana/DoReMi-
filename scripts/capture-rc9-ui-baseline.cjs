// Run with Electron from the repository root after npm run build.
const { app, BrowserWindow, dialog } = require('electron');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(process.argv[2] || 'qa/ui-baseline/rc9-uat-fix.3');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-visual-'));
const music = path.join(temp, 'fixtures');
const driver = path.resolve(process.env.DOREMI_UI_BASELINE_DRIVER || 'out/main/index.js');
const playbackProfile = process.env.DOREMI_PHASE667_UI === '1';
const compactProfile = process.env.DOREMI_PHASE667_COMPACT === '1';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
const unavailable = [];
const playbackChecks = [];
let exitCode = 1;

app.setPath('userData', temp);
app.on('quit', () => {
  try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* Windows may still release Chromium handles on exit. */ }
  process.exitCode = exitCode;
});

async function waitFor(getValue, name) {
  for (let attempt = 0; attempt < 90; attempt++) {
    const value = await getValue();
    if (value) return value;
    await pause(100);
  }
  throw new Error('Timed out: ' + name);
}

async function main() {
  fs.mkdirSync(music);
  fs.mkdirSync(destination, { recursive: true });
  const ffmpeg = process.env.DOREMI_REAL_FFMPEG_DIR
    ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe') : 'ffmpeg';
  for (const [index, title] of ['Baseline Dawn', 'Baseline Noon', 'Baseline Dusk'].entries()) {
    execFileSync(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
      '-i', 'sine=frequency=' + (440 + index * 110) + ':duration=14',
      '-ac', '2', '-metadata', 'title=' + title, '-metadata', 'artist=DoReMi QA',
      '-metadata', 'album=Visual Baseline', path.join(music, title + '.flac'),
    ], { windowsHide: true });
  }
  if (playbackProfile) {
    fs.writeFileSync(path.join(music, 'Baseline Dawn.lrc'), [
      '[00:06.00] Tiếng Việt có dấu và một câu hát dài ' + 'để kiểm tra cách xuống dòng '.repeat(7),
      '[00:06.00] 日本語の歌詞 한국어 가사',
      '[00:10.00] Another short line',
      '[00:13.00] A final line for seeking near the end',
    ].join('\n'), 'utf8');
    fs.writeFileSync(path.join(music, 'Baseline Noon.lrc'), '[00:01.00] Noon fixture lyric', 'utf8');
    fs.writeFileSync(path.join(music, 'Baseline Dusk.lrc'), 'Plain text fixture lyric\nSecond line', 'utf8');
  }
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [music] });
  require(driver);
  const win = await waitFor(() => BrowserWindow.getAllWindows()[0], 'DoReMi window');
  win.webContents.setAudioMuted(true);
  win.setContentSize(1366, 768);
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const ready = () => run('Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)').catch(() => false);
  await waitFor(ready, 'DoReMi renderer');
  await run('window.losslessApi.importFolder()');
  const loaded = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  win.reload();
  await loaded;
  await waitFor(ready, 'fixture renderer');

  async function click(selector) {
    const query = 'document.querySelector(' + JSON.stringify(selector) + ')';
    await waitFor(() => run('Boolean(' + query + ')'), selector);
    await run(query + '.click()');
    await pause(400);
  }

  async function capture(screen, navigate, clipSelector) {
    try {
      if (navigate) await navigate();
      await pause(650);
      const theme = await run('document.documentElement.dataset.theme');
      const clip = clipSelector ? await run('(() => { const rect = document.querySelector('
        + JSON.stringify(clipSelector) + ').getBoundingClientRect(); return { x: Math.floor(rect.x), y: Math.floor(rect.y), width: Math.ceil(rect.width), height: Math.ceil(rect.height) }; })()') : undefined;
      const image = await win.webContents.capturePage(clip);
      if (image.isEmpty()) throw new Error('Empty renderer image');
      const file = screen + '-' + theme + '.png';
      fs.writeFileSync(path.join(destination, file), image.toPNG());
      screens.push({ screen, file, theme, imageSize: image.getSize(), contentSize: win.getContentSize(),
        dynamicRegions: ['Fixture artwork', 'Playback time and progress', 'Resource counters where displayed'] });
    } catch (error) {
      unavailable.push({ screen, reason: error.message });
    }
  }

  await capture('home', () => click('[aria-label="Trang chủ — Playlist Gallery"]'));
  await capture('library', () => click('[aria-label="Thư viện nhạc"]'));

  if (playbackProfile) {
    const selector = (testId) => '[data-testid="' + testId + '"]';
    async function fill(inputSelector, value) {
      await waitFor(() => run('Boolean(document.querySelector(' + JSON.stringify(inputSelector) + '))'), inputSelector);
      await run(`(() => {
        const input = document.querySelector(${JSON.stringify(inputSelector)});
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
    }
    async function enterFocus() {
      await click('[aria-label="Màn hình đang phát"]');
      if (!(await run(`Boolean(document.querySelector('${selector('btn-exit-focus-mode')}'))`))) {
        await click(selector('btn-toggle-focus-mode'));
      }
    }
    async function samplePlaying(source) {
      const rotor = 'document.querySelector(' + JSON.stringify(selector('vinyl-rotor')) + ')';
      const playing = await waitFor(() => run(`(() => {
        const el = ${rotor};
        if (!el || getComputedStyle(el).animationPlayState !== 'running') return null;
        return { transform: getComputedStyle(el).transform, duration: getComputedStyle(el).animationDuration };
      })()`), source + ' Vinyl running');
      await pause(200);
      const moving = (await run('getComputedStyle(' + rotor + ').transform')) !== playing.transform;
      const preFirstHighlight = await run(`document.querySelector('${selector('focus-minimal-lyrics')}')?.dataset.activeIndex ?? null`);
      await click(selector('focus-play-pause-btn'));
      const paused = await run('getComputedStyle(' + rotor + ').animationPlayState') === 'paused';
      await click(selector('focus-play-pause-btn'));
      await waitFor(() => run('getComputedStyle(' + rotor + ').animationPlayState === "running"'), source + ' Vinyl resumes');
      await waitFor(() => run(`Boolean(document.querySelector('${selector('focus-minimal-lyrics')} [aria-current="true"]'))`), source + ' timed lyric active');
      await capture('focus-lyrics-' + source);
      const activeText = await run(`document.querySelector('${selector('focus-minimal-lyrics')} [aria-current="true"]')?.textContent`);
      let compactLayout;
      if (compactProfile && source === 'local') {
        await click(selector('focus-play-pause-btn'));
        const originalSize = win.getContentSize();
        win.setContentSize(1060, 650);
        win.webContents.setZoomFactor(1.15);
        await capture('focus-lyrics-compact');
        compactLayout = await run(`(() => {
          const lines = [...document.querySelectorAll('${selector('focus-minimal-lyrics')} button[aria-hidden="false"]')]
            .map((line) => line.getBoundingClientRect()).sort((a, b) => a.top - b.top);
          return { width: innerWidth, height: innerHeight, count: lines.length,
            outside: lines.filter((r) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight).length,
            overlaps: lines.filter((r, i) => i > 0 && lines[i - 1].bottom > r.top + 1).length };
        })()`);
        win.webContents.setZoomFactor(1);
        win.setContentSize(...originalSize);
        await click(selector('focus-play-pause-btn'));
      }
      const sought = await run(`(() => {
        const line = [...document.querySelectorAll('${selector('focus-minimal-lyrics')} button')]
          .find((el) => el.textContent.includes('final line'));
        line?.click();
        return !!line;
      })()`);
      const continued = sought && await waitFor(() => run(`(() => {
        const title = document.querySelector('${selector('focus-track-title')}')?.textContent ?? '';
        return title && title !== 'Baseline Dawn' ? title : null;
      })()`).catch(() => null), source + ' continuation').catch(() => null);
      const staleAfterContinue = continued
        ? await run(`document.querySelector('${selector('focus-minimal-lyrics')}')?.textContent.includes('Tiếng Việt có dấu') ?? false`)
        : null;
      playbackChecks.push({ source, moving, paused, duration: playing.duration, preFirstHighlight, activeText, sought, continued, staleAfterContinue, compactLayout });
    }
    try {
      await click('[aria-label="Tìm kiếm nhạc"]');
      await fill('input[placeholder^="Tìm bài hát"]', 'Baseline Dawn');
      await waitFor(() => run(`(() => {
        const button = [...document.querySelectorAll('button')].find((el) => el.textContent.includes('Baseline Dawn'));
        button?.click();
        return !!button;
      })()`), 'local Search result');
      await enterFocus();
      await samplePlaying('local');
    } catch (error) {
      unavailable.push({ screen: 'focus-lyrics-local', reason: error.message });
    } finally {
      await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    }
    try {
      await run(`(async () => {
        const api = window.losslessApi;
        await api.connectUpdateHostConfig({ bindAddress: '127.0.0.1', port: 0 });
        await api.connectStartHost();
        const library = await api.getLibrarySnapshot();
        await api.connectAddSharedSource(library.roots[0].id);
        const inv = await api.connectCreateInvitation({ autoApproveSingleUse: true });
        await api.connectEnrollFromPairingPayload({ rawPayload: inv.pairingPayload, deviceName: 'Visual Fixture' });
      })()`);
      await click(selector('sidebar-nav-server'));
      await click(selector('server-tab-connect'));
      await fill(selector('remote-search-input'), 'Baseline Dawn');
      await click(selector('remote-search-submit-btn'));
      await waitFor(() => run(`(() => {
        const row = [...document.querySelectorAll('[data-testid^="remote-track-row-"]')]
          .find((el) => el.textContent.includes('Baseline Dawn'));
        const play = [...(row?.querySelectorAll('button') ?? [])].find((el) => el.textContent.trim() === 'Phát');
        play?.click();
        return !!play;
      })()`), 'LAN Search result');
      await enterFocus();
      await samplePlaying('lan');
    } catch (error) {
      unavailable.push({ screen: 'focus-lyrics-lan', reason: error.message });
    } finally {
      await run(`(async () => {
        await window.losslessApi.connectDisconnectClient();
        await window.losslessApi.connectStopHost();
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      })()`);
    }
    await click('[aria-label="Thư viện nhạc"]');
  }

  await click('[data-testid^="library-track-row-"]');
  await pause(350);
  if (await run('Boolean(document.querySelector(\'[aria-label="Tạm dừng"]\'))')) {
    await click('[aria-label="Tạm dừng"]');
  }
  await capture('mini-player', null, '[aria-label="Trình phát thu gọn"]');
  await capture('queue', () => click('[aria-label="Mở hàng đợi"]'));
  await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await capture('now-playing', () => click('[aria-label="Màn hình đang phát"]'));
  await capture('focus-vinyl', async () => {
    if (!(await run('Boolean(document.querySelector(\'[data-testid="btn-exit-focus-mode"]\'))'))) {
      await click('[data-testid="btn-toggle-focus-mode"]');
    }
  });
  await run("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await capture('settings', () => click('[aria-label="Cài đặt"]'));
  await capture('server', () => click('[aria-label="DoReMi Connect — Máy chủ cá nhân & LAN"]'));
  await run('window.losslessApi.updatePreferences({ themeMode: "light" })');
  const lightLoaded = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  win.reload();
  await lightLoaded;
  await waitFor(() => run('document.documentElement.dataset.theme === "light"'), 'Light theme');
  win.setContentSize(1440, 900);
  await capture('home', () => click('[aria-label="Trang chủ — Playlist Gallery"]'));
  await capture('library', () => click('[aria-label="Thư viện nhạc"]'));
}

void main().catch((error) => {
  unavailable.push({ reason: error.message });
}).finally(() => {
  fs.writeFileSync(path.join(destination, 'manifest.json'), JSON.stringify({
    version: '1.0.0-rc.9',
    revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    artifact: playbackProfile ? 'Controlled Phase 6.6.7 playback profile' : 'Controlled QA run of compiled RC9 UAT-fix.3 out/main/index.js',
    mainSha256: createHash('sha256').update(fs.readFileSync(driver)).digest('hex'),
    captureMethod: 'Electron webContents.capturePage with isolated userData and three synthetic FLAC tracks',
    capturedAt: new Date().toISOString(),
    screens, unavailable, ...(playbackProfile ? { playbackChecks } : {}),
  }, null, 2));
  exitCode = screens.length ? 0 : 1;
  app.quit();
});
