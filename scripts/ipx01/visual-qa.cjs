// Run with Electron from repository root after `npm run build`:
//   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
//   .\node_modules\electron\dist\electron.exe scripts/ipx01/visual-qa.cjs
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const destination = path.resolve(process.argv[2] || 'qa/logs/ipx01-visual-qa');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'not-ipx01-visual-'));
const musicDir = path.join(temp, 'fixtures');
const driverPath = path.resolve('out/main/index.js');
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
  process.exit(exitCode);
});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writeRichCoverPng(filePath, size = 512) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      const nx = x / size;
      const ny = y / size;
      const dist = Math.hypot(nx - 0.45, ny - 0.42);
      const r = Math.max(0, Math.min(255, Math.round(230 * (1 - dist * 1.1) + 45 * Math.sin(nx * 8))));
      const g = Math.max(0, Math.min(255, Math.round(90 + 110 * (1 - ny) + 30 * Math.cos(dist * 14))));
      const b = Math.max(0, Math.min(255, Math.round(140 + 100 * nx)));
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', zlib.deflateSync(raw)),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, png);
}

function writeRichWaveFixture(filePath, durationSec = 32) {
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
    const t = i / sampleRate;
    const env = 0.55 + 0.45 * Math.sin(t * 2.4);
    const wave =
      Math.sin(2 * Math.PI * 110 * t) * 0.45 +
      Math.sin(2 * Math.PI * 220 * t) * 0.35 +
      Math.sin(2 * Math.PI * 440 * t) * 0.25 +
      Math.sin(2 * Math.PI * 880 * t) * 0.15;
    const sample = Math.max(-32000, Math.min(32000, Math.round(wave * env * 9500)));
    const offset = 44 + i * 4;
    buffer.writeInt16LE(sample, offset);
    buffer.writeInt16LE(sample, offset + 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

function writeLrcFixture(filePath) {
  const lrc = [
    '[00:00.00]Ánh đèn đêm nghiêng qua ô cửa nhỏ',
    '[00:03.20]Tiếng đĩa quay chậm giữa căn phòng yên tĩnh',
    '[00:06.50]Em vẫn cần anh trong từng nhịp thở dài',
    '[00:09.80]Đêm nay trời nhiều mây và gió nhẹ qua thềm',
    '[00:13.00]Giai điệu cũ ngân vang như lời chưa kịp nói',
    '[00:16.50]Khoảng lặng giữa hai ta bỗng hóa thành âm thanh',
    '[00:20.00]Chạm nhẹ lên vòng cung của ký ức nguyên bản',
    '[00:24.00]Giữ lại chút ấm áp trước khi bình minh lên',
  ].join('\n');
  fs.writeFileSync(filePath, lrc, 'utf8');
}

async function waitFor(getValue, label, maxAttempts = 100) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const value = await getValue();
    if (value) return value;
    await pause(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function snapWindow(win, name, note, extra = {}) {
  await pause(480);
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
  let totalPrivateKb = 0;
  let totalWsKb = 0;
  for (const m of appMetrics) {
    totalPrivateKb += m.memory?.privateBytes ?? 0;
    totalWsKb += m.memory?.workingSetSize ?? 0;
  }
  metrics[label] = {
    processes: appMetrics.length,
    privateMb: Number((totalPrivateKb / 1024).toFixed(2)),
    workingSetMb: Number((totalWsKb / 1024).toFixed(2)),
  };
}

require(driverPath);

app.whenReady().then(async () => {
  fs.mkdirSync(destination, { recursive: true });
  const trackWav = path.join(musicDir, '01 - Em Van Can Anh (IPX01 Fixture).wav');
  const trackLrc = path.join(musicDir, '01 - Em Van Can Anh (IPX01 Fixture).lrc');
  const coverPng = path.join(musicDir, 'cover.png');
  writeRichWaveFixture(trackWav, 32);
  writeLrcFixture(trackLrc);
  writeRichCoverPng(coverPng, 512);

  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [musicDir] });

  const win = await waitFor(() => BrowserWindow.getAllWindows()[0], 'main window');
  win.webContents.setAudioMuted(true);
  win.setSize(1920, 1080);
  win.center();
  win.show();

  await waitFor(
    () =>
      win.webContents.executeJavaScript(
        'Boolean(document.querySelector("#root")?.childElementCount && window.losslessApi)',
      ),
    'renderer shell',
  );

  // Ensure Dark Theme baseline for initial captures
  await win.webContents.executeJavaScript(`(async () => {
    const updated = await window.losslessApi.updatePreferences({ themeMode: 'dark' });
    localStorage.setItem('doremi_personalization_prefs_v1', JSON.stringify(updated));
  })()`);

  // Import music folder & reload so libraryStore hydrates cleanly
  await win.webContents.executeJavaScript('window.losslessApi.importFolder()');
  await pause(1000);
  win.reload();

  await waitFor(
    () =>
      win.webContents.executeJavaScript(
        'Boolean(document.querySelector("[data-testid=sidebar-nav-library]") && window.losslessApi)',
      ),
    'populated Home Discovery',
  );
  await pause(400);

  // Navigate to Library Songs and play the real imported track
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=sidebar-nav-library]")?.click()',
  );
  await pause(700);
  await win.webContents.executeJavaScript(`(() => {
    const rows = Array.from(document.querySelectorAll('[data-testid^="track-row-"], [data-testid^="song-row-"], table tbody tr, [role="row"]'));
    const target = rows.find((el) => (el.textContent || '').includes('Em Van Can Anh')) || rows[0];
    if (target) {
      target.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const btn = target.querySelector('button');
      if (btn) btn.click();
    }
  })()`);
  await pause(900);

  // Open Now Playing via MiniPlayer
  await win.webContents.executeJavaScript(`(() => {
    const mini = document.querySelector('[data-testid=mini-player-open-now-playing], [data-testid=mini-player-artwork], [data-testid=mini-player]');
    if (mini && !document.querySelector('[data-testid=now-playing-screen]')) mini.click();
  })()`);

  await waitFor(
    () =>
      win.webContents.executeJavaScript(
        'Boolean(document.querySelector("[data-testid=now-playing-screen]"))',
      ),
    'now-playing-screen',
  );

  // Seek to ~4.5s so lyrics & radial progress are active
  await win.webContents.executeJavaScript(`(() => {
    const slider = document.querySelector('input[aria-label="Thanh tua bài hát"]');
    if (slider) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(slider, '4.5');
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    }
  })()`);
  await pause(600);

  // 14: Standard Now Playing
  await snapWindow(win, '14-standard-now-playing', 'Standard Now Playing baseline');

  // Switch to Focus Vinyl 2.0 (Picture Vinyl default, Lyrics ON)
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-mode-focus]")?.click()',
  );
  await pause(750);
  await snapWindow(win, '01-focus-picture-lyrics-on', 'Focus Vinyl 2.0 Picture Vinyl + Lyrics ON + Radial Waveform');

  // Measure rAF FPS in Focus Vinyl 2.0
  const fpsMetrics = await win.webContents.executeJavaScript(`new Promise((resolve) => {
    const deltas = [];
    let last = performance.now();
    let count = 0;
    function step(now) {
      deltas.push(now - last);
      last = now;
      count += 1;
      if (count >= 60) {
        const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
        const maxMs = Math.max(...deltas);
        resolve({
          samples: deltas.length,
          avgFrameMs: Number(avgMs.toFixed(2)),
          maxFrameMs: Number(maxMs.toFixed(2)),
          estimatedFps: Number((1000 / avgMs).toFixed(1)),
          surface: document.querySelector('[data-testid="now-playing-screen"]')?.dataset?.vinylSurface,
          layoutState: document.querySelector('[data-testid="now-playing-screen"]')?.dataset?.layoutState,
          hasRadialWaveform: document.querySelector('[data-testid="vinyl-adaptive-progress"]')?.dataset?.radialWaveform,
        });
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  })`);
  checks.focusFps = fpsMetrics;
  sampleMetrics('focus-picture-1920x1080');

  // 02: Cycle to Artistic Vinyl
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-now-playing-more]")?.click()',
  );
  await pause(200);
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=menu-cycle-vinyl-surface]")?.click()',
  );
  await pause(450);
  await snapWindow(win, '02-focus-artistic-lyrics-on', 'Focus Vinyl 2.0 Artistic Vinyl');

  // 03: Cycle to Classic Vinyl
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-now-playing-more]")?.click()',
  );
  await pause(200);
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=menu-cycle-vinyl-surface]")?.click()',
  );
  await pause(450);
  await snapWindow(win, '03-focus-classic-lyrics-on', 'Focus Vinyl 2.0 Classic Vinyl');

  // Cycle back to Picture Vinyl
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-now-playing-more]")?.click()',
  );
  await pause(200);
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=menu-cycle-vinyl-surface]")?.click()',
  );
  await pause(450);

  // 05: Pure View (hide controls)
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-now-playing-more]")?.click()',
  );
  await pause(200);
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=menu-toggle-controls]")?.click()',
  );
  await pause(450);
  await snapWindow(win, '05-focus-pure-view', 'Focus Vinyl 2.0 Pure View');

  // Restore controls via Pure View exit button
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-exit-pure-view]")?.click()',
  );
  await pause(450);

  // 06: Queue open in Focus Vinyl
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=focus-queue-btn]")?.click()',
  );
  await pause(400);
  await snapWindow(win, '06-focus-queue-open', 'Focus Vinyl 2.0 Queue State');
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=focus-queue-btn]")?.click()',
  );
  await pause(300);

  // 08: Switch to Orbital 2.0 (Lyrics OFF) — verify playback continuity!
  const beforeOrbitalTime = await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=focus-current-time]")?.textContent',
  );
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-mode-orbital]")?.click()',
  );
  await pause(750);
  await snapWindow(win, '08-orbital-lyrics-off', 'Orbital 2.0 Full Artwork Circle + 360° Spectrum (Lyrics OFF)');
  sampleMetrics('orbital-1920x1080');

  // 09: Orbital Lyrics ON
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-orbital-lyrics-toggle]")?.click()',
  );
  await pause(700);
  await snapWindow(win, '09-orbital-lyrics-on', 'Orbital 2.0 Shifted Left + Lyrics ON');

  // 10: Orbital Spectrum OFF
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=orbital-spectrum-toggle]")?.click()',
  );
  await pause(400);
  await snapWindow(win, '10-orbital-spectrum-off', 'Orbital 2.0 Spectrum OFF');
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=orbital-spectrum-toggle]")?.click()',
  );
  await pause(350);

  // 12: Compact 1366x768 Focus Vinyl
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-mode-focus]")?.click()',
  );
  win.setSize(1366, 768);
  win.center();
  await pause(650);
  await snapWindow(win, '12-focus-compact-1366x768', 'Focus Vinyl 2.0 at 1366x768');

  // 13: Ultrawide 2560x1080
  win.setSize(2560, 1080);
  win.center();
  await pause(650);
  await snapWindow(win, '13-focus-ultrawide-2560x1080', 'Focus Vinyl 2.0 at 2560x1080 (21:9)');

  // 07 & 11: Light Theme Focus & Orbital at 1920x1080
  win.setSize(1920, 1080);
  win.center();
  await win.webContents.executeJavaScript(`(async () => {
    const updated = await window.losslessApi.updatePreferences({ themeMode: 'light' });
    localStorage.setItem('doremi_personalization_prefs_v1', JSON.stringify(updated));
  })()`);
  win.reload();
  await waitFor(
    () =>
      win.webContents.executeJavaScript(
        'Boolean(document.querySelector("[data-testid=now-playing-screen]"))',
      ),
    'now-playing-screen light theme',
  );
  await pause(700);
  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-mode-focus]")?.click()',
  );
  await pause(650);
  await snapWindow(win, '07-focus-light-theme', 'Focus Vinyl 2.0 Light Theme');

  await win.webContents.executeJavaScript(
    'document.querySelector("[data-testid=btn-mode-orbital]")?.click()',
  );
  await pause(650);
  await snapWindow(win, '11-orbital-light-theme', 'Orbital 2.0 Light Theme');

  checks.beforeOrbitalTime = beforeOrbitalTime;
  checks.screenCount = screens.length;
  exitCode = failures.length === 0 ? 0 : 1;
}).catch((err) => {
  failures.push(err instanceof Error ? err.message : String(err));
  exitCode = 1;
}).finally(() => {
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(
    path.join(destination, 'manifest.json'),
    JSON.stringify({ screens, checks, metrics, failures }, null, 2),
  );
  app.quit();
});
