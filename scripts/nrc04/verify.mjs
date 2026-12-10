import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [target, reportName, fixtureName, mode] = process.argv.slice(2);
if (!target || !reportName || !fixtureName || !['enabled', 'disabled'].includes(mode)) {
  throw new Error('Usage: node scripts/nrc04/verify.mjs <dev | packaged.exe> <report.json> <fixture> <enabled | disabled>');
}
const require = createRequire(import.meta.url);
const report = path.resolve(reportName);
const fixture = path.resolve(fixtureName);
const dev = target === 'dev';
const exe = dev ? require('electron') : path.resolve(target);
const args = [...(dev ? ['out/main/nrc04-entry.js'] : []), '--nrc04-verify'];
if (mode === 'enabled') args.push('--nrc04-native-audio');
mkdirSync(path.dirname(report), { recursive: true });
const scratch = mkdtempSync(path.join(path.dirname(report), 'nrc04-profile-'));
const env = {
  ...process.env,
  TMP: scratch,
  TEMP: scratch,
  DOREMI_NRC04_REPORT: report,
  DOREMI_NRC04_FIXTURE: fixture,
};
delete env.ELECTRON_RUN_AS_NODE;
delete env.DOREMI_SMOKE_TEST;
delete env.DOREMI_RENDERER_URL;
rmSync(report, { force: true });

try {
  const run = spawnSync(exe, args, { env, stdio: 'inherit', windowsHide: true, timeout: 45_000 });
  if (run.error) throw run.error;
  if (!existsSync(report)) throw new Error(`Electron exited before writing verification evidence (exit ${run.status})`);
  const result = JSON.parse(readFileSync(report, 'utf8'));
  console.log(JSON.stringify(result, null, 2));
  if (run.status !== 0 || result.packaged === dev || result.enabled !== (mode === 'enabled') ||
      result.checks.some((check) => check.status === 'fail')) process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
