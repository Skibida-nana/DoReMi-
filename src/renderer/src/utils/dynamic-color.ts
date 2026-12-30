import type { AlbumColorPalette } from '../data/prototype-catalog';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface DynamicArtworkPalette extends AlbumColorPalette {
  isFallback: boolean;
  isMonochrome?: boolean;
}

export const NEUTRAL_ADAPTIVE_FALLBACK_PALETTE: DynamicArtworkPalette = {
  dominant: '#D4D4D4',
  secondary: '#717171',
  glowRgb: '212, 212, 212',
  secondaryGlowRgb: '113, 113, 113',
  badgeBg: 'rgba(212, 212, 212, 0.18)',
  borderGlow: 'rgba(212, 212, 212, 0.45)',
  isFallback: true,
  isMonochrome: true,
};

// Existing Now Playing callers use this name for their initial artwork placeholder.
export const FALLBACK_DOREMI_PALETTE = NEUTRAL_ADAPTIVE_FALLBACK_PALETTE;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return { h: h / 6, s, l };
}

export function hslToRgb(h: number, s: number, l: number): RgbColor {
  const hn = ((h % 1) + 1) % 1;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }

  const hue2rgb = (p: number, q: number, t: number): number => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  return {
    r: Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, hn) * 255),
    b: Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/**
 * Produces a contrast-safe dark-UI AlbumColorPalette from sampled primary and
 * secondary artwork RGB values. Guarantees readable accents against charcoal
 * surfaces without neon blowouts or dark unreadable hues.
 */
export function buildPaletteFromSampledRgb(
  primary: RgbColor,
  secondary?: RgbColor,
): DynamicArtworkPalette {
  function accent(color: RgbColor, minL: number, maxL: number, maxS: number) {
    const { h, s, l } = rgbToHsl(color.r, color.g, color.b);
    const spread = (Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b)) / 255;
    const lightness = clamp(l, minL, maxL);
    // A lightness adjustment alone can increase RGB spread, especially on pale covers.
    const saturation = spread < 0.09 || s < 0.12 ? 0
      : Math.min(s, maxS, spread / (1 - Math.abs(2 * lightness - 1)));
    return hslToRgb(h, saturation, lightness);
  }
  const safeAccent = accent(primary, 0.54, 0.72, 0.72);
  const safeSecondary = accent(secondary ?? primary, 0.32, 0.48, 0.62);
  const glowRgb = `${safeAccent.r}, ${safeAccent.g}, ${safeAccent.b}`;
  const secondaryGlowRgb = `${safeSecondary.r}, ${safeSecondary.g}, ${safeSecondary.b}`;

  return {
    dominant: rgbToHex(safeAccent),
    secondary: rgbToHex(safeSecondary),
    glowRgb,
    secondaryGlowRgb,
    badgeBg: `rgba(${glowRgb}, 0.18)`,
    borderGlow: `rgba(${glowRgb}, 0.45)`,
    isFallback: false,
    isMonochrome: safeAccent.r === safeAccent.g && safeAccent.g === safeAccent.b &&
      safeSecondary.r === safeSecondary.g && safeSecondary.g === safeSecondary.b,
  };
}

export const MONOCHROME_ARTWORK_PALETTE: DynamicArtworkPalette = {
  ...NEUTRAL_ADAPTIVE_FALLBACK_PALETTE,
  dominant: '#D4D4D8',
  isFallback: false,
};

export function artworkInset(size: number): number {
  return Math.min(Math.floor((size - 1) / 2), Math.ceil(size * 0.04));
}

export function sampleArtworkColors(pixels: Uint8ClampedArray, width: number, height: number) {
  const buckets = new Map<number, { r: number; g: number; b: number; weight: number }>();
  const insetX = artworkInset(width);
  const insetY = artworkInset(height);
  let count = 0;
  let neutralCount = 0;
  let totalWeight = 0;
  let chromaticWeight = 0;
  let chromaSum = 0;
  let luminance = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    if (x < insetX || x >= width - insetX || y < insetY || y >= height - insetY) continue;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2], alpha = pixels[i + 3];
    if (alpha < 128) continue;
    const { s, l } = rgbToHsl(r, g, b);
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const weight = alpha / 255;
    count++;
    totalWeight += weight;
    luminance += l * weight;
    chromaSum += chroma * weight;
    if (chroma < 0.09 || s < 0.12) {
      neutralCount++;
      continue;
    }
    chromaticWeight += weight;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, weight: 0 };
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    bucket.weight += weight;
    buckets.set(key, bucket);
  }
  const isMonochrome = !count || neutralCount >= count * 0.85 ||
    chromaSum < totalWeight * 0.065 || chromaticWeight < totalWeight * 0.08;
  const ranked = Array.from(buckets.values()).sort((a, b) => b.weight - a.weight);
  const colors = ranked.map(({ r, g, b, weight }) => ({ r: r / weight, g: g / weight, b: b / weight }));
  const gray = count ? 255 * luminance / totalWeight : 128;
  const primary = isMonochrome ? { r: gray, g: gray, b: gray } : colors[0];
  const secondary = isMonochrome ? undefined : colors.find(c =>
    Math.hypot(c.r - primary.r, c.g - primary.g, c.b - primary.b) >= 34);
  return { count, isMonochrome, primary, secondary };
}

export function extractPaletteFromRgbaPixels(pixels: Uint8ClampedArray): DynamicArtworkPalette {
  const width = Math.max(1, Math.round(Math.sqrt(pixels.length / 4)));
  const height = Math.ceil(pixels.length / 4 / width);
  const sample = sampleArtworkColors(pixels, width, height);
  if (!sample.count || (sample.isMonochrome && sample.primary.r < 10)) return FALLBACK_DOREMI_PALETTE;
  return sample.isMonochrome
    ? MONOCHROME_ARTWORK_PALETTE
    : buildPaletteFromSampledRgb(sample.primary, sample.secondary);
}

const MAX_PALETTE_CACHE_ENTRIES = 160;
const paletteCache = new Map<string, DynamicArtworkPalette>();
const inflightExtractions = new Map<string, Promise<DynamicArtworkPalette>>();
let sharedSampleCanvas: HTMLCanvasElement | null = null;
let sharedSampleCtx: CanvasRenderingContext2D | null = null;

function getSharedSampleContext(): CanvasRenderingContext2D | null {
  if (sharedSampleCtx) {
    return sharedSampleCtx;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  sharedSampleCanvas = document.createElement('canvas');
  sharedSampleCanvas.width = 32;
  sharedSampleCanvas.height = 32;
  sharedSampleCtx = sharedSampleCanvas.getContext('2d', { willReadFrequently: true });
  return sharedSampleCtx;
}

function setCachedPalette(imageUrl: string, palette: DynamicArtworkPalette): void {
  if (paletteCache.has(imageUrl)) {
    paletteCache.delete(imageUrl);
  }
  paletteCache.set(imageUrl, palette);
  if (paletteCache.size > MAX_PALETTE_CACHE_ENTRIES) {
    const oldestKey = paletteCache.keys().next().value;
    if (oldestKey !== undefined) {
      paletteCache.delete(oldestKey);
    }
  }
}

export function getCachedPaletteForImageUrl(imageUrl: string): DynamicArtworkPalette | null {
  const hit = paletteCache.get(imageUrl);
  if (!hit) {
    return null;
  }
  // Refresh LRU order on read
  paletteCache.delete(imageUrl);
  paletteCache.set(imageUrl, hit);
  return hit;
}

export function getPaletteCacheSize(): number {
  return paletteCache.size;
}

/**
 * Extracts a deterministic DynamicArtworkPalette from an image URL using a reused
 * offscreen 32x32 canvas, caching results with a bounded LRU map so re-renders do
 * zero image decoding and memory stays bounded on low-RAM laptops.
 */
export function extractPaletteFromImageUrl(
  imageUrl: string,
  fallback: DynamicArtworkPalette = FALLBACK_DOREMI_PALETTE,
): Promise<DynamicArtworkPalette> {
  if (!imageUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(fallback);
  }

  const cached = getCachedPaletteForImageUrl(imageUrl);
  if (cached) {
    return Promise.resolve(cached);
  }

  const inflight = inflightExtractions.get(imageUrl);
  if (inflight) {
    return inflight;
  }

  const promise = new Promise<DynamicArtworkPalette>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const ctx = getSharedSampleContext();
        if (!ctx) {
          resolve(fallback);
          return;
        }
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        const palette = extractPaletteFromRgbaPixels(data);
        setCachedPalette(imageUrl, palette);
        resolve(palette);
      } catch {
        resolve(fallback);
      }
    };

    img.onerror = () => {
      resolve(fallback);
    };

    img.src = imageUrl;
  }).finally(() => {
    inflightExtractions.delete(imageUrl);
  });

  inflightExtractions.set(imageUrl, promise);
  return promise;
}
