import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow } from 'electron';

const moduleDirname = path.dirname(fileURLToPath(import.meta.url));

export function resolveWindowIconPath(): string | undefined {
  if (app.isPackaged) {
    const packagedCandidates = [
      path.join(process.resourcesPath, 'icon.ico'),
      path.join(process.resourcesPath, 'brand', 'icon-256.png'),
      path.join(app.getAppPath(), 'build', 'icon.ico'),
    ];
    return packagedCandidates.find((candidate) => fs.existsSync(candidate));
  }
  const candidates = [
    path.resolve(moduleDirname, '../../build/icon.ico'),
    path.resolve(moduleDirname, '../../build/icon.png'),
    path.resolve(process.cwd(), 'build/icon.ico'),
    path.resolve(process.cwd(), 'build/icon.png'),
    path.resolve(process.cwd(), 'assets/branding/windows/icon.ico'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

export function applyWindowsTaskbarIdentity(win: BrowserWindow, iconPath?: string): void {
  if (process.platform !== 'win32' || win.isDestroyed()) {
    return;
  }
  if (typeof win.setAppDetails === 'function') {
    win.setAppDetails({
      appId: 'com.notmusic.desktop',
      ...(iconPath ? { appIconPath: iconPath, appIconIndex: 0 } : {}),
      relaunchCommand: process.execPath,
      relaunchDisplayName: 'NỐT',
    });
  }
}

/**
 * Creates the hardened main desktop BrowserWindow for NỐT (appId: com.losslessplayer.desktop):
 * - nodeIntegration: false
 * - contextIsolation: true
 * - sandbox: true
 * - Blocks popup windows and external navigation
 */
export function createMainWindow(): BrowserWindow {
  const preloadPath = path.join(moduleDirname, '../preload/index.cjs');
  const iconPath = resolveWindowIconPath();

  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 620,
    title: 'NỐT',
    ...(iconPath ? { icon: iconPath } : {}),
    backgroundColor: '#09090b',
    show: false,
    autoHideMenuBar: true,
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

  mainWindow.once('ready-to-show', () => {
    if (process.env.DOREMI_SMOKE_TEST !== '1') {
      mainWindow.show();
    }
  });

  applyWindowsTaskbarIdentity(mainWindow, iconPath);

  // Strictly block opening new browser windows or external popups
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Prevent renderer from navigating away to remote/arbitrary URLs
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL;
    if (devUrl && targetUrl.startsWith(devUrl)) {
      return;
    }
    event.preventDefault();
  });

  const rendererUrl = process.env.ELECTRON_RENDERER_URL;
  if (!mainWindow.isDestroyed()) {
    if (rendererUrl) {
      void mainWindow.loadURL(rendererUrl);
    } else {
      const indexHtmlPath = path.join(moduleDirname, '../renderer/index.html');
      void mainWindow.loadFile(indexHtmlPath);
    }
  }

  return mainWindow;
}
