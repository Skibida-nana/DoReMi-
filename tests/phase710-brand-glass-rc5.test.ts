import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { ProfileService, validateProfileImageBuffer } from '../src/main/services/profile-service';
import {
  parseWindowsAccentColorHex,
  tintEditorialIconDot,
} from '../src/main/services/system-appearance-helpers';
import {
  APPEARANCE_PRESETS,
  BACKGROUND_BLUR_MAX_PX,
  BACKGROUND_OVERLAY_MAX,
  DEFAULT_BACKGROUND_BLUR_PX,
  DEFAULT_BACKGROUND_OVERLAY_OPACITY,
  DEFAULT_SURFACE_OPACITY,
  SURFACE_OPACITY_MAX,
  SURFACE_OPACITY_MIN,
  clampBackgroundBlurPx,
  clampBackgroundOverlayOpacity,
  clampSurfaceOpacity,
  ensureAccessibleBrandColor,
  resolveAppearancePresetMatch,
} from '../src/shared/utils/appearance-presets';

const read = (relPath: string) => fs.readFileSync(path.resolve(relPath), 'utf8');

function makePngHeaderBuffer(width: number, height: number, extraBytes = 64): Buffer {
  const buf = Buffer.alloc(24 + extraBytes);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR length = 13
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makeJpegSofBuffer(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32);
  buf[0] = 0xff;
  buf[1] = 0xd8; // SOI
  buf[2] = 0xff;
  buf[3] = 0xc0; // SOF0
  buf.writeUInt16BE(17, 4); // segment length
  buf[6] = 8; // precision
  buf.writeUInt16BE(height, 7);
  buf.writeUInt16BE(width, 9);
  return buf;
}

function makeWebpVp8xBuffer(width: number, height: number): Buffer {
  const buf = Buffer.alloc(32);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(24, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  buf.writeUIntLE(width - 1, 24, 3);
  buf.writeUIntLE(height - 1, 27, 3);
  return buf;
}

test('RC5 Brand Assets: SVG masters, raster PNGs (16..1024), multi-res ICOs, and technical identity are valid', () => {
  const expectedSvgs = [
    'icon-primary-light.svg',
    'icon-dark.svg',
    'icon-simplified-small.svg',
    'symbol-transparent.svg',
    'icon-mono-light.svg',
    'icon-mono-dark.svg',
    'tray-icon.svg',
    'wordmark-light.svg',
    'wordmark-dark.svg',
    'lockup-horizontal-light.svg',
    'lockup-horizontal-dark.svg',
    'lockup-stacked-light.svg',
    'lockup-stacked-dark.svg',
    'future-mobile-master.svg',
    'future-android-adaptive-bg.svg',
    'future-android-adaptive-fg.svg',
  ];

  for (const name of expectedSvgs) {
    const buildSvg = read(`build/brand/${name}`);
    const srcSvg = read(`src/renderer/src/assets/brand/${name}`);
    assert.match(buildSvg, /<svg\b[^>]*viewBox="/);
    assert.ok(!/<image\b/i.test(buildSvg), `${name} must not embed raster <image>`);
    assert.equal(buildSvg, srcSvg, `${name} must match between build/brand and src/assets/brand`);
  }

  for (const size of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256, 512, 1024]) {
    const pngPath = path.resolve(`build/brand/raster/icon-${size}.png`);
    const buf = fs.readFileSync(pngPath);
    assert.equal(buf.subarray(0, 4).toString('hex'), '89504e47', `icon-${size}.png must be PNG`);
    assert.equal(buf.readUInt32BE(16), size, `icon-${size}.png width`);
    assert.equal(buf.readUInt32BE(20), size, `icon-${size}.png height`);
  }

  const iconIco = fs.readFileSync(path.resolve('build/icon.ico'));
  assert.equal(iconIco.readUInt16LE(0), 0);
  assert.equal(iconIco.readUInt16LE(2), 1);
  assert.equal(iconIco.readUInt16LE(4), 10, 'build/icon.ico must embed 10 resolutions (16..256 including 96px)');

  const trayIco = fs.readFileSync(path.resolve('build/tray.ico'));
  assert.equal(trayIco.readUInt16LE(4), 5, 'build/tray.ico must embed 5 resolutions (16..48)');

  const pkg = JSON.parse(read('package.json')) as { name: string; version: string };
  const lock = JSON.parse(read('package-lock.json')) as {
    version: string;
    packages?: Record<string, { version?: string }>;
  };
  assert.equal(pkg.name, 'lossless-player');
  assert.match(pkg.version, /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/, 'package.json version must be valid SemVer');
  assert.equal(lock.version, pkg.version, 'package-lock.json root version must match package.json');
  assert.equal(lock.packages?.['']?.version, pkg.version, 'package-lock.json packages[""].version must match package.json');
  assert.match(read('src/main/index.ts'), /app\.setAppUserModelId\(/);
  assert.match(read('src/main/index.ts'), /'com\.notmusic\.desktop'/);
});

test('Adaptive Editorial Identity: Windows accent parsing and dot tint preserve the approved mark', () => {
  assert.equal(parseWindowsAccentColorHex('ff8b5cf6'), '#FF8B5C');
  assert.equal(parseWindowsAccentColorHex('#38bdf8ff'), '#38BDF8');
  assert.equal(parseWindowsAccentColorHex('invalid'), null);

  // Dark theme lifts overly dark colors; Light theme deepens overly bright colors
  const liftedDark = ensureAccessibleBrandColor('#0A0A12', 'dark');
  assert.notEqual(liftedDark, '#0A0A12');
  const deepenedLight = ensureAccessibleBrandColor('#F5F5FF', 'light');
  assert.notEqual(deepenedLight, '#F5F5FF');

  const corner = [0, 0, 0, 0];
  const tile = [0x1d, 0x19, 0x17, 255];
  const glyph = [0xf2, 0xf4, 0xf4, 255];
  const dot = [0x87, 0x9b, 0xa6, 255];
  const original = Buffer.from([...corner, ...tile, ...glyph, ...dot]);
  assert.deepEqual(
    tintEditorialIconDot(original, '#F43F5E', 'dark'),
    Buffer.from([...corner, ...tile, ...glyph, 0x5e, 0x3f, 0xf4, 255]),
  );
  assert.deepEqual(original.subarray(-4), Buffer.from(dot));
});

test('RC5 Appearance Presets & Clamping: clamps invalid numbers and detects preset vs custom', () => {
  assert.equal(clampSurfaceOpacity(-5), SURFACE_OPACITY_MIN);
  assert.equal(clampSurfaceOpacity(99), SURFACE_OPACITY_MAX);
  assert.equal(clampSurfaceOpacity(Number.NaN), DEFAULT_SURFACE_OPACITY);

  assert.equal(clampBackgroundBlurPx(-2), 0);
  assert.equal(clampBackgroundBlurPx(120), BACKGROUND_BLUR_MAX_PX);
  assert.equal(clampBackgroundBlurPx(Number.NaN), DEFAULT_BACKGROUND_BLUR_PX);

  assert.equal(clampBackgroundOverlayOpacity(-1), 0);
  assert.equal(clampBackgroundOverlayOpacity(2), BACKGROUND_OVERLAY_MAX);
  assert.equal(clampBackgroundOverlayOpacity(Number.NaN), DEFAULT_BACKGROUND_OVERLAY_OPACITY);

  for (const preset of APPEARANCE_PRESETS) {
    assert.equal(
      resolveAppearancePresetMatch(
        preset.surfaceOpacity,
        preset.backgroundBlurPx,
        preset.backgroundOverlayOpacity,
      ),
      preset.id,
    );
  }
  assert.equal(resolveAppearancePresetMatch(0.22, 7, 0.15), 'custom');
});

test('RC5 Background Image Security & Lifecycle: validates magic/dimensions, blocks spoofs, and persists across restart', async () => {
  const tmpRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'not-rc5-profile-')));
  const dbPath = path.join(tmpRoot, 'library.db');
  const sourceDir = path.join(tmpRoot, 'user-pics');
  fs.mkdirSync(sourceDir, { recursive: true });

  // Validate supported raster formats
  assert.equal(validateProfileImageBuffer(makePngHeaderBuffer(1920, 1080), { allowGif: false }).mimeType, 'image/png');
  assert.equal(validateProfileImageBuffer(makeJpegSofBuffer(1280, 720), { allowGif: false }).mimeType, 'image/jpeg');
  assert.equal(validateProfileImageBuffer(makeWebpVp8xBuffer(2560, 1440), { allowGif: false }).mimeType, 'image/webp');

  // Reject disguised EXE, SVG, corrupted bytes, and decompression-bomb dimensions
  assert.throws(() => validateProfileImageBuffer(Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00'), { allowGif: false }));
  assert.throws(() => validateProfileImageBuffer(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), { allowGif: false }));
  assert.throws(() => validateProfileImageBuffer(makePngHeaderBuffer(9000, 9000), { allowGif: false }));

  const validPngPath = path.join(sourceDir, 'wallpaper.png');
  const badExePath = path.join(sourceDir, 'fake.png');
  fs.writeFileSync(validPngPath, makePngHeaderBuffer(1920, 1080));
  fs.writeFileSync(badExePath, Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00'));

  let conn = openLibraryDatabase(dbPath);
  let svc = new ProfileService({ db: conn.db, userDataDir: tmpRoot });

  // Import valid image -> managed copy created
  const afterImport = await svc.importCustomBackgroundFromFile(validPngPath);
  assert.equal(afterImport.homeBackgroundMode, 'custom');
  assert.ok(afterImport.customBackgroundUrl?.startsWith('lossless-media://profile/background'));

  // Failed replacement must preserve existing valid custom background
  await assert.rejects(() => svc.importCustomBackgroundFromFile(badExePath));
  assert.equal(svc.getPreferences().customBackgroundHash, afterImport.customBackgroundHash);

  // Move/delete original file -> managed copy still valid
  fs.unlinkSync(validPngPath);
  assert.equal(svc.getPreferences().homeBackgroundMode, 'custom');

  // Verify resolveProfileMediaHttpResponse serves valid managed copy and blocks traversal/invalid URLs
  const bgResp = await svc.resolveProfileMediaHttpResponse(
    new Request(`lossless-media://profile/background?v=${afterImport.customBackgroundHash}`),
  );
  assert.equal(bgResp.status, 200);
  await bgResp.body?.cancel();

  const traversalResp = await svc.resolveProfileMediaHttpResponse(
    new Request('lossless-media://profile/../../secret.txt'),
  );
  assert.equal(traversalResp.status, 403);

  // Update sliders & themeFollowSystem, then simulate restart
  svc.updatePreferences({
    themeFollowSystem: true,
    brandColorMode: 'system',
    backgroundFit: 'contain',
    surfaceOpacity: 0.14,
    backgroundBlurPx: 4,
    backgroundOverlayOpacity: 0.1,
  });
  conn.close();

  conn = openLibraryDatabase(dbPath);
  svc = new ProfileService({ db: conn.db, userDataDir: tmpRoot });
  const reloaded = svc.getPreferences();
  assert.equal(reloaded.themeFollowSystem, true);
  assert.equal(reloaded.brandColorMode, 'system');
  assert.equal(reloaded.backgroundFit, 'contain');
  assert.equal(reloaded.appearancePreset, 'crystal');
  assert.equal(reloaded.customBackgroundHash, afterImport.customBackgroundHash);

  const afterRemove = await svc.removeCustomBackground();
  assert.equal(afterRemove.customBackgroundUrl, null);
  assert.equal(afterRemove.homeBackgroundMode, 'dynamic');

  conn.close();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('RC5 Protected Screens: App.tsx excludes NowPlaying & Playlists from global wallpaper', () => {
  const appSrc = read('src/renderer/src/app/App.tsx');
  assert.match(appSrc, /const isProtectedBackdropRoute = isNowPlaying \|\| isPlaylists;/);
  assert.match(appSrc, /!isProtectedBackdropRoute &&\s*homeBackgroundMode === 'custom'/);
});
