import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dir, '../..');
const overallDeadlineMs = Number(process.env.CCA_E2E_DEADLINE_MS ?? 180_000);
const targetTest = process.argv[2] || 'tests/nrc14-cca-connect-e2e.test.ts';

const startedAt = Date.now();
console.log(`[CCA-WATCHDOG] Launching ${targetTest} (overallDeadline=${overallDeadlineMs}ms)`);

const child = spawn(
  process.execPath,
  ['--import', 'tsx', '--test', '--test-reporter=spec', targetTest],
  {
    cwd: repoRoot,
    stdio: 'inherit',
    windowsHide: true,
  },
);

const timer = setTimeout(() => {
  const elapsed = Date.now() - startedAt;
  console.error(`[CCA-WATCHDOG] TIMEOUT after ${elapsed}ms; terminating test process pid=${child.pid}`);
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
  process.exit(124);
}, overallDeadlineMs);

child.on('exit', (code, signal) => {
  clearTimeout(timer);
  const elapsed = Date.now() - startedAt;
  console.log(`[CCA-WATCHDOG] Finished in ${elapsed}ms (code=${code}, signal=${signal})`);
  process.exit(code ?? 1);
});
