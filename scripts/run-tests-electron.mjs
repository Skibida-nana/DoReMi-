import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureElectronRuntime } from './ensure-electron.mjs';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..');
const require = createRequire(import.meta.url);

const electron = ensureElectronRuntime({ rootDir: projectRoot, quiet: true });
if (!electron.ok) {
  console.error(`[test:electron] ${electron.message}`);
  process.exit(1);
}

const tsxPkgDir = path.dirname(require.resolve('tsx/package.json', { paths: [projectRoot] }));
const tsxCli = path.join(tsxPkgDir, 'dist', 'cli.mjs');

const forwarded = process.argv.slice(2);
const testTargets =
  forwarded.length > 0
    ? forwarded
    : fs
        .readdirSync(path.join(projectRoot, 'tests'))
        .filter((f) => f.endsWith('.test.ts'))
        .sort()
        .map((f) => path.join('tests', f));

const perTestTimeoutMs = process.env.DOREMI_PER_TEST_TIMEOUT_MS ?? '120000';
const overallDeadlineMs = Number(
  process.env.DOREMI_TEST_DEADLINE_MS ?? (forwarded.length === 0 ? 900_000 : 180_000),
);

const startedAt = Date.now();
const child = spawn(
  electron.binaryPath,
  [tsxCli, '--test', `--test-timeout=${perTestTimeoutMs}`, ...testTargets],
  {
    cwd: projectRoot,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'inherit',
    windowsHide: true,
  },
);

const heartbeat = setInterval(() => {
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  console.log(
    `[ELECTRON-REGRESSION][HEARTBEAT] files=${testTargets.length} elapsed=${elapsedSec}s deadline=${Math.round(overallDeadlineMs / 1000)}s`,
  );
}, 20_000);
heartbeat.unref?.();

const watchdog = setTimeout(() => {
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  console.error(
    `[ELECTRON-REGRESSION][TIMEOUT] Exceeded ${Math.round(overallDeadlineMs / 1000)}s (elapsed=${elapsedSec}s); terminating pid=${child.pid}`,
  );
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
  process.exit(124);
}, overallDeadlineMs);

child.on('exit', (code) => {
  clearInterval(heartbeat);
  clearTimeout(watchdog);
  process.exit(code ?? 1);
});
