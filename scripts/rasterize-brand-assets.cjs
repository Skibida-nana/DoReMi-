// Run with Electron: electron.exe scripts/rasterize-brand-assets.cjs
// Rasterizes NỐT SVG brand masters into PNG sizes (16..1024), multi-resolution Windows .ico,
// tray .ico, and a visual brand preview sheet.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const SIZES = [16, 20, 24, 32, 48, 64, 96, 128, 256, 512, 1024];
const ICO_SIZES = [16, 20, 24, 32, 48, 64, 128, 256];
const TRAY_ICO_SIZES = [16, 20, 24, 32, 48];

const buildDir = path.resolve('build');
const brandDir = path.join(buildDir, 'brand');
const rasterDir = path.join(brandDir, 'raster');
const previewOut = path.resolve('qa/logs/phase710-final-ux-rc2/brand-preview.png');

function buildIcoBuffer(entries) {
  // ICONDIR: reserved(2)=0, type(2)=1 (ICO), count(2)=N
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height (0 = 256)
    entry.writeUInt8(0, 2); // color count
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8); // bytes in resource
    entry.writeUInt32LE(offset, 12); // image offset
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
  const base64 = pngDataUrl.split(',')[1];
  return Buffer.from(base64, 'base64');
}

async function main() {
  fs.mkdirSync(rasterDir, { recursive: true });
  fs.mkdirSync(path.dirname(previewOut), { recursive: true });

  const win = new BrowserWindow({
    width: 1200,
    height: 900,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  const primarySvg = fs.readFileSync(path.join(brandDir, 'icon-primary-light.svg'), 'utf8');
  const simplifiedSvg = fs.readFileSync(path.join(brandDir, 'icon-simplified-small.svg'), 'utf8');
  const traySvg = fs.readFileSync(path.join(brandDir, 'tray-icon.svg'), 'utf8');
  const darkSvg = fs.readFileSync(path.join(brandDir, 'icon-dark.svg'), 'utf8');

  const icoEntries = [];
  const trayEntries = [];

  for (const size of SIZES) {
    // Use optical simplification at small sizes (<= 32px)
    const sourceSvg = size <= 32 ? simplifiedSvg : primarySvg;
    const pngBuf = await rasterizeSvg(win, sourceSvg, size);
    fs.writeFileSync(path.join(rasterDir, `icon-${size}.png`), pngBuf);

    const darkPngBuf = await rasterizeSvg(win, darkSvg, size);
    fs.writeFileSync(path.join(rasterDir, `icon-dark-${size}.png`), darkPngBuf);

    if (ICO_SIZES.includes(size)) {
      icoEntries.push({ size, png: pngBuf });
    }
    if (TRAY_ICO_SIZES.includes(size)) {
      const trayPng = await rasterizeSvg(win, traySvg, size);
      fs.writeFileSync(path.join(rasterDir, `tray-${size}.png`), trayPng);
      trayEntries.push({ size, png: trayPng });
    }
  }

  // Primary Windows multi-res .ico (used by electron-builder & BrowserWindow)
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), buildIcoBuffer(icoEntries));
  fs.writeFileSync(path.join(buildDir, 'tray.ico'), buildIcoBuffer(trayEntries));
  // 256px & 512px convenience PNGs in build/
  fs.copyFileSync(path.join(rasterDir, 'icon-256.png'), path.join(buildDir, 'icon.png'));
  fs.copyFileSync(path.join(rasterDir, 'tray-32.png'), path.join(buildDir, 'tray.png'));

  // Build visual brand preview sheet
  const wordmarkLight = fs.readFileSync(path.join(brandDir, 'wordmark-light.svg'), 'utf8');
  const wordmarkDark = fs.readFileSync(path.join(brandDir, 'wordmark-dark.svg'), 'utf8');
  const lockupHLight = fs.readFileSync(path.join(brandDir, 'lockup-horizontal-light.svg'), 'utf8');
  const lockupHDark = fs.readFileSync(path.join(brandDir, 'lockup-horizontal-dark.svg'), 'utf8');
  const lockupSLight = fs.readFileSync(path.join(brandDir, 'lockup-stacked-light.svg'), 'utf8');

  const toDataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  const sizeImgs = [16, 20, 24, 32, 48, 128, 256]
    .map((s) => {
      const b64 = fs.readFileSync(path.join(rasterDir, `icon-${s}.png`)).toString('base64');
      return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;"><img src="data:image/png;base64,${b64}" width="${s}" height="${s}" style="image-rendering:${s <= 32 ? 'pixelated' : 'auto'}"/><span style="font-size:11px;color:#52524d">${s}px</span></div>`;
    })
    .join('');

  const previewHtml = `<!DOCTYPE html><html><body style="margin:0;padding:32px;background:#F7F5F0;color:#252523;font-family:'Segoe UI',sans-serif;">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #d9d2c5;padding-bottom:16px;margin-bottom:24px;">
      <div>
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#A69B87;">NỐT Brand Identity Sheet</div>
        <h1 style="margin:4px 0 0;font-size:28px;">NỐT — Chạm vào từng nốt nhạc.</h1>
      </div>
      <div style="display:flex;gap:12px;align-items:center;">
        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;"><span style="width:16px;height:16px;border-radius:4px;background:#252523;display:inline-block;"></span>#252523</span>
        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;"><span style="width:16px;height:16px;border-radius:4px;background:#EAE4D8;border:1px solid #ccc;display:inline-block;"></span>#EAE4D8</span>
        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;"><span style="width:16px;height:16px;border-radius:4px;background:#A69B87;display:inline-block;"></span>#A69B87</span>
        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;"><span style="width:16px;height:16px;border-radius:4px;background:#F7F5F0;border:1px solid #ccc;display:inline-block;"></span>#F7F5F0</span>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-bottom:24px;">
      <div style="background:#EAE4D8;padding:24px;border-radius:16px;">
        <div style="font-size:12px;color:#6f6657;margin-bottom:12px;">Light Surface — Wordmark & Horizontal Lockup</div>
        <img src="${toDataUri(wordmarkLight)}" height="68" />
        <br/>
        <img src="${toDataUri(lockupHLight)}" height="84" />
      </div>
      <div style="background:#252523;padding:24px;border-radius:16px;">
        <div style="font-size:12px;color:#A69B87;margin-bottom:12px;">Dark Surface — Wordmark & Horizontal Lockup</div>
        <img src="${toDataUri(wordmarkDark)}" height="68" />
        <br/>
        <img src="${toDataUri(lockupHDark)}" height="84" />
      </div>
    </div>
    <div style="display:grid;grid-template-columns:1.3fr 0.7fr;gap:24px;">
      <div style="background:#fff;border:1px solid #e5dfd3;padding:24px;border-radius:16px;">
        <div style="font-size:12px;color:#6f6657;margin-bottom:16px;">Multi-Resolution Icon Clarity (16px – 256px)</div>
        <div style="display:flex;align-items:flex-end;gap:20px;flex-wrap:wrap;">${sizeImgs}</div>
      </div>
      <div style="background:#EAE4D8;padding:20px;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center;">
        <div style="font-size:12px;color:#6f6657;margin-bottom:8px;">Stacked Lockup</div>
        <img src="${toDataUri(lockupSLight)}" height="180" />
      </div>
    </div>
  </body></html>`;

  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(previewHtml)}`);
  await new Promise((r) => setTimeout(r, 250));
  const img = await win.webContents.capturePage();
  fs.writeFileSync(previewOut, img.toPNG());
  console.log('Rasterized all PNGs, build/icon.ico, build/tray.ico, and brand-preview.png');
  win.destroy();
  app.quit();
}

app.whenReady().then(main).catch((err) => {
  console.error(err);
  process.exit(1);
});
