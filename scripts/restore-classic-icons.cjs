// Run with Electron: $env:ELECTRON_RUN_AS_NODE=''; .\node_modules\electron\dist\electron.exe scripts/restore-classic-icons.cjs
// Restores build/icon.ico, build/icon.png, build/tray.ico, build/tray.png to the classic dark-violet vinyl disc identity.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const ICO_SIZES = [16, 20, 24, 32, 48, 64, 128, 256];
const TRAY_ICO_SIZES = [16, 20, 24, 32, 48];
const buildDir = path.resolve('build');

const CLASSIC_VINYL_APP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="32%" cy="26%" r="82%">
      <stop offset="0%" stop-color="#352B52"/>
      <stop offset="52%" stop-color="#1A1B25"/>
      <stop offset="100%" stop-color="#0D0E14"/>
    </radialGradient>
    <radialGradient id="disc" cx="35%" cy="30%" r="72%">
      <stop offset="0%" stop-color="#252834"/>
      <stop offset="55%" stop-color="#12141B"/>
      <stop offset="100%" stop-color="#0A0B10"/>
    </radialGradient>
    <linearGradient id="label" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B097F4"/>
      <stop offset="55%" stop-color="#8A6FD4"/>
      <stop offset="100%" stop-color="#564196"/>
    </linearGradient>
  </defs>
  <rect x="24" y="24" width="464" height="464" rx="108" fill="url(#bg)" stroke="rgba(176,151,244,0.28)" stroke-width="6"/>
  <circle cx="256" cy="256" r="176" fill="url(#disc)" stroke="rgba(255,255,255,0.16)" stroke-width="3"/>
  <circle cx="256" cy="256" r="148" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
  <circle cx="256" cy="256" r="120" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="2"/>
  <circle cx="256" cy="256" r="68" fill="url(#label)"/>
  <circle cx="256" cy="256" r="60" fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="2"/>
  <circle cx="256" cy="256" r="16" fill="#0D0E14" stroke="rgba(255,255,255,0.45)" stroke-width="3"/>
</svg>`;

const CLASSIC_VINYL_TRAY_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="tlabel" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#B097F4"/>
      <stop offset="100%" stop-color="#7C5CD6"/>
    </linearGradient>
  </defs>
  <circle cx="128" cy="128" r="112" fill="#181A24" stroke="#B097F4" stroke-width="14"/>
  <circle cx="128" cy="128" r="46" fill="url(#tlabel)"/>
  <circle cx="128" cy="128" r="16" fill="#181A24"/>
</svg>`;

function buildIcoBuffer(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dirEntries = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

async function rasterizeSvg(win, svgContent, size) {
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svgContent, 'utf8').toString('base64')}`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;"><canvas id="c" width="${size}" height="${size}"></canvas><script>
    window.__render = () => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const ctx = document.getElementById('c').getContext('2d');
        ctx.clearRect(0, 0, ${size}, ${size});
        ctx.drawImage(img, 0, 0, ${size}, ${size});
        resolve(document.getElementById('c').toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = ${JSON.stringify(dataUrl)};
    });
  </script></body></html>`;
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  const pngDataUrl = await win.webContents.executeJavaScript('window.__render()');
  return Buffer.from(pngDataUrl.split(',')[1], 'base64');
}

app.whenReady().then(async () => {
  fs.mkdirSync(buildDir, { recursive: true });
  const win = new BrowserWindow({
    width: 512,
    height: 512,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  const icoEntries = [];
  for (const size of ICO_SIZES) {
    const png = await rasterizeSvg(win, CLASSIC_VINYL_APP_SVG, size);
    icoEntries.push({ size, png });
    if (size === 256) fs.writeFileSync(path.join(buildDir, 'icon.png'), png);
  }
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), buildIcoBuffer(icoEntries));

  const trayEntries = [];
  for (const size of TRAY_ICO_SIZES) {
    const png = await rasterizeSvg(win, CLASSIC_VINYL_TRAY_SVG, size);
    trayEntries.push({ size, png });
    if (size === 32) fs.writeFileSync(path.join(buildDir, 'tray.png'), png);
  }
  fs.writeFileSync(path.join(buildDir, 'tray.ico'), buildIcoBuffer(trayEntries));
  win.destroy();
  console.log('Restored classic vinyl icons in build/');
  app.quit();
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
