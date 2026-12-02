import fs from 'node:fs';
import path from 'node:path';
import {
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
  renderResonanceIconBitmap,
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
  private cachedWindowIcon: NativeImage | null = null;
  private cachedTrayIcon: NativeImage | null = null;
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
        const staticWinPath = [
          path.resolve(process.cwd(), 'build/icon.ico'),
          path.join(process.resourcesPath ?? '', 'icon.ico'),
        ].find((p) => p && fs.existsSync(p));
        const staticTrayPath = [
          path.resolve(process.cwd(), 'build/tray.ico'),
          path.join(process.resourcesPath ?? '', 'tray', 'tray.ico'),
        ].find((p) => p && fs.existsSync(p));

        if (staticWinPath && this.mainWindow && !this.mainWindow.isDestroyed()) {
          const img = nativeImage.createFromPath(staticWinPath);
          if (!img.isEmpty()) this.mainWindow.setIcon(img);
        }
        if (staticTrayPath && this.tray && !this.tray.isDestroyed()) {
          const img = nativeImage.createFromPath(staticTrayPath);
          if (!img.isEmpty()) this.tray.setImage(img);
        }
        return;
      }

      if (this.mainWindow && !this.mainWindow.isDestroyed()) {
        const winBuf = renderResonanceIconBitmap(64, effectiveHex, effectiveTheme);
        this.cachedWindowIcon = nativeImage.createFromBitmap(winBuf, { width: 64, height: 64 });
        if (!this.cachedWindowIcon.isEmpty()) {
          this.mainWindow.setIcon(this.cachedWindowIcon);
        }
      }

      if (this.tray && !this.tray.isDestroyed()) {
        const trayBuf = renderResonanceIconBitmap(32, effectiveHex, effectiveTheme);
        this.cachedTrayIcon = nativeImage.createFromBitmap(trayBuf, { width: 32, height: 32 });
        if (!this.cachedTrayIcon.isEmpty()) {
          this.tray.setImage(this.cachedTrayIcon);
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
