// Run with Electron from repository root after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/capture-phase710-rc3-visual.cjs qa/logs/phase710-final-ux-rc3
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(process.argv[2] || 'qa/logs/phase710-final-ux-rc3');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-p710-rc3-visual-'));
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

function writeWaveFixture(filePath, freqHz = 440, durationSec = 18) {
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
    const sample = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 5000);
    const offset = 44 + i * 4;
    buffer.writeInt16LE(sample, offset);
    buffer.writeInt16LE(sample, offset + 2);
  }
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
  await pause(260);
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

  writeWaveFixture(path.join(music, 'Nốt Nhạc Đầu Tiên — Bản Thu Dài Tiếng Việt Có Dấu Đầy Đủ.wav'), 440, 22);
  writeWaveFixture(path.join(music, 'Chiều Thu Hà Nội.wav'), 554, 18);
  writeWaveFixture(path.join(music, 'Đêm Nhạc Acoustic.wav'), 659, 18);

  fs.writeFileSync(
    path.join(music, 'Nốt Nhạc Đầu Tiên — Bản Thu Dài Tiếng Việt Có Dấu Đầy Đủ.lrc'),
    [
      '[00:01.00] Chạm vào từng nốt nhạc trong không gian riêng tư',
      '[00:04.00] Giữ nguyên chất lượng âm thanh nguyên bản',
      '[00:08.00] Tiếng Việt có dấu đầy đủ trên vòng cung Focus Vinyl',
    ].join('\n'),
    'utf8',
  );

  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [music] });

  const mainWin = await waitFor(() => BrowserWindow.getAllWindows()[0], 'NỐT main window');
  mainWin.webContents.setAudioMuted(true);
  mainWin.setContentSize(1366, 768);

  const runMain = (code) => mainWin.webContents.executeJavaScript(code, true);
  await waitFor(
    () => runMain('Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)').catch(() => false),
    'renderer ready',
  );

  await runMain('window.losslessApi.importFolder()');
  await pause(800);
  mainWin.reload();
  await waitFor(
    () => runMain('Boolean(document.querySelector("[data-testid=\\"mini-player\\"]") || document.querySelector("#root")?.childElementCount)').catch(() => false),
    'reloaded renderer',
  );
  await pause(600);

  // Runtime DOM checks for RC2-11 & RC2-14
  checks.homeDom = await runMain(`(() => {
    const typo = document.querySelector('[data-testid="home-editorial-typography"]');
    const lines = typo ? Array.from(typo.children) : [];
    const overflowYValues = lines.map((el) => getComputedStyle(el).overflowY);
    const header = document.querySelector('[data-testid="app-top-header"]');
    const hasCustomWinBtns = header ? Boolean(header.querySelector('svg.lucide-minus, svg.lucide-square, svg.lucide-x')) : false;
    return { overflowYValues, hasCustomWinBtns, headerHeight: header ? header.getBoundingClientRect().height : 0 };
  })()`);

  // 1. Editorial Playlist Gallery (Home)
  await snapWindow(mainWin, '01-home-editorial-rc3', 'Editorial Playlist Gallery (no vertical bars, no upper-right toolbar)');

  // 2. Library
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-library\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '02-library-songs-rc3', 'Collection-first Library with adaptive toolbar');

  // Start playing first track so Now Playing, Focus Vinyl & Mini Player have active track state
  await runMain('document.querySelector("[data-testid=\\"library-play-all-btn\\"]")?.click()');
  await pause(900);

  // 3. Search
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-search\\"]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '03-search-discovery-rc3', 'Search with Smart Discovery shortcuts');

  // 4. Connect
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-server\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '04-connect-gauges-rc3', 'State-driven Connect + Analog Resource Gauges');

  // 5. Settings -> About
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(400);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-about\\"]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '05-settings-about-rc3', 'Settings About with restored dark-violet vinyl identity');

  // 6. Dual-Tone Now Playing (active playback)
  await runMain('document.querySelector("[data-testid=\\"mini-player-title\\"]")?.click()');
  await pause(750);
  await snapWindow(mainWin, '06-now-playing-dual-tone-rc3', 'Dual-Tone Now Playing (active playback)');

  // 7. Immersive Focus Vinyl (active playback)
  await runMain('document.querySelector("[data-testid=\\"now-playing-focus-btn\\"]")?.click()');
  await pause(800);
  await snapWindow(mainWin, '07-focus-vinyl-rc3', 'Immersive Focus Vinyl (active playback)');

  // Exit focus back to normal
  await runMain('document.querySelector("[data-testid=\\"focus-exit-btn\\"]")?.click()');
  await pause(350);

  // 8. Independent Desktop Floating Mini Player (Standard + Ultra Compact, Dark & Light)
  await runMain('window.losslessApi.miniPlayerEnter({ mode: "standard", minimizeMain: false })');
  const miniWin = await waitFor(
    () => BrowserWindow.getAllWindows().find((w) => w.id !== mainWin.id),
    'NỐT Mini window',
  );
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-standard\\"]"))', true).catch(() => false),
    'Mini Player standard ready',
  );
  await pause(500);

  checks.miniDom = await miniWin.webContents.executeJavaScript(`(() => {
    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const root = document.querySelector('[data-testid="desktop-mini-player-standard"]');
    return {
      htmlBg,
      bodyBg,
      accentHex: root?.getAttribute('data-accent-hex') || null,
      title: root?.querySelector('p')?.textContent || null,
    };
  })()`, true);

  await snapWindow(miniWin, '08-mini-player-standard-dark-rc3', 'Mini Player Standard (Dark, transparent outer, dynamic palette)');

  await runMain('window.losslessApi.miniPlayerSetMode("compact")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-compact\\"]"))', true).catch(() => false),
    'Mini Player compact ready',
  );
  await pause(450);

  // Verify Ultra Compact remains visible after mainWin focus / blur cycle (RC2-08)
  mainWin.focus();
  await pause(300);
  checks.ultraCompactVisibleAfterMainFocus = miniWin.isVisible();
  await snapWindow(miniWin, '09-mini-player-compact-dark-rc3', 'Mini Player Ultra Compact (Dark, sustained visibility)');

  // Switch to Light theme and capture Mini Player
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-appearance\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-theme-light\\"]")?.click()');
  await pause(550);
  await snapWindow(miniWin, '10-mini-player-compact-light-rc3', 'Mini Player Ultra Compact (Light)');

  await runMain('window.losslessApi.miniPlayerSetMode("standard")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-standard\\"]"))', true).catch(() => false),
    'Mini Player standard light ready',
  );
  await snapWindow(miniWin, '11-mini-player-standard-light-rc3', 'Mini Player Standard (Light)');

  await runMain('window.losslessApi.miniPlayerHide()');
  exitCode = 0;
}

require(driver);

app.whenReady().then(main).catch((err) => {
  failures.push(err instanceof Error ? err.message : String(err));
  console.error('Capture failed:', err);
  exitCode = 1;
}).finally(() => {
  fs.writeFileSync(
    path.join(destination, 'manifest.json'),
    JSON.stringify({ capturedAt: new Date().toISOString(), checks, screens, failures }, null, 2),
    'utf8',
  );
  app.quit();
});
