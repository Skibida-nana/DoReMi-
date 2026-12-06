import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

const exePath = path.resolve(
  process.argv[2] ?? 'qa/packaged/nrc09-uat-fix1/win-unpacked/NOT NRC-09 NALI UAT FIX1 Experimental.exe',
);
const outJson = path.resolve(process.argv[3] ?? 'qa/logs/adpo/baseline-fix1.json');
const extraArgs = process.argv.slice(4);

function sampleProcessTree(rootPid) {
  const ps = `
$root = ${rootPid}
$all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, WorkingSetSize, PrivatePageCount, ThreadCount, HandleCount
$byParent = @{}
foreach ($p in $all) {
  $pp = [string]$p.ParentProcessId
  if (-not $byParent.ContainsKey($pp)) { $byParent[$pp] = @() }
  $byParent[$pp] += $p
}
$queue = New-Object System.Collections.Generic.Queue[int]
$queue.Enqueue($root)
$seen = New-Object System.Collections.Generic.HashSet[int]
$pids = @()
while ($queue.Count -gt 0) {
  $cur = $queue.Dequeue()
  if ($seen.Add($cur)) {
    $pids += $cur
    $key = [string]$cur
    if ($byParent.ContainsKey($key)) {
      foreach ($child in $byParent[$key]) { $queue.Enqueue([int]$child.ProcessId) }
    }
  }
}
$procs = Get-Process -Id $pids -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, CPU, WorkingSet64, PrivateMemorySize64, HandleCount, @{N='Threads';E={$_.Threads.Count}}
$cimMap = @{}
foreach ($p in $all) { if ($seen.Contains([int]$p.ProcessId)) { $cimMap[[int]$p.ProcessId] = $p.CommandLine } }
$out = foreach ($pr in $procs) {
  [PSCustomObject]@{
    pid = $pr.Id
    name = $pr.ProcessName
    cpuSec = if ($null -ne $pr.CPU) { [math]::Round($pr.CPU, 4) } else { 0 }
    wsBytes = [int64]$pr.WorkingSet64
    privateBytes = [int64]$pr.PrivateMemorySize64
    handles = [int]$pr.HandleCount
    threads = [int]$pr.Threads
    cmd = $cimMap[$pr.Id]
  }
}
$out | ConvertTo-Json -Compress
`;
  const raw = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function summarizeSamples(samples) {
  const totals = samples.map((tree) =>
    tree.reduce(
      (acc, p) => {
        acc.cpuSec += p.cpuSec || 0;
        acc.privateBytes += p.privateBytes || 0;
        acc.wsBytes += p.wsBytes || 0;
        acc.handles += p.handles || 0;
        acc.threads += p.threads || 0;
        acc.processCount += 1;
        return acc;
      },
      { cpuSec: 0, privateBytes: 0, wsBytes: 0, handles: 0, threads: 0, processCount: 0 },
    ),
  );
  const last = totals[totals.length - 1];
  const first = totals[0];
  const medianPrivateMiB = Number(
    (
      [...totals].map((t) => t.privateBytes).sort((a, b) => a - b)[Math.floor(totals.length / 2)] /
      (1024 * 1024)
    ).toFixed(2),
  );
  const peakPrivateMiB = Number(
    (Math.max(...totals.map((t) => t.privateBytes)) / (1024 * 1024)).toFixed(2),
  );
  const medianWsMiB = Number(
    (
      [...totals].map((t) => t.wsBytes).sort((a, b) => a - b)[Math.floor(totals.length / 2)] /
      (1024 * 1024)
    ).toFixed(2),
  );
  return {
    sampleCount: samples.length,
    processCount: last.processCount,
    cpuDeltaSec: Number(Math.max(0, last.cpuSec - first.cpuSec).toFixed(3)),
    medianPrivateMiB,
    peakPrivateMiB,
    medianWsMiB,
    handles: last.handles,
    threads: last.threads,
  };
}

async function runScenario(label, envOverrides, port) {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), `adpo-bench-${label}-`));
  const childEnv = { ...process.env, ...envOverrides };
  delete childEnv.ELECTRON_RUN_AS_NODE;

  const t0 = performance.now();
  const child = spawn(
    exePath,
    [`--remote-debugging-port=${port}`, `--user-data-dir=${userData}`, '--diagnostic-profile', '--disable-gpu-sandbox', ...extraArgs],
    { env: childEnv, stdio: ['ignore', 'ignore', 'ignore'] },
  );

  let cdp;
  let msgId = 0;
  const pending = new Map();
  const sendCdp = (method, params = {}) => {
    const id = ++msgId;
    cdp.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  };
  const evalJs = async (expression) => {
    const res = await sendCdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    return res.result?.value;
  };

  try {
    let target;
    for (let i = 0; i < 60; i += 1) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (res.ok) {
          const list = await res.json();
          target = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
          if (target?.webSocketDebuggerUrl) break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!target) throw new Error(`CDP timeout for ${label}`);

    cdp = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      cdp.addEventListener('open', resolve, { once: true });
      cdp.addEventListener('error', reject, { once: true });
    });
    cdp.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data.toString());
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });

    await sendCdp('Runtime.enable');
    for (let i = 0; i < 40; i += 1) {
      const ready = await evalJs('Boolean(document.querySelector("[data-testid=sidebar-nav-audio-lab]"))');
      if (ready) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const timeToInteractiveMs = Number((performance.now() - t0).toFixed(1));

    // Settle 1s
    await new Promise((r) => setTimeout(r, 1000));

    // Sample Foreground Idle (4s, 5 samples)
    const fgSamples = [];
    for (let i = 0; i < 5; i += 1) {
      fgSamples.push(sampleProcessTree(child.pid));
      if (i < 4) await new Promise((r) => setTimeout(r, 1000));
    }

    // Measure RAF FPS in foreground for 1.5s
    const fgFps = await evalJs(`new Promise((resolve) => {
      let frames = 0;
      const start = performance.now();
      function tick() {
        frames += 1;
        const elapsed = performance.now() - start;
        if (elapsed >= 1500) resolve(Number(((frames * 1000) / elapsed).toFixed(1)));
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    })`);

    // Open Audio Lab and verify 0 errors
    await evalJs('document.querySelector("[data-testid=sidebar-nav-audio-lab]")?.click()');
    await new Promise((r) => setTimeout(r, 500));
    const audioLabMounted = await evalJs('Boolean(document.querySelector("[data-testid=audio-lab-page]"))');

    // Minimize real Windows HWND via Win32 ShowWindow(SW_MINIMIZE = 6)
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Add-Type -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);'; $h = (Get-Process -Id ${child.pid}).MainWindowHandle; [N.W]::ShowWindow($h, 6) | Out-Null`,
    ]);
    await new Promise((r) => setTimeout(r, 1000));

    const minSamples = [];
    for (let i = 0; i < 5; i += 1) {
      minSamples.push(sampleProcessTree(child.pid));
      if (i < 4) await new Promise((r) => setTimeout(r, 1000));
    }

    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Add-Type -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);'; $h = (Get-Process -Id ${child.pid}).MainWindowHandle; [N.W]::ShowWindow($h, 9) | Out-Null`,
    ]);
    await new Promise((r) => setTimeout(r, 400));

    return {
      label,
      timeToInteractiveMs,
      audioLabMounted,
      fgFps,
      foregroundIdle: summarizeSamples(fgSamples),
      minimizedIdle: summarizeSamples(minSamples),
    };
  } finally {
    try { cdp?.close(); } catch {}
    try { child.kill(); } catch {}
    await new Promise((r) => setTimeout(r, 500));
    await fs.rm(userData, { recursive: true, force: true }).catch(() => {});
  }
}

const nativeDisabled = await runScenario('native-disabled', { DOREMI_ENABLE_NATIVE_AUDIO: '0' }, 54911);
const nativeEnabled = await runScenario('native-enabled', { DOREMI_ENABLE_NATIVE_AUDIO: '1' }, 54912);

const report = {
  generatedAt: new Date().toISOString(),
  exePath,
  extraArgs,
  logicalCpus: os.cpus().length,
  totalRamGiB: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
  scenarios: [nativeDisabled, nativeEnabled],
};

await fs.mkdir(path.dirname(outJson), { recursive: true });
await fs.writeFile(outJson, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report, null, 2));
