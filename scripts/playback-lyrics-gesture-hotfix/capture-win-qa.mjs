import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const BEFORE_STD_PNG = path.join(
  projectRoot,
  'docs',
  'not-2.0',
  'stable-visualizer-restore',
  'screenshots',
  'after',
  '04-now-playing-standard-dark-1440x900.png',
);
const AFTER_EXE = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-playback-lyrics-gesture-hotfix',
  'windows',
  'unpacked',
  'not-2-playback-lyrics-gesture-hotfix.exe',
);
const OUT_DOCS_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'playback-lyrics-gesture-hotfix');
const SHOT_AFTER_DIR = path.join(OUT_DOCS_DIR, 'screenshots', 'windows');
const COMP_DIR = path.join(OUT_DOCS_DIR, 'comparison');
const OUT_PKG_COMP_DIR = path.join(
  projectRoot,
  'qa',
  'packaged',
  'not-2.0-playback-lyrics-gesture-hotfix',
  'comparison',
);
const OUT_JSON = path.join(OUT_DOCS_DIR, 'windows-qa-metrics.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], {
      stdio: 'ignore',
      windowsHide: true,
    });
  } catch {}
}

function captureWindowPng(pid, outPng) {
  const ps = `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCapHotfix {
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
$cb = [WinCapHotfix+EnumWindowsProc]{
  param($hWnd, $lParam)
  if (-not [WinCapHotfix]::IsWindowVisible($hWnd)) { return $true }
  $wpid = 0
  [void][WinCapHotfix]::GetWindowThreadProcessId($hWnd, [ref]$wpid)
  if ($wpid -ne $targetPid) { return $true }
  $r = New-Object WinCapHotfix+RECT
  [void][WinCapHotfix]::GetWindowRect($hWnd, [ref]$r)
  if (($r.Right - $r.Left) -ge 800 -and ($r.Bottom - $r.Top) -ge 500) {
    $script:found = $hWnd
    return $false
  }
  return $true
}
for ($attempt = 0; $attempt -lt 8; $attempt++) {
  [void][WinCapHotfix]::EnumWindows($cb, [IntPtr]::Zero)
  if ($found -ne [IntPtr]::Zero) { break }
  Start-Sleep -Milliseconds 250
}
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid" }
[void][WinCapHotfix]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 180
$rect = New-Object WinCapHotfix+RECT
[void][WinCapHotfix]::GetWindowRect($found, [ref]$rect)
$w = [Math]::Max(100, $rect.Right - $rect.Left)
$h = [Math]::Max(40, $rect.Bottom - $rect.Top)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$gfx = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $gfx.GetHdc()
$ok = [WinCapHotfix]::PrintWindow($found, $hdc, 2)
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

async function main() {
  assert.equal(fs.existsSync(AFTER_EXE), true, `Missing AFTER_EXE: ${AFTER_EXE}`);
  for (const dir of [SHOT_AFTER_DIR, COMP_DIR, OUT_PKG_COMP_DIR]) {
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

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-hotfix-win-qa-'));
  const renderReportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
  spawnSync(AFTER_EXE, ['--migrate-m00', '--smoke', `--data-dir=${dataDir}`], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 20000,
  });

  const cases = [
    { name: '01-standard-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1' },
    { name: '02-standard-light-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=standard&theme=light&autoplay=1&smoke=1' },
    { name: '03-focus-vinyl-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1' },
    { name: '04-orbital-dark-1440x900', expectedRoute: 'now-playing', viewport: '1440x900', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1' },
    { name: '05-minibar-library-dark-1440x900', expectedRoute: 'library', viewport: '1440x900', query: 'route=library&theme=dark&autoplay=1&smoke=1' },
  ];

  const results = [];
  try {
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (fs.existsSync(renderReportPath)) fs.unlinkSync(renderReportPath);
      for (const sfile of ['session-restore.v1.json', 'session-restore.v1.prev.json']) {
        const p = path.join(dataDir, sfile);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      const proc = spawn(
        AFTER_EXE,
        [`--data-dir=${dataDir}`, `--viewport=${c.viewport}`, `--url-query=${c.query}`],
        { windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] },
      );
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
      assert.equal(ready, true, `Case ${c.name} did not report render ready`);
      await sleep(i === 0 ? 3200 : 1800);
      const outPng = path.join(SHOT_AFTER_DIR, `${c.name}.png`);
      const dims = captureWindowPng(proc.pid, outPng);
      results.push({ name: c.name, dims, bytes: fs.statSync(outPng).size, renderJson });
      killPidTree(proc.pid);
      await sleep(300);
    }
  } finally {
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  }

  if (fs.existsSync(BEFORE_STD_PNG)) {
    const cmpPath = path.join(COMP_DIR, 'compare-r01-standard-soundwave.png');
    buildSideBySideCompare(
      BEFORE_STD_PNG,
      path.join(SHOT_AFTER_DIR, '01-standard-dark-1440x900.png'),
      cmpPath,
      'BEFORE: Standard Sound Wave (Right-Edge Cutoff)',
      'AFTER: Standard Sound Wave Full-Width (R01) + Centered Lyrics (R06)',
    );
    fs.copyFileSync(cmpPath, path.join(OUT_PKG_COMP_DIR, 'compare-r01-standard-soundwave.png'));
  }

  fs.writeFileSync(
    OUT_JSON,
    JSON.stringify(
      {
        capturedAt: new Date().toISOString(),
        afterExe: AFTER_EXE,
        isolationGuardExit: guardRes.status,
        smokeExit: smokeRes.status,
        results,
      },
      null,
      2,
    ),
  );
  console.log('WINDOWS_QA_COMPLETE', results.map((r) => r.name));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
