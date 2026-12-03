import type { ThemeMode } from '../../shared/types/stage5';

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return {
    r: Number.isFinite(r) ? r : 139,
    g: Number.isFinite(g) ? g : 92,
    b: Number.isFinite(b) ? b : 246,
  };
}

/**
 * Parses Electron's Windows `systemPreferences.getAccentColor()` (RRGGBBAA hex string)
 * into a standard `#RRGGBB` string, or returns null if unavailable.
 */
export function parseWindowsAccentColorHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6,8}$/i.test(clean)) return null;
  return `#${clean.slice(0, 6).toUpperCase()}`;
}

/**
 * Recolors the Warm Stone dot in a BGRA raster of the approved n. SVG.
 * Only the dot has red-minus-blue above the neutral Obsidian and Paper values.
 */
export function tintEditorialIconDot(
  source: Buffer,
  accentHex: string,
  themeMode: ThemeMode,
): Buffer {
  const tinted = Buffer.from(source);
  const accent = parseHexRgb(accentHex);
  const backgroundChroma = themeMode === 'light' ? 0xf4 - 0xf2 : 0x17 - 0x1d;
  const dotChroma = 0xa6 - 0x87;
  for (let index = 0; index < tinted.length; index += 4) {
    const chroma = tinted[index + 2] - tinted[index];
    if (tinted[index + 3] !== 255 || chroma <= 2) continue;
    const coverage = Math.min(1, (chroma - backgroundChroma) / (dotChroma - backgroundChroma));
    tinted[index] += Math.round((accent.b - 0x87) * coverage);
    tinted[index + 1] += Math.round((accent.g - 0x9b) * coverage);
    tinted[index + 2] += Math.round((accent.r - 0xa6) * coverage);
  }
  return tinted;
}
