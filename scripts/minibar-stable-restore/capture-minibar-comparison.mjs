import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const BEFORE_EXE = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-m05-m06-final-ui-hotfix',
  'windows',
  'unpacked',
  'not-2-m05-m06-final-ui-hotfix.exe',
);
const STABLE_EXE = path.join(
  projectRoot,
  'release',
  'v1.2.0',
  'win-unpacked',
  'NOT.exe',
);
const AFTER_EXE = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-minibar-stable-restore',
  'unpacked',
  'not-2-minibar-stable-restore.exe',
);
const M00_BACKUP_DIR = path.join(projectRoot, 'backups', 'm00-consistent-backup-20261226');

const OUT_DOCS_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'minibar-stable-restore');
const OUT_PKG_COMP_DIR = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-minibar-stable-restore',
  'comparison',
);
const SHOT_BEFORE_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'before');
const SHOT_STABLE_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'stable-v1.2.0');
const SHOT_AFTER_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'after');
const MOTION_AFTER_DIR = path.join(OUT_DOCS_DIR, 'motion', 'after');
const COMP_DIR = path.join(OUT_DOCS_DIR, 'comparison');
const OUT_JSON = path.join(OUT_DOCS_DIR, 'minibar-qa-metrics.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], {
      stdio: 'ignore',
      windowsHide: true,
    });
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

function captureWindowPng(pid, outPng, resizeW = null, resizeH = null) {
  const resizeBlock =
    resizeW && resizeH
      ? `[void][WinCapMB]::MoveWindow($found, 40, 40, ${resizeW}, ${resizeH}, $true); Start-Sleep -Milliseconds 300;`
      : '';
  const ps = `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCapMB {
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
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
$cb = [WinCapMB+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinCapMB]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinCapMB]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $r = New-Object WinCapMB+RECT
  [void][WinCapMB]::GetWindowRect($hWnd, [ref]$r)
  if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
    $script:found = $hWnd
    return $false
  }
  return $true
}
[void][WinCapMB]::EnumWindows($cb, [IntPtr]::Zero)
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid" }
[void][WinCapMB]::SetForegroundWindow($found)
${resizeBlock}
Start-Sleep -Milliseconds 200
$rect = New-Object WinCapMB+RECT
[void][WinCapMB]::GetWindowRect($found, [ref]$rect)
$w = [Math]::Max(100, $rect.Right - $rect.Left)
$h = [Math]::Max(40, $rect.Bottom - $rect.Top)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $gfx.GetHdc()
$ok = [WinCapMB]::PrintWindow($found, $hdc, 2)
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

function clickPixelInWindow(pid, pxX, pxY) {
  const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinClickPx {
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
}
"@
$targetPid = ${pid}
$found = [IntPtr]::Zero
$cb = [WinClickPx+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinClickPx]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinClickPx]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $r = New-Object WinClickPx+RECT
  [void][WinClickPx]::GetWindowRect($hWnd, [ref]$r)
  if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
    $script:found = $hWnd
    return $false
  }
  return $true
}
[void][WinClickPx]::EnumWindows($cb, [IntPtr]::Zero)
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid" }
[void][WinClickPx]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 120
$rect = New-Object WinClickPx+RECT
[void][WinClickPx]::GetWindowRect($found, [ref]$rect)
$w = $rect.Right - $rect.Left
$h = $rect.Bottom - $rect.Top
$cx = [int]($rect.Left + ($w * ${pxX} / 1440.0))
$cy = [int]($rect.Top + ($h * ${pxY} / 900.0))
[void][WinClickPx]::SetCursorPos($cx, $cy)
Start-Sleep -Milliseconds 80
[WinClickPx]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 40
[WinClickPx]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
Write-Output "$cx,$cy"
`;
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  }).trim();
}

function buildMiniBarCropComparison(beforePng, stablePng, afterPng, outPng, label) {
  const ps = `
Add-Type -AssemblyName System.Drawing
$bImg = [System.Drawing.Image]::FromFile('${beforePng.replace(/'/g, "''")}')
$sImg = [System.Drawing.Image]::FromFile('${stablePng.replace(/'/g, "''")}')
$aImg = [System.Drawing.Image]::FromFile('${afterPng.replace(/'/g, "''")}')

$cropH = 155
$w = [Math]::Max($bImg.Width, [Math]::Max($sImg.Width, $aImg.Width))
$headerH = 32
$totalH = ($cropH + $headerH) * 3 + 20

$out = New-Object System.Drawing.Bitmap($w, $totalH)
$g = [System.Drawing.Graphics]::FromImage($out)
$g.Clear([System.Drawing.Color]::FromArgb(14, 16, 22))
$font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 242, 248))

$items = @(
  @{ Name = "BEFORE (M05-M06 Hotfix) - ${label}"; Img = $bImg },
  @{ Name = "STABLE REFERENCE (v1.2.0) - ${label}"; Img = $sImg },
  @{ Name = "AFTER (Restored v1.2.0 MiniBar) - ${label}"; Img = $aImg }
)

$y = 10
foreach ($item in $items) {
  $img = $item.Img
  $g.DrawString($item.Name, $font, $brush, 16, $y)
  $y += $headerH
  $srcY = [Math]::Max(0, $img.Height - $cropH)
  $srcRect = New-Object System.Drawing.Rectangle(0, $srcY, $img.Width, [Math]::Min($cropH, $img.Height))
  $dstRect = New-Object System.Drawing.Rectangle(0, $y, $img.Width, [Math]::Min($cropH, $img.Height))
  $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $y += $cropH
}

$out.Save('${outPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$font.Dispose()
$brush.Dispose()
$g.Dispose()
$out.Dispose()
$bImg.Dispose()
$sImg.Dispose()
$aImg.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
}

async function runTauriCases(exePath, outDir, captureMotionAndPerf = false) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-minibar-qa-'));
  const renderReportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
  const results = [];
  let coldStartMs = null;
  let warmStartMs = null;
  let perfMiniBarPlayback = null;
  let perfNowPlayingPlayback = null;

  const cases = [
    {
      name: '01-minibar-library-dark-1440x900',
      expectedRoute: 'library',
      viewport: '1440x900',
      query: 'route=library&theme=dark&autoplay=1&smoke=1',
      motion: captureMotionAndPerf,
    },
    {
      name: '02-minibar-library-light-1440x900',
      expectedRoute: 'library',
      viewport: '1440x900',
      query: 'route=library&theme=light&autoplay=1&smoke=1',
      motion: false,
    },
    {
      name: '03-minibar-library-dark-1280x720',
      expectedRoute: 'library',
      viewport: '1280x720',
      query: 'route=library&theme=dark&autoplay=1&smoke=1',
      motion: false,
    },
  ];

  if (captureMotionAndPerf) {
    cases.push(
      {
        name: '04-now-playing-standard-dark',
        expectedRoute: 'now-playing',
        viewport: '1440x900',
        query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1',
        motion: false,
      },
      {
        name: '05-focus-vinyl-dark',
        expectedRoute: 'now-playing',
        viewport: '1440x900',
        query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1',
        motion: false,
      },
      {
        name: '06-orbital-dark',
        expectedRoute: 'now-playing',
        viewport: '1440x900',
        query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1',
        motion: false,
      },
      {
        name: '07-audio-lab-dark',
        expectedRoute: 'audio-lab',
        viewport: '1440x900',
        query: 'route=audio-lab&theme=dark&autoplay=1&smoke=1',
        motion: false,
      },
      {
        name: '08-home-dark',
        expectedRoute: 'home',
        viewport: '1440x900',
        query: 'route=home&theme=dark&autoplay=1&smoke=1',
        motion: false,
      },
    );
  }

  // Pre-seed M00 isolated dataDir once, then remove session-restore files so routes never jump to Now Playing
  spawnSync(exePath, ['--migrate-m00', '--smoke', `--data-dir=${dataDir}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
  for (const sfile of ['session-restore.v1.json', 'session-restore.v1.prev.json']) {
    const p = path.join(dataDir, sfile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  try {
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (fs.existsSync(renderReportPath)) fs.unlinkSync(renderReportPath);
      for (const sfile of ['session-restore.v1.json', 'session-restore.v1.prev.json']) {
        const p = path.join(dataDir, sfile);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      const args = [
        `--data-dir=${dataDir}`,
        `--viewport=${c.viewport}`,
        `--url-query=${c.query}`,
      ];
      const t0 = Date.now();
      const proc = spawn(exePath, args, { windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] });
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
      assert.equal(ready, true, `Case ${c.name} did not report render ready on ${exePath}`);
      if (i === 0) coldStartMs = readyMs;
      if (i === 1) warmStartMs = readyMs;

      await sleep(i === 0 ? 3200 : 1800);
      const outPng = path.join(outDir, `${c.name}.png`);
      const dims = captureWindowPng(proc.pid, outPng);

      if (c.motion) {
        // Motion sequence f1..f4 (playback progression on Library + MiniBar)
        for (let f = 1; f <= 4; f++) {
          await sleep(500);
          captureWindowPng(proc.pid, path.join(MOTION_AFTER_DIR, `${c.name}-f${f}.png`));
        }
        // Seek test: click at ~60% of MiniBar center waveform (1440x900: x=760, y=853)
        clickPixelInWindow(proc.pid, 760, 853);
        await sleep(600);
        captureWindowPng(proc.pid, path.join(MOTION_AFTER_DIR, `seek-55pct.png`));

        // Play/Pause toggle test: click Play/Pause button (1440x900: x=366, y=841)
        clickPixelInWindow(proc.pid, 366, 841);
        await sleep(550);
        captureWindowPng(proc.pid, path.join(MOTION_AFTER_DIR, `paused-state.png`));
        clickPixelInWindow(proc.pid, 366, 841);
        await sleep(550);
        captureWindowPng(proc.pid, path.join(MOTION_AFTER_DIR, `resumed-state.png`));

        // Next track test: click Next button (1440x900: x=408, y=841)
        clickPixelInWindow(proc.pid, 408, 841);
        await sleep(1600);
        captureWindowPng(proc.pid, path.join(MOTION_AFTER_DIR, `next-track.png`));
      }

      if (captureMotionAndPerf && c.name === '01-minibar-library-dark-1440x900') {
        perfMiniBarPlayback = getProcTreeStats(proc.pid);
      } else if (captureMotionAndPerf && c.name === '04-now-playing-standard-dark') {
        perfNowPlayingPlayback = getProcTreeStats(proc.pid);
      }

      results.push({ name: c.name, readyMs, dims, bytes: fs.statSync(outPng).size, renderJson });
      killPidTree(proc.pid);
      await sleep(300);
    }
  } finally {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
    } catch {}
  }

  return { coldStartMs, warmStartMs, perfMiniBarPlayback, perfNowPlayingPlayback, results };
}

async function runStableV120Cases() {
  const stableDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-v120-ref-'));
  for (const fname of ['library.db', 'library.db-shm', 'library.db-wal']) {
    const src = path.join(M00_BACKUP_DIR, fname);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(stableDataDir, fname));
    }
  }

  const results = [];
  try {
    const launchAndCapture = async (caseName, w, h, lightTheme = false) => {
      const proc = spawn(STABLE_EXE, ['--ecu-qa'], {
        env: { ...process.env, NOT_ECU_USER_DATA: stableDataDir },
        windowsHide: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await sleep(4000);
      // Resize window
      captureWindowPng(proc.pid, path.join(SHOT_STABLE_DIR, `${caseName}-home.png`), w, h);
      // Click Library icon in fixed 64px left sidebar (x=32, y=206)
      clickPixelInWindow(proc.pid, 32, 206);
      await sleep(1000);
      // Click first song row (x=420, y=500) twice to start playback without opening Now Playing
      clickPixelInWindow(proc.pid, 420, 500);
      await sleep(220);
      clickPixelInWindow(proc.pid, 420, 500);
      await sleep(2400);
      const outPng = path.join(SHOT_STABLE_DIR, `${caseName}.png`);
      const dims = captureWindowPng(proc.pid, outPng, w, h);
      results.push({ name: caseName, dims, bytes: fs.statSync(outPng).size });
      killPidTree(proc.pid);
      await sleep(400);
    };

    await launchAndCapture('01-minibar-library-dark-1440x900', 1440, 900, false);
    await launchAndCapture('03-minibar-library-dark-1280x720', 1280, 720, false);
  } finally {
    try {
      fs.rmSync(stableDataDir, { recursive: true, force: true });
    } catch {}
  }
  return results;
}

async function main() {
  assert.equal(fs.existsSync(BEFORE_EXE), true, `Missing BEFORE_EXE: ${BEFORE_EXE}`);
  assert.equal(fs.existsSync(STABLE_EXE), true, `Missing STABLE_EXE: ${STABLE_EXE}`);
  assert.equal(fs.existsSync(AFTER_EXE), true, `Missing AFTER_EXE: ${AFTER_EXE}`);

  for (const dir of [
    SHOT_BEFORE_DIR,
    SHOT_STABLE_DIR,
    SHOT_AFTER_DIR,
    MOTION_AFTER_DIR,
    COMP_DIR,
    OUT_PKG_COMP_DIR,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Isolation guard check on After EXE
  const prodAppData = path.join(process.env.APPDATA || '', 'Lossless Player');
  const guardRes = spawnSync(AFTER_EXE, ['--smoke', `--data-dir=${prodAppData}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(guardRes.status, 91, `Isolation guard expected exit 91, got ${guardRes.status}`);

  const smokeRes = spawnSync(AFTER_EXE, ['--smoke'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 10000,
  });
  assert.equal(smokeRes.status, 0, `Smoke check expected exit 0, got ${smokeRes.status}`);

  console.log('Capturing BEFORE (M05-M06 Hotfix)...');
  const before = await runTauriCases(BEFORE_EXE, SHOT_BEFORE_DIR, false);

  console.log('Capturing STABLE REFERENCE (v1.2.0)...');
  const stable = await runStableV120Cases();

  console.log('Capturing AFTER (Restored v1.2.0 MiniBar)...');
  const after = await runTauriCases(AFTER_EXE, SHOT_AFTER_DIR, true);

  // Build 3-way stacked comparisons for 1440x900 Dark & 1280x720 Dark
  for (const c of [
    { file: '01-minibar-library-dark-1440x900.png', label: 'Dark 1440x900' },
    { file: '03-minibar-library-dark-1280x720.png', label: 'Dark 1280x720' },
  ]) {
    const compOut = path.join(COMP_DIR, `compare-${c.file}`);
    buildMiniBarCropComparison(
      path.join(SHOT_BEFORE_DIR, c.file),
      path.join(SHOT_STABLE_DIR, c.file),
      path.join(SHOT_AFTER_DIR, c.file),
      compOut,
      c.label,
    );
    fs.copyFileSync(compOut, path.join(OUT_PKG_COMP_DIR, `compare-${c.file}`));
  }

  // Copy Light 1440x900 After & Before
  fs.copyFileSync(
    path.join(SHOT_AFTER_DIR, '02-minibar-library-light-1440x900.png'),
    path.join(OUT_PKG_COMP_DIR, 'after-02-minibar-library-light-1440x900.png'),
  );

  const summary = {
    capturedAt: new Date().toISOString(),
    beforeExe: BEFORE_EXE,
    stableExe: STABLE_EXE,
    afterExe: AFTER_EXE,
    isolationGuardExit: guardRes.status,
    smokeExit: smokeRes.status,
    before,
    stable,
    after,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2));
  console.log('MINIBAR COMPARISON QA COMPLETE:', {
    coldStartMs: after.coldStartMs,
    warmStartMs: after.warmStartMs,
    perfMiniBarPlayback: after.perfMiniBarPlayback,
    perfNowPlayingPlayback: after.perfNowPlayingPlayback,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
