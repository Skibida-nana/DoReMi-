import type {
  AppearancePresetId,
  BackgroundFitMode,
  BrandColorMode,
  ThemeMode,
} from '../types/stage5';

export interface AppearancePresetDefinition {
  id: Exclude<AppearancePresetId, 'custom'>;
  label: string;
  description: string;
  surfaceOpacity: number;
  backgroundBlurPx: number;
  backgroundOverlayOpacity: number;
}

export const DEFAULT_BRAND_ACCENT_HEX = '#8B5CF6';
export const DEFAULT_SURFACE_OPACITY = 0.30;
export const DEFAULT_BACKGROUND_BLUR_PX = 12;
export const DEFAULT_BACKGROUND_OVERLAY_OPACITY = 0.20;

export const SURFACE_OPACITY_MIN = 0.08;
export const SURFACE_OPACITY_MAX = 0.98;
export const BACKGROUND_BLUR_MIN_PX = 0;
export const BACKGROUND_BLUR_MAX_PX = 40;
export const BACKGROUND_OVERLAY_MIN = 0;
export const BACKGROUND_OVERLAY_MAX = 0.85;

export const APPEARANCE_PRESETS: readonly AppearancePresetDefinition[] = [
  {
    id: 'crystal',
    label: 'Pha lê (Crystal)',
    description: 'Bề mặt trong suốt cao, làm mờ nền rất nhẹ để giữ độ sắc nét.',
    surfaceOpacity: 0.14,
    backgroundBlurPx: 4,
    backgroundOverlayOpacity: 0.10,
  },
  {
    id: 'frosted',
    label: 'Kính mờ (Frosted Glass)',
    description: 'Cân bằng độ trong suốt kính mờ và khả năng đọc trên mọi ảnh nền.',
    surfaceOpacity: 0.30,
    backgroundBlurPx: 12,
    backgroundOverlayOpacity: 0.20,
  },
  {
    id: 'ambient',
    label: 'Không gian (Ambient)',
    description: 'Hiệu ứng nền sâu và dịu mắt hơn khi nghe nhạc thời gian dài.',
    surfaceOpacity: 0.45,
    backgroundBlurPx: 22,
    backgroundOverlayOpacity: 0.26,
  },
  {
    id: 'solid',
    label: 'Đặc (Solid)',
    description: 'Giao diện nền đặc truyền thống, tắt làm mờ để tối ưu GPU.',
    surfaceOpacity: 0.94,
    backgroundBlurPx: 0,
    backgroundOverlayOpacity: 0.45,
  },
] as const;

export function clampSurfaceOpacity(value: unknown, fallback = DEFAULT_SURFACE_OPACITY): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.max(SURFACE_OPACITY_MIN, Math.min(SURFACE_OPACITY_MAX, value)) * 100) / 100;
}

export function clampBackgroundBlurPx(value: unknown, fallback = DEFAULT_BACKGROUND_BLUR_PX): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.max(BACKGROUND_BLUR_MIN_PX, Math.min(BACKGROUND_BLUR_MAX_PX, value)));
}

export function clampBackgroundOverlayOpacity(
  value: unknown,
  fallback = DEFAULT_BACKGROUND_OVERLAY_OPACITY,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(Math.max(BACKGROUND_OVERLAY_MIN, Math.min(BACKGROUND_OVERLAY_MAX, value)) * 100) / 100;
}

export function normalizeBrandColorMode(value: unknown): BrandColorMode {
  if (value === 'system' || value === 'app-accent' || value === 'default') {
    return value;
  }
  return 'app-accent';
}

export function normalizeBackgroundFit(value: unknown): BackgroundFitMode {
  if (value === 'cover' || value === 'contain' || value === 'center') {
    return value;
  }
  return 'cover';
}

export function resolveAppearancePresetMatch(
  surfaceOpacity: number,
  backgroundBlurPx: number,
  backgroundOverlayOpacity: number,
): AppearancePresetId {
  for (const preset of APPEARANCE_PRESETS) {
    if (
      Math.abs(preset.surfaceOpacity - surfaceOpacity) <= 0.015 &&
      Math.abs(preset.backgroundBlurPx - backgroundBlurPx) <= 1 &&
      Math.abs(preset.backgroundOverlayOpacity - backgroundOverlayOpacity) <= 0.015
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const val = m[1];
  return {
    r: parseInt(val.slice(0, 2), 16),
    g: parseInt(val.slice(2, 4), 16),
    b: parseInt(val.slice(4, 6), 16),
  };
}

function toHexRgb(r: number, g: number, b: number): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`.toUpperCase();
}

function luminance(r: number, g: number, b: number): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Ensures any adaptive brand color (especially arbitrary Windows System Accents)
 * maintains readable contrast on dark or light surfaces without distorting hue.
 */
export function ensureAccessibleBrandColor(
  rawHex: string | null | undefined,
  themeMode: ThemeMode,
  fallbackHex = DEFAULT_BRAND_ACCENT_HEX,
): string {
  const parsed = rawHex ? parseHexRgb(rawHex) : null;
  if (!parsed) return fallbackHex;

  let { r, g, b } = parsed;
  const lum = luminance(r, g, b);

  if (themeMode === 'dark' && lum < 0.16) {
    // Lift overly dark system accent toward readable pastel-vibrant range
    const mix = 0.42;
    r = r + (255 - r) * mix;
    g = g + (255 - g) * mix;
    b = b + (255 - b) * mix;
  } else if (themeMode === 'light' && lum > 0.46) {
    // Deepen overly bright system accent for light-mode contrast
    const scale = 0.62;
    r *= scale;
    g *= scale;
    b *= scale;
  }

  return toHexRgb(r, g, b);
}
