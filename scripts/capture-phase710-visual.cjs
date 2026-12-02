// Run with Electron from the repository root after `npm run build`.
// Generates pure-Node PCM WAV fixtures (no ffmpeg dependency) and captures Phase 7.10 visual evidence.
const { app, BrowserWindow, dialog } = require('electron');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const destination = path.resolve(process.argv[2] || 'qa/logs/phase710-final-visual');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-p710-visual-'));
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
    const sample = Math.round(Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 6000);
    const offset = 44 + i * 4;
    buffer.writeInt16LE(sample, offset);
    buffer.writeInt16LE(sample, offset + 2);
  }
  fs.writeFileSync(filePath, buffer);
}

async function waitFor(getValue, label) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const value = await getValue();
    if (value) return value;
    await pause(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function main() {
  fs.mkdirSync(music, { recursive: true });
  fs.mkdirSync(destination, { recursive: true });

  writeWaveFixture(path.join(music, 'DoReMi Dawn.wav'), 440, 14);
  writeWaveFixture(path.join(music, 'DoReMi Noon.wav'), 554, 14);
  writeWaveFixture(path.join(music, 'DoReMi Dusk.wav'), 659, 14);

  fs.writeFileSync(
    path.join(music, 'DoReMi Dawn.lrc'),
    [
      '[00:01.00] Tiếng Việt có dấu đầy đủ cho bài kiểm thử vòng cung Focus Vinyl',
      '[00:04.00] 日本語の歌詞 · 한국어 가사',
      '[00:08.00] Short line for radial transition',
      '[00:11.00] Final lyric line',
    ].join('\n'),
    'utf8',
  );

  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [music] });
  require(driver);
  const win = await waitFor(() => BrowserWindow.getAllWindows()[0], 'DoReMi window');
  win.webContents.setAudioMuted(true);
  win.setContentSize(1366, 768);

  const run = (code) => win.webContents.executeJavaScript(code, true);
  const ready = () =>
    run('Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)').catch(
      () => false,
    );
  await waitFor(ready, 'renderer ready');
  await run('window.losslessApi.importFolder()');
  const loaded = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
  win.reload();
  await loaded;
  await waitFor(ready, 'renderer after import');

  async function click(selector) {
    const query = `document.querySelector(${JSON.stringify(selector)})`;
    await waitFor(() => run(`Boolean(${query})`), selector);
    await run(`${query}.click()`);
    await pause(350);
  }

  async function capture(screen, navigate, options = {}) {
    try {
      if (options.size) {
        win.setContentSize(options.size[0], options.size[1]);
        await pause(250);
      }
      if (typeof options.zoom === 'number') {
        win.webContents.setZoomFactor(options.zoom);
        await pause(250);
      }
      if (navigate) {
        await navigate();
      }
      await pause(550);
      const meta = await run(
        '({ theme: document.documentElement.dataset.theme, dpr: window.devicePixelRatio })',
      );
      const image = await win.webContents.capturePage();
      if (image.isEmpty()) throw new Error('Empty image');
      const file = `${screen}.png`;
      fs.writeFileSync(path.join(destination, file), image.toPNG());
      screens.push({
        screen,
        file,
        theme: meta.theme,
        dpr: meta.dpr,
        zoomFactor: options.zoom ?? 1,
        viewport: win.getContentSize(),
        imageSize: image.getSize(),
        fixtureState: 'Isolated 3-track WAV + LRC fixture',
        status: 'CAPTURED',
      });
    } catch (error) {
      failures.push({ screen, reason: error.message });
    }
  }

  // 1. Protected & Primary Screens (1366x768, Dark)
  await capture('01-home-editorial', () => click('[data-testid="sidebar-nav-home"]'));
  await capture('02-library-songs', () => click('[data-testid="sidebar-nav-library"]'));
  await capture('03-search', () => click('[data-testid="sidebar-nav-search"]'));
  await capture('04-profile', () => click('[data-testid="sidebar-profile-avatar-btn"]'));
  await capture('05-audio-lab', () => click('[data-testid="sidebar-nav-audio-lab"]'));

  // 2. Connect (Phase 7.9)
  await capture('06-connect-minimal', () => click('[data-testid="sidebar-nav-server"]'));
  await capture('07-connect-advanced', () => click('[data-testid="server-toggle-advanced-tabs-btn"]'));

  // 3. All 7 Settings Groups (Phase 7.7)
  await capture('08-settings-playback', () => click('[data-testid="sidebar-nav-settings"]'));
  await capture('09-settings-appearance', () => click('[data-testid="settings-nav-appearance"]'));
  await capture('10-settings-audio', () => click('[data-testid="settings-nav-audio"]'));
  await capture('11-settings-library', () => click('[data-testid="settings-nav-library"]'));
  await capture('12-settings-connect', () => click('[data-testid="settings-nav-connect"]'));
  await capture('13-settings-privacy', () => click('[data-testid="settings-nav-privacy"]'));
  await capture('14-settings-about', () => click('[data-testid="settings-nav-about"]'));

  // Light theme + Simulated 125% zoom
  await capture('15-settings-light-1366x768', async () => {
    await click('[data-testid="settings-nav-appearance"]');
    await click('[data-testid="settings-theme-light"]');
  });
  await capture(
    '16-settings-zoom125',
    () => click('[data-testid="settings-nav-privacy"]'),
    { zoom: 1.25 },
  );
  await capture(
    '17-library-1024x600',
    async () => {
      await click('[data-testid="settings-nav-appearance"]');
      await click('[data-testid="settings-theme-dark"]');
      await click('[aria-label="Thư viện nhạc"]');
    },
    { size: [1024, 600], zoom: 1 },
  );

  // 4. Playback, Sleep Timer, Focus Vinyl (1366x768 & 1920x1080)
  await capture(
    '18-playback-sleep-timer',
    async () => {
      await click('[data-testid="library-toolbar-play-random-btn"]');
      await pause(600);
      await click('[data-testid="mini-player-options-btn"]');
    },
    { size: [1366, 768] },
  );
  await capture('19-now-playing-focus-vinyl', async () => {
    await click('[aria-label="Mở rộng Đang phát"]');
    await pause(300);
    await click('[data-testid="now-playing-mode-focus"]');
  });
  await capture(
    '20-focus-vinyl-1920x1080',
    null,
    { size: [1920, 1080] },
  );

  const mainSha256 = createHash('sha256').update(fs.readFileSync(driver)).digest('hex');
  const manifest = {
    version: '1.0.0-rc.9',
    candidateId: 'phase7-integrated-uat-rc1',
    electronVersion: process.versions.electron,
    mainSha256,
    capturedAt: new Date().toISOString(),
    screenCount: screens.length,
    failureCount: failures.length,
    screens,
    failures,
  };
  fs.writeFileSync(path.join(destination, 'manifest.json'), JSON.stringify(manifest, null, 2));
  exitCode = failures.length === 0 && screens.length >= 18 ? 0 : 1;
}

main()
  .catch((error) => {
    console.error(error);
    exitCode = 1;
  })
  .finally(() => {
    app.quit();
  });
