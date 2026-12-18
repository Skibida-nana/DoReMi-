import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureElectronRuntime } from './ensure-electron.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..');

const PROBE_CODE = [
  "const p = process.versions;",
  "console.log(JSON.stringify({ electron: p.electron, node: p.node, modules: p.modules, arch: process.arch, platform: process.platform }));",
  "const resolved = require.resolve('better-sqlite3');",
  "console.log('better-sqlite3 resolved:', resolved);",
  "const Database = require('better-sqlite3');",
  "const db = new Database(':memory:');",
  "const row = db.prepare('SELECT 1 AS ok').get();",
  "if (!row || row.ok !== 1) throw new Error('SQLite query returned unexpected result: ' + JSON.stringify(row));",
  "db.close();",
  "console.log('BETTER_SQLITE3_ELECTRON_OK');"
].join(' ');

function runProbe(electronExe) {
  const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
  const res = spawnSync(electronExe, ['-e', PROBE_CODE], {
    cwd: projectRoot,
    env,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  });
  return {
    ok: res.status === 0 && (res.stdout || '').includes('BETTER_SQLITE3_ELECTRON_OK'),
    status: res.status,
    signal: res.signal,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim(),
    error: res.error ? res.error.message : null,
  };
}

function main() {
  const electron = ensureElectronRuntime({ rootDir: projectRoot, quiet: true });
  if (!electron.ok || !fs.existsSync(electron.binaryPath)) {
    console.error('[verify-sqlite] Electron runtime unavailable:', electron.message);
    process.exit(1);
  }

  let probe = runProbe(electron.binaryPath);
  if (probe.ok) {
    console.log('[verify-sqlite] PASS (initial probe)');
    console.log(probe.stdout);
    return;
  }

  console.warn('[verify-sqlite] Initial probe failed. Diagnostics:');
  console.warn(`  exitCode=${probe.status} signal=${probe.signal} error=${probe.error}`);
  if (probe.stdout) console.warn(`  stdout: ${probe.stdout}`);
  if (probe.stderr) console.warn(`  stderr: ${probe.stderr}`);

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  console.log('[verify-sqlite] Running npm run rebuild:electron...');
  const rebuild = spawnSync(npmCmd, ['run', 'rebuild:electron'], {
    cwd: projectRoot,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    windowsHide: true,
    timeout: 180000,
  });
  if (rebuild.stdout) console.log(rebuild.stdout.trim());
  if (rebuild.stderr) console.error(rebuild.stderr.trim());
  if (rebuild.status !== 0) {
    console.error(`[verify-sqlite] rebuild:electron failed with exit code ${rebuild.status}`);
    process.exit(rebuild.status ?? 1);
  }

  probe = runProbe(electron.binaryPath);
  if (probe.ok) {
    console.log('[verify-sqlite] PASS (after rebuild:electron)');
    console.log(probe.stdout);
    return;
  }

  console.error('[verify-sqlite] FAIL after rebuild:electron. Diagnostics:');
  console.error(`  exitCode=${probe.status} signal=${probe.signal} error=${probe.error}`);
  if (probe.stdout) console.error(`  stdout: ${probe.stdout}`);
  if (probe.stderr) console.error(`  stderr: ${probe.stderr}`);
  process.exit(1);
}

main();
