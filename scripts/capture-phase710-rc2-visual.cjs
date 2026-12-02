// Run with Electron from repository root after `npm run build`:
//   $env:ELECTRON_RUN_AS_NODE=''; .\node_modules\electron\dist\electron.exe scripts/capture-phase710-rc2-visual.cjs qa/logs/phase710-final-ux-rc2
// Captures runtime screenshots for NỐT RC2: Main App, Analog Gauges, Settings, NỐT Mini (Standard & Compact, Dark & Light), and Protected UI.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(process.argv[2] || 'qa/logs/phase710-final-ux-rc2');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-p710-rc2-visual-'));
const music = path.join(temp, 'fixtures');
const driver = path.resolve('out/main/index.js');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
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

function writeWaveFixture(filePath, freqHz = 440, durationSec = 14) {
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
  await pause(220);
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

  writeWaveFixture(path.join(music, 'Nốt Nhạc Đầu Tiên — Bản Thu Dài Tiếng Việt Có Dấu Đầy Đủ.wav'), 440, 18);
  writeWaveFixture(path.join(music, 'Chiều Thu Hà Nội.wav'), 554, 14);
  writeWaveFixture(path.join(music, 'Đêm Nhạc Acoustic.wav'), 659, 14);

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

  // 1. Protected Editorial Playlist Gallery (Home)
  await snapWindow(mainWin, '01-home-editorial-protected', 'Protected Editorial Playlist Gallery + NỐT header');

  // 2. Library
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-library\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '02-library-songs-rc2', 'Streamlined Library toolbar + NỐT branding');

  // Start playing first track via Shuffle/Play button so Mini Player & Now Playing have active track state
  await runMain('document.querySelector("[data-testid=\\"library-play-all-btn\\"], [data-testid=\\"library-shuffle-btn\\"]")?.click()');
  await pause(900);

  // 3. Connect (Host Stopped + Analog Gauges)
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-server\\"]")?.click()');
  await pause(550);
  await snapWindow(mainWin, '03-connect-gauges-stopped', 'NỐT Connect with Analog Resource Gauges (STOPPED)');

  // 4. Settings -> Appearance (with NỐT Mini section)
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(450);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-appearance\\"]")?.click()');
  await pause(450);
  await runMain('document.querySelector("[data-testid=\\"settings-mini-player-section\\"]")?.scrollIntoView({ block: "center" })');
  await pause(250);
  await snapWindow(mainWin, '04-settings-appearance-mini', 'Settings Appearance + NỐT Mini preferences');

  // 5. Settings -> About (NỐT brand identity)
  await runMain('document.querySelector("[data-testid=\\"settings-nav-about\\"]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '05-settings-about-not', 'Settings About with NỐT icon & wordmark');

  // 6. Protected Dual-Tone Now Playing
  await runMain('document.querySelector("[data-testid=\\"mini-player-title\\"]")?.click()');
  await pause(700);
  await snapWindow(mainWin, '06-now-playing-dual-tone-protected', 'Protected Dual-Tone Now Playing');

  // 7. Protected Focus Vinyl
  await runMain('document.querySelector("[data-testid=\\"now-playing-focus-btn\\"]")?.click()');
  await pause(800);
  await snapWindow(mainWin, '07-focus-vinyl-protected', 'Protected Immersive Focus Vinyl');

  // Exit focus back to normal
  await runMain('document.querySelector("[data-testid=\\"focus-exit-btn\\"]")?.click()');
  await pause(300);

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
  await pause(550);
  await snapWindow(miniWin, '08-mini-player-standard-dark', 'NỐT Mini Standard mode (Dark, long Vietnamese title)');

  await runMain('window.losslessApi.miniPlayerSetMode("compact")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-compact\\"]"))', true).catch(() => false),
    'Mini Player compact ready',
  );
  await pause(350);
  await snapWindow(miniWin, '09-mini-player-compact-dark', 'NỐT Mini Ultra Compact mode (Dark)');

  // Switch to Light theme and capture Mini Player
  await runMain('document.querySelector("[data-testid=\\"sidebar-nav-settings\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-nav-appearance\\"]")?.click()');
  await pause(300);
  await runMain('document.querySelector("[data-testid=\\"settings-theme-light\\"]")?.click()');
  await pause(550);
  await snapWindow(miniWin, '10-mini-player-compact-light', 'NỐT Mini Ultra Compact mode (Light)');
  await runMain('window.losslessApi.miniPlayerSetMode("standard")');
  await waitFor(
    () => miniWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=\\"desktop-mini-player-standard\\"]"))', true).catch(() => false),
    'Mini Player standard light ready',
  );
  await snapWindow(miniWin, '11-mini-player-standard-light', 'NỐT Mini Standard mode (Light)');

  await runMain('window.losslessApi.miniPlayerHide()');
  exitCode = 0;
}

// Register privileged schemes & main app before app.whenReady() fires
require(driver);

app.whenReady().then(main).catch((err) => {
  failures.push(err instanceof Error ? err.message : String(err));
  console.error('Capture failed:', err);
  exitCode = 1;
}).finally(() => {
  fs.writeFileSync(
    path.join(destination, 'manifest.json'),
    JSON.stringify({ capturedAt: new Date().toISOString(), screens, failures }, null, 2),
    'utf8',
  );
  app.quit();
});
