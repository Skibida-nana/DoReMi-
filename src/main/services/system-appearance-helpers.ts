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
 * Analytical anti-aliased SDF rasterizer for the NỐT Resonance icon.
 * Generates a crisp BGRA bitmap in < 0.5 ms with zero temp files or extra BrowserWindows.
 */
export function renderResonanceIconBitmap(
  size: number,
  accentHex: string,
  themeMode: ThemeMode,
): Buffer {
  const buf = Buffer.alloc(size * size * 4);
  const { r: ar, g: ag, b: ab } = parseHexRgb(accentHex);

  const discTop = themeMode === 'light' ? { r: 43, g: 47, b: 66 } : { r: 36, g: 40, b: 58 };
  const discBot = themeMode === 'light' ? { r: 22, g: 25, b: 36 } : { r: 17, g: 19, b: 27 };
  const spindle = { r: 247, g: 246, b: 242 };

  const half = size / 2;
  const scale = size / 512;
  const aa = 1.15;

  const smoothstep = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - half;
      const py = y + 0.5 - half;
      const dist = Math.hypot(px, py);
      const r512 = dist / scale;

      const discAlpha = 1 - smoothstep(240 - aa / scale, 240 + aa / scale, r512);
      if (discAlpha <= 0) continue;

      const gradT = Math.max(0, Math.min(1, (y / size) * 0.8 + (x / size) * 0.2));
      let r = discTop.r + (discBot.r - discTop.r) * gradT;
      let g = discTop.g + (discBot.g - discTop.g) * gradT;
      let b = discTop.b + (discBot.b - discTop.b) * gradT;

      const rimDist = Math.abs(r512 - 231);
      const rimCov = (1 - smoothstep(8 - aa / scale, 8 + aa / scale, rimDist)) * 0.65;
      r = r * (1 - rimCov) + ar * rimCov;
      g = g * (1 - rimCov) + ag * rimCov;
      b = b * (1 - rimCov) + ab * rimCov;

      const angleDeg = ((Math.atan2(py, px) * 180) / Math.PI + 360) % 360;
      const inGap = angleDeg > 132 && angleDeg < 198;
      if (!inGap) {
        const arcDist = Math.abs(r512 - 175);
        const arcCov = 1 - smoothstep(16 - aa / scale, 16 + aa / scale, arcDist);
        if (arcCov > 0) {
          r = r * (1 - arcCov) + ar * arcCov;
          g = g * (1 - arcCov) + ag * arcCov;
          b = b * (1 - arcCov) + ab * arcCov;
        }
      }

      const labelCov = 1 - smoothstep(98 - aa / scale, 98 + aa / scale, r512);
      if (labelCov > 0) {
        r = r * (1 - labelCov) + ar * labelCov;
        g = g * (1 - labelCov) + ag * labelCov;
        b = b * (1 - labelCov) + ab * labelCov;
      }

      const spindleCov = 1 - smoothstep(33 - aa / scale, 33 + aa / scale, r512);
      if (spindleCov > 0) {
        r = r * (1 - spindleCov) + spindle.r * spindleCov;
        g = g * (1 - spindleCov) + spindle.g * spindleCov;
        b = b * (1 - spindleCov) + spindle.b * spindleCov;
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(b);
      buf[idx + 1] = Math.round(g);
      buf[idx + 2] = Math.round(r);
      buf[idx + 3] = Math.round(discAlpha * 255);
    }
  }
  return buf;
}
