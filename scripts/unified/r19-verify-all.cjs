const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const outDir = path.resolve(process.argv[2] || 'qa/logs/r19-visual');
fs.mkdirSync(outDir, { recursive: true });
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-r19-qa-'));
const musicDir = path.resolve('qa/experiments/ner-r19-qa-fixture');
fs.mkdirSync(musicDir, { recursive: true });
app.setPath('userData', tempDir);

function writeDynamicWav(filePath, durationSec = 60) {
  const sr = 44100;
  const total = sr * durationSec;
  const buf = Buffer.alloc(44 + total * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + total * 4, 4);
  buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(total * 4, 40);
  for (let i = 0; i < total; i += 1) {
    const t = i / sr;
    const env = t < 3 ? 0.3 : t < 12 ? 0.9 : t < 15 ? 0.15 : 0.75;
    const freq = 220 + 220 * Math.abs(Math.sin(t * 2.5));
    const s = Math.round(Math.sin(2 * Math.PI * freq * t) * env * 18000);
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
  return `${name}.png`;
}

async function clickCenter(win, selector) {
  win.focus();
  const info = await win.webContents.executeJavaScript(`
    (() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      const hit = document.elementFromPoint(cx, cy);
      const covered = hit ? (!el.contains(hit) && hit !== el) : true;
      const hitDesc = hit ? (hit.getAttribute('data-testid') || (hit.tagName + '.' + String(hit.className || '').slice(0, 60))) : null;
      return { found: true, cx, cy, covered, hitDesc, w: Math.round(r.width), h: Math.round(r.height) };
    })()
  `);
  if (!info.found) return info;
  win.webContents.sendInputEvent({ type: 'mouseDown', x: info.cx, y: info.cy, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: info.cx, y: info.cy, button: 'left', clickCount: 1 });
  await pause(280);
  return info;
}

async function verifyModeControls(win, mode) {
  const modeClick = await clickCenter(win, `[data-testid="btn-mode-${mode}"]`);
  await pause(650);
  const activeMode = await win.webContents.executeJavaScript(
    `document.querySelector('[data-testid="now-playing-screen"]')?.getAttribute('data-mode')`,
  );
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 640, y: 400 });
  await pause(150);

  const res = { modeClick, activeMode };
  const optSel =
    mode === 'standard'
      ? '[data-testid="now-playing-shared-options"]'
      : mode === 'focus'
        ? '[data-testid="focus-options-btn"]'
        : '[data-testid="orbital-controls-options"]';
  res.optionsClick = await clickCenter(win, optSel);
  res.optionsOpen = await win.webContents.executeJavaScript(
    `Boolean(document.querySelector('[data-testid="playback-options-menu"]'))`,
  );
  // Actually click a repeat option inside popover and verify state changed
  if (res.optionsOpen) {
    res.repeatClick = await clickCenter(win, '[data-testid="playback-repeat-option-one"]');
    res.repeatUpdated = await win.webContents.executeJavaScript(
      `document.querySelector(${JSON.stringify(optSel)})?.getAttribute('data-repeat-mode')`,
    );
    await clickCenter(win, '[data-testid="playback-repeat-option-off"]');
  }
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  await pause(180);

  // Quick EQ: open, toggle DSP, verify state, close
  res.quickEqRects = await win.webContents.executeJavaScript(
    `Array.from(document.querySelectorAll('[data-testid="now-playing-quick-eq-btn"]')).map(el => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), pe: getComputedStyle(el).pointerEvents, vis: getComputedStyle(el).visibility }; })`
  );
  if (mode === 'orbital') {
    res.orbitalFooterHtml = await win.webContents.executeJavaScript(
      `Array.from(document.querySelectorAll('[data-testid^="orbital-"]')).map(el => el.getAttribute('data-testid'))`
    );
  }
  res.quickEqClick = await clickCenter(win, '[data-testid="now-playing-quick-eq-btn"]');
  res.quickEqOpen = await win.webContents.executeJavaScript(
    `Boolean(document.querySelector('[data-testid="now-playing-quick-eq-popover"]'))`,
  );
  if (res.quickEqOpen) {
    const before = await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="quick-eq-toggle"]')?.getAttribute('aria-checked')`,
    );
    await clickCenter(win, '[data-testid="quick-eq-toggle"]');
    const after = await win.webContents.executeJavaScript(
      `document.querySelector('[data-testid="quick-eq-toggle"]')?.getAttribute('aria-checked')`,
    );
    res.quickEqToggled = before !== after;
    await clickCenter(win, '[data-testid="quick-eq-toggle"]');
  }
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  await pause(180);

  // Queue: open and toggle close cleanly
  const qSel =
    mode === 'standard'
      ? '[data-testid="bar-queue-toggle"]'
      : mode === 'focus'
        ? '[data-testid="focus-queue-btn"]'
        : '[data-testid="orbital-controls-queue"]';
  res.queueClick = await clickCenter(win, qSel);
  res.queueOpen = await win.webContents.executeJavaScript(
    `Boolean(document.querySelector('[data-testid="now-playing-queue-popover"]'))`,
  );
  if (res.queueOpen) {
    await clickCenter(win, qSel);
    res.queueClosedByToggle = await win.webContents.executeJavaScript(
      `!document.querySelector('[data-testid="now-playing-queue-popover"]')`,
    );
  }

  // Spectrum toggle
  const specSel =
    mode === 'standard'
      ? '[data-testid="bar-spectrum-toggle"]'
      : mode === 'focus'
        ? '[data-testid="focus-spectrum-btn"]'
        : '[data-testid="orbital-spectrum-toggle"]';
  const specBefore = await win.webContents.executeJavaScript(
    `document.querySelector(${JSON.stringify(specSel)})?.getAttribute('aria-pressed')`,
  );
  res.specClick = await clickCenter(win, specSel);
  const specAfter = await win.webContents.executeJavaScript(
    `document.querySelector(${JSON.stringify(specSel)})?.getAttribute('aria-pressed')`,
  );
  res.specToggled = specBefore !== specAfter;
  // Restore spectrum visible
  if (specAfter !== 'true') {
    await clickCenter(win, specSel);
  }
  return res;
}

async function run() {
  writeDynamicWav(path.join(musicDir, 'R19-Verify.wav'), 60);
  require(path.resolve('out/main/index.js'));
  await app.whenReady();

  let mainWin = null;
  for (let i = 0; i < 60; i += 1) {
    const wins = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
    if (wins.length > 0 && wins[0].webContents.getURL()) { mainWin = wins[0]; break; }
    await pause(150);
  }
  await pause(900);
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [musicDir] });
  await mainWin.webContents.executeJavaScript(`window.losslessApi.importFolder()`);
  await pause(700);
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="sidebar-nav-library"]')?.click()`);
  await pause(600);
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="library-play-all-btn"]')?.click()`);
  await pause(1100);

  const report = { screens: [], modes: {}, staticWaveform: {} };

  // Floating Player static waveform screenshot & check
  report.screens.push(await snap(mainWin, '01-floating-player-static-waveform'));

  // Desktop Mini Player static waveform screenshot & check
  await mainWin.webContents.executeJavaScript(`window.losslessApi.miniPlayerEnter({ minimizeMain: false })`);
  await pause(900);
  const miniWin = BrowserWindow.getAllWindows().find((w) => w !== mainWin && !w.isDestroyed());
  if (miniWin) {
    report.staticWaveform.mini = await miniWin.webContents.executeJavaScript(`
      (async () => {
        const s1 = await window.losslessApi.miniPlayerGetState();
        await new Promise((r) => setTimeout(r, 600));
        const s2 = await window.losslessApi.miniPlayerGetState();
        return {
          barsLen1: s1?.waveformBars?.length ?? 0,
          barsLen2: s2?.waveformBars?.length ?? 0,
          sameGeometry: JSON.stringify(s1?.waveformBars) === JSON.stringify(s2?.waveformBars),
          posAdvanced: (s2?.positionSec ?? 0) > (s1?.positionSec ?? 0),
          liveEnergy1: s1?.liveEnergy,
          liveEnergy2: s2?.liveEnergy,
        };
      })()
    `);
    report.screens.push(await snap(miniWin, '02-desktop-mini-static-waveform'));
    await mainWin.webContents.executeJavaScript(`window.losslessApi.miniPlayerHide()`);
  }

  // Open Now Playing
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="mini-player-title"]')?.click()`);
  await pause(800);

  // Verify all 3 modes interactively
  report.modes.standard = await verifyModeControls(mainWin, 'standard');
  report.screens.push(await snap(mainWin, '03-now-playing-standard-dark'));

  // Quick EQ popover open screenshot
  await clickCenter(mainWin, '[data-testid="now-playing-quick-eq-btn"]');
  await pause(300);
  report.screens.push(await snap(mainWin, '04-now-playing-quick-eq-open'));
  winEscape(mainWin);
  await pause(250);
  await clickCenter(mainWin, '[data-testid="now-playing-screen"]');
  await pause(150);

  // Focus Vinyl
  report.modes.focus = await verifyModeControls(mainWin, 'focus');
  report.screens.push(await snap(mainWin, '05-focus-vinyl-dense-spectrum'));

  // Orbital (lyrics closed + opened)
  report.modes.orbital = await verifyModeControls(mainWin, 'orbital');
  await pause(600);
  report.orbitalSnapMode = await mainWin.webContents.executeJavaScript(
    `document.querySelector('[data-testid="now-playing-screen"]')?.getAttribute('data-mode')`,
  );
  report.screens.push(await snap(mainWin, '06-orbital-lyrics-closed'));
  await clickCenter(mainWin, '[data-testid="btn-orbital-lyrics-toggle"]');
  await pause(650);
  report.screens.push(await snap(mainWin, '07-orbital-lyrics-opened'));

  // Maximized Standard Now Playing
  await clickCenter(mainWin, '[data-testid="btn-mode-standard"]');
  await pause(450);
  mainWin.maximize();
  await pause(450);
  report.screens.push(await snap(mainWin, '08-now-playing-standard-maximized'));
  mainWin.unmaximize();
  await pause(350);

  // Light Mode Now Playing
  await mainWin.webContents.executeJavaScript(`document.documentElement.setAttribute('data-theme', 'light')`);
  await pause(350);
  report.screens.push(await snap(mainWin, '09-now-playing-standard-light'));
  await mainWin.webContents.executeJavaScript(`document.documentElement.setAttribute('data-theme', 'dark')`);

  fs.writeFileSync(path.join(outDir, 'r19-verify-report.json'), JSON.stringify(report, null, 2));
  console.log('R19_VERIFY_DONE', JSON.stringify(report, null, 2));
}

function winEscape(win) {
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
}

run().catch((e) => { console.error('R19_VERIFY_ERR', e); process.exitCode = 1; }).finally(async () => {
  await pause(200);
  app.quit();
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(musicDir, { recursive: true, force: true }); } catch {}
});
