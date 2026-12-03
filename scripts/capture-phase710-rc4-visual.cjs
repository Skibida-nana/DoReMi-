// Run with Electron from repository root after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/capture-phase710-rc4-visual.cjs qa/logs/phase710-discovery-rc4
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(process.argv[2] || 'qa/logs/phase710-discovery-rc4');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-p710-rc4-visual-'));
const music = path.join(temp, 'fixtures');
const driver = path.resolve('out/main/index.js');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
const checks = {};
const failures = [];
let exitCode = 1;

app.setPath('userData', temp);
app.on('quit', () => {
  try {
    fs.rmSync(temp, { recursive: true, force: true });
  } catch {
    // Ignore Windows handle release timing
  }
  process.exitCode = exitCode;
});

function writeWaveFixture(filePath, freqHz = 440, durationSec = 16) {
  const sampleRate = 44100;
  const channels = 2;
  const bitsPerSample = 16;
  const totalSamples = sampleRate * durationSec;
  const dataSize = totalSamples * channels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * 2, 28);
  buffer.writeUInt16LE(channels * 2, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < totalSamples; i += 1) {
    const sample = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 4500);
    const offset = 44 + i * 4;
    buffer.writeInt16LE(sample, offset);
    buffer.writeInt16LE(sample, offset + 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

async function waitFor(getValue, label, maxAttempts = 90) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const value = await getValue();
    if (value) return value;
    await pause(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function snapWindow(win, name, note) {
  await pause(320);
  const img = await win.webContents.capturePage();
  const outPath = path.join(destination, `${name}.png`);
  fs.writeFileSync(outPath, img.toPNG());
  const bounds = win.getContentBounds();
  screens.push({
    name,
    path: path.relative(process.cwd(), outPath).replace(/\\/g, '/'),
    width: bounds.width,
    height: bounds.height,
    note,
  });
}

async function main() {
  fs.mkdirSync(music, { recursive: true });
  fs.mkdirSync(destination, { recursive: true });

  // Empty library first
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [music] });

  const mainWin = await waitFor(() => BrowserWindow.getAllWindows()[0], 'NỐT main window');
  mainWin.webContents.setAudioMuted(true);
  mainWin.setContentSize(1366, 768);

  const runMain = (code) => mainWin.webContents.executeJavaScript(code, true);
  await waitFor(
    () => runMain('Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)').catch(() => false),
    'renderer ready',
  );
  await pause(500);

  // 1. Empty Library
  checks.emptyLibraryVisible = await runMain('Boolean(document.querySelector("[data-testid=\\"home-empty-library\\"]"))');
  await snapWindow(mainWin, '01-home-empty-library', 'Home Discovery with 0 tracks');

  // Populate multi-artist / multi-album / Vietnamese / CJK fixtures
  writeWaveFixture(path.join(music, 'Ngot - Gieo/01 Nốt Nhạc Đầu Tiên — Bản Thu Dài Tiếng Việt.wav'), 440, 20);
  writeWaveFixture(path.join(music, 'Ngot - Gieo/02 Chiều Thu Hà Nội.wav'), 494, 18);
  writeWaveFixture(path.join(music, 'Ngot - Gieo/03 Mùa Hè Bất Tận.wav'), 523, 18);
  writeWaveFixture(path.join(music, 'Ca Hoi Hoang - Giat Minh/01 Đêm Nhạc Acoustic.wav'), 554, 18);
  writeWaveFixture(path.join(music, 'Ca Hoi Hoang - Giat Minh/02 Ánh Đèn Thành Phố.wav'), 587, 18);
  writeWaveFixture(path.join(music, 'Tokyo City Pop/01 夜明けのメロディ (Midnight Melody).wav'), 659, 18);
  writeWaveFixture(path.join(music, 'Tokyo City Pop/02 静かな雨 (Quiet Rain).wav'), 698, 18);
  writeWaveFixture(path.join(music, 'Den - Show/01 Đưa Nhau Đi Trốn.wav'), 740, 18);

  fs.writeFileSync(
    path.join(music, 'Ngot - Gieo/01 Nốt Nhạc Đầu Tiên — Bản Thu Dài Tiếng Việt.lrc'),
    [
      '[00:01.00] Chạm vào từng nốt nhạc trong không gian riêng tư',
      '[00:04.00] Giữ nguyên chất lượng âm thanh nguyên bản',
      '[00:08.00] Tiếng Việt có dấu đầy đủ trên vòng cung Focus Vinyl',
    ].join('\n'),
    'utf8',
  );

  await runMain('window.losslessApi.importFolder()');
  await pause(900);
  mainWin.reload();
  await waitFor(
    () => runMain('Boolean(document.querySelector("[data-testid=\\"home-discovery-page\\"]"))').catch(() => false),
    'reloaded Home Discovery',
  );
  await pause(700);

  // 2. Cold Start (no listening history)
  checks.coldStartFeaturedVisible = await runMain('Boolean(document.querySelector("[data-testid=\\"home-featured-mix\\"]"))');
  checks.coldStartQuickPicksVisible = await runMain('Boolean(document.querySelector("[data-testid=\\"home-quick-picks\\"]"))');
  await snapWindow(mainWin, '02-home-cold-start', 'Home Discovery cold start (8 tracks, no history)');

  // 3. Populate history & favorites in localStorage and reload/refresh for personalized Home
  await runMain(`(() => {
    const now = Date.now();
    const DAY = 86400000;
    const rawTracks = JSON.parse(localStorage.getItem('doremi_listening_sessions_v1') || '[]');
    // Read tracks from DOM/store? Use losslessApi.getLibrarySnapshot()
    return window.losslessApi.getLibrarySnapshot().then((snap) => {
      const ids = snap.tracks.map(t => t.id);
      const sessions = [
        { sessionId: 's1', trackId: ids[0], trackTitle: 'T0', artist: 'A', album: 'Alb', durationMs: 180000, startedAtMs: now - DAY - 150000, endedAtMs: now - DAY, listenedMs: 150000, qualifiedPlay: true, updatedAt: new Date(now - DAY).toISOString() },
        { sessionId: 's2', trackId: ids[0], trackTitle: 'T0', artist: 'A', album: 'Alb', durationMs: 180000, startedAtMs: now - 2*DAY - 150000, endedAtMs: now - 2*DAY, listenedMs: 150000, qualifiedPlay: true, updatedAt: new Date(now - 2*DAY).toISOString() },
        { sessionId: 's3', trackId: ids[3], trackTitle: 'T3', artist: 'B', album: 'Alb2', durationMs: 180000, startedAtMs: now - 20*DAY - 150000, endedAtMs: now - 20*DAY, listenedMs: 150000, qualifiedPlay: true, updatedAt: new Date(now - 20*DAY).toISOString() },
        { sessionId: 's4', trackId: ids[4], trackTitle: 'T4', artist: 'B', album: 'Alb2', durationMs: 180000, startedAtMs: now - 22*DAY - 150000, endedAtMs: now - 22*DAY, listenedMs: 150000, qualifiedPlay: true, updatedAt: new Date(now - 22*DAY).toISOString() },
        { sessionId: 's5', trackId: ids[5], trackTitle: 'T5', artist: 'C', album: 'Alb3', durationMs: 180000, startedAtMs: now - 25*DAY - 150000, endedAtMs: now - 25*DAY, listenedMs: 150000, qualifiedPlay: true, updatedAt: new Date(now - 25*DAY).toISOString() }
      ];
      localStorage.setItem('doremi_listening_sessions_v1', JSON.stringify(sessions));
      return ids.length;
    });
  })()`);
  mainWin.reload();
  await waitFor(
    () => runMain('Boolean(document.querySelector("[data-testid=\\"home-daily-mixes\\"]"))').catch(() => false),
    'personalized Home Discovery',
  );
  await pause(700);

  // Start Quick Pick playback then pause to verify Continue Listening + Mini Player
  await runMain('document.querySelector("[data-testid^=\\"quick-pick-item-\\"] button")?.click()');
  await pause(500);
  await snapWindow(mainWin, '03-home-populated-1366x768', 'Home Discovery populated 1366x768 dark theme');

  // Scroll down to capture Daily Mixes & Smart Collections
  await runMain('document.querySelector("main")?.scrollTo({ top: 520 })');
  await snapWindow(mainWin, '04-home-scroll-mixes-1366x768', 'Home Discovery scrolled to Daily Mixes & Albums');
  await runMain('document.querySelector("main")?.scrollTo({ top: 0 })');

  // 5. Light theme via Settings -> Appearance (updates React store + CSS vars + backdrop)
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-appearance\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-theme-light\\"]")?.click()');
  await pause(350);
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-home\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '05-home-light-theme-1366x768', 'Home Discovery light theme 1366x768');
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(250);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-appearance\\"]")?.click()');
  await pause(250);
  await runMain('document.querySelector("[data-testid=\\"settings-theme-dark\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-home\\"]")?.click()');
  await pause(450);

  // 6. Responsive 960x600 & 1920x1080
  mainWin.setContentSize(960, 600);
  await snapWindow(mainWin, '06-home-responsive-960x600', 'Home Discovery compact 960x600');
  mainWin.setContentSize(1920, 1080);
  await snapWindow(mainWin, '07-home-responsive-1920x1080', 'Home Discovery 1920x1080');
  mainWin.setContentSize(1366, 768);

  // 7. Mix Detail
  await runMain('document.querySelector("[data-testid=\\"home-featured-open-btn\\"]")?.click()');
  await waitFor(
    () => runMain('Boolean(document.querySelector("[data-testid=\\"mix-detail-page\\"]"))').catch(() => false),
    'Mix Detail page',
  );
  checks.mixDetailVisible = true;
  await snapWindow(mainWin, '08-mix-detail', 'Generated Mix Detail screen');

  // 8. Playlist Gallery (/playlists)
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-playlists\\"]")?.click()');
  await waitFor(
    () => runMain('Boolean(document.querySelector("[data-testid=\\"playlists-page\\"]"))').catch(() => false),
    'Playlists Editorial Gallery page',
  );
  checks.playlistsGalleryVisible = true;
  await snapWindow(mainWin, '09-playlists-editorial-gallery', 'Preserved Editorial Playlist Gallery on /playlists');

  // 9. Library & Search
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-library\\"]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '10-library-page', 'Library page');
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-search\\"]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '11-search-page', 'Search page');

  // 10. Now Playing & Focus Vinyl during playback
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-now-playing\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '12-now-playing-standard', 'Dual-Tone Now Playing during Discovery playback');

  await runMain('document.querySelector("[data-testid=\\"mode-toggle-focus\\"]")?.click()');
  await pause(650);
  await snapWindow(mainWin, '13-focus-vinyl', 'Focus Vinyl during Discovery playback');

  // 11. Desktop Mini Player Standard & Ultra Compact
  await runMain('window.losslessApi.miniPlayerEnter({ mode: "standard" })');
  const miniWin = await waitFor(() => BrowserWindow.getAllWindows().find((w) => w !== mainWin), 'Desktop Mini Player');
  await runMain('window.losslessApi.miniPlayerSetMode("standard")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-standard\\"]"))', true).catch(() => false),
    'Mini Player standard ready',
  );
  await pause(400);
  await snapWindow(miniWin, '14-mini-player-standard', 'Desktop Mini Player Standard mode');

  await runMain('window.losslessApi.miniPlayerSetMode("compact")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-compact\\"]"))', true).catch(() => false),
    'Mini Player compact ready',
  );
  await pause(400);
  await snapWindow(miniWin, '15-mini-player-ultra-compact', 'Desktop Mini Player Ultra Compact mode');
  await runMain('window.losslessApi.miniPlayerHide()');

  const manifest = {
    candidate: 'phase7-integrated-uat-rc4',
    generatedAt: new Date().toISOString(),
    checks,
    failures,
    screens,
  };
  fs.writeFileSync(path.join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`[rc4-visual] Captured ${screens.length} screenshots -> ${destination}`);
  exitCode = 0;
}

require(driver);

app.whenReady()
  .then(main)
  .catch((err) => {
    console.error('[rc4-visual] ERROR:', err);
    failures.push(String(err));
    try {
      fs.mkdirSync(destination, { recursive: true });
      fs.writeFileSync(
        path.join(destination, 'manifest.json'),
        JSON.stringify({ candidate: 'phase7-integrated-uat-rc4', checks, failures, screens }, null, 2),
        'utf8',
      );
    } catch {}
    exitCode = 1;
  })
  .finally(() => {
    app.quit();
  });
