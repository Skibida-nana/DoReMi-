import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const [target, reportName] = process.argv.slice(2);
if (!target || !reportName) {
  throw new Error('Usage: node scripts/nrc02/verify-experimental.mjs <dev | packaged.exe> <report.json>');
}

const require = createRequire(import.meta.url);
const report = path.resolve(reportName);
const profileRoot = mkdtempSync(path.join(os.tmpdir(), 'not-nrc02-verifier-'));
const dev = target === 'dev';
const exe = dev ? require('electron') : path.resolve(target);
const args = [...(dev ? ['out/main/nrc02-entry.js'] : []), '--nrc02-verify'];
const env = {
  ...process.env,
  TMP: profileRoot,
  TEMP: profileRoot,
  DOREMI_NRC02_REPORT: report,
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.DOREMI_SMOKE_TEST;
delete env.ELECTRON_RENDERER_URL;
mkdirSync(path.dirname(report), { recursive: true });
rmSync(report, { force: true });

try {
  const run = spawnSync(exe, args, { env, stdio: 'inherit', windowsHide: true, timeout: 90_000 });
  if (run.error || run.status !== 0) throw run.error ?? new Error(`Electron exit ${run.status}`);
  const result = JSON.parse(readFileSync(report, 'utf8'));
  console.log(JSON.stringify({
    packaged: result.packaged, passes: result.checks.filter((check) => check.pass).length,
    failures: result.failures, handshakeMs: result.handshakeMs,
  }));
  if (result.packaged === dev || result.failures.length || result.checks.length !== 14) process.exitCode = 1;
} finally {
  rmSync(profileRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
