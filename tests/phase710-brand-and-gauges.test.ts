import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  clampGaugeRatio,
  formatMetricBytes,
  resolveRamScaleBytes,
  resolveUploadScaleBytesPerSec,
} from '../src/renderer/src/components/AnalogResourceGauge';
import {
  APP_DISPLAY_NAME,
  LEGACY_DEV_USER_DATA_DIR,
  LEGACY_PACKAGED_USER_DATA_DIR,
  resolveSafeUserDataPath,
} from '../src/main/utils/user-data-path';
import {
  DOREMI_PRODUCT_NAME,
  NOT_TAGLINE_EN,
  NOT_TAGLINE_VI,
  NOT_WORDMARK,
} from '../src/shared/utils/app-metadata';

test('NỐT brand identity constants and wordmark preserve Vietnamese diacritics', () => {
  assert.equal(APP_DISPLAY_NAME, 'NỐT');
  assert.equal(DOREMI_PRODUCT_NAME, 'NỐT');
  assert.equal(NOT_WORDMARK, 'nốt.');
  assert.equal(NOT_TAGLINE_VI, 'Chạm vào từng nốt nhạc.');
  assert.equal(NOT_TAGLINE_EN, 'Every note matters.');
});

test('NỐT brand SVG, raster PNGs, and multi-resolution ICO assets exist and are valid', () => {
  const requiredSvgs = [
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
  ];

  for (const file of requiredSvgs) {
    const svgPath = path.resolve('build/brand', file);
    assert.equal(fs.existsSync(svgPath), true, `Missing SVG asset: ${file}`);
    const content = fs.readFileSync(svgPath, 'utf8');
    assert.match(content, /<svg\b/);
  }

  const requiredSizes = [16, 20, 24, 32, 48, 64, 96, 128, 256, 512, 1024];
  for (const size of requiredSizes) {
    const pngPath = path.resolve('build/brand/raster', `icon-${size}.png`);
    assert.equal(fs.existsSync(pngPath), true, `Missing raster PNG ${size}px`);
    const buf = fs.readFileSync(pngPath);
    // PNG magic header
    assert.deepEqual(buf.subarray(0, 4), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  }

  const icoPath = path.resolve('build/icon.ico');
  assert.equal(fs.existsSync(icoPath), true, 'Missing build/icon.ico');
  const ico = fs.readFileSync(icoPath);
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  const count = ico.readUInt16LE(4);
  assert.ok(count >= 6, `Expected multi-resolution ICO (>= 6 entries), got ${count}`);
});

test('Technical identity and legacy userData path remain protected after NỐT rebrand', () => {
  assert.equal(LEGACY_PACKAGED_USER_DATA_DIR, 'Lossless Player');
  assert.equal(LEGACY_DEV_USER_DATA_DIR, 'lossless-player');

  const resolved = resolveSafeUserDataPath({
    isPackaged: true,
    appDataPath: 'C:\\Users\\Test\\AppData\\Roaming',
    currentUserDataPath: 'C:\\Users\\Test\\AppData\\Roaming\\NỐT',
  });
  assert.equal(resolved.shouldOverride, true);
  assert.equal(
    resolved.targetUserDataPath,
    path.join('C:\\Users\\Test\\AppData\\Roaming', 'Lossless Player'),
  );
});

test('AnalogResourceGauge helpers handle null/missing, zero, and adaptive scales accurately', () => {
  assert.equal(clampGaugeRatio(null), null);
  assert.equal(clampGaugeRatio(undefined), null);
  assert.equal(clampGaugeRatio(Number.NaN), null);
  assert.equal(clampGaugeRatio(-0.2), 0);
  assert.equal(clampGaugeRatio(1.4), 1);
  assert.equal(clampGaugeRatio(0.45), 0.45);

  assert.equal(formatMetricBytes(0), '0 B');
  assert.equal(formatMetricBytes(1536), '1.5 KB');
  assert.equal(formatMetricBytes(128 * 1024 * 1024), '128.0 MB');

  assert.equal(resolveRamScaleBytes(128 * 1024 * 1024).label, 'Thang 512 MB');
  assert.equal(resolveRamScaleBytes(750 * 1024 * 1024).label, 'Thang 1 GB');
  assert.equal(resolveRamScaleBytes(1400 * 1024 * 1024).label, 'Thang 2 GB');

  assert.equal(resolveUploadScaleBytesPerSec(0, null).label, 'Thang 2 MB/s');
  assert.equal(resolveUploadScaleBytesPerSec(5 * 1024 * 1024, null).label, 'Thang 10 MB/s');
  const limited = resolveUploadScaleBytesPerSec(1000, 25);
  assert.equal(limited.label, 'Giới hạn 25 Mbps');
  assert.equal(limited.maxBytesPerSec, (25 * 1_000_000) / 8);
});
