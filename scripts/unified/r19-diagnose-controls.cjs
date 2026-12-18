const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-r19-diag-'));
const musicDir = path.resolve('qa/experiments/ner-r19-diag-fixture');
fs.mkdirSync(musicDir, { recursive: true });
app.setPath('userData', tempDir);

function writeWav(filePath) {
  const sr = 44100;
  const total = sr * 30;
  const buf = Buffer.alloc(44 + total * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + total * 4, 4);
  buf.write('WAVE', 8); buf.write('fmt ', 12); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(total * 4, 40);
  fs.writeFileSync(filePath, buf);
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function hitAndClick(win, testId) {
  const info = await win.webContents.executeJavaScript(`
    (() => {
      const el = document.querySelector('[data-testid="${testId}"]');
      if (!el) return { found: false };
      const r = el.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      const hit = document.elementFromPoint(cx, cy);
      const hitDesc = hit ? (hit.tagName + '#' + hit.id + '.' + (hit.className?.toString?.() || '').slice(0, 60) + ' [testid=' + (hit.getAttribute?.('data-testid') || '') + ']') : 'null';
      const isCovered = hit ? (!el.contains(hit) && hit !== el) : true;
      return { found: true, rect: { x: r.left, y: r.top, w: r.width, h: r.height }, cx, cy, isCovered, hitDesc };
    })()
  `);
  if (!info.found) return info;
  // Perform real Electron mouse click at (cx, cy)
  win.webContents.sendInputEvent({ type: 'mouseDown', x: info.cx, y: info.cy, button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: info.cx, y: info.cy, button: 'left', clickCount: 1 });
  await pause(250);
  return info;
}

async function run() {
  writeWav(path.join(musicDir, 'R19-Diag.wav'));
  require(path.resolve('out/main/index.js'));
  await app.whenReady();

  let mainWin = null;
  for (let i = 0; i < 60; i += 1) {
    const wins = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed());
    if (wins.length > 0 && wins[0].webContents.getURL()) { mainWin = wins[0]; break; }
    await pause(150);
  }
  await pause(1000);
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [musicDir] });
  await mainWin.webContents.executeJavaScript(`window.losslessApi.importFolder()`);
  await pause(800);
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="sidebar-nav-library"]')?.click()`);
  await pause(600);
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="library-play-all-btn"]')?.click()`);
  await pause(800);
  // Open Now Playing
  await mainWin.webContents.executeJavaScript(`document.querySelector('[data-testid="mini-player-title"]')?.click()`);
  await pause(800);

  const results = {};
  for (const mode of ['standard', 'focus', 'orbital']) {
    await hitAndClick(mainWin, `btn-mode-${mode}`);
    await pause(700);
    const modeRes = {};

    // Move mouse to reveal focus idle controls if needed
    mainWin.webContents.sendInputEvent({ type: 'mouseMove', x: 600, y: 400 });
    await pause(200);

    const optId = mode === 'standard' ? 'now-playing-shared-options' : mode === 'focus' ? 'focus-options-btn' : 'orbital-controls-options';
    modeRes.optionsBtn = await hitAndClick(mainWin, optId);
    modeRes.optionsPopoverOpen = await mainWin.webContents.executeJavaScript(`Boolean(document.querySelector('[role="menu"][aria-label*="Tùy chọn"]'))`);
    // Close via Escape
    mainWin.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    await pause(150);

    modeRes.quickEqBtn = await hitAndClick(mainWin, 'now-playing-quick-eq-btn');
    modeRes.quickEqPopoverOpen = await mainWin.webContents.executeJavaScript(`Boolean(document.querySelector('[data-testid="now-playing-quick-eq-popover"]'))`);
    mainWin.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    await pause(150);

    const qId = mode === 'standard' ? 'bar-queue-toggle' : mode === 'focus' ? 'focus-queue-btn' : 'orbital-controls-queue';
    modeRes.queueBtn = await hitAndClick(mainWin, qId);
    modeRes.queuePopoverOpen = await mainWin.webContents.executeJavaScript(`Boolean(document.querySelector('[data-testid="now-playing-queue-popover"]'))`);
    mainWin.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    await pause(150);

    const specId = mode === 'standard' ? 'bar-spectrum-toggle' : mode === 'focus' ? 'focus-spectrum-btn' : 'none';
    if (specId !== 'none') {
      modeRes.specBtn = await hitAndClick(mainWin, specId);
    }

    results[mode] = modeRes;
  }

  console.log('R19_DIAG_RESULT', JSON.stringify(results, null, 2));
}

run().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => {
  await pause(200);
  app.quit();
  try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(musicDir, { recursive: true, force: true }); } catch {}
});
