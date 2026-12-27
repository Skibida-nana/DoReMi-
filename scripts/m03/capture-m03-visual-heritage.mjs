import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m03-native-reference', 'not-2-m03-native.exe');
const OUT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm03', 'screenshots');
const METRICS_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm03', 'evidence', 'visual-heritage-metrics.json');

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
Start-Sleep -Milliseconds 180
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
  { name: '01-home-editorial-dark-1280x720', viewport: '1280x720', query: 'route=home&theme=dark&smoke=1', title: 'NỐT 2.0' },
  { name: '02-home-editorial-light-1280x720', viewport: '1280x720', query: 'route=home&theme=light&smoke=1', title: 'NỐT 2.0' },
  { name: '03-now-playing-standard-dark-1280x720', viewport: '1280x720', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '04-now-playing-standard-light-1280x720', viewport: '1280x720', query: 'route=now-playing&mode=standard&theme=light&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '05-focus-vinyl-dark-1280x720', viewport: '1280x720', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '06-focus-vinyl-1920x1080', viewport: '1920x1080', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '07-focus-vinyl-1024x680', viewport: '1024x680', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '08-orbital-closed-1280x720', viewport: '1280x720', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '09-orbital-lyrics-open-1280x720', viewport: '1280x720', query: 'route=now-playing&mode=orbital&lyrics=open&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '10-audio-lab-qa-1280x720', viewport: '1280x720', query: 'route=lab&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
  { name: '11-mini-player-standard', viewport: '1280x720', query: 'route=home&theme=dark&autoplay=1', openMini: 'standard', title: 'NỐT Mini' },
  { name: '12-mini-player-compact', viewport: '1280x720', query: 'route=home&theme=dark&autoplay=1', openMini: 'compact', title: 'NỐT Mini' },
  { name: '13-focus-vinyl-fullscreen', fullscreen: true, query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT 2.0' },
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(METRICS_OUT), { recursive: true });
  const results = [];

  for (const c of CASES) {
    const dataDir = path.join(os.tmpdir(), `not-m03-vis-${c.name}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
    const args = [`--data-dir=${dataDir}`, `--url-query=${c.query}`];
    if (c.viewport) args.push(`--viewport=${c.viewport}`);
    if (c.fullscreen) args.push('--fullscreen');
    if (c.openMini) args.push(`--open-mini=${c.openMini}`);

    const proc = spawn(EXE, args, { stdio: 'ignore', windowsHide: false });
    await sleep(c.openMini ? 2400 : 2100);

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
    await sleep(300);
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
