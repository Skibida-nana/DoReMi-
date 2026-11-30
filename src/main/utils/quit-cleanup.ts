import type { App } from 'electron';

export function registerQuitCleanup(app: Pick<App, 'on' | 'quit'>, cleanup: () => Promise<void>): void {
  let started = false;
  let finished = false;
  app.on('before-quit', (event) => {
    if (finished) return;
    event.preventDefault();
    if (started) return;
    started = true;
    void cleanup().catch((error: unknown) => {
      console.error('Application quit cleanup failed', error);
    }).finally(() => {
      finished = true;
      app.quit();
    });
  });
}
