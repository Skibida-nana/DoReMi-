// IRO Comparable Baseline & After Benchmark Runner
// Measures Windows process-tree Private Bytes, Working Set, CPU, Thread/Handle counts,
// and Electron startup/open/firstClock/seek/shutdown using the experimental package.
// Usage: node scripts/iro/measure-baseline.mjs <exePath> <fixtureWav> <outJson> [extraFlags...]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [exeArg, fixtureArg, outArg, ...extraFlags] = process.argv.slice(2);
if (!exeArg || !fixtureArg || !outArg) {
  throw new Error('Usage: node scripts/iro/measure-baseline.mjs <exePath> <fixtureWav> <outJson> [extraFlags...]');
}

const exe = path.resolve(exeArg);
const fixture = path.resolve(fixtureArg);
const outPath = path.resolve(outArg);
fs.mkdirSync(path.dirname(outPath), { recursive: true });

function runVerify(mode, flags = []) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'iro-bench-'));
  const report = path.join(scratch, 'report.json');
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
  const args = ['--nrc04-verify', ...(mode === 'enabled' ? ['--nrc04-native-audio'] : []), ...flags];
  const t0 = performance.now();
  const res = spawnSync(exe, args, { env, windowsHide: true, timeout: 45_000, encoding: 'utf8' });
  const wallMs = performance.now() - t0;
  const parsed = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')) : null;
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  return { status: res.status, wallMs, report: parsed };
}

function measureIdleTree(mode, flags = [], settleMs = 3000) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'iro-tree-'));
  const psScript = `
    $p = Start-Process -FilePath '${exe.replace(/'/g, "''")}' -ArgumentList '--diagnostic-profile ${mode === 'enabled' ? '--nrc04-native-audio ' : ''}${flags.join(' ')}' -PassThru -WindowStyle Hidden
    Start-Sleep -Milliseconds ${settleMs}
    $procs = Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq $p.Id -or $_.ParentProcessId -eq $p.Id }
    $pids = $procs | Select-Object -ExpandProperty ProcessId
    $metrics = Get-Process -Id $pids -ErrorAction SilentlyContinue | ForEach-Object {
      [pscustomobject]@{
        id = $_.Id
        privateBytes = $_.PrivateMemorySize64
        workingSet = $_.WorkingSet64
        threads = $_.Threads.Count
        handles = $_.HandleCount
        cpuSec = $_.CPU
      }
    }
    $tStop = [Diagnostics.Stopwatch]::StartNew()
    Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
    $orphans = @(Get-Process -Id $pids -ErrorAction SilentlyContinue).Count
    [pscustomobject]@{
      processCount = @($metrics).Count
      totalPrivateMiB = [math]::Round((($metrics | Measure-Object -Property privateBytes -Sum).Sum) / 1MB, 2)
      totalWorkingSetMiB = [math]::Round((($metrics | Measure-Object -Property workingSet -Sum).Sum) / 1MB, 2)
      totalThreads = ($metrics | Measure-Object -Property threads -Sum).Sum
      totalHandles = ($metrics | Measure-Object -Property handles -Sum).Sum
      orphansAfterStop = $orphans
    } | ConvertTo-Json -Compress
  `;
  const res = spawnSync('powershell', ['-NoProfile', '-Command', psScript], {
    env: { ...process.env, TMP: scratch, TEMP: scratch },
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
  fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  try {
    return JSON.parse((res.stdout || '').trim());
  } catch {
    return { error: res.stderr || res.stdout || 'parse_failed' };
  }
}

const disabledVerify = runVerify('disabled', extraFlags);
const enabledVerify = runVerify('enabled', extraFlags);
const disabledTree = measureIdleTree('disabled', extraFlags);
const enabledTree = measureIdleTree('enabled', extraFlags);

const summary = {
  timestamp: new Date().toISOString(),
  executable: exe,
  flags: extraFlags,
  hardware: {
    cpuCount: os.cpus().length,
    cpuModel: os.cpus()[0]?.model ?? 'unknown',
    totalRamGiB: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
    freeRamGiB: Number((os.freemem() / (1024 ** 3)).toFixed(2)),
  },
  disabledVerify: { status: disabledVerify.status, wallMs: disabledVerify.wallMs, checks: disabledVerify.report?.checks ?? [] },
  enabledVerify: { status: enabledVerify.status, wallMs: enabledVerify.wallMs, checks: enabledVerify.report?.checks ?? [] },
  disabledTree,
  enabledTree,
};

fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
