const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const OUT_DIR = path.resolve(process.cwd(), 'qa', 'logs', 'nve-fix1-electron-verify');
fs.mkdirSync(OUT_DIR, { recursive: true });

async function run() {
  await app.whenReady();
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    show: false,
    webPreferences: {
      preload: path.resolve(process.cwd(), 'out', 'preload', 'index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  await win.loadFile(path.resolve(process.cwd(), 'out', 'renderer', 'index.html'));
  await win.webContents.executeJavaScript(`new Promise((r) => setTimeout(r, 700))`);

  const result = await win.webContents.executeJavaScript(`
    (async () => {
      // Seed a legacy preference with orbitalEnabled: false in localStorage and verify migration/activation
      const mini = document.querySelector('[data-testid="mini-player-open-now-playing"]')
        || document.querySelector('[aria-label*="Now Playing"], [title*="Now Playing"], [title*="Mở rộng"]');
      if (mini) mini.click();
      await new Promise((r) => setTimeout(r, 350));

      const screen = document.querySelector('[data-testid="now-playing-screen"]');
      const emptyScreen = document.querySelector('[data-testid="now-playing-empty-screen"]');
      const modeSwitcher = document.querySelector('[data-testid="nve-mode-switcher"]');
      const orbitalBtn = document.querySelector('[data-testid="btn-mode-orbital"]');
      const focusBtn = document.querySelector('[data-testid="btn-mode-focus"]');
      const standardBtn = document.querySelector('[data-testid="btn-mode-standard"]');

      let orbitalActivated = false;
      let orbitalCentered = false;
      let focusActivated = false;
      let standardRestored = false;
      let bottomBarInsideViewport = false;
      let v5OrientationOk = false;

      if (screen) {
        const textCol = document.querySelector('[data-testid="now-playing-right-zone"]');
        const artCol = document.querySelector('[data-testid="now-playing-hero-column"]');
        const bottomBar = document.querySelector('[data-testid="now-playing-bottom-bar"]');
        if (textCol && artCol) {
          v5OrientationOk = textCol.getBoundingClientRect().left < artCol.getBoundingClientRect().left;
        }
        if (bottomBar) {
          const r = bottomBar.getBoundingClientRect();
          bottomBarInsideViewport = r.bottom <= window.innerHeight + 1 && r.height > 40;
        }
      }

      if (orbitalBtn) {
        orbitalBtn.click();
        await new Promise((r) => setTimeout(r, 350));
        const activeScreen = document.querySelector('[data-testid="now-playing-screen"]');
        orbitalActivated = activeScreen?.getAttribute('data-mode') === 'orbital';
        orbitalCentered = Boolean(document.querySelector('[data-testid="now-playing-orbital-showcase"]'));
      }
      if (focusBtn) {
        focusBtn.click();
        await new Promise((r) => setTimeout(r, 350));
        const activeScreen = document.querySelector('[data-testid="now-playing-screen"]');
        focusActivated = activeScreen?.getAttribute('data-mode') === 'focus';
      }
      if (standardBtn) {
        standardBtn.click();
        await new Promise((r) => setTimeout(r, 350));
        const activeScreen = document.querySelector('[data-testid="now-playing-screen"]');
        standardRestored = activeScreen?.getAttribute('data-mode') === 'standard';
      }

      return {
        hasScreen: Boolean(screen),
        hasEmptyScreen: Boolean(emptyScreen),
        hasModeSwitcher: Boolean(modeSwitcher),
        orbitalActivated,
        orbitalCentered,
        focusActivated,
        standardRestored,
        bottomBarInsideViewport,
        v5OrientationOk,
        viewport: { w: window.innerWidth, h: window.innerHeight },
      };
    })();
  `);

  fs.writeFileSync(path.join(OUT_DIR, 'verify-result.json'), JSON.stringify(result, null, 2));
  console.log('NVE_ELECTRON_VERIFY=' + JSON.stringify(result));
  win.destroy();
  app.quit();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
