import path from 'node:path';
import {
  app,
  type BrowserWindow,
  type NativeImage,
  type Tray,
  nativeImage,
  nativeTheme,
  systemPreferences,
} from 'electron';
import type {
  BrandColorMode,
  PersonalizationPreferences,
  SystemAppearanceSnapshot,
  ThemeMode,
} from '../../shared/types/stage5';
import {
  DEFAULT_BRAND_ACCENT_HEX,
  ensureAccessibleBrandColor,
  normalizeBrandColorMode,
} from '../../shared/utils/appearance-presets';
import {
  parseWindowsAccentColorHex,
  tintEditorialIconDot,
} from './system-appearance-helpers';

const ACCENT_PRESET_HEX: Record<string, string> = {
  violet: '#8B5CF6',
  rose: '#F43F5E',
  amber: '#F59E0B',
  emerald: '#10B981',
  sky: '#38BDF8',
  indigo: '#6366F1',
};

export class SystemAppearanceService {
  private mainWindow: BrowserWindow | null = null;
  private tray: Tray | null = null;
  private lastIconKey: string | null = null;
  private iconSources = new Map<string, NativeImage>();
  private listeners: Array<() => void> = [];
  private onChangedCallback: ((snapshot: SystemAppearanceSnapshot) => void) | null = null;

  getSnapshot(): SystemAppearanceSnapshot {
    const systemTheme: ThemeMode = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    const highContrast = Boolean(nativeTheme.shouldUseHighContrastColors);
    let systemAccentHex: string | null = null;
    const supported = process.platform === 'win32';
    if (supported && typeof systemPreferences.getAccentColor === 'function') {
      try {
        systemAccentHex = parseWindowsAccentColorHex(systemPreferences.getAccentColor());
      } catch {
        systemAccentHex = null;
      }
    }
    return {
      systemTheme,
      systemAccentHex,
      highContrast,
      supported,
    };
  }

  attach(
    mainWindow: BrowserWindow,
    tray: Tray | null,
    onChanged: (snapshot: SystemAppearanceSnapshot) => void,
  ): void {
    this.mainWindow = mainWindow;
    this.tray = tray;
    this.lastIconKey = null;
    this.onChangedCallback = onChanged;
    this.dispose();

    const notify = () => {
      const snap = this.getSnapshot();
      this.onChangedCallback?.(snap);
    };

    const onThemeUpdated = () => notify();
    nativeTheme.on('updated', onThemeUpdated);
    this.listeners.push(() => nativeTheme.off('updated', onThemeUpdated));

    if (process.platform === 'win32') {
      const onAccentChanged = () => notify();
      systemPreferences.on('accent-color-changed', onAccentChanged);
      this.listeners.push(() => systemPreferences.off('accent-color-changed', onAccentChanged));
    }
  }

  setTray(tray: Tray | null): void {
    this.tray = tray;
    this.lastIconKey = null;
  }

  private loadIcon(packagedPath: string, developmentPath: string): NativeImage {
    const cached = this.iconSources.get(packagedPath);
    if (cached) return cached;
    const iconPath = app.isPackaged
      ? path.join(process.resourcesPath, packagedPath)
      : path.join(process.cwd(), 'build', developmentPath);
    const image = nativeImage.createFromPath(iconPath);
    if (!image.isEmpty()) this.iconSources.set(packagedPath, image);
    return image;
  }

  syncRuntimeIcons(prefs: PersonalizationPreferences): void {
    const snap = this.getSnapshot();
    const mode: BrandColorMode = normalizeBrandColorMode(prefs.brandColorMode);
    const effectiveTheme: ThemeMode = prefs.themeFollowSystem ? snap.systemTheme : prefs.themeMode;

    let rawHex = DEFAULT_BRAND_ACCENT_HEX;
    if (mode === 'system' && snap.systemAccentHex) {
      rawHex = snap.systemAccentHex;
    } else if (mode === 'app-accent') {
      rawHex =
        prefs.customAccentHex ??
        ACCENT_PRESET_HEX[prefs.accentPresetId] ??
        DEFAULT_BRAND_ACCENT_HEX;
    }

    const effectiveHex =
      mode === 'default'
        ? DEFAULT_BRAND_ACCENT_HEX
        : ensureAccessibleBrandColor(rawHex, effectiveTheme);

    const iconKey = `${mode}:${effectiveTheme}:${effectiveHex}`;
    if (iconKey === this.lastIconKey) {
      return;
    }
    this.lastIconKey = iconKey;

    try {
      if (mode === 'default') {
        if (this.mainWindow && !this.mainWindow.isDestroyed()) {
          const icoImg = this.loadIcon('icon.ico', 'icon.ico');
          const img = !icoImg.isEmpty()
            ? icoImg
            : this.loadIcon('brand/icon-256.png', 'brand/raster/icon-256.png');
          if (!img.isEmpty()) this.mainWindow.setIcon(img);
        }
        if (this.tray && !this.tray.isDestroyed()) {
          const pngImg = this.loadIcon('tray/tray.png', 'tray.png');
          const img = !pngImg.isEmpty() ? pngImg : this.loadIcon('tray/tray.ico', 'tray.ico');
          if (!img.isEmpty()) this.tray.setImage(img);
        }
        return;
      }

      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        const filename = effectiveTheme === 'light' ? 'icon-light-64.png' : 'icon-64.png';
        const source = this.loadIcon(`brand/${filename}`, `brand/raster/${filename}`);
        if (!source.isEmpty()) {
          const bitmap = tintEditorialIconDot(source.toBitmap(), effectiveHex, effectiveTheme);
          this.mainWindow.setIcon(nativeImage.createFromBitmap(bitmap, source.getSize()));
        }
      }

      if (this.tray && !this.tray.isDestroyed()) {
        const source = this.loadIcon('tray/tray.png', 'tray.png');
        if (!source.isEmpty()) {
          const bitmap = tintEditorialIconDot(source.toBitmap(), effectiveHex, 'dark');
          this.tray.setImage(nativeImage.createFromBitmap(bitmap, source.getSize()));
        }
      }
    } catch {
      // Never crash main process on optional runtime icon update
    }
  }

  dispose(): void {
    while (this.listeners.length > 0) {
      const off = this.listeners.pop();
      try {
        off?.();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
