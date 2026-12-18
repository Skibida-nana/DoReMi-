import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BrowserWindow, screen, type Display } from 'electron';
import { IPC_CHANNELS } from '../../shared/contracts/channels';
import {
  DEFAULT_MINI_PLAYER_PREFERENCES,
  INITIAL_MINI_PLAYER_SNAPSHOT,
  MINI_PLAYER_DIMENSIONS,
  resolvePreservedMiniPlayerWaveform,
  type MiniPlayerActionPayload,
  type MiniPlayerDisplayMode,
  type MiniPlayerPreferences,
  type MiniPlayerSnapshot,
  type MiniPlayerWindowState,
} from '../../shared/types/mini-player';
import { resolveMiniPlayerBounds } from '../utils/mini-player-bounds';
import { applyWindowsTaskbarIdentity, resolveWindowIconPath } from './main-window';

const moduleDirname = path.dirname(fileURLToPath(import.meta.url));

export interface MiniPlayerHostDeps {
  getMainWindow: () => BrowserWindow | null;
  getPreferences: () => MiniPlayerPreferences;
  savePreferences: (patch: Partial<MiniPlayerPreferences>) => void;
  onWindowStateChanged?: (state: MiniPlayerWindowState) => void;
}

/**
 * Manages the single-instance, lightweight NỐT Mini Desktop Floating Window.
 * Does NOT own AudioEngine or playback state; merely mirrors the main renderer's
 * authoritative state and forwards allowlisted playback actions back to mainWindow.
 */
export class MiniPlayerWindowManager {
  private miniWindow: BrowserWindow | null = null;
  private latestSnapshot: MiniPlayerSnapshot = { ...INITIAL_MINI_PLAYER_SNAPSHOT };
  private mode: MiniPlayerDisplayMode = 'standard';
  private alwaysOnTop = true;
  private visible = false;
  private isTransitioning = false;
  private isQuitting = false;
  private openedByAutoMinimize = false;
  private snapshotSeq = 0;
  private crashRecoveryCount = 0;
  private moveSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private displayListenerBound = false;
  private lifecycleLog: Array<{ ts: string; event: string; mode: MiniPlayerDisplayMode; visible: boolean }> = [];

  private recordLifecycle(event: string): void {
    this.lifecycleLog.push({
      ts: new Date().toISOString(),
      event,
      mode: this.mode,
      visible: this.visible,
    });
    if (this.lifecycleLog.length > 50) {
      this.lifecycleLog.shift();
    }
  }

  getLifecycleLog(): ReadonlyArray<{ ts: string; event: string; mode: MiniPlayerDisplayMode; visible: boolean }> {
    return this.lifecycleLog;
  }

  constructor(private readonly deps: MiniPlayerHostDeps) {
    const prefs = this.deps.getPreferences();
    this.mode = prefs.preferredMode ?? DEFAULT_MINI_PLAYER_PREFERENCES.preferredMode;
    this.alwaysOnTop = prefs.alwaysOnTop ?? DEFAULT_MINI_PLAYER_PREFERENCES.alwaysOnTop;
  }

  getWindow(): BrowserWindow | null {
    return this.miniWindow && !this.miniWindow.isDestroyed() ? this.miniWindow : null;
  }

  getWindowState(): MiniPlayerWindowState {
    return {
      visible: this.visible && Boolean(this.getWindow()?.isVisible()),
      mode: this.mode,
      alwaysOnTop: this.alwaysOnTop,
    };
  }

  getSnapshot(): MiniPlayerSnapshot {
    return {
      ...this.latestSnapshot,
      mode: this.mode,
      alwaysOnTop: this.alwaysOnTop,
      visible: this.visible,
    };
  }

  publishSnapshot(snapshot: MiniPlayerSnapshot): void {
    this.snapshotSeq += 1;
    const preservedWaveform = resolvePreservedMiniPlayerWaveform(
      this.latestSnapshot.trackId,
      this.latestSnapshot.waveformBars,
      snapshot.trackId,
      snapshot.waveformBars,
    );
    this.latestSnapshot = {
      ...snapshot,
      waveformBars: preservedWaveform,
      mode: this.mode,
      alwaysOnTop: this.alwaysOnTop,
      visible: this.visible,
      generation: this.snapshotSeq,
    };
    const win = this.getWindow();
    if (win && !win.webContents.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.MINI_PLAYER_ON_STATE, this.latestSnapshot);
    }
  }

  forwardActionToMain(action: MiniPlayerActionPayload): boolean {
    const mainWin = this.deps.getMainWindow();
    if (!mainWin || mainWin.isDestroyed() || mainWin.webContents.isDestroyed()) {
      return false;
    }
    mainWin.webContents.send(IPC_CHANNELS.MINI_PLAYER_ON_ACTION, action);
    return true;
  }

  async enter(options?: {
    mode?: MiniPlayerDisplayMode;
    minimizeMain?: boolean;
    inactive?: boolean;
  }): Promise<MiniPlayerWindowState> {
    const prefs = this.deps.getPreferences();
    if (!prefs.enabled) {
      return this.getWindowState();
    }

    if (options?.mode) {
      this.mode = options.mode;
      this.deps.savePreferences({ preferredMode: options.mode });
    } else {
      this.mode = prefs.preferredMode ?? 'standard';
    }
    this.alwaysOnTop = prefs.alwaysOnTop ?? true;

    const win = this.ensureWindow();
    this.applySafeBounds(win);
    win.setAlwaysOnTop(this.alwaysOnTop, 'pop-up-menu');

    if (options?.minimizeMain) {
      const mainWin = this.deps.getMainWindow();
      if (mainWin && !mainWin.isDestroyed() && !mainWin.isMinimized()) {
        this.isTransitioning = true;
        try {
          mainWin.minimize();
        } finally {
          setTimeout(() => {
            this.isTransitioning = false;
          }, 120);
        }
      }
    }

    if (options?.inactive) {
      win.showInactive();
    } else {
      win.show();
      win.focus();
    }
    this.openedByAutoMinimize = Boolean(options?.inactive);
    this.visible = true;
    this.recordLifecycle(options?.inactive ? 'enter-auto-minimize' : 'enter-explicit');
    this.broadcastWindowState();
    return this.getWindowState();
  }

  restoreMain(): MiniPlayerWindowState {
    const mainWin = this.deps.getMainWindow();
    this.isTransitioning = true;
    try {
      if (mainWin && !mainWin.isDestroyed()) {
        if (mainWin.isMinimized()) {
          mainWin.restore();
        }
        if (!mainWin.isVisible()) {
          mainWin.show();
        }
        mainWin.focus();
      }
      this.hideInternal();
    } finally {
      setTimeout(() => {
        this.isTransitioning = false;
      }, 150);
    }
    return this.getWindowState();
  }

  hide(): MiniPlayerWindowState {
    this.hideInternal();
    return this.getWindowState();
  }

  setMode(mode: MiniPlayerDisplayMode): MiniPlayerWindowState {
    this.mode = mode;
    this.deps.savePreferences({ preferredMode: mode });
    const win = this.getWindow();
    if (win) {
      const dims = MINI_PLAYER_DIMENSIONS[mode];
      const currentBounds = win.getBounds();
      const displays = screen.getAllDisplays();
      const primary = screen.getPrimaryDisplay();
      const prefs = this.deps.getPreferences();
      const rect = resolveMiniPlayerBounds({
        mode,
        savedBounds: { x: currentBounds.x, y: currentBounds.y },
        workAreas: displays.map((d) => d.workArea),
        primaryWorkArea: primary.workArea,
        snapToEdges: prefs.snapToEdges,
      });
      this.isTransitioning = true;
      try {
        win.setResizable(true);
        win.setBounds({ x: rect.x, y: rect.y, width: dims.width, height: dims.height });
        win.setResizable(false);
        win.setAlwaysOnTop(this.alwaysOnTop, 'pop-up-menu');
        if (this.visible && !win.isVisible()) {
          win.showInactive();
        }
      } finally {
        setTimeout(() => {
          this.isTransitioning = false;
        }, 120);
      }
    }
    this.recordLifecycle(`set-mode:${mode}`);
    this.broadcastWindowState();
    return this.getWindowState();
  }

  setPin(alwaysOnTop: boolean): MiniPlayerWindowState {
    this.alwaysOnTop = Boolean(alwaysOnTop);
    this.deps.savePreferences({ alwaysOnTop: this.alwaysOnTop });
    const win = this.getWindow();
    if (win) {
      win.setAlwaysOnTop(this.alwaysOnTop, 'pop-up-menu');
    }
    this.recordLifecycle(`set-pin:${this.alwaysOnTop}`);
    this.broadcastWindowState();
    return this.getWindowState();
  }

  handleMainWindowMinimize(): void {
    if (this.isTransitioning || this.isQuitting) return;
    const prefs = this.deps.getPreferences();
    if (!prefs.enabled || !prefs.autoOnMinimize) return;
    void this.enter({ inactive: true });
  }

  handleMainWindowRestore(): void {
    if (this.isTransitioning || this.isQuitting) return;
    if (this.visible && this.openedByAutoMinimize) {
      this.openedByAutoMinimize = false;
      this.hideInternal('main-window-restore');
    }
  }

  revalidateBounds(): void {
    const win = this.getWindow();
    if (win && this.visible) {
      this.applySafeBounds(win);
    }
  }

  destroyOnQuit(): void {
    this.isQuitting = true;
    if (this.moveSaveTimer) {
      clearTimeout(this.moveSaveTimer);
      this.moveSaveTimer = null;
    }
    if (this.miniWindow && !this.miniWindow.isDestroyed()) {
      this.miniWindow.removeAllListeners();
      this.miniWindow.destroy();
    }
    this.miniWindow = null;
    this.visible = false;
  }

  private hideInternal(reason = 'explicit-hide'): void {
    const win = this.getWindow();
    if (win && win.isVisible()) {
      win.hide();
    }
    this.visible = false;
    this.openedByAutoMinimize = false;
    this.recordLifecycle(`hide:${reason}`);
    this.broadcastWindowState();
  }

  private broadcastWindowState(): void {
    const state = this.getWindowState();
    this.deps.onWindowStateChanged?.(state);
    this.publishSnapshot({
      ...this.latestSnapshot,
      mode: state.mode,
      alwaysOnTop: state.alwaysOnTop,
      visible: state.visible,
    });
  }

  private ensureWindow(): BrowserWindow {
    const existing = this.getWindow();
    if (existing) {
      return existing;
    }

    const preloadPath = path.join(moduleDirname, '../preload/mini-player.cjs');
    const iconPath = resolveWindowIconPath();
    const dims = MINI_PLAYER_DIMENSIONS[this.mode];

    const win = new BrowserWindow({
      width: dims.width,
      height: dims.height,
      minWidth: MINI_PLAYER_DIMENSIONS.compact.width,
      minHeight: MINI_PLAYER_DIMENSIONS.compact.height,
      title: 'NỐT Mini',
      ...(iconPath ? { icon: iconPath } : {}),
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      show: false,
      alwaysOnTop: this.alwaysOnTop,
      webPreferences: {
        preload: preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        allowRunningInsecureContent: false,
        spellcheck: false,
      },
    });

    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    applyWindowsTaskbarIdentity(win, iconPath);
    win.webContents.on('will-navigate', (event, targetUrl) => {
      const devUrl = process.env.ELECTRON_RENDERER_URL;
      if (devUrl && targetUrl.startsWith(devUrl)) {
        return;
      }
      event.preventDefault();
    });

    win.on('close', (event) => {
      if (this.isQuitting) {
        return;
      }
      event.preventDefault();
      this.hideInternal('window-close');
    });

    win.on('minimize', () => {
      if (!this.isQuitting && this.visible && !win.isDestroyed()) {
        win.restore();
        win.showInactive();
        this.recordLifecycle('prevented-unexpected-minimize');
      }
    });

    win.webContents.on('render-process-gone', (_event, details) => {
      this.recordLifecycle(`render-process-gone:${details.reason}`);
      if (!this.isQuitting && this.miniWindow === win) {
        try {
          if (!win.isDestroyed()) {
            win.removeAllListeners();
            win.destroy();
          }
        } catch {
          // Ignore destroy failure on crashed window
        }
        this.miniWindow = null;
        if (this.visible && this.crashRecoveryCount < 3) {
          this.crashRecoveryCount += 1;
          void this.enter({ mode: this.mode, inactive: true });
        } else {
          this.visible = false;
        }
      }
    });

    win.on('moved', () => {
      if (!win || win.isDestroyed() || this.isTransitioning) return;
      if (this.moveSaveTimer) clearTimeout(this.moveSaveTimer);
      this.moveSaveTimer = setTimeout(() => {
        if (!win || win.isDestroyed()) return;
        const b = win.getBounds();
        const prefs = this.deps.getPreferences();
        const displays = screen.getAllDisplays();
        const primary = screen.getPrimaryDisplay();
        const snapped = resolveMiniPlayerBounds({
          mode: this.mode,
          savedBounds: { x: b.x, y: b.y },
          workAreas: displays.map((d: Display) => d.workArea),
          primaryWorkArea: primary.workArea,
          snapToEdges: prefs.snapToEdges,
        });
        if (prefs.snapToEdges && (snapped.x !== b.x || snapped.y !== b.y)) {
          this.isTransitioning = true;
          win.setBounds({ x: snapped.x, y: snapped.y, width: b.width, height: b.height });
          setTimeout(() => {
            this.isTransitioning = false;
          }, 80);
        }
        this.deps.savePreferences({ bounds: { x: snapped.x, y: snapped.y } });
      }, 140);
    });

    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.MINI_PLAYER_ON_STATE, this.getSnapshot());
      }
    });

    const rendererUrl = process.env.ELECTRON_RENDERER_URL;
    if (rendererUrl) {
      const miniUrl = new URL('mini-player.html', rendererUrl).toString();
      void win.loadURL(miniUrl);
    } else {
      const miniHtmlPath = path.join(moduleDirname, '../renderer/mini-player.html');
      void win.loadFile(miniHtmlPath);
    }

    if (!this.displayListenerBound) {
      this.displayListenerBound = true;
      screen.on('display-removed', () => this.revalidateBounds());
      screen.on('display-metrics-changed', () => this.revalidateBounds());
    }

    this.miniWindow = win;
    return win;
  }

  private applySafeBounds(win: BrowserWindow): void {
    const prefs = this.deps.getPreferences();
    const displays = screen.getAllDisplays();
    const primary = screen.getPrimaryDisplay();
    const rect = resolveMiniPlayerBounds({
      mode: this.mode,
      savedBounds: prefs.bounds ?? null,
      workAreas: displays.map((d) => d.workArea),
      primaryWorkArea: primary.workArea,
      snapToEdges: prefs.snapToEdges,
    });
    win.setBounds(rect);
  }
}
