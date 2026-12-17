import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

function readIcoSizes(filePath: string): number[] {
  const buf = fs.readFileSync(path.resolve(filePath));
  assert.equal(buf.readUInt16LE(0), 0, `${filePath}: invalid ICO reserved bytes`);
  assert.equal(buf.readUInt16LE(2), 1, `${filePath}: invalid ICO type`);
  const count = buf.readUInt16LE(4);
  const sizes: number[] = [];
  for (let i = 0; i < count; i += 1) {
    const off = 6 + i * 16;
    const w = buf.readUInt8(off) || 256;
    const h = buf.readUInt8(off + 1) || 256;
    assert.equal(w, h, `${filePath}: entry ${i} must be square`);
    assert.equal(buf.readUInt16LE(off + 6), 32, `${filePath}: entry ${i} must be 32bpp`);
    sizes.push(w);
  }
  return sizes;
}

function assertPngDimensions(filePath: string, expectedW: number, expectedH: number): void {
  const abs = path.resolve(filePath);
  assert.equal(fs.existsSync(abs), true, `Missing PNG: ${filePath}`);
  const buf = fs.readFileSync(abs);
  assert.deepEqual(buf.subarray(0, 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]), `${filePath} not PNG`);
  assert.equal(buf.readUInt32BE(16), expectedW, `${filePath} width`);
  assert.equal(buf.readUInt32BE(20), expectedH, `${filePath} height`);
}

test('BIA-01.3: Windows ICO files embed all required multi-resolution sizes', () => {
  const expectedWinSizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256];
  assert.deepEqual(readIcoSizes('build/icon.ico'), expectedWinSizes);
  assert.deepEqual(readIcoSizes('assets/branding/windows/icon.ico'), expectedWinSizes);
  assert.deepEqual(readIcoSizes('build/tray.ico'), [16, 20, 24, 32, 48]);
  assert.deepEqual(readIcoSizes('assets/branding/tray/tray.ico'), [16, 20, 24, 32, 48]);
});

test('BIA-01.7: Unified cross-platform brand assets exist with valid dimensions', () => {
  assertPngDimensions('assets/branding/master/master-1024-transparent.png', 1024, 1024);
  assertPngDimensions('assets/branding/master/master-1024-dark.png', 1024, 1024);
  assertPngDimensions('assets/branding/master/master-1024-light.png', 1024, 1024);

  assertPngDimensions('assets/branding/android/phone/ic_launcher_foreground.png', 432, 432);
  assertPngDimensions('assets/branding/android/phone/ic_launcher_background.png', 432, 432);
  assertPngDimensions('assets/branding/android/phone/ic_launcher_monochrome.png', 432, 432);
  assertPngDimensions('assets/branding/android/phone/ic_launcher_512.png', 512, 512);
  assertPngDimensions('assets/branding/android/car/car_icon_512_high_contrast.png', 512, 512);
  assertPngDimensions('assets/branding/android/tv/tv_icon_512.png', 512, 512);
  assertPngDimensions('assets/branding/android/tv/tv_banner_1280x720.png', 1280, 720);
  assertPngDimensions('assets/branding/android/tv/tv_banner_320x180.png', 320, 180);

  assertPngDimensions('assets/branding/ios/AppIcon-1024x1024.png', 1024, 1024);
  assertPngDimensions('assets/branding/ios/AppIcon-Dark-1024x1024.png', 1024, 1024);
  assertPngDimensions('assets/branding/ios/AppIcon-Light-1024x1024.png', 1024, 1024);
  assertPngDimensions('assets/branding/ios/AppIcon-Tinted-1024x1024.png', 1024, 1024);
  assert.equal(fs.existsSync(path.resolve('assets/branding/ios/Contents.json')), true);

  assertPngDimensions('assets/branding/web/apple-touch-icon.png', 180, 180);
  assertPngDimensions('assets/branding/web/icon-192.png', 192, 192);
  assertPngDimensions('assets/branding/web/icon-512.png', 512, 512);
  assert.equal(fs.existsSync(path.resolve('src/renderer/public/favicon.svg')), true);
  assert.equal(fs.existsSync(path.resolve('src/renderer/public/favicon.ico')), true);
});

test('BIA-01.5: Packaging configs preserve App ID and enable executable icon embedding', () => {
  const baseYml = fs.readFileSync(path.resolve('electron-builder.yml'), 'utf8');
  assert.match(baseYml, /^appId:\s*com\.losslessplayer\.desktop/m);
  assert.match(baseYml, /icon:\s*build\/icon\.ico/);
  assert.match(baseYml, /installerIcon:\s*build\/icon\.ico/);
  assert.match(baseYml, /uninstallerIcon:\s*build\/icon\.ico/);
  assert.match(baseYml, /deleteAppDataOnUninstall:\s*false/);

  const stableCandYml = fs.readFileSync(
    path.resolve('scripts/nrc15b/stable-candidate-electron-builder.yml'),
    'utf8',
  );
  assert.match(stableCandYml, /^appId:\s*com\.losslessplayer\.desktop/m);
  assert.match(stableCandYml, /^productName:\s*NỐT/m);
  assert.match(stableCandYml, /executableName:\s*NOT/);
  assert.doesNotMatch(stableCandYml, /signAndEditExecutable:\s*false/);
  assert.match(baseYml, /executableName:\s*NOT/);

  const mainIdx = fs.readFileSync(path.resolve('src/main/index.ts'), 'utf8');
  const mainWin = fs.readFileSync(path.resolve('src/main/windows/main-window.ts'), 'utf8');
  assert.match(mainIdx, /app\.setAppUserModelId\(/);
  assert.match(mainIdx, /'com\.notmusic\.desktop'/);
  assert.match(mainIdx, /'com\.notmusic\.desktop\.ecu-qa'/);
  assert.match(mainIdx, /'com\.notmusic\.desktop\.ecu-dev'/);
  assert.match(mainWin, /appId:\s*'com\.notmusic\.desktop'/);
  assert.doesNotMatch(mainIdx, /NOT_DIAG_/);
  assert.doesNotMatch(mainWin, /NOT_DIAG_/);
});
