// Run with Electron: electron.exe scripts/generate-cross-platform-brand-assets.cjs
// Populates assets/branding/ with standardized NỐT brand assets for Windows, Web, Android, and iOS
// derived strictly from the official SVG masters in build/brand/.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const brandDir = path.resolve('build/brand');
const buildDir = path.resolve('build');
const outRoot = path.resolve('assets/branding');

const MASTER_SVGS = [
  'icon-primary-light.svg',
  'icon-dark.svg',
  'icon-mono-dark.svg',
  'icon-mono-light.svg',
  'icon-simplified-small.svg',
  'symbol-transparent.svg',
  'tray-icon.svg',
  'wordmark-light.svg',
  'wordmark-dark.svg',
  'lockup-horizontal-light.svg',
  'lockup-horizontal-dark.svg',
  'lockup-stacked-light.svg',
  'lockup-stacked-dark.svg',
  'future-mobile-master.svg',
  'future-android-adaptive-fg.svg',
  'future-android-adaptive-bg.svg',
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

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

async function rasterizeSvg(win, svgContent, width, height = width) {
  const dataUrl = `data:image/svg+xml;base64,${Buffer.from(svgContent, 'utf8').toString('base64')}`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;"><canvas id="c" width="${width}" height="${height}"></canvas><script>
    window.__render = () => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const ctx = document.getElementById('c').getContext('2d');
        ctx.clearRect(0, 0, ${width}, ${height});
        ctx.drawImage(img, 0, 0, ${width}, ${height});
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

// Official NỐT glyph paths extracted directly from build/brand/icon-primary-light.svg
const NOT_GLYPH_PATH =
  'M 56 82 L 84 82 L 84 98 C 94 84, 109 78, 126 78 C 152 78, 168 95, 168 124 L 168 184 L 140 184 L 140 127 C 140 110, 131 102, 117 102 C 100 102, 84 113, 84 132 L 84 184 L 56 184 Z';

function makeSquareOpaqueSvg({ bg, fg, dot, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><title>${title}</title><rect width="256" height="256" fill="${bg}"/><path fill="${fg}" d="${NOT_GLYPH_PATH}"/><circle cx="192" cy="167" r="17" fill="${dot}"/></svg>`;
}

function makeAdaptiveFgSvg({ fg, dot, title, scale = 0.78 }) {
  const offset = ((1 - scale) * 256) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256"><title>${title}</title><g transform="translate(${offset} ${offset}) scale(${scale})"><path fill="${fg}" d="${NOT_GLYPH_PATH}"/><circle cx="192" cy="167" r="17" fill="${dot}"/></g></svg>`;
}

function makeTvBannerSvg(lockupDarkSvg) {
  const inner = lockupDarkSvg
    .replace(/^<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720"><title>NỐT — Android TV Banner</title><defs><radialGradient id="g" cx="50%" cy="45%" r="65%"><stop offset="0%" stop-color="#22252C"/><stop offset="100%" stop-color="#111317"/></radialGradient></defs><rect width="1280" height="720" fill="url(#g)"/><g transform="translate(280 232) scale(1.8)">${inner}</g></svg>`;
}

async function main() {
  const dirs = [
    'master',
    'windows',
    'tray',
    'web',
    'android/phone',
    'android/phone/mipmap-mdpi',
    'android/phone/mipmap-hdpi',
    'android/phone/mipmap-xhdpi',
    'android/phone/mipmap-xxhdpi',
    'android/phone/mipmap-xxxhdpi',
    'android/car',
    'android/tv',
    'ios',
    'documentation',
  ];
  for (const d of dirs) ensureDir(path.join(outRoot, d));

  // 1. Copy official master SVGs
  for (const name of MASTER_SVGS) {
    fs.copyFileSync(path.join(brandDir, name), path.join(outRoot, 'master', name));
  }

  // 2. Sync Windows & Tray assets from build/
  fs.copyFileSync(path.join(buildDir, 'icon.ico'), path.join(outRoot, 'windows', 'icon.ico'));
  fs.copyFileSync(path.join(buildDir, 'tray.ico'), path.join(outRoot, 'tray', 'tray.ico'));
  fs.copyFileSync(path.join(buildDir, 'tray.png'), path.join(outRoot, 'tray', 'tray.png'));
  for (const s of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) {
    fs.copyFileSync(path.join(brandDir, 'raster', `icon-${s}.png`), path.join(outRoot, 'windows', `icon-${s}.png`));
  }
  fs.copyFileSync(path.join(brandDir, 'raster', 'icon-light-256.png'), path.join(outRoot, 'windows', 'icon-light-256.png'));
  for (const s of [16, 20, 24, 32, 48]) {
    fs.copyFileSync(path.join(brandDir, 'raster', `tray-${s}.png`), path.join(outRoot, 'tray', `tray-${s}.png`));
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });

  // 3. Master high-res PNGs (1024px)
  const symbolSvg = fs.readFileSync(path.join(brandDir, 'symbol-transparent.svg'), 'utf8');
  const primarySvg = fs.readFileSync(path.join(brandDir, 'icon-primary-light.svg'), 'utf8');
  const darkSvg = fs.readFileSync(path.join(brandDir, 'icon-dark.svg'), 'utf8');
  const monoDarkSvg = fs.readFileSync(path.join(brandDir, 'icon-mono-dark.svg'), 'utf8');
  const monoLightSvg = fs.readFileSync(path.join(brandDir, 'icon-mono-light.svg'), 'utf8');
  const simplifiedSvg = fs.readFileSync(path.join(brandDir, 'icon-simplified-small.svg'), 'utf8');
  const lockupDarkSvg = fs.readFileSync(path.join(brandDir, 'lockup-horizontal-dark.svg'), 'utf8');

  fs.writeFileSync(path.join(outRoot, 'master', 'master-1024-transparent.png'), await rasterizeSvg(win, symbolSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'master', 'master-1024-dark.png'), await rasterizeSvg(win, primarySvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'master', 'master-1024-light.png'), await rasterizeSvg(win, darkSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'master', 'master-1024-mono-dark.png'), await rasterizeSvg(win, monoDarkSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'master', 'master-1024-mono-light.png'), await rasterizeSvg(win, monoLightSvg, 1024));

  // 4. Web assets (favicon.svg, favicon.ico, apple-touch-icon.png, PWA icons)
  fs.copyFileSync(path.join(brandDir, 'icon-simplified-small.svg'), path.join(outRoot, 'web', 'favicon.svg'));
  const webFavEntries = [];
  for (const s of [16, 32, 48]) {
    const buf = fs.readFileSync(path.join(brandDir, 'raster', `icon-${s}.png`));
    fs.writeFileSync(path.join(outRoot, 'web', `favicon-${s}.png`), buf);
    webFavEntries.push({ size: s, png: buf });
  }
  fs.writeFileSync(path.join(outRoot, 'web', 'favicon.ico'), buildIcoBuffer(webFavEntries));
  const iosOpaqueSvg = makeSquareOpaqueSvg({ bg: '#17191D', fg: '#F4F4F2', dot: '#A69B87', title: 'NỐT Opaque Master' });
  fs.writeFileSync(path.join(outRoot, 'web', 'apple-touch-icon.png'), await rasterizeSvg(win, iosOpaqueSvg, 180));
  fs.writeFileSync(path.join(outRoot, 'web', 'icon-192.png'), await rasterizeSvg(win, primarySvg, 192));
  fs.writeFileSync(path.join(outRoot, 'web', 'icon-512.png'), await rasterizeSvg(win, primarySvg, 512));
  fs.writeFileSync(path.join(outRoot, 'web', 'icon-512-maskable.png'), await rasterizeSvg(win, iosOpaqueSvg, 512));

  // Also place favicon.svg & favicon.ico in src/renderer/public/ for web/Vite dev & build
  const rendererPublicDir = path.resolve('src/renderer/public');
  ensureDir(rendererPublicDir);
  fs.copyFileSync(path.join(outRoot, 'web', 'favicon.svg'), path.join(rendererPublicDir, 'favicon.svg'));
  fs.copyFileSync(path.join(outRoot, 'web', 'favicon.ico'), path.join(rendererPublicDir, 'favicon.ico'));

  // 5. Android Phone, Tablet (shared Adaptive), Car, and TV
  const adaptiveFgSvg = makeAdaptiveFgSvg({ fg: '#F4F4F2', dot: '#A69B87', title: 'NỐT Android Adaptive FG', scale: 0.78 });
  const adaptiveBgSvg = fs.readFileSync(path.join(brandDir, 'future-android-adaptive-bg.svg'), 'utf8');
  const adaptiveMonoSvg = makeAdaptiveFgSvg({ fg: '#FFFFFF', dot: '#FFFFFF', title: 'NỐT Android Monochrome', scale: 0.78 });

  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_foreground.svg'), adaptiveFgSvg, 'utf8');
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_background.svg'), adaptiveBgSvg, 'utf8');
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_monochrome.svg'), adaptiveMonoSvg, 'utf8');
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_foreground.png'), await rasterizeSvg(win, adaptiveFgSvg, 432));
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_background.png'), await rasterizeSvg(win, adaptiveBgSvg, 432));
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_monochrome.png'), await rasterizeSvg(win, adaptiveMonoSvg, 432));
  fs.writeFileSync(path.join(outRoot, 'android/phone', 'ic_launcher_512.png'), await rasterizeSvg(win, iosOpaqueSvg, 512));

  const androidDensities = [
    ['mipmap-mdpi', 48],
    ['mipmap-hdpi', 72],
    ['mipmap-xhdpi', 96],
    ['mipmap-xxhdpi', 144],
    ['mipmap-xxxhdpi', 192],
  ];
  for (const [dirName, px] of androidDensities) {
    const srcSvg = px <= 48 ? simplifiedSvg : primarySvg;
    fs.writeFileSync(path.join(outRoot, 'android/phone', dirName, 'ic_launcher.png'), await rasterizeSvg(win, srcSvg, px));
  }

  // Android Car (high-contrast, clear silhouette)
  const carHighContrastSvg = makeSquareOpaqueSvg({ bg: '#0E1014', fg: '#FFFFFF', dot: '#D4C7B0', title: 'NỐT Android Car High Contrast' });
  fs.writeFileSync(path.join(outRoot, 'android/car', 'car_icon_512_high_contrast.png'), await rasterizeSvg(win, carHighContrastSvg, 512));
  fs.writeFileSync(path.join(outRoot, 'android/car', 'car_icon_128_high_contrast.png'), await rasterizeSvg(win, carHighContrastSvg, 128));

  // Android TV (512x512 icon + 16:9 1280x720 & 320x180 banners)
  const tvBannerSvg = makeTvBannerSvg(lockupDarkSvg);
  fs.writeFileSync(path.join(outRoot, 'android/tv', 'tv_banner_1280x720.svg'), tvBannerSvg, 'utf8');
  fs.writeFileSync(path.join(outRoot, 'android/tv', 'tv_banner_1280x720.png'), await rasterizeSvg(win, tvBannerSvg, 1280, 720));
  fs.writeFileSync(path.join(outRoot, 'android/tv', 'tv_banner_320x180.png'), await rasterizeSvg(win, tvBannerSvg, 320, 180));
  fs.writeFileSync(path.join(outRoot, 'android/tv', 'tv_icon_512.png'), await rasterizeSvg(win, iosOpaqueSvg, 512));

  // 6. iOS (1024x1024 unrounded opaque master + Dark/Light/Tinted variants)
  const iosDarkSvg = makeSquareOpaqueSvg({ bg: '#0F1115', fg: '#F4F4F2', dot: '#A69B87', title: 'NỐT iOS Dark' });
  const iosLightSvg = makeSquareOpaqueSvg({ bg: '#F4F4F2', fg: '#17191D', dot: '#8D816C', title: 'NỐT iOS Light' });
  const iosTintedSvg = makeSquareOpaqueSvg({ bg: '#17191D', fg: '#FFFFFF', dot: '#D6D6D6', title: 'NỐT iOS Tinted' });

  fs.writeFileSync(path.join(outRoot, 'ios', 'AppIcon-1024x1024.png'), await rasterizeSvg(win, iosOpaqueSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'ios', 'AppIcon-Dark-1024x1024.png'), await rasterizeSvg(win, iosDarkSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'ios', 'AppIcon-Light-1024x1024.png'), await rasterizeSvg(win, iosLightSvg, 1024));
  fs.writeFileSync(path.join(outRoot, 'ios', 'AppIcon-Tinted-1024x1024.png'), await rasterizeSvg(win, iosTintedSvg, 1024));
  fs.writeFileSync(
    path.join(outRoot, 'ios', 'Contents.json'),
    JSON.stringify(
      {
        images: [
          { filename: 'AppIcon-1024x1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' },
          {
            appearances: [{ appearance: 'luminosity', value: 'dark' }],
            filename: 'AppIcon-Dark-1024x1024.png',
            idiom: 'universal',
            platform: 'ios',
            size: '1024x1024',
          },
          {
            appearances: [{ appearance: 'luminosity', value: 'tinted' }],
            filename: 'AppIcon-Tinted-1024x1024.png',
            idiom: 'universal',
            platform: 'ios',
            size: '1024x1024',
          },
        ],
        info: { author: 'xcode', version: 1 },
      },
      null,
      2,
    ),
  );

  // 7. Brand Manifest JSON
  const manifest = {
    brandName: 'NỐT',
    stylizedName: 'nốt.',
    designDirection: 'Editorial Signature (Concept 03)',
    generatedAt: new Date().toISOString(),
    windows: {
      ico: 'assets/branding/windows/icon.ico',
      icoResolutions: [16, 20, 24, 32, 40, 48, 64, 96, 128, 256],
      trayIco: 'assets/branding/tray/tray.ico',
      trayResolutions: [16, 20, 24, 32, 48],
    },
    platforms: ['windows', 'web', 'android/phone', 'android/tablet', 'android/car', 'android/tv', 'ios'],
  };
  fs.writeFileSync(path.join(outRoot, 'documentation', 'brand-manifest.json'), JSON.stringify(manifest, null, 2));

  win.destroy();
  console.log('Generated unified assets/branding/ tree and src/renderer/public favicons.');
  app.quit();
}

app.whenReady().then(main).catch((err) => {
  console.error(err);
  process.exit(1);
});
