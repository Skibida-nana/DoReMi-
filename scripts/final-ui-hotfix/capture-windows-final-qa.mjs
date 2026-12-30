import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-m05-m06-final-ui-hotfix',
  'windows',
  'unpacked',
  'not-2-m05-m06-final-ui-hotfix.exe',
);
const BASE_DIR = path.join(
  projectRoot,
  'docs',
  'not-2.0',
  'm05-m06-final-ui-hotfix',
  'evidence',
  'windows',
);
const SHOT_DIR = path.join(BASE_DIR, 'screenshots');
const MOTION_DIR = path.join(BASE_DIR, 'motion');
const OUT_JSON = path.join(BASE_DIR, 'win-perf.json');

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

function captureWindowPng(pid, outPng) {
  const ps = `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCap3 {
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
}
"@
$targetPid = ${pid}
$found = [IntPtr]::Zero
$cb = [WinCap3+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinCap3]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinCap3]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $r = New-Object WinCap3+RECT
  [void][WinCap3]::GetWindowRect($hWnd, [ref]$r)
  if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
    $script:found = $hWnd
    return $false
  }
  return $true
}
[void][WinCap3]::EnumWindows($cb, [IntPtr]::Zero)
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid" }
[void][WinCap3]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 200
$rect = New-Object WinCap3+RECT
[void][WinCap3]::GetWindowRect($found, [ref]$rect)
$w = [Math]::Max(100, $rect.Right - $rect.Left)
$h = [Math]::Max(40, $rect.Bottom - $rect.Top)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $gfx.GetHdc()
$ok = [WinCap3]::PrintWindow($found, $hdc, 2)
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
  { name: '01-minibar-library-dark-1440x900', expectedRoute: 'library', viewport: '1440x900', query: 'route=library&theme=dark&autoplay=1&smoke=1', extra: [], motion: true },
  { name: '02-minibar-library-light-1440x900', expectedRoute: 'library', viewport: '1440x900', query: 'route=library&theme=light&autoplay=1&smoke=1', extra: [], motion: false },
  { name: '03-minibar-library-dark-1280x720', expectedRoute: 'library', viewport: '1280x720', query: 'route=library&theme=dark&autoplay=1&smoke=1', extra: [], motion: false },
  { name: '04-now-playing-standard-dark', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', extra: [], motion: true },
  { name: '05-now-playing-standard-light', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=standard&theme=light&autoplay=1&smoke=1', extra: [], motion: false },
  { name: '06-focus-vinyl-dark', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', extra: [], motion: true },
  { name: '07-orbital-dark', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', extra: [], motion: false },
  { name: '08-audio-lab-dark', expectedRoute: 'audio-lab', viewport: '1440x900', query: 'route=audio-lab&theme=dark&autoplay=1&smoke=1', extra: [], motion: true },
  { name: '09-audio-lab-light', expectedRoute: 'audio-lab', viewport: '1440x900', query: 'route=audio-lab&theme=light&autoplay=1&smoke=1', extra: [], motion: false },
  { name: '10-fullscreen-1920x1080', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', extra: ['--fullscreen'], motion: false },
];

async function main() {
  assert.equal(fs.existsSync(EXE), true, `Missing packaged exe at ${EXE}`);
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(MOTION_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });

  const prodAppData = path.join(process.env.APPDATA || '', 'Lossless Player');
  const guardRes = spawnSync(EXE, ['--smoke', `--data-dir=${prodAppData}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(guardRes.status, 91, `Isolation guard expected exit 91, got ${guardRes.status}`);

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-final-win-qa-'));
  const renderReportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
  const results = [];
  let coldStartMs = null;
  let warmStartMs = null;
  let perfMiniBarPlayback = null;
  let perfNowPlayingPlayback = null;
  let perfAudioLabActive = null;

  try {
    for (let i = 0; i < CASES.length; i++) {
      const c = CASES[i];
      if (fs.existsSync(renderReportPath)) fs.unlinkSync(renderReportPath);
      const args = [
        ...(i === 0 ? ['--migrate-m00'] : []),
        `--data-dir=${dataDir}`,
        `--viewport=${c.viewport}`,
        `--url-query=${c.query}`,
        ...c.extra,
      ];
      const t0 = Date.now();
      const proc = spawn(EXE, args, { windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] });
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
      if (i === 0) coldStartMs = readyMs;
      if (i === 1) warmStartMs = readyMs;

      await sleep(i === 0 ? 3000 : 1600);
      const outPng = path.join(SHOT_DIR, `${c.name}.png`);
      const dims = captureWindowPng(proc.pid, outPng);

      if (c.motion) {
        for (let f = 1; f <= 4; f++) {
          await sleep(200);
          captureWindowPng(proc.pid, path.join(MOTION_DIR, `${c.name}-f${f}.png`));
        }
      }

      if (c.name === '01-minibar-library-dark-1440x900') {
        perfMiniBarPlayback = getProcTreeStats(proc.pid);
      } else if (c.name === '04-now-playing-standard-dark') {
        perfNowPlayingPlayback = getProcTreeStats(proc.pid);
      } else if (c.name === '08-audio-lab-dark') {
        perfAudioLabActive = getProcTreeStats(proc.pid);
      }

      results.push({ name: c.name, readyMs, dims, bytes: fs.statSync(outPng).size, renderJson });
      killPidTree(proc.pid);
      await sleep(300);
    }

    const summary = {
      capturedAt: new Date().toISOString(),
      exe: EXE,
      coldStartMs,
      warmStartMs,
      perfMiniBarPlayback,
      perfNowPlayingPlayback,
      perfAudioLabActive,
      results,
    };
    fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2));
    console.log('WINDOWS FINAL QA COMPLETE:', {
      coldStartMs,
      warmStartMs,
      perfMiniBarPlayback,
      perfNowPlayingPlayback,
      perfAudioLabActive,
      cases: results.length,
    });
  } finally {
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
