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
  'not-2.0-minibar-stable-restore',
  'unpacked',
  'not-2-minibar-stable-restore.exe',
);
const AFTER_EXE = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-stable-visualizer-restore',
  'windows',
  'unpacked',
  'not-2-stable-visualizer-restore.exe',
);

const OUT_DOCS_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'stable-visualizer-restore');
const OUT_PKG_COMP_DIR = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-stable-visualizer-restore',
  'comparison',
);
const SHOT_BEFORE_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'before');
const SHOT_AFTER_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'after');
const MOTION_AFTER_DIR = path.join(OUT_DOCS_DIR, 'motion', 'after');
const COMP_DIR = path.join(OUT_DOCS_DIR, 'comparison');
const OUT_JSON = path.join(OUT_DOCS_DIR, 'visualizer-qa-metrics.json');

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

function captureWindowPng(pid, outPng) {
  const ps = `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCapViz {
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
$cb = [WinCapViz+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinCapViz]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinCapViz]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $r = New-Object WinCapViz+RECT
  [void][WinCapViz]::GetWindowRect($hWnd, [ref]$r)
  if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
    $script:found = $hWnd
    return $false
  }
  return $true
}
for ($attempt = 0; $attempt -lt 8; $attempt++) {
  [void][WinCapViz]::EnumWindows($cb, [IntPtr]::Zero)
  if ($found -ne [IntPtr]::Zero) { break }
  Start-Sleep -Milliseconds 250
}
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid" }
[void][WinCapViz]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 180
$rect = New-Object WinCapViz+RECT
[void][WinCapViz]::GetWindowRect($found, [ref]$rect)
$w = [Math]::Max(100, $rect.Right - $rect.Left)
$h = [Math]::Max(40, $rect.Bottom - $rect.Top)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $gfx.GetHdc()
$ok = [WinCapViz]::PrintWindow($found, $hdc, 2)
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

function buildSideBySideCompare(beforePng, afterPng, outPng, titleLeft, titleRight) {
  const ps = `
Add-Type -AssemblyName System.Drawing
$bImg = [System.Drawing.Image]::FromFile('${beforePng.replace(/'/g, "''")}')
$aImg = [System.Drawing.Image]::FromFile('${afterPng.replace(/'/g, "''")}')
$halfW = 720
$halfH = 450
$headerH = 34
$out = New-Object System.Drawing.Bitmap(($halfW * 2 + 12), ($halfH + $headerH + 8))
$g = [System.Drawing.Graphics]::FromImage($out)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear([System.Drawing.Color]::FromArgb(14, 16, 22))
$font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 242, 248))
$g.DrawString('${titleLeft}', $font, $brush, 12, 8)
$g.DrawString('${titleRight}', $font, $brush, ($halfW + 24), 8)
$g.DrawImage($bImg, 0, $headerH, $halfW, $halfH)
$g.DrawImage($aImg, ($halfW + 12), $headerH, $halfW, $halfH)
$out.Save('${outPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$font.Dispose(); $brush.Dispose(); $g.Dispose(); $out.Dispose(); $bImg.Dispose(); $aImg.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
  });
}

function buildFilmstrip(framePngs, outPng, title) {
  const ps = `
Add-Type -AssemblyName System.Drawing
$paths = @(${framePngs.map((p) => `'${p.replace(/'/g, "''")}'`).join(',')})
$cols = 3
$rows = [Math]::Ceiling($paths.Count / $cols)
$cellW = 480
$cellH = 300
$headerH = 34
$out = New-Object System.Drawing.Bitmap(($cellW * $cols), ($cellH * $rows + $headerH))
$g = [System.Drawing.Graphics]::FromImage($out)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.Clear([System.Drawing.Color]::FromArgb(14, 16, 22))
$font = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 242, 248))
$g.DrawString('${title}', $font, $brush, 14, 7)
for ($i = 0; $i -lt $paths.Count; $i++) {
  $img = [System.Drawing.Image]::FromFile($paths[$i])
  $col = $i % $cols
  $row = [Math]::Floor($i / $cols)
  $g.DrawImage($img, ($col * $cellW), ($headerH + $row * $cellH), $cellW, $cellH)
  $img.Dispose()
}
$out.Save('${outPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$font.Dispose(); $brush.Dispose(); $g.Dispose(); $out.Dispose()
`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
}

async function runCases(exePath, outDir, isAfter) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-viz-qa-'));
  const renderReportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
  spawnSync(exePath, ['--migrate-m00', '--smoke', `--data-dir=${dataDir}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });
  for (const sfile of ['session-restore.v1.json', 'session-restore.v1.prev.json']) {
    const p = path.join(dataDir, sfile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const cases = isAfter
    ? [
        { name: '01-focus-vinyl-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', motion: 'focus' },
        { name: '02-orbital-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', motion: 'orbital' },
        { name: '03-orbital-light-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=orbital&theme=light&autoplay=1&smoke=1', motion: null },
        { name: '04-now-playing-standard-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', motion: null },
        { name: '05-focus-vinyl-fullscreen-1920x1080', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', extra: ['--fullscreen'], motion: null },
        { name: '06-minibar-library-dark-1440x900', expectedRoute: 'library', viewport: '1440x900', query: 'route=library&theme=dark&autoplay=1&smoke=1', motion: null },
      ]
    : [
        { name: '01-focus-vinyl-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', motion: null },
        { name: '02-orbital-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', motion: null },
      ];

  const results = [];
  let coldStartMs = null;
  let warmStartMs = null;
  let perfFocusPlayback = null;
  let perfOrbitalPlayback = null;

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
        ...(c.extra || []),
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
        const framePaths = [];
        for (let f = 1; f <= 6; f++) {
          await sleep(220);
          const fp = path.join(MOTION_AFTER_DIR, `${c.motion}-f${f}.png`);
          captureWindowPng(proc.pid, fp);
          framePaths.push(fp);
        }
        const stripName = c.motion === 'focus' ? 'motion-focus-soundwave.png' : 'motion-orbital-soundfluid.png';
        const stripTitle = c.motion === 'focus' ? 'Focus Vinyl - Sound Wave Motion (f1..f6 @ 220ms)' : 'Orbital - Sound Fluid 360 Motion (f1..f6 @ 220ms)';
        buildFilmstrip(framePaths, path.join(COMP_DIR, stripName), stripTitle);
        fs.copyFileSync(path.join(COMP_DIR, stripName), path.join(OUT_PKG_COMP_DIR, stripName));
      }

      if (isAfter && c.name === '01-focus-vinyl-dark-1440x900') {
        perfFocusPlayback = getProcTreeStats(proc.pid);
      } else if (isAfter && c.name === '02-orbital-dark-1440x900') {
        perfOrbitalPlayback = getProcTreeStats(proc.pid);
      }

      results.push({ name: c.name, readyMs, dims, bytes: fs.statSync(outPng).size, renderJson });
      killPidTree(proc.pid);
      await sleep(300);
    }
  } finally {
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }

  return { coldStartMs, warmStartMs, perfFocusPlayback, perfOrbitalPlayback, results };
}

async function main() {
  assert.equal(fs.existsSync(BEFORE_EXE), true, `Missing BEFORE_EXE: ${BEFORE_EXE}`);
  assert.equal(fs.existsSync(AFTER_EXE), true, `Missing AFTER_EXE: ${AFTER_EXE}`);

  for (const dir of [SHOT_BEFORE_DIR, SHOT_AFTER_DIR, MOTION_AFTER_DIR, COMP_DIR, OUT_PKG_COMP_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }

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

  console.log('Capturing BEFORE (15% Disc Center)...');
  const before = await runCases(BEFORE_EXE, SHOT_BEFORE_DIR, false);

  console.log('Capturing AFTER (Restored Visualizer + 9% / 60% Disc Center)...');
  const after = await runCases(AFTER_EXE, SHOT_AFTER_DIR, true);

  buildSideBySideCompare(
    path.join(SHOT_BEFORE_DIR, '01-focus-vinyl-dark-1440x900.png'),
    path.join(SHOT_AFTER_DIR, '01-focus-vinyl-dark-1440x900.png'),
    path.join(COMP_DIR, 'disc-center-focus-compare.png'),
    'BEFORE: Focus Vinyl (15% Disc Center)',
    'AFTER: Focus Vinyl (9% = 60% Disc Center + Restored Sound Wave)',
  );
  fs.copyFileSync(
    path.join(COMP_DIR, 'disc-center-focus-compare.png'),
    path.join(OUT_PKG_COMP_DIR, 'disc-center-focus-compare.png'),
  );

  buildSideBySideCompare(
    path.join(SHOT_BEFORE_DIR, '02-orbital-dark-1440x900.png'),
    path.join(SHOT_AFTER_DIR, '02-orbital-dark-1440x900.png'),
    path.join(COMP_DIR, 'disc-center-orbital-compare.png'),
    'BEFORE: Orbital (15% Disc Center)',
    'AFTER: Orbital (9% = 60% Disc Center + Restored Sound Fluid)',
  );
  fs.copyFileSync(
    path.join(COMP_DIR, 'disc-center-orbital-compare.png'),
    path.join(OUT_PKG_COMP_DIR, 'disc-center-orbital-compare.png'),
  );

  const summary = {
    capturedAt: new Date().toISOString(),
    beforeExe: BEFORE_EXE,
    afterExe: AFTER_EXE,
    isolationGuardExit: guardRes.status,
    smokeExit: smokeRes.status,
    before,
    after,
  };
  fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2));
  console.log('VISUALIZER & DISC CENTER QA COMPLETE:', {
    coldStartMs: after.coldStartMs,
    warmStartMs: after.warmStartMs,
    perfFocusPlayback: after.perfFocusPlayback,
    perfOrbitalPlayback: after.perfOrbitalPlayback,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
