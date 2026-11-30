import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { IPC_CHANNELS } from '../src/shared/contracts/channels';

test('Electron before-quit drains admitted Connect identity and token IPC before closing SQLite', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-connect-quit-'));
  try {
    const preload = path.join(temp, 'preload.cjs');
    await fs.writeFile(preload, [
      "const { contextBridge, ipcRenderer } = require('electron');",
      'contextBridge.exposeInMainWorld("qa", {',
      '  rotate: () => ipcRenderer.invoke(' + JSON.stringify(IPC_CHANNELS.CONNECT_HOST_ROTATE_IDENTITY) + '),',
      '  token: () => ipcRenderer.invoke(' + JSON.stringify(IPC_CHANNELS.CONNECT_CLIENT_ROTATE_TOKEN) + '),',
      '});',
    ].join('\n'));
    const main = path.join(temp, 'main.cjs');
    const source = [
      "import assert from 'node:assert/strict';",
      "import { app, BrowserWindow } from 'electron';",
      "import { registerIpcHandlers } from './src/main/ipc/register-ipc';",
      "import { ConnectWorkBarrier } from './src/main/services/connect/connect-work-barrier';",
      "import { registerQuitCleanup } from './src/main/utils/quit-cleanup';",
      'const qaRoot = ' + JSON.stringify(temp) + ';',
      'const preload = ' + JSON.stringify(preload) + ';',
      'const Database = require(' + JSON.stringify(path.resolve('node_modules/better-sqlite3')) + ');',
      'app.setPath("userData", qaRoot);',
      'const fail = (error) => { console.error(error); app.exit(1); };',
      'process.on("unhandledRejection", fail);',
      'setTimeout(() => fail(new Error("Quit test timed out")), 10000).unref();',
      'app.whenReady().then(async () => {',
      '  const db = new Database(":memory:");',
      '  db.exec("CREATE TABLE events (name TEXT)");',
      '  const gate = new ConnectWorkBarrier();',
      '  const started = Promise.withResolvers();',
      '  const release = Promise.withResolvers();',
      '  let startedCount = 0;',
      '  let cleanupCount = 0;',
      '  let quitEvents = 0;',
      '  const doWork = (name) => async () => {',
      '    if (++startedCount === 2) started.resolve();',
      '    await release.promise;',
      '    db.prepare("INSERT INTO events VALUES (?)").run(name);',
      '  };',
      '  registerIpcHandlers({',
      '    databasePath: ":memory:", connectWork: gate,',
      '    connectHostService: { subscribe() {}, rotateIdentity: doWork("identity") },',
      '    connectClientService: { subscribe() {}, rotateActiveHostCredential: doWork("token") },',
      '  });',
      '  registerQuitCleanup(app, async () => {',
      '    cleanupCount++; gate.close(); await gate.drain();',
      '    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM events").get().count, 2);',
      '    db.close();',
      '  });',
      '  app.on("before-quit", (event) => {',
      '    quitEvents++;',
      '    if (!event.defaultPrevented) {',
      '      try {',
      '        assert.equal(quitEvents, 3); assert.equal(cleanupCount, 1);',
      '        assert.equal(db.open, false); console.log("CONNECT_QUIT_OK");',
      '      } catch (error) { fail(error); }',
      '    }',
      '  });',
      '  const win = new BrowserWindow({ show: false, webPreferences: { preload, sandbox: true, contextIsolation: true, nodeIntegration: false } });',
      '  await win.loadURL("about:blank");',
      '  const admitted = win.webContents.executeJavaScript("Promise.all([qa.rotate(), qa.token()])").catch(() => {});',
      '  await started.promise;',
      '  app.quit(); app.quit();',
      '  assert.equal(db.open, true);',
      '  await assert.rejects(win.webContents.executeJavaScript("qa.rotate()"), /CONNECT_SHUTTING_DOWN/);',
      '  assert.equal(startedCount, 2);',
      '  release.resolve();',
      '  await admitted;',
      '}).catch(fail);',
    ].join('\n');
    await build({
      stdin: { contents: source, resolveDir: process.cwd(), loader: 'ts' },
      outfile: main,
      bundle: true,
      platform: 'node',
      external: ['electron', path.resolve('node_modules/better-sqlite3')],
    });
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const result = spawnSync(path.resolve('node_modules/electron/dist/electron.exe'), [main], {
      env, windowsHide: true, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    assert.match(result.stdout, /CONNECT_QUIT_OK/);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
});
