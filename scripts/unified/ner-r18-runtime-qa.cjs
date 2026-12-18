// Run with Electron after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/unified/ner-r18-runtime-qa.cjs
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const outDir = path.resolve(process.argv[2] || 'qa/logs/ner-r18-visual');
fs.mkdirSync(outDir, { recursive: true });
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-ner-r18-qa-'));
const musicDir = path.resolve('qa/experiments/ner-r18-fixture');
fs.mkdirSync(musicDir, { recursive: true });

app.setPath('userData', tempDir);

function writeDynamicWaveFixture(filePath, durationSec = 24) {
  const sampleRate = 44100;
  const channels = 2;
  const bitsPerSample = 16;
  const totalSamples = sampleRate * durationSec;
  const dataSize = totalSamples * channels * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    // Varying musical envelope: quiet -> percussive -> loud harmonic -> silence -> outro
    let env = 0.25;
    let freq = 220;
    if (t >= 3 && t < 9) {
      env = 0.35 + 0.65 * Math.abs(Math.sin(t * 6.0));
      freq = 110 + (Math.floor(t * 2) % 4) * 110;
    } else if (t >= 9 && t < 16) {
      env = 0.92;
      freq = 440 + 220 * Math.sin(t * 2.0);
    } else if (t >= 16 && t < 19) {
      env = 0.0;
    } else if (t >= 19) {
      env = 0.65;
      freq = 330;
    }
    const s = Math.round(
      (Math.sin(2 * Math.PI * freq * t) * 0.6 + Math.sin(2 * Math.PI * freq * 2.5 * t) * 0.4) *
        env *
        18000,
    );
    const off = 44 + i * 4;
    buf.writeInt16LE(s, off);
    buf.writeInt16LE(s, off + 2);
  }
  fs.writeFileSync(filePath, buf);
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function snap(win, name) {
  await pause(450);
  const img = await win.webContents.capturePage();
  const file = path.join(outDir, `${name}.png`);
  fs.writeFileSync(file, img.toPNG());
  return file;
}

async function run() {
  const wavPath = path.join(musicDir, 'NER-R18-Dynamic-Test.wav');
  writeDynamicWaveFixture(wavPath, 60);

  // Boot main app
  require(path.resolve('out/main/index.js'));
  await app.whenReady();

  // Wait for main window
  let mainWin = null;
  for (let i = 0; i < 80; i += 1) {
    const wins = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
    if (wins.length > 0 && wins[0].webContents.getURL()) {
      mainWin = wins[0];
      break;
    }
    await pause(150);
  }
  if (!mainWin) throw new Error('MainWindow did not appear');

  // Wait for losslessApi ready
  for (let i = 0; i < 60; i += 1) {
    const ok = await mainWin.webContents.executeJavaScript('Boolean(window.losslessApi)');
    if (ok) break;
    await pause(150);
  }
  await pause(800);

  const report = { screens: [], telemetry: {} };

  // 1. Capture Home Dark
  await snap(mainWin, '01-home-dark');
  report.screens.push('01-home-dark.png');

  // 2. Stub dialog.showOpenDialog and import fixture folder
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [musicDir] });
  const importRes = await mainWin.webContents.executeJavaScript(`
    (async () => {
      const res = await window.losslessApi.importFolder();
      return res;
    })()
  `);
  report.importRes = importRes;
  await pause(1000);

  // Navigate to Library, trigger play via library-play-all-btn
  await mainWin.webContents.executeJavaScript(`
    (() => {
      const btn = document.querySelector('[data-testid="sidebar-nav-library"]');
      if (btn) btn.click();
    })()
  `);
  await pause(800);
  await mainWin.webContents.executeJavaScript(`
    (() => {
      const playBtn = document.querySelector('[data-testid="library-play-all-btn"]');
      if (playBtn) playBtn.click();
    })()
  `);
  await pause(1400);

  // Sample Floating Player canvas pixel changes over 3.5 seconds while playing!
  const floatingSamples = await mainWin.webContents.executeJavaScript(`
    (async () => {
      const samples = [];
      const canvas = document.querySelector('[data-testid="mini-player-waveform-seek"] canvas');
      if (!canvas) return { error: 'no-canvas' };
      const ctx = canvas.getContext('2d');
      for (let k = 0; k < 10; k += 1) {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let nonZero = 0;
        let sum = 0;
        for (let i = 3; i < data.length; i += 16) {
          if (data[i] > 0) nonZero += 1;
          sum += data[i];
        }
        samples.push({ t: Date.now(), nonZero, alphaSum: sum, w: canvas.width, h: canvas.height });
        await new Promise((r) => setTimeout(r, 320));
      }
      return { samples };
    })()
  `);
  report.telemetry.floatingPlayer = floatingSamples;
  await snap(mainWin, '02-floating-player-playing');
  report.screens.push('02-floating-player-playing.png');

  // Open Desktop Mini Player and sample its canvas & liveEnergy/liveBands!
  await mainWin.webContents.executeJavaScript(`
    window.losslessApi.miniPlayerEnter({ minimizeMain: false })
  `);
  await pause(900);
  const miniWin = BrowserWindow.getAllWindows().find((w) => w !== mainWin && !w.isDestroyed());
  if (miniWin) {
    const miniSamples = await miniWin.webContents.executeJavaScript(`
      (async () => {
        const samples = [];
        for (let k = 0; k < 10; k += 1) {
          const snap = await window.losslessApi.miniPlayerGetState();
          const canvas = document.querySelector('[data-testid="mini-player-waveform-seek"] canvas');
          let alphaSum = 0;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            for (let i = 3; i < data.length; i += 16) alphaSum += data[i];
          }
          samples.push({
            t: Date.now(),
            isPlaying: snap?.isPlaying,
            barsLen: snap?.waveformBars?.length ?? 0,
            liveEnergy: snap?.liveEnergy ?? 0,
            liveBandsCount: snap?.liveBands?.length ?? 0,
            alphaSum,
          });
          await new Promise((r) => setTimeout(r, 250));
        }
        return { samples };
      })()
    `);
    report.telemetry.desktopMiniPlayer = miniSamples;
    await snap(miniWin, '03-desktop-mini-player');
    report.screens.push('03-desktop-mini-player.png');
    await mainWin.webContents.executeJavaScript(`window.losslessApi.miniPlayerHide()`);
  }

  // Capture Settings (Appearance + Playback Transition), Audio Lab, Connect, Search, Statistics, Light Mode
  const navAndSnap = async (navTestId, name, extraJs) => {
    await mainWin.webContents.executeJavaScript(`
      (() => {
        const el = document.querySelector('[data-testid="${navTestId}"]');
        if (el) el.click();
        ${extraJs || ''}
      })()
    `);
    await snap(mainWin, name);
    report.screens.push(`${name}.png`);
  };

  await navAndSnap('sidebar-nav-settings', '04-settings-appearance');
  await navAndSnap('settings-nav-playback', '05-settings-playback-transition');
  await navAndSnap('sidebar-nav-audio-lab', '06-audio-lab-toolbar');
  await navAndSnap('sidebar-nav-server', '07-connect-onboarding');
  await navAndSnap('sidebar-nav-search', '08-search');
  await navAndSnap('sidebar-nav-statistics', '09-statistics');

  // Switch to Light Mode and capture Audio Lab
  await mainWin.webContents.executeJavaScript(`
    (() => {
      document.querySelector('[data-testid="sidebar-nav-settings"]')?.click();
    })()
  `);
  await pause(350);
  await mainWin.webContents.executeJavaScript(`
    (() => {
      document.querySelector('[data-testid="settings-theme-light"]')?.click();
    })()
  `);
  await pause(450);
  await navAndSnap('sidebar-nav-audio-lab', '10-light-mode-audio-lab');

  fs.writeFileSync(path.join(outDir, 'ner-r18-runtime-qa.json'), JSON.stringify(report, null, 2));
  console.log('NER_R18_RUNTIME_QA_DONE', JSON.stringify({
    screens: report.screens.length,
    floatingFrames: report.telemetry.floatingPlayer?.samples?.length ?? 0,
    miniFrames: report.telemetry.desktopMiniPlayer?.samples?.length ?? 0,
  }));
}

run()
  .catch((err) => {
    console.error('NER_R18_RUNTIME_QA_ERR', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pause(300);
    app.quit();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
    try { fs.rmSync(musicDir, { recursive: true, force: true }); } catch {}
  });
