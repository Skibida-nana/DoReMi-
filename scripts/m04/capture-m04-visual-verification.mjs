import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-library-reference', 'not-2-m04-library.exe');
const OUT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm04', 'screenshots');
const METRICS_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm04', 'evidence', 'm04-r12-visual-metrics.json');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function killPidTree(pid) {
  try {
    execFileSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore', windowsHide: true });
  } catch {}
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
    $script:found = $hWnd
    return $false
  }
  return $true
}
[void][WinCap]::EnumWindows($cb, [IntPtr]::Zero)
if ($found -eq [IntPtr]::Zero) { throw "Window not found for pid=$targetPid title=$titlePattern" }
[void][WinCap]::SetForegroundWindow($found)
Start-Sleep -Milliseconds 200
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
  { name: '01-m04-home-real-playlists', viewport: '1280x720', query: 'route=home&smoke=1', title: 'NỐT 2.0' },
  { name: '02-m04-library-songs-882', viewport: '1280x720', query: 'route=library&subtab=songs&smoke=1', title: 'NỐT 2.0' },
  { name: '03-m04-library-search-vietnamese', viewport: '1280x720', query: 'route=library&subtab=songs&search=den&smoke=1', title: 'NỐT 2.0' },
  { name: '04-m04-library-albums', viewport: '1280x720', query: 'route=library&subtab=albums', title: 'NỐT 2.0' },
  { name: '05-m04-library-artists', viewport: '1280x720', query: 'route=library&subtab=artists', title: 'NỐT 2.0' },
  { name: '06-m04-library-playlists', viewport: '1280x720', query: 'route=library&subtab=playlists', title: 'NỐT 2.0' },
  { name: '07-m04-library-favorites-history', viewport: '1280x720', query: 'route=library&subtab=favorites', title: 'NỐT 2.0' },
  { name: '08-m04-library-folders-backup', viewport: '1280x720', query: 'route=library&subtab=folders', title: 'NỐT 2.0' },
  { name: '09-m04-now-playing-focus-vinyl', viewport: '1280x720', query: 'route=now-playing&mode=focus&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '10-m04-now-playing-orbital', viewport: '1280x720', query: 'route=now-playing&mode=orbital&lyrics=open&autoplay=1', title: 'NỐT 2.0' },
];

async function main() {
  if (!fs.existsSync(EXE)) {
    throw new Error(`Missing packaged M04 executable: ${EXE}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(METRICS_OUT), { recursive: true });
  const results = [];

  for (const c of CASES) {
    const dataDir = path.join(os.tmpdir(), `not-m04-vis-${c.name}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
    const args = ['--migrate-m00', `--data-dir=${dataDir}`, `--url-query=${c.query}`];
    if (c.viewport) args.push(`--viewport=${c.viewport}`);

    const proc = spawn(EXE, args, { stdio: 'ignore', windowsHide: false });
    await sleep(2600);

    const outPng = path.join(OUT_DIR, `${c.name}.png`);
    let winDims = 'ERROR';
    try {
      winDims = captureWindowByTitleOrPid(proc.pid, c.title, outPng);
    } catch (e) {
      winDims = `ERR: ${String(e)}`;
    }

    const reportPath = path.join(dataDir, 'artifacts', 'render-smoke-report.json');
    let domReport = null;
    if (fs.existsSync(reportPath)) {
      try {
        domReport = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      } catch {}
    }

    killPidTree(proc.pid);
    await sleep(350);
    fs.rmSync(dataDir, { recursive: true, force: true });

    const sizeBytes = fs.existsSync(outPng) ? fs.statSync(outPng).size : 0;
    results.push({ name: c.name, winDims, sizeBytes, outPng, domReport });
    console.log(`[CAPTURED] ${c.name}: ${winDims} (${sizeBytes} bytes)`);
  }

  fs.writeFileSync(METRICS_OUT, JSON.stringify({ capturedAt: new Date().toISOString(), results }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
