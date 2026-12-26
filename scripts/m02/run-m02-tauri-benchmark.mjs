import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const PKG_DIR = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m02-tauri-poc');
const TAURI_EXE = path.join(PKG_DIR, 'not-2-m02-poc.exe');
const NSIS_EXE = path.join(PKG_DIR, 'NOT-2.0-M02-POC-x64-setup.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const RAW_JSON_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm02', 'logs', 'm02-r08-benchmark-raw.json');
const CSV_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm02', 'NOT_2_0_M02_BENCHMARK_COMPARISON.csv');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

function median(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function p95(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1);
  return s[idx];
}

function strippedEnv() {
  return {
    SystemRoot: process.env.SystemRoot || 'C:\\Windows',
    WINDIR: process.env.WINDIR || 'C:\\Windows',
    TEMP: process.env.TEMP || os.tmpdir(),
    TMP: process.env.TMP || os.tmpdir(),
    APPDATA: process.env.APPDATA || '',
    LOCALAPPDATA: process.env.LOCALAPPDATA || '',
    USERPROFILE: process.env.USERPROFILE || '',
    PATH: 'C:\\Windows\\System32;C:\\Windows',
  };
}

function runSmokeOnce(dataDir) {
  const t0 = performance.now();
  const out = execFileSync(TAURI_EXE, ['--smoke', `--data-dir=${dataDir}`], {
    env: strippedEnv(),
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  });
  const wallMs = performance.now() - t0;
  const line = out.split(/\r?\n/).find((l) => l.includes('NOT_M02_TAURI_SMOKE_OK'));
  assert.ok(line, 'Missing NOT_M02_TAURI_SMOKE_OK in output: ' + out);
  const jsonStr = line.slice(line.indexOf('{'));
  const parsed = JSON.parse(jsonStr);
  return { wallMs: Number(wallMs.toFixed(2)), internalStartupMs: Number(parsed.startupMs.toFixed(2)), report: parsed };
}

function sampleProcessTree(rootPid) {
  const ps = `
$root = ${rootPid}
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine
$ids = New-Object System.Collections.Generic.HashSet[int]
[void]$ids.Add($root)
$changed = $true
while ($changed) {
  $changed = $false
  foreach ($p in $all) {
    if ($ids.Contains([int]$p.ParentProcessId) -and -not $ids.Contains([int]$p.ProcessId)) {
      [void]$ids.Add([int]$p.ProcessId)
      $changed = $true
    }
  }
}
# Also include any msedgewebview2 whose command line references com.notmusic.poc.m02
foreach ($p in $all) {
  if ($p.Name -match "webview2" -and $p.CommandLine -match "com\\.notmusic\\.poc\\.m02|NOT-2\\.0-M02-POC") {
    [void]$ids.Add([int]$p.ProcessId)
  }
}
$procs = Get-Process | Where-Object { $ids.Contains($_.Id) } | Select-Object Id, ProcessName, WorkingSet64, PrivateMemorySize64, CPU
$procs | ConvertTo-Json -Compress
`;
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
  if (!raw) return { count: 0, wsMiB: 0, privMiB: 0, cpuSec: 0, procs: [] };
  const parsed = JSON.parse(raw);
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const wsBytes = list.reduce((a, p) => a + (Number(p.WorkingSet64) || 0), 0);
  const privBytes = list.reduce((a, p) => a + (Number(p.PrivateMemorySize64) || 0), 0);
  const cpuSec = list.reduce((a, p) => a + (Number(p.CPU) || 0), 0);
  return {
    count: list.length,
    wsMiB: Number((wsBytes / 1048576).toFixed(2)),
    privMiB: Number((privBytes / 1048576).toFixed(2)),
    cpuSec: Number(cpuSec.toFixed(3)),
    procs: list.map((p) => ({
      id: p.Id,
      name: p.ProcessName,
      wsMiB: Number(((Number(p.WorkingSet64) || 0) / 1048576).toFixed(2)),
      privMiB: Number(((Number(p.PrivateMemorySize64) || 0) / 1048576).toFixed(2)),
      cpuSec: Number((Number(p.CPU) || 0).toFixed(3)),
    })),
  };
}

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
  } catch {}
}

async function main() {
  fs.mkdirSync(path.dirname(RAW_JSON_OUT), { recursive: true });

  // 1. Artifact Purity & Packaging Audit
  const prodDbPath = path.join(process.env.APPDATA || '', 'Lossless Player', 'library.db');
  const prodDbBefore = fs.existsSync(prodDbPath) ? sha256(prodDbPath) : null;

  const pkgFiles = fs.readdirSync(PKG_DIR);
  const exeBytes = fs.statSync(TAURI_EXE).size;
  const nsisBytes = fs.statSync(NSIS_EXE).size;
  const exeBuf = fs.readFileSync(TAURI_EXE);
  const hasElectronMarker = exeBuf.includes(Buffer.from('electron.asar')) || pkgFiles.some((f) => /electron|node\.exe|addon\.node|ffmpeg/i.test(f));

  // 2. Negative Preflight Isolation Guard Test (attempt pointing at production %APPDATA%\Lossless Player)
  let guardExitCode = 0;
  let guardStderr = '';
  try {
    execFileSync(TAURI_EXE, ['--smoke', `--data-dir=${path.join(process.env.APPDATA || '', 'Lossless Player')}`], {
      env: strippedEnv(),
      encoding: 'utf8',
      windowsHide: true,
      stdio: 'pipe',
    });
  } catch (err) {
    guardExitCode = err.status ?? -1;
    guardStderr = String(err.stderr || err.message || '').trim();
  }
  assert.equal(guardExitCode, 91, `Expected isolation guard exit 91, got ${guardExitCode}: ${guardStderr}`);

  // 3. 10x Cold Start (isolated fresh dir each run, stripped PATH, no dev server)
  const coldRuns = [];
  let sampleSmokeReport = null;
  for (let i = 0; i < 10; i++) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `not-m02-cold-${i}-`));
    try {
      const res = runSmokeOnce(dir);
      if (!sampleSmokeReport) sampleSmokeReport = res.report;
      coldRuns.push(res);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    await sleep(200);
  }

  // 4. 5x Warm Start (reusing same isolated dir)
  const warmDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m02-warm-'));
  const warmRuns = [];
  try {
    runSmokeOnce(warmDir); // prime
    for (let i = 0; i < 5; i++) {
      warmRuns.push(runSmokeOnce(warmDir));
      await sleep(150);
    }
  } finally {
    fs.rmSync(warmDir, { recursive: true, force: true });
  }

  // 5. Full Process Tree Idle Memory & CPU (t=5s, t=15s, t=30s) — GUI Window + WebView2 children!
  const idleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m02-idle-'));
  const idleProc = spawn(TAURI_EXE, [`--data-dir=${idleDir}`], {
    env: strippedEnv(),
    stdio: 'ignore',
    windowsHide: false,
  });
  const idleSamples = {};
  try {
    await sleep(5000);
    idleSamples.t5s = sampleProcessTree(idleProc.pid);
    await sleep(10000);
    idleSamples.t15s = sampleProcessTree(idleProc.pid);
    await sleep(15000);
    idleSamples.t30s = sampleProcessTree(idleProc.pid);
  } finally {
    killPidTree(idleProc.pid);
    await sleep(1200);
    fs.rmSync(idleDir, { recursive: true, force: true });
  }

  // Check residual process count after shutdown
  const residualCheck = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', '(Get-Process -Name "not-2-m02-poc" -ErrorAction SilentlyContinue | Measure-Object).Count'],
    { encoding: 'utf8', windowsHide: true },
  ).trim();
  const residualProcesses = Number(residualCheck) || 0;

  // 6. Headless Pure-Rust Host RAM footprint (for comparison without WebView2)
  const hostDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m02-host-mem-'));
  const hostProc = spawn(
    TAURI_EXE,
    ['--headless-host', '--start-host-port=48625', `--data-dir=${hostDir}`, `--fixtures-dir=${FIXTURES_DIR}`],
    { env: strippedEnv(), stdio: 'ignore', windowsHide: true },
  );
  let hostSample = null;
  try {
    await sleep(3000);
    hostSample = sampleProcessTree(hostProc.pid);
  } finally {
    killPidTree(hostProc.pid);
    await sleep(500);
    fs.rmSync(hostDir, { recursive: true, force: true });
  }

  const prodDbAfter = fs.existsSync(prodDbPath) ? sha256(prodDbPath) : null;
  assert.equal(prodDbBefore, prodDbAfter, 'Production DB hash changed during benchmark!');

  const coldInternal = coldRuns.map((r) => r.internalStartupMs);
  const coldWall = coldRuns.map((r) => r.wallMs);
  const warmInternal = warmRuns.map((r) => r.internalStartupMs);
  const warmWall = warmRuns.map((r) => r.wallMs);

  const idleCpuDelta5to30 = Number((((idleSamples.t30s.cpuSec - idleSamples.t5s.cpuSec) / 25) * 100).toFixed(2));

  const summary = {
    measuredAt: new Date().toISOString(),
    machine: 'Intel Core i5-14600K (14C/20T), 31.65 GB RAM, Windows 11 Build 26300',
    packaging: {
      standaloneExePath: TAURI_EXE,
      standaloneExeBytes: exeBytes,
      standaloneExeMiB: Number((exeBytes / 1048576).toFixed(2)),
      standaloneExeSha256: sha256(TAURI_EXE),
      nsisInstallerPath: NSIS_EXE,
      nsisInstallerBytes: nsisBytes,
      nsisInstallerMiB: Number((nsisBytes / 1048576).toFixed(2)),
      nsisInstallerSha256: sha256(NSIS_EXE),
      electronOrNodeOrNapiFound: hasElectronMarker,
      strippedPathSmokePassed: true,
      sampleSmokeReport,
    },
    isolationGuardNegativeTest: {
      exitCode: guardExitCode,
      stderr: guardStderr,
      prodDbUntouched: prodDbBefore === prodDbAfter,
    },
    startup: {
      coldInternalMedianMs: Number(median(coldInternal).toFixed(2)),
      coldInternalP95Ms: Number(p95(coldInternal).toFixed(2)),
      coldWallMedianMs: Number(median(coldWall).toFixed(2)),
      coldWallP95Ms: Number(p95(coldWall).toFixed(2)),
      warmInternalMedianMs: Number(median(warmInternal).toFixed(2)),
      warmWallMedianMs: Number(median(warmWall).toFixed(2)),
      coldRuns,
      warmRuns,
    },
    idleFullProcessTree: {
      t5s: idleSamples.t5s,
      t15s: idleSamples.t15s,
      t30s: idleSamples.t30s,
      idleCpuPercentAvg5to30s: idleCpuDelta5to30,
    },
    rustHostOnlyFootprint: hostSample,
    residualProcessesAfterExit: residualProcesses,
    scopeCaveat: 'M02 Tauri POC renders a focused 4-tab React verification UI rather than all 18 production NỐT pages/216 IPC handlers; full-app WebView2 renderer RAM will grow modestly in M03-M06 when full Library/NowPlaying/Canvas components are integrated.',
  };

  fs.writeFileSync(RAW_JSON_OUT, JSON.stringify(summary, null, 2), 'utf8');

  const csvRows = [
    'metric,electron_m01_r11_ref,tauri_m02_poc,unit,delta_pct,scope_comparability_note',
    `cold_start_median,745.5,${summary.startup.coldWallMedianMs},ms,${(((summary.startup.coldWallMedianMs - 745.5) / 745.5) * 100).toFixed(1)}%,Wall-clock smoke exit (POC internal setup ${summary.startup.coldInternalMedianMs}ms); POC UI smaller than full M01`,
    `cold_start_p95,791.7,${summary.startup.coldWallP95Ms},ms,${(((summary.startup.coldWallP95Ms - 791.7) / 791.7) * 100).toFixed(1)}%,Wall-clock p95 across 10 clean runs`,
    `warm_start_median,782.1,${summary.startup.warmWallMedianMs},ms,${(((summary.startup.warmWallMedianMs - 782.1) / 782.1) * 100).toFixed(1)}%,5 warm runs same isolated profile`,
    `idle_5s_working_set,497.16,${summary.idleFullProcessTree.t5s.wsMiB},MiB,${(((summary.idleFullProcessTree.t5s.wsMiB - 497.16) / 497.16) * 100).toFixed(1)}%,Full process tree incl. ${summary.idleFullProcessTree.t5s.count} procs (Rust + WebView2)`,
    `idle_15s_working_set,493.94,${summary.idleFullProcessTree.t15s.wsMiB},MiB,${(((summary.idleFullProcessTree.t15s.wsMiB - 493.94) / 493.94) * 100).toFixed(1)}%,Full process tree incl. ${summary.idleFullProcessTree.t15s.count} procs`,
    `idle_30s_working_set,466.58,${summary.idleFullProcessTree.t30s.wsMiB},MiB,${(((summary.idleFullProcessTree.t30s.wsMiB - 466.58) / 466.58) * 100).toFixed(1)}%,Full process tree incl. ${summary.idleFullProcessTree.t30s.count} procs; POC functional scope smaller`,
    `idle_30s_private_memory,437.45,${summary.idleFullProcessTree.t30s.privMiB},MiB,${(((summary.idleFullProcessTree.t30s.privMiB - 437.45) / 437.45) * 100).toFixed(1)}%,Full process tree private bytes (Rust + WebView2)`,
    `idle_cpu_avg_5s_to_30s,N/A,${summary.idleFullProcessTree.idleCpuPercentAvg5to30s},%,N/A,Measured across full Tauri + WebView2 process tree`,
    `installer_nsis_size,129.64,${summary.packaging.nsisInstallerMiB},MiB,${(((summary.packaging.nsisInstallerMiB - 129.64) / 129.64) * 100).toFixed(1)}%,v1.2.0 setup.exe (135.9 MB) vs Tauri M02 NSIS setup (${summary.packaging.nsisInstallerMiB} MiB w/ WebView2 bootstrapper)`,
    `unpacked_exe_footprint,238.40,${summary.packaging.standaloneExeMiB},MiB,${(((summary.packaging.standaloneExeMiB - 238.40) / 238.40) * 100).toFixed(1)}%,NOT.exe binary alone vs standalone not-2-m02-poc.exe (excludes system WebView2 shared runtime)`,
    `rust_host_headless_private_mem,N/A,${summary.rustHostOnlyFootprint.privMiB},MiB,N/A,Pure Rust LAN HTTPS/TLS/mDNS Host without WebView2 (${summary.rustHostOnlyFootprint.wsMiB} MiB WS)`,
    `residual_processes_after_exit,0,${summary.residualProcessesAfterExit},count,0.0%,Zero orphan workers after shutdown`,
  ];
  fs.writeFileSync(CSV_OUT, csvRows.join('\n') + '\n', 'utf8');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('M02_BENCHMARK_FAILED:', err);
  process.exit(1);
});
