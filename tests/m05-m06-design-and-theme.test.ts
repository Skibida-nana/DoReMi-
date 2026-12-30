import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { extractAdaptiveArtworkThemeFromRgbaPixels } from '../src/renderer/src/utils/adaptive-artwork';
import { buildPaletteFromSampledRgb, rgbToHsl } from '../src/renderer/src/utils/dynamic-color';

function makeSolidRgba(r: number, g: number, b: number, size = 16): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
  return buf;
}

test('M06 R11: grayscale and slightly warm/cool near-monochrome covers produce pure neutral palette with zero blue cast', () => {
  const pureGray = extractAdaptiveArtworkThemeFromRgbaPixels(makeSolidRgba(80, 80, 80), {
    artworkKey: 'gray-1',
    themeMode: 'dark',
    dynamicAlbumColors: true,
    sampleWidth: 16,
    sampleHeight: 16,
  });
  assert.equal(pureGray.isMonochrome, true);
  assert.equal(pureGray.palette.dominant, '#D4D4D8');
  assert.equal(pureGray.darkToneRgb.r, pureGray.darkToneRgb.b);

  // Simulate slight cool JPEG compression tint (s < 0.095)
  const slightlyCoolGray = extractAdaptiveArtworkThemeFromRgbaPixels(makeSolidRgba(118, 121, 128), {
    artworkKey: 'gray-2',
    themeMode: 'dark',
    dynamicAlbumColors: true,
    sampleWidth: 16,
    sampleHeight: 16,
  });
  assert.equal(slightlyCoolGray.isMonochrome, true);
  const darkHsl = rgbToHsl(
    slightlyCoolGray.darkToneRgb.r,
    slightlyCoolGray.darkToneRgb.g,
    slightlyCoolGray.darkToneRgb.b,
  );
  assert.ok(darkHsl.s <= 0.02, `expected neutral saturation <= 0.02, got ${darkHsl.s}`);
});

test('M06 R11: vivid cover produces saturated non-monochrome palette', () => {
  const crimson = extractAdaptiveArtworkThemeFromRgbaPixels(makeSolidRgba(195, 42, 60), {
    artworkKey: 'crimson-1',
    themeMode: 'dark',
    dynamicAlbumColors: true,
    sampleWidth: 16,
    sampleHeight: 16,
  });
  assert.equal(crimson.isMonochrome, false);
  // Complementary equal red + cyan must NOT be misclassified as monochrome
  const redCyan = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < redCyan.length; i += 4) {
    const isRed = (i / 4) % 2 === 0;
    redCyan[i] = isRed ? 220 : 20;
    redCyan[i + 1] = isRed ? 20 : 220;
    redCyan[i + 2] = isRed ? 20 : 220;
    redCyan[i + 3] = 255;
  }
  const complementary = extractAdaptiveArtworkThemeFromRgbaPixels(redCyan, {
    artworkKey: 'red-cyan',
    themeMode: 'dark',
    dynamicAlbumColors: true,
    sampleWidth: 16,
    sampleHeight: 16,
  });
  assert.equal(complementary.isMonochrome, false);
  const neutralPalette = buildPaletteFromSampledRgb({ r: 120, g: 122, b: 125 });
  assert.equal(neutralPalette.dominant, neutralPalette.dominant.toUpperCase());
});

test('Section 3 Contract: Windows MiniPlayer uses Static Waveform without RAF; NowPlaying uses original progress bar', () => {
  const seekBar = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/components/HybridWaveformSeekBar.tsx'),
    'utf8',
  );
  assert.match(seekBar, /getTrackWaveformPeaks/);
  assert.doesNotMatch(seekBar, /requestAnimationFrame/);
  const mini = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/components/MiniPlayer.tsx'),
    'utf8',
  );
  assert.match(mini, /<HybridWaveformSeekBar/);
  const np = fs.readFileSync(
    path.join(process.cwd(), 'src/renderer/src/pages/NowPlayingPage.tsx'),
    'utf8',
  );
  assert.doesNotMatch(np, /<HybridWaveformSeekBar/);
  assert.match(np, /lp-slider/);
});
