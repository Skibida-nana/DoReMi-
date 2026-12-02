// Run with Electron from repository root after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/capture-phase710-rc5-visual.cjs
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(
  process.argv[2] || 'qa/logs/phase710-adaptive-brand-personalization-rc5',
);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-p710-rc5-visual-'));
const music = path.join(temp, 'fixtures');
const wallpaperPath = path.join(temp, 'rc5-test-wallpaper.png');
const driver = path.resolve('out/main/index.js');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screens = [];
const checks = {};
const failures = [];
const metrics = {};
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

async function snapWindow(win, name, note, extra = {}) {
  await pause(380);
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
    ...extra,
  });
}

function sampleMetrics(label) {
  const appMetrics = app.getAppMetrics();
  let totalMb = 0;
  const byType = {};
  for (const m of appMetrics) {
    const mb = Math.round((m.memory.workingSetSize / 1024) * 100) / 100;
    totalMb += mb;
    byType[m.type] = Math.round(((byType[m.type] || 0) + mb) * 100) / 100;
  }
  metrics[label] = {
    totalWorkingSetMb: Math.round(totalMb * 100) / 100,
    byTypeMb: byType,
    processCount: appMetrics.length,
  };
}

async function createTestWallpaper(win) {
  const dataUrl = await win.webContents.executeJavaScript(`(() => {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1280, 720);
    g.addColorStop(0, '#1e1b4b');
    g.addColorStop(0.42, '#7c3aed');
    g.addColorStop(0.75, '#db2777');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1280, 720);
    const rg = ctx.createRadialGradient(920, 220, 20, 920, 220, 420);
    rg.addColorStop(0, 'rgba(56, 189, 248, 0.72)');
    rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1280, 720);
    return c.toDataURL('image/png');
  })()`);
  fs.writeFileSync(wallpaperPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function main() {
  fs.mkdirSync(music, { recursive: true });
  fs.mkdirSync(destination, { recursive: true });

  const fixtures = [
    ['Midnight Resonance/01 - Đêm Mưa Lossless.wav', 440],
    ['Midnight Resonance/02 - Phố Đêm.wav', 494],
    ['Midnight Resonance/03 - Nốt Trầm.wav', 523],
    ['Analog Horizon/01 - Warm Vinyl.wav', 587],
    ['Analog Horizon/02 - Sóng Âm.wav', 659],
    ['Analog Horizon/03 - Ký Ức.wav', 698],
  ];
  for (const [rel, freq] of fixtures) {
    writeWaveFixture(path.join(music, rel), freq);
  }

  let dialogCall = 0;
  dialog.showOpenDialog = async () => {
    dialogCall += 1;
    if (dialogCall === 1) {
      return { canceled: false, filePaths: [music] };
    }
    return { canceled: false, filePaths: [wallpaperPath] };
  };

  const mainWin = await waitFor(() => BrowserWindow.getAllWindows()[0], 'NỐT main window');
  mainWin.setSize(1366, 768);
  mainWin.center();

  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(window.losslessApi)'),
    'losslessApi ready',
  );

  await createTestWallpaper(mainWin);

  // Import music folder via UI or API
  await mainWin.webContents.executeJavaScript(`(async () => {
    await window.losslessApi.importFolder();
  })()`);

  await waitFor(
    () =>
      mainWin.webContents.executeJavaScript(
        'Boolean(document.querySelector("[data-testid=home-discovery-page]") && document.querySelectorAll("[data-testid^=quick-pick-]").length > 0)',
      ),
    'populated Home Discovery',
  );

  sampleMetrics('frosted-default');
  await snapWindow(mainWin, '01-home-default-frosted', 'Home Discovery — Frosted Glass Default (30% / 12px / 20%)');

  // Crystal preset
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ appearancePreset: 'crystal', surfaceOpacity: 0.14, backgroundBlurPx: 4, backgroundOverlayOpacity: 0.10 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home after crystal',
  );
  sampleMetrics('crystal');
  await snapWindow(mainWin, '02-home-crystal', 'Home Discovery — Crystal Preset (14% / 4px / 10%)');

  // Ambient preset
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ appearancePreset: 'ambient', surfaceOpacity: 0.45, backgroundBlurPx: 22, backgroundOverlayOpacity: 0.26 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home after ambient',
  );
  sampleMetrics('ambient');
  await snapWindow(mainWin, '03-home-ambient', 'Home Discovery — Ambient Preset (45% / 22px / 26%)');

  // Solid preset
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ appearancePreset: 'solid', surfaceOpacity: 0.94, backgroundBlurPx: 0, backgroundOverlayOpacity: 0.45 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home after solid',
  );
  sampleMetrics('solid');
  await snapWindow(mainWin, '04-home-solid', 'Home Discovery — Solid Preset (94% / 0px / 45%)');

  // Restore Frosted & navigate to Library
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ appearancePreset: 'frosted', surfaceOpacity: 0.30, backgroundBlurPx: 12, backgroundOverlayOpacity: 0.20 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=nav-library]"))'),
    'Sidebar nav-library',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-library]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=library-page]"))'),
    'Library page',
  );
  await snapWindow(mainWin, '05-library-frosted', 'Library — Frosted Glass Default');

  // Profile & Personalization + import Custom Wallpaper
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-profile]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=glass-personalization-controls]"))'),
    'Profile personalization controls',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=upload-custom-bg-btn]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=app-custom-background-layer]"))'),
    'Custom wallpaper layer active',
  );
  sampleMetrics('custom-wallpaper-frosted');
  await snapWindow(mainWin, '06-profile-personalization', 'Profile & Personalization — Custom Wallpaper + Glass UI Controls');

  // Home with Custom Wallpaper (Dark)
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-home]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home with custom wallpaper',
  );
  await snapWindow(mainWin, '07-home-custom-bg-dark', 'Home Discovery — Custom Wallpaper + Dark Frosted Glass');

  // Library with Custom Wallpaper + Crystal (High Transparency)
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ appearancePreset: 'crystal', surfaceOpacity: 0.14, backgroundBlurPx: 4, backgroundOverlayOpacity: 0.10 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=nav-library]"))'),
    'Nav library after reload',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-library]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=library-page]"))'),
    'Library with custom wallpaper',
  );
  await snapWindow(mainWin, '08-library-custom-bg-dark', 'Library — Custom Wallpaper + Crystal (14% Opacity)');

  // Home with Custom Wallpaper + Light Theme
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ themeMode: 'light', appearancePreset: 'frosted', surfaceOpacity: 0.30, backgroundBlurPx: 12, backgroundOverlayOpacity: 0.20 });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home Light theme',
  );
  await snapWindow(mainWin, '09-home-custom-bg-light', 'Home Discovery — Custom Wallpaper + Light Theme');

  // Back to Dark, check Protected Playlists Gallery
  await mainWin.webContents.executeJavaScript(`(() => {
    window.losslessApi.updatePreferences({ themeMode: 'dark' });
    location.reload();
  })()`);
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=nav-playlists]"))'),
    'Nav playlists',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-playlists]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=playlists-page]"))'),
    'Protected Playlists Gallery',
  );
  checks.playlistsExcludedCustomWallpaper = await mainWin.webContents.executeJavaScript(
    '!document.querySelector("[data-testid=app-custom-background-layer]")',
  );
  await snapWindow(mainWin, '10-playlists-protected', 'Protected Editorial Playlist Gallery (Custom Wallpaper Excluded)');

  // Start playback and check Dual-Tone Now Playing & Focus Vinyl
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-home]").click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid^=quick-pick-]"))'),
    'Quick pick track',
  );
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid^=quick-pick-]").click()');
  await pause(450);
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-now-playing]")?.click() || document.querySelector("[data-testid=mini-player-open-now-playing]")?.click()');
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=now-playing-page]"))'),
    'Now Playing page',
  );
  checks.nowPlayingExcludedCustomWallpaper = await mainWin.webContents.executeJavaScript(
    '!document.querySelector("[data-testid=app-custom-background-layer]")',
  );
  await snapWindow(mainWin, '11-now-playing-dual-tone', 'Protected Dual-Tone Now Playing (Active Playback)');

  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=now-playing-mode-focus-vinyl]")?.click()');
  await pause(450);
  await snapWindow(mainWin, '12-now-playing-focus-vinyl', 'Protected Immersive Focus Vinyl (Active Playback)');

  // Responsive 960x600 on Home
  await mainWin.webContents.executeJavaScript('document.querySelector("[data-testid=nav-home]")?.click()');
  mainWin.setSize(960, 600);
  mainWin.center();
  await waitFor(
    () => mainWin.webContents.executeJavaScript('Boolean(document.querySelector("[data-testid=home-discovery-page]"))'),
    'Home 960x600',
  );
  await snapWindow(mainWin, '13-responsive-960x600', 'Responsive 960x600 — Home Discovery with Custom Wallpaper');

  fs.writeFileSync(
    path.join(destination, 'manifest.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), checks, metrics, failures, screens }, null, 2),
  );
  exitCode = failures.length === 0 ? 0 : 1;
}

require(driver);

app.whenReady()
  .then(main)
  .catch((err) => {
    failures.push(err instanceof Error ? err.message : String(err));
    fs.mkdirSync(destination, { recursive: true });
    fs.writeFileSync(
      path.join(destination, 'manifest.json'),
      JSON.stringify({ generatedAt: new Date().toISOString(), checks, metrics, failures, screens }, null, 2),
    );
    exitCode = 1;
  })
  .finally(() => {
    app.quit();
  });
