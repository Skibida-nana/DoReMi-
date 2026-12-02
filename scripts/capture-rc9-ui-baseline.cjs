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
const phase7Profile = process.env.DOREMI_PHASE7_UI === '1';
const compactProfile = process.env.DOREMI_PHASE667_COMPACT === '1';
const fixTwoVisual = process.env.DOREMI_FIX2_VISUAL === '1';
const fixThreeVisual = process.env.DOREMI_FIX3_VISUAL === '1';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
const unavailable = [];
const playbackChecks = [];
const libraryChecks = [];
let fix3Verification = null;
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
      ...(fixTwoVisual ? ['[00:10.00] ' + 'khôngngắtkhoảngtrắng'.repeat(9)] : []),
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
      let image;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          image = await win.webContents.capturePage(clip);
          break;
        } catch (error) {
          if (error.message !== 'UnknownVizError' || attempt === 3) throw error;
          await pause(300);
        }
      }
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
        window.__doremiQARotor = el;
        return { transform: getComputedStyle(el).transform, duration: getComputedStyle(el).animationDuration,
          time: Number(el.getAnimations()[0]?.currentTime ?? 0) };
      })()`), source + ' Vinyl running');
      await pause(200);
      const moving = (await run('getComputedStyle(' + rotor + ').transform')) !== playing.transform;
      const rotorContinued = await run(`(() => {
        const el = ${rotor};
        return el === window.__doremiQARotor && Number(el.getAnimations()[0]?.currentTime ?? 0) > ${playing.time};
      })()`);
      const preFirstHighlight = await run(`document.querySelector('${selector('focus-minimal-lyrics')}')?.dataset.activeIndex ?? null`);
      await click(selector('focus-play-pause-btn'));
      const paused = await run('getComputedStyle(' + rotor + ').animationPlayState') === 'paused';
      await click(selector('focus-play-pause-btn'));
      await waitFor(() => run('getComputedStyle(' + rotor + ').animationPlayState === "running"'), source + ' Vinyl resumes');
      await waitFor(() => run(`Boolean(document.querySelector('${selector('focus-minimal-lyrics')} [aria-current="true"]'))`), source + ' timed lyric active');
      await capture('focus-lyrics-' + source);
      const activeText = await run(`document.querySelector('${selector('focus-minimal-lyrics')} [aria-current="true"]')?.textContent`);
      let compactLayout;
      let geometry;
      if ((fixTwoVisual || fixThreeVisual) && source === 'local') {
        await click(selector('focus-play-pause-btn'));
        const originalSize = win.getContentSize();
        geometry = [];
        const dimensionCases = fixThreeVisual
          ? [
              [1024, 600, 0.8], [1024, 600, 0.9], [1024, 600, 1.0], [1060, 650, 1.15],
              [1280, 720, 1.0], [1280, 720, 1.1], [1280, 720, 1.25],
              [1366, 768, 1.0],
              [1600, 900, 1.0], [1600, 900, 1.25],
              [1920, 1080, 1.0], [1920, 1080, 1.5],
              [2560, 1440, 1.0], [2560, 1440, 1.5],
            ]
          : [
              [1024, 600, 0.9], [1060, 650, 1.15], [1280, 720, 1.15], [1366, 768, 1],
              [1600, 900, 1.25], [1920, 1080, 1.5], [2560, 1440, 1.5],
            ];
        const measure = `(() => {
          const root = document.querySelector('${selector('focus-minimal-lyrics')}');
          const groupBox = document.querySelector('${selector('focus-group-lyrics')}')?.getBoundingClientRect();
          const buttons = [...(root?.querySelectorAll('button[data-slot-delta][aria-hidden="false"]') ?? [])];
          const lines = buttons.map((line) => line.getBoundingClientRect()).sort((a,b) => a.top-b.top);
          const active = root?.querySelector('[aria-current="true"]');
          const activeRect = active?.getBoundingClientRect();
          const titleEl = document.querySelector('${selector('focus-track-title')}');
          const artistEl = document.querySelector('${selector('focus-track-artist')}');
          const adjEl = root?.querySelector('button[data-slot-delta="1"][aria-hidden="false"]')
            || root?.querySelector('button[data-slot-delta="-1"][aria-hidden="false"]');
          const dxValues = buttons.map((b) => Number(b.dataset.slotDx ?? 0));
          const hasScrollbar = [...(root?.querySelectorAll('div') ?? [])]
            .some((d) => getComputedStyle(d).overflowY === 'auto' || getComputedStyle(d).overflowY === 'scroll');
          const titleFont = titleEl ? parseFloat(getComputedStyle(titleEl).fontSize) : 0;
          const artistFont = artistEl ? parseFloat(getComputedStyle(artistEl).fontSize) : 0;
          const activeFont = active ? parseFloat(getComputedStyle(active.querySelector('span span') || active).fontSize) : 0;
          const adjFont = adjEl ? parseFloat(getComputedStyle(adjEl.querySelector('span span') || adjEl).fontSize) : 0;
          const activeOpacity = active ? parseFloat(getComputedStyle(active).opacity) : 0;
          const adjOpacity = adjEl ? parseFloat(getComputedStyle(adjEl).opacity) : 0;
          return {
            width: innerWidth, height: innerHeight, dpr: devicePixelRatio, groups: lines.length,
            overlaps: lines.filter((r,i) => i > 0 && lines[i-1].bottom > r.top + 1).length,
            clippedButtons: buttons.filter((b) => b.scrollHeight > b.clientHeight + 2).length,
            horizontalOverflow: lines.filter((r) => r.left < -1 || r.right > innerWidth + 1).length,
            hasScrollbar,
            dxValues,
            globalHorizontalShiftIntroduced: Boolean(activeRect && groupBox && activeRect.left - groupBox.left > 48),
            hierarchyPreserved: Boolean(titleFont > artistFont && (!adjEl || (activeFont > adjFont && activeOpacity > adjOpacity))),
            activeTextFullyInsideButton: active ? active.scrollHeight <= active.clientHeight + 1 : null,
          };
        })()`;
        for (const [width, height, zoom] of dimensionCases) {
          win.setContentSize(width, height);
          win.webContents.setZoomFactor(zoom);
          await pause(320);
          geometry.push({ requested: [width, height, zoom], ...(await run(measure)) });
        }
        await capture('focus-lyrics-large');
        win.webContents.setZoomFactor(1);
        win.setContentSize(...originalSize);
        await click(selector('focus-play-pause-btn'));
        const transitionFrames = await run(`(async () => {
          const next = [...document.querySelectorAll('${selector('focus-minimal-lyrics')} button')]
            .find((button) => button.textContent.includes('Another short line'));
          next?.click();
          let frames = 0, overlaps = 0;
          const end = performance.now() + 500;
          while (performance.now() < end) {
            await new Promise((done) => requestAnimationFrame(done));
            const sample = ${measure};
            overlaps += sample.overlaps;
            frames++;
          }
          return { frames, overlaps };
        })()`);
        geometry.push({ transitionFrames });
      }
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
      const endingTrigger = await waitFor(() => run(`(() => {
        const title = document.querySelector('${selector('focus-track-title')}')?.textContent ?? '';
        if (title && title !== 'Baseline Dawn') return 'natural-end';
        const line = [...document.querySelectorAll('${selector('focus-minimal-lyrics')} button')]
          .find((el) => el.getAttribute('aria-hidden') !== 'true' && el.textContent.includes('final line'));
        if (!line) return null;
        line.click();
        return 'lyric-seek';
      })()`).catch(() => null), source + ' playback reaching the end').catch(() => null);
      const sought = endingTrigger === 'lyric-seek';
      const continued = await waitFor(() => run(`(() => {
        const title = document.querySelector('${selector('focus-track-title')}')?.textContent ?? '';
        return title && title !== 'Baseline Dawn' ? title : null;
      })()`).catch(() => null), source + ' continuation').catch(() => null);
      const staleAfterContinue = continued
        ? await run(`document.querySelector('${selector('focus-minimal-lyrics')}')?.textContent.includes('Tiếng Việt có dấu') ?? false`)
        : null;
      playbackChecks.push({ source, moving, rotorContinued, paused, duration: playing.duration,
        preFirstHighlight, activeText, sought, endingTrigger, continued, staleAfterContinue, compactLayout, geometry });
    }
    if (phase7Profile) {
      await click('[aria-label="Thư viện nhạc"]');
      const queryInput = '[aria-label="Lọc trong mục hiện tại"]';
      await fill(queryInput, 'Baseline D');
      await waitFor(() => run('document.querySelectorAll(\'[data-testid^="library-track-row-"]\').length === 2'), 'filtered Local rows');
      const focusedAlbum = await run(`(() => {
        const row = document.querySelector('[data-testid^="library-track-row-"]');
        const link = [...row.querySelectorAll('button')].find((button) => button.title === 'Visual Baseline');
        if (!link) return null;
        link.focus();
        const ref = row.dataset.testid;
        link.click();
        return ref;
      })()`);
      if (!focusedAlbum) throw new Error('Library album drill-down is unavailable');
      await click('[data-testid="album-detail-page"] button');
      await waitFor(() => run(`document.querySelector('${queryInput}')?.value === 'Baseline D' &&
        document.activeElement?.dataset?.testid === ${JSON.stringify(focusedAlbum)}`), 'Library query and focus after Back');
      await click(selector('library-tab-favorites'));
      await waitFor(() => run(`document.querySelector('${queryInput}')?.value === ''`), 'separate favorites query');
      await click(selector('library-tab-songs'));
      await waitFor(() => run(`document.querySelector('${queryInput}')?.value === 'Baseline D'`), 'songs remembers filter');
      await fill(queryInput, '');
      libraryChecks.push('Local filter, Back focus and independent view state');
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
      const unifiedLibrary = await run(`Boolean(document.querySelector('${selector('server-open-library-btn')}'))`);
      if (unifiedLibrary) {
        await click(selector('server-open-library-btn'));
        await click('[aria-label="Tìm kiếm nhạc"]');
      }
      await fill(selector('remote-search-input'), 'Baseline Dawn');
      if (!unifiedLibrary) await click(selector('remote-search-submit-btn'));
      await waitFor(() => run(`(() => {
        const row = [...document.querySelectorAll('[data-testid^="remote-track-row-"]')]
          .find((el) => el.textContent.includes('Baseline Dawn'));
        const play = [...(row?.querySelectorAll('button') ?? [])].find((el) =>
          el.getAttribute('aria-label') === 'Phát' || el.textContent.trim() === 'Phát');
        play?.click();
        return !!play;
      })()`), 'LAN Search result');
      if (phase7Profile && unifiedLibrary) {
        await waitFor(() => run(`Boolean(document.querySelector('[aria-label="Tạm dừng"]'))`), 'LAN playing');
        await run(`(() => {
          const select = document.querySelector('[aria-label="Nguồn nhạc"]');
          window.phase7HostSource = select.value;
          select.value = 'local';
          select.dispatchEvent(new Event('change', { bubbles: true }));
        })()`);
        await waitFor(() => run(`Boolean(document.querySelector('[aria-label="Tìm trong thư viện cục bộ"]')
          && document.querySelector('[aria-label="Tạm dừng"]'))`), 'Local source does not interrupt LAN playback');
        await run(`(() => {
          const select = document.querySelector('[aria-label="Nguồn nhạc"]');
          select.value = window.phase7HostSource;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        })()`);
        await waitFor(() => run(`document.querySelector('[data-testid="remote-search-input"]')?.value === 'Baseline Dawn'
          && Boolean(document.querySelector('[aria-label="Tạm dừng"]'))`), 'Host query and playback survive source switch');
        libraryChecks.push('LAN playback remains active through Local and Host Search source switches');
      }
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

  if (fixThreeVisual) {
    await run('window.losslessApi.updatePreferences({ themeMode: "dark" })');
    const darkReload = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
    win.reload();
    await darkReload;
    await waitFor(ready, 'Dark theme for FIX3 fixture checks');
    win.setContentSize(1366, 768);
    win.webContents.setZoomFactor(1);

    const dawnId = await run(`(async () => {
      const snap = await window.losslessApi.getLibrarySnapshot();
      return snap.tracks.find((t) => t.title === 'Baseline Dawn')?.id ?? null;
    })()`);

    if (dawnId) {
      await click('[aria-label="Thư viện nhạc"]');
      await waitFor(() => run(`(() => {
        const row = [...document.querySelectorAll('[data-testid^="library-track-row-"]')]
          .find((el) => el.textContent.includes('Baseline Dawn'));
        row?.click();
        return !!row;
      })()`), 'Play Baseline Dawn for FIX3 fixtures');
      await click('[aria-label="Màn hình đang phát"]');
      if (!(await run('Boolean(document.querySelector(\'[data-testid="btn-exit-focus-mode"]\'))'))) {
        await click('[data-testid="btn-header-focus-mode"], [data-testid="btn-toggle-focus-mode"]');
      }

      const inspectFixture = async (label, format, content, pausePlayback) => {
        await run(`window.losslessApi.saveCustomLyrics(${JSON.stringify(dawnId)}, ${JSON.stringify(format)}, ${JSON.stringify(content)})`);
        const reloadDone = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
        win.reload();
        await reloadDone;
        await waitFor(ready, 'FIX3 reload ' + label);
        await click('[aria-label="Thư viện nhạc"]');
        await waitFor(() => run(`(() => {
          const row = [...document.querySelectorAll('[data-testid^="library-track-row-"]')]
            .find((el) => el.textContent.includes('Baseline Dawn'));
          row?.click();
          return !!row;
        })()`), 'Start Dawn ' + label);
        await click('[aria-label="Màn hình đang phát"]');
        if (!(await run('Boolean(document.querySelector(\'[data-testid="btn-exit-focus-mode"]\'))'))) {
          await click('[data-testid="btn-header-focus-mode"], [data-testid="btn-toggle-focus-mode"]');
        }
        await pause(2400);
        if (pausePlayback && await run('Boolean(document.querySelector(\'[data-testid="focus-play-pause-btn"][aria-label="Tạm dừng"]\'))')) {
          await click('[data-testid="focus-play-pause-btn"]');
          await pause(250);
        }
        await capture('focus-fix3-' + label);
        return run(`(() => {
          const root = document.querySelector('[data-testid="focus-minimal-lyrics"]');
          const groupBox = document.querySelector('[data-testid="focus-group-lyrics"]')?.getBoundingClientRect();
          const buttons = [...(root?.querySelectorAll('button[data-slot-delta][aria-hidden="false"]') ?? [])];
          const rects = buttons.map((b) => b.getBoundingClientRect()).sort((a, b) => a.top - b.top);
          const active = root?.querySelector('[aria-current="true"]');
          const activeRect = active?.getBoundingClientRect();
          const turntable = document.querySelector('[data-testid="vinyl-turntable"]');
          const rotor = document.querySelector('[data-testid="vinyl-rotor"]');
          const computedRotor = rotor ? getComputedStyle(rotor) : null;
          return {
            label: ${JSON.stringify(label)},
            lyricsPresent: Boolean(root),
            visibleSlots: buttons.length,
            dxByDelta: buttons.map((b) => ({ delta: Number(b.dataset.slotDelta), dx: Number(b.dataset.slotDx), y: Number(b.dataset.slotY) })),
            overlaps: rects.filter((r, i) => i > 0 && rects[i - 1].bottom > r.top + 1).length,
            clippedButtons: buttons.filter((b) => b.scrollHeight > b.clientHeight + 2).length,
            globalShiftIntroduced: Boolean(activeRect && groupBox && activeRect.left - groupBox.left > 48),
            needleOnGrooves: turntable?.dataset.needleOnGrooves ?? null,
            rotorAnimationName: computedRotor?.animationName ?? null,
            rotorDuration: computedRotor?.animationDuration ?? null,
            rotorPlayState: computedRotor?.animationPlayState ?? null,
            rotorSuppression: rotor?.dataset.vinylSuppression ?? null,
          };
        })()`);
      };

      const arc1LineLrc = [
        '[00:00.20] Khúc dạo đầu nhẹ nhàng bên mâm đĩa than',
        '[00:00.60] Thanh âm trong trẻo ngân vang giữa không gian tĩnh lặng',
        '[00:01.00] Ánh đèn chiều nghiêng qua từng vòng xoay êm ái',
        '[00:01.50] Giai điệu đang phát giữ trọn đường vòng cung nguyên bản',
        '[00:05.00] Từng câu hát phía dưới ôm sát viền đĩa mềm mại',
        '[00:08.00] Thứ bậc chữ và độ mờ giảm dần theo khoảng cách',
        '[00:11.00] Khép lại khung hình cân đối hài hòa của Focus Vinyl',
      ].join('\n');

      const multiline2LineLrc = [
        '[00:00.20] Câu mở đầu ngắn gọn phía trên',
        '[00:00.60] Một dòng lời thứ hai vừa đủ dài để ôm nhẹ theo đường cong',
        '[00:01.00] Bước qua những thanh âm trong trẻo của buổi chiều muộn êm đềm',
        '[00:01.50] Cảm xúc lắng đọng khi giai điệu ngân vang qua từng khoảng lặng cuối thu',
        '[00:08.00] Câu hỏi ngắn ngay phía dưới?',
        '[00:10.50] Dòng tiếp theo giữ đúng khoảng cách không bao giờ chồng chữ',
        '[00:12.50] Câu kết hoàn chỉnh trên đường cong thiết kế gốc',
      ].join('\n');

      const multiline4LineLrc = [
        '[00:00.20] Opening English line along the upper vinyl arc',
        '[00:01.20] Đây là câu hát tổng hợp dài bốn dòng dùng để kiểm chứng cơ chế đo chiều cao thực tế bằng ResizeObserver và hội tụ hai bước chiều rộng trên cung tròn giúp câu dài hiển thị trọn vẹn mà không cắt chữ hay đè lên dòng kế tiếp',
        '[00:08.00] Next line stays cleanly positioned below the four-line active group',
        '[00:10.50] 日本語の歌詞ライン · 한국어 가사 테스트',
        '[00:12.50] Final tapering line along the lower-right vinyl contour',
      ].join('\n');

      const resArcPaused = await inspectFixture('arc-1line-paused', 'lrc', arc1LineLrc, true);
      const resArcPlaying = await inspectFixture('arc-1line-playing', 'lrc', arc1LineLrc, false);
      const resMulti2 = await inspectFixture('multiline-2line', 'lrc', multiline2LineLrc, false);
      const resMulti4 = await inspectFixture('multiline-4line', 'lrc', multiline4LineLrc, false);

      // Live window resize check on 4-line multiline fixture (without reload)
      const liveResizeChecks = [];
      for (const [rw, rh] of [[1024, 600], [1280, 720], [1920, 1080], [1366, 768]]) {
        win.setContentSize(rw, rh);
        await pause(280);
        liveResizeChecks.push(await run(`(() => {
          const root = document.querySelector('[data-testid="focus-minimal-lyrics"]');
          const buttons = [...(root?.querySelectorAll('button[data-slot-delta][aria-hidden="false"]') ?? [])];
          const rects = buttons.map((b) => b.getBoundingClientRect()).sort((a, b) => a.top - b.top);
          return {
            size: [innerWidth, innerHeight],
            slots: buttons.length,
            overlaps: rects.filter((r, i) => i > 0 && rects[i - 1].bottom > r.top + 1).length,
            clippedButtons: buttons.filter((b) => b.scrollHeight > b.clientHeight + 2).length,
            dxValues: buttons.map((b) => Number(b.dataset.slotDx)),
          };
        })()`));
      }

      const resPlainTxt = await inspectFixture('unsynced-txt', 'txt', 'Lời văn bản tĩnh không đồng bộ\nDòng thứ hai chỉ hiện ở bảng chuẩn', false);
      fs.rmSync(path.join(music, 'Baseline Dawn.lrc'), { force: true });
      await run(`window.losslessApi.removeCustomLyrics(${JSON.stringify(dawnId)})`);
      const noLyricsReload = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
      win.reload();
      await noLyricsReload;
      await waitFor(ready, 'FIX3 no-lyrics reload');
      await click('[aria-label="Thư viện nhạc"]');
      await waitFor(() => run(`(() => {
        const row = [...document.querySelectorAll('[data-testid^="library-track-row-"]')]
          .find((el) => el.textContent.includes('Baseline Dawn'));
        row?.click();
        return !!row;
      })()`), 'Start Dawn no-lyrics');
      await click('[aria-label="Màn hình đang phát"]');
      if (!(await run('Boolean(document.querySelector(\'[data-testid="btn-exit-focus-mode"]\'))'))) {
        await click('[data-testid="btn-header-focus-mode"], [data-testid="btn-toggle-focus-mode"]');
      }
      await pause(800);
      await capture('focus-fix3-no-lyrics');
      const resNoLyrics = await run(`(() => ({
        label: 'no-lyrics',
        lyricsPresent: Boolean(document.querySelector('[data-testid="focus-minimal-lyrics"]')),
        trackTitlePresent: Boolean(document.querySelector('[data-testid="focus-track-title"]')),
        transportPresent: Boolean(document.querySelector('[data-testid="focus-transport-bar"]')),
      }))()`);

      // Verify OS prefers-reduced-motion accessibility compliance on Vinyl rotor
      let reducedMotionCheck = null;
      let restoredMotionCheck = null;
      try {
        if (!win.webContents.debugger.isAttached()) {
          win.webContents.debugger.attach('1.3');
        }
        await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
        });
        await pause(250);
        reducedMotionCheck = await run(`(() => {
          const rotor = document.querySelector('[data-testid="vinyl-rotor"]');
          return {
            playState: rotor ? getComputedStyle(rotor).animationPlayState : null,
            suppression: rotor?.dataset.vinylSuppression ?? null,
          };
        })()`);
        await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
        });
        await pause(250);
        restoredMotionCheck = await run(`(() => {
          const rotor = document.querySelector('[data-testid="vinyl-rotor"]');
          return {
            playState: rotor ? getComputedStyle(rotor).animationPlayState : null,
            suppression: rotor?.dataset.vinylSuppression ?? null,
          };
        })()`);
      } finally {
        if (win.webContents.debugger.isAttached()) {
          win.webContents.debugger.detach();
        }
      }

      fix3Verification = {
        fixtures: [resArcPaused, resArcPlaying, resMulti2, resMulti4, resPlainTxt, resNoLyrics],
        liveResizeChecks,
        reducedMotionCheck,
        restoredMotionCheck,
      };
    }
  }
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
    screens, unavailable, ...(playbackProfile ? { playbackChecks } : {}), ...(phase7Profile ? { libraryChecks } : {}),
    ...(fix3Verification ? { fix3Verification } : {}),
  }, null, 2));
  exitCode = screens.length ? 0 : 1;
  app.quit();
});
