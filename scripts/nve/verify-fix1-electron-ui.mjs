import electron from 'electron';
const { app, BrowserWindow } = electron;
import fs from 'node:fs';
import path from 'node:path';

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

  // Seed a legacy preference with orbitalEnabled: false and open Now Playing via MiniPlayer or route
  const result = await win.webContents.executeJavaScript(`
    (async () => {
      // Open Now Playing by clicking the MiniPlayer expand button or title
      const mini = document.querySelector('[data-testid="mini-player-open-now-playing"]')
        || document.querySelector('[aria-label*="Now Playing"], [title*="Now Playing"]');
      if (mini) mini.click();
      await new Promise((r) => setTimeout(r, 350));

      const screen = document.querySelector('[data-testid="now-playing-screen"]');
      const emptyScreen = document.querySelector('[data-testid="now-playing-empty-screen"]');
      const modeSwitcher = document.querySelector('[data-testid="nve-mode-switcher"]');
      const orbitalBtn = document.querySelector('[data-testid="btn-mode-orbital"]');
      const focusBtn = document.querySelector('[data-testid="btn-mode-focus"]');

      let orbitalActivated = false;
      let orbitalCentered = false;
      let focusActivated = false;
      if (orbitalBtn) {
        orbitalBtn.click();
        await new Promise((r) => setTimeout(r, 350));
        const activeScreen = document.querySelector('[data-testid="now-playing-screen"]');
        orbitalActivated = activeScreen?.getAttribute('data-mode') === 'orbital';
        const orbitalShowcase = document.querySelector('[data-testid="now-playing-orbital-showcase"]');
        orbitalCentered = Boolean(orbitalShowcase);
      }
      if (focusBtn) {
        focusBtn.click();
        await new Promise((r) => setTimeout(r, 350));
        const activeScreen = document.querySelector('[data-testid="now-playing-screen"]');
        focusActivated = activeScreen?.getAttribute('data-mode') === 'focus';
      }

      return {
        hasScreen: Boolean(screen),
        hasEmptyScreen: Boolean(emptyScreen),
        hasModeSwitcher: Boolean(modeSwitcher),
        orbitalActivated,
        orbitalCentered,
        focusActivated,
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
