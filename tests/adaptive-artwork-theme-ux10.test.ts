import assert from 'node:assert/strict';
import test from 'node:test';
import { clearAdaptiveArtworkCache, extractAdaptiveArtworkThemeFromRgbaPixels as extract,
  getCachedAdaptiveArtworkTheme, resolveAdaptiveArtworkTheme } from '../src/renderer/src/utils/adaptive-artwork';
import { extractPaletteFromRgbaPixels, NEUTRAL_ADAPTIVE_FALLBACK_PALETTE } from '../src/renderer/src/utils/dynamic-color';

const options = { artworkKey: 'cover', artworkUrl: 'cover', themeMode: 'dark', dynamicAlbumColors: true, qualityPreset: 'power-saver' } as const;
type RGB = [number, number, number];
function fixture(sample: (x: number, y: number) => RGB, size = 100) {
  const pixels = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) pixels.set([...sample(i % size, Math.floor(i / size)), 255], i * 4);
  return pixels;
}
function checkGray(hex: string) {
  assert.equal(hex.slice(1, 3), hex.slice(3, 5), hex);
  assert.equal(hex.slice(1, 3), hex.slice(5), hex);
}
const neutral: Record<string, (x: number, y: number) => RGB> = {
  'black and white': x => x % 2 ? [255,255,255] : [0,0,0],
  'JPEG chroma noise': x => x % 2 ? [8,19,7] : [238,250,243],
  '3% green watermark': x => x >= 20 && x < 23 ? [0,255,0] : [50,50,50],
  'saturated 4% border': (x,y) => Math.min(x,y,99-x,99-y) < 4 ? [255,0,255] : [100,100,100],
};
for (const [name, sample] of Object.entries(neutral)) test(name, () => {
  const pixels = fixture(sample);
  const theme = extract(pixels, options);
  assert.equal(theme.isMonochrome, true);
  assert.equal(theme.palette.isMonochrome, true);
  assert.equal(theme.palette.dominant, '#D4D4D8');
  assert.equal(extractPaletteFromRgbaPixels(pixels).dominant, theme.palette.dominant);
  for (const hex of [theme.palette.secondary, theme.darkZoneAccentHex,
    theme.lightZoneAccentHex, theme.focusAccentHex, theme.darkToneHex, theme.lightToneHex,
    theme.midToneHex]) checkGray(hex);
  assert.equal(new Set(theme.palette.glowRgb.split(', ')).size, 1);
});

const colors: Record<string, RGB> = { red: [230,35,35], blue: [40,40,235],
  yellow: [230,230,30], pastel: [195,170,170] };
for (const [name, color] of Object.entries(colors)) test(name, () => {
  const pixels = fixture(() => color);
  const theme = extract(pixels, options);
  assert.equal(theme.isMonochrome, false);
  assert.equal(theme.palette.dominant, extractPaletteFromRgbaPixels(pixels).dominant);
  const [r,g,b] = theme.palette.glowRgb.split(', ').map(Number);
  if (name === 'blue') assert.ok(b > r && b > g);
  else if (name === 'yellow') assert.ok(r === g && g > b);
  else assert.ok(r > g && r > b);
  if (name === 'pastel') assert.ok(r - g <= 30);
});
test('multicolor ranks red area first and blue second', () => {
  const theme = extract(fixture(x => x < 65 ? colors.red : colors.blue), options);
  const [r,,b] = theme.palette.glowRgb.split(', ').map(Number);
  const [r2,,b2] = theme.palette.secondaryGlowRgb.split(', ').map(Number);
  assert.ok(r > b && b2 > r2);
});
test('missing image uses neutral fallback over custom accent', async () => {
  const theme = await resolveAdaptiveArtworkTheme({ ...options, artworkUrl: '',
    userAccentFallback: { ...NEUTRAL_ADAPTIVE_FALLBACK_PALETTE, dominant: '#00FF00' } });
  assert.equal(theme.palette, NEUTRAL_ADAPTIVE_FALLBACK_PALETTE);
  checkGray(theme.focusAccentHex);
});

test('late decode cannot repopulate a cleared cache or replace the new cover', async t => {
  const loads: Array<() => void> = [];
  let color = colors.red;
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  class MockImage { onload!: () => void; onerror!: () => void;
    set src(url: string) { loads.push(() => url === 'broken' ? this.onerror() : this.onload()); }
  }
  const globals = globalThis as unknown as { document?: unknown; Image?: unknown };
  globals.Image = MockImage;
  globals.document = { createElement: () => ({ getContext: () => ({
    drawImage() {}, clearRect() {}, getImageData: () => ({ data: fixture(() => color, 64) }),
  }) }) };
  try {
    clearAdaptiveArtworkCache();
    const old = resolveAdaptiveArtworkTheme(options);
    clearAdaptiveArtworkCache();
    const fresh = resolveAdaptiveArtworkTheme(options);
    loads[1]();
    const current = await fresh;
    color = colors.blue;
    loads[0]();
    assert.notEqual((await old).palette.dominant, current.palette.dominant);
    assert.equal(getCachedAdaptiveArtworkTheme(options), current);
    const broken = resolveAdaptiveArtworkTheme({ ...options, artworkUrl: 'broken' });
    loads[2]();
    assert.equal((await broken).palette, NEUTRAL_ADAPTIVE_FALLBACK_PALETTE);
  } finally { clearAdaptiveArtworkCache(); delete globals.document; delete globals.Image; }
});
