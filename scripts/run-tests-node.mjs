import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..');
const require = createRequire(import.meta.url);

// Preflight check: SQLite integration tests require Electron runtime or Node with N-API >= 10
const probe = spawnSync(
  process.execPath,
  ['-e', "const D = require('better-sqlite3'); const db = new D(':memory:'); db.close();"],
  { cwd: projectRoot, encoding: 'utf8', stdio: 'pipe', windowsHide: true },
);

const forwarded = process.argv.slice(2);
if (probe.status !== 0 && forwarded.length === 0) {
  console.error(
    `[test] Host Node ${process.version} (napi=${process.versions.napi}) cannot load better-sqlite3 prebuild (requires N-API 10 / Electron runtime ABI).`,
  );
  console.error('[test] Run "npm run test:electron" for the full Windows/Electron test suite.');
  process.exit(1);
}

const tsxPkgDir = path.dirname(require.resolve('tsx/package.json', { paths: [projectRoot] }));
const tsxCli = path.join(tsxPkgDir, 'dist', 'cli.mjs');
const targets =
  forwarded.length > 0
    ? forwarded
    : fs
        .readdirSync(path.join(projectRoot, 'tests'))
        .filter((f) => f.endsWith('.test.ts'))
        .sort()
        .map((f) => path.join('tests', f));

const concurrency =
  process.env.DOREMI_TEST_CONCURRENCY ?? (forwarded.length === 0 ? '4' : undefined);
const concurrencyArgs = concurrency ? [`--test-concurrency=${concurrency}`] : [];
const perTestTimeoutMs = process.env.DOREMI_PER_TEST_TIMEOUT_MS ?? '120000';
const overallDeadlineMs = Number(
  process.env.DOREMI_TEST_DEADLINE_MS ?? (forwarded.length === 0 ? 900_000 : 180_000),
);

const startedAt = Date.now();
const child = spawn(
  process.execPath,
  [tsxCli, '--test', `--test-timeout=${perTestTimeoutMs}`, ...concurrencyArgs, ...targets],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    windowsHide: true,
  },
);

const heartbeat = setInterval(() => {
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  console.log(
    `[NODE-REGRESSION][HEARTBEAT] files=${targets.length} elapsed=${elapsedSec}s deadline=${Math.round(overallDeadlineMs / 1000)}s`,
  );
}, 20_000);
heartbeat.unref?.();

const watchdog = setTimeout(() => {
  const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
  console.error(
    `[NODE-REGRESSION][TIMEOUT] Exceeded ${Math.round(overallDeadlineMs / 1000)}s (elapsed=${elapsedSec}s); terminating pid=${child.pid}`,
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
