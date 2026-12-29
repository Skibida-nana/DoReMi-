import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-m06-integrated-uat', 'windows', 'not-2-m05-m06-integrated.exe');
const FIXTURES_DIR = path.join(projectRoot, 'qa', 'fixtures', 'not-2.0-m02-audio');
const SHOT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm05-m06-integrated', 'screenshots', 'windows');
const OUT_JSON = path.join(projectRoot, 'docs', 'not-2.0', 'm05-m06-integrated', 'evidence', 'm05-m06-windows-visual-and-bench.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
  } catch {}
}

function getProcTreeStats(pid) {
  const ps = `
$root = ${pid}
$procs = Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -eq $root -or $_.ParentProcessId -eq $root }
$ids = @($procs | ForEach-Object { $_.ProcessId })
# Include grandchildren (WebView2 renderer/gpu)
$grand = Get-CimInstance Win32_Process | Where-Object { $ids -contains $_.ParentProcessId }
$allIds = @($ids + ($grand | ForEach-Object { $_.ProcessId }) | Select-Object -Unique)
$ws = 0; $priv = 0; $cpu = 0; $count = 0
foreach ($id in $allIds) {
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($p) {
    $ws += $p.WorkingSet64
    $priv += $p.PrivateMemorySize64
    $cpu += $p.CPU
    $count += 1
  }
}
$main = Get-Process -Id $root -ErrorAction SilentlyContinue
$mainWs = if ($main) { $main.WorkingSet64 } else { 0 }
$mainPriv = if ($main) { $main.PrivateMemorySize64 } else { 0 }
Write-Output "$count,$mainWs,$mainPriv,$ws,$priv,$cpu"
`;
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  }).trim();
  const [count, mainWs, mainPriv, treeWs, treePriv, cpu] = out.split(',').map(Number);
  const toMB = (b) => Number(((b || 0) / (1024 * 1024)).toFixed(2));
  return {
    processCount: count || 0,
    mainWorkingSetMB: toMB(mainWs),
    mainPrivateMB: toMB(mainPriv),
    treeWorkingSetMB: toMB(treeWs),
    treePrivateMB: toMB(treePriv),
    cpuSeconds: Number((cpu || 0).toFixed(3)),
  };
}

function captureWindowByTitleOrPid(pid, titleMatch, outPng) {
  const ps = `
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinCap {
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
}
"@
$targetPid = ${pid}
$titlePattern = '${titleMatch}'
$found = [IntPtr]::Zero
$cb = [WinCap+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinCap]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinCap]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $sb = New-Object System.Text.StringBuilder 256
  [void][WinCap]::GetWindowText($hWnd, $sb, 256)
  $t = $sb.ToString()
  if ($titlePattern -eq '' -or $t -like "*$titlePattern*") {
    $r = New-Object WinCap+RECT
    [void][WinCap]::GetWindowRect($hWnd, [ref]$r)
    if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
      $script:found = $hWnd
      return $false
    }
  }
  return $true
}
[void][WinCap]::EnumWindows($cb, [IntPtr]::Zero)
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid title=$titlePattern" }
[void][WinCap]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 350
$rect = New-Object WinCap+RECT
[void][WinCap]::GetWindowRect($found, [ref]$rect)
$w = [Math]::Max(100, $rect.Right - $rect.Left)
$h = [Math]::Max(40, $rect.Bottom - $rect.Top)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $gfx.GetHdc()
$ok = [WinCap]::PrintWindow($found, $hdc, 2)
$gfx.ReleaseHdc($hdc)
if (-not $ok) {
  $gfx.CopyFromScreen($rect.Left, $rect.Top, 0, 0, (New-Object System.Drawing.Size($w, $h)))
}
$bmp.Save('${outPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$gfx.Dispose()
$bmp.Dispose()
Write-Output "$w x $h"
`;
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
  }).trim();
}

const CASES = [
  { name: '01-home-dark', expectedRoute: 'home', query: 'route=home&theme=dark&smoke=1', extra: [] },
  { name: '02-home-light', expectedRoute: 'home', query: 'route=home&theme=light&smoke=1', extra: [] },
  { name: '03-playlists-editorial', expectedRoute: 'playlists', query: 'route=playlists&theme=dark&smoke=1', extra: [] },
  { name: '04-now-playing-standard-alac', expectedRoute: 'now-playing', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '05-now-playing-focus-vinyl', expectedRoute: 'now-playing', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '06-now-playing-orbital', expectedRoute: 'now-playing', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '07-server-host-running', expectedRoute: 'server', query: 'route=server&theme=dark&smoke=1', extra: ['--auto-start-host', '--host-port=48622'] },
];

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  // 1. Isolation Guard check (must exit 91)
  const prodAppData = path.join(process.env.APPDATA || '', 'Lossless Player');
  const guardRes = spawnSync(EXE, ['--smoke', `--data-dir=${prodAppData}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(guardRes.status, 91, `Isolation guard expected exit 91, got ${guardRes.status}`);

  // 2. Runtime zero-Electron/Node/FFmpeg check
  const winDir = path.dirname(EXE);
  const pkgFiles = fs.readdirSync(winDir).map((f) => f.toLowerCase());
  const hasForbidden = pkgFiles.some((f) => f.includes('electron') || f === 'node.exe' || f.endsWith('.node') || f.includes('ffmpeg'));
  assert.equal(hasForbidden, false, `Forbidden Electron/Node/FFmpeg artifact in ${winDir}`);

  // 3. Visual Capture + Cold/Warm/Playback Memory Benchmarks
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-m06-win-qa-'));
  const renderReportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
  const results = [];
  let coldStartMs = null;
  let warmStartMs = null;
  let idleStats = null;
  let playbackStats = null;

  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i];
    if (fs.existsSync(renderReportPath)) fs.unlinkSync(renderReportPath);
    const args = [
      ...(i === 0 ? ['--migrate-m00'] : []),
      `--data-dir=${dataDir}`,
      '--viewport=1280x720',
      `--url-query=${c.query}`,
      ...c.extra,
    ];
    let stdout = '';
    let stderr = '';
    const t0 = Date.now();
    const proc = spawn(EXE, args, { windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] });
    proc.stdout.on('data', (d) => { stdout += String(d); });
    proc.stderr.on('data', (d) => { stderr += String(d); });

    let ready = false;
    let renderJson = null;
    for (let t = 0; t < 60; t++) {
      if (fs.existsSync(renderReportPath)) {
        try {
          renderJson = JSON.parse(fs.readFileSync(renderReportPath, 'utf8'));
          if (renderJson && renderJson.route === c.expectedRoute) {
            ready = true;
            break;
          }
        } catch {}
      }
      await sleep(200);
    }
    const readyMs = Date.now() - t0;
    assert.equal(ready, true, `Case ${c.name} did not report render ready`);
    assert.equal(renderJson?.route, c.expectedRoute, `Case ${c.name} route mismatch`);

    if (i === 0) coldStartMs = readyMs;
    if (i === 1) warmStartMs = readyMs;

    await sleep(1200);
    if (c.name === '01-home-dark') {
      idleStats = getProcTreeStats(proc.pid);
    } else if (c.name === '04-now-playing-standard-alac') {
      playbackStats = getProcTreeStats(proc.pid);
    }

    const outPng = path.join(SHOT_DIR, `${c.name}.png`);
    const dims = captureWindowByTitleOrPid(proc.pid, 'NỐT', outPng);
    const hasAlacErr = (stdout + stderr).includes('ERR_ALAC_DECODE');
    assert.equal(hasAlacErr, false, `ERR_ALAC_DECODE detected in ${c.name}`);

    results.push({
      name: c.name,
      ready,
      readyMs,
      route: renderJson?.route ?? null,
      nowPlayingMode: renderJson?.nowPlayingMode ?? null,
      dims,
      errAlacDecode: hasAlacErr,
      pngBytes: fs.statSync(outPng).size,
    });
    killPidTree(proc.pid);
    await sleep(450);
  }

  // 4. Headless Host stats
  const hostDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-m06-host-bench-'));
  const statusFile = path.join(hostDataDir, 'host-status.json');
  const hostProc = spawn(
    EXE,
    ['--headless-host', '--host-port=48626', `--data-dir=${hostDataDir}`, `--fixtures-dir=${FIXTURES_DIR}`, '--host-fixtures-only'],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let hostStartupMs = null;
  let hostStats = null;
  try {
    const tHost = Date.now();
    for (let i = 0; i < 60; i++) {
      if (fs.existsSync(statusFile) && fs.statSync(statusFile).size > 20) {
        hostStartupMs = Date.now() - tHost;
        break;
      }
      await sleep(200);
    }
    await sleep(800);
    hostStats = getProcTreeStats(hostProc.pid);
  } finally {
    killPidTree(hostProc.pid);
  }

  const report = {
    capturedAt: new Date().toISOString(),
    isolationGuardExitCode: guardRes.status,
    zeroElectronNodeFfmpeg: !hasForbidden,
    coldStartMs,
    warmStartMs,
    idleStats,
    playbackStats,
    headlessHost: { hostStartupMs, ...hostStats },
    cases: results,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2));
  console.log('M05-M06 WINDOWS VISUAL & BENCHMARK PASS:', JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error('M05-M06 WINDOWS VISUAL & BENCHMARK FAILED:', err);
  process.exit(1);
});
