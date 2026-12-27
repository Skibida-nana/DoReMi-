import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-r20-stable-ui-reference', 'not-2-m04-r20-stable-ui.exe');
const OUT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm04-r20', 'screenshots');
const METRICS_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm04-r20', 'evidence', 'm04-r20-visual-metrics.json');
const GALLERY_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm04-r20', 'comparison-gallery.html');
const PKG_GALLERY_OUT = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m04-r20-stable-ui-reference', 'comparison-gallery.html');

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
  { name: '01-home-dark', label: 'Home (Dark)', viewport: '1280x720', query: 'route=home&theme=dark&smoke=1', title: 'NỐT' },
  { name: '02-home-light', label: 'Home (Light)', viewport: '1280x720', query: 'route=home&theme=light&smoke=1', title: 'NỐT' },
  { name: '03-library-dark', label: 'Library (Dark)', viewport: '1280x720', query: 'route=library&theme=dark&smoke=1', title: 'NỐT' },
  { name: '04-library-light', label: 'Library (Light)', viewport: '1280x720', query: 'route=library&theme=light&smoke=1', title: 'NỐT' },
  { name: '05-playlists-gallery-dark', label: 'Editorial Playlist Gallery (Dark)', viewport: '1280x720', query: 'route=playlists&theme=dark&smoke=1', title: 'NỐT' },
  { name: '06-playlists-gallery-light', label: 'Editorial Playlist Gallery (Light)', viewport: '1280x720', query: 'route=playlists&theme=light&smoke=1', title: 'NỐT' },
  { name: '07-now-playing-standard-dark', label: 'Standard Now Playing (Dark)', viewport: '1280x720', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '08-now-playing-standard-light', label: 'Standard Now Playing (Light)', viewport: '1280x720', query: 'route=now-playing&mode=standard&theme=light&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '09-focus-vinyl-dark', label: 'Focus Vinyl (Dark)', viewport: '1280x720', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '10-focus-vinyl-light', label: 'Focus Vinyl (Light)', viewport: '1280x720', query: 'route=now-playing&mode=focus&theme=light&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '11-orbital-dark', label: 'Orbital (Dark)', viewport: '1280x720', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '12-orbital-light', label: 'Orbital (Light)', viewport: '1280x720', query: 'route=now-playing&mode=orbital&theme=light&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '13-queue-open-dark', label: 'Queue Drawer Open (Dark)', viewport: '1280x720', query: 'route=home&queue=open&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '14-audio-lab-dark', label: 'Audio Lab EQ/DSP (Dark)', viewport: '1280x720', query: 'route=audio-lab&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
  { name: '15-settings-dark', label: 'Settings & Liquid Glass (Dark)', viewport: '1280x720', query: 'route=settings&theme=dark&smoke=1', title: 'NỐT' },
  { name: '16-settings-light', label: 'Settings & Liquid Glass (Light)', viewport: '1280x720', query: 'route=settings&theme=light&smoke=1', title: 'NỐT' },
  { name: '17-mini-player-standard', label: 'NỐT Mini Floating Window', viewport: '1280x720', query: 'route=home&theme=dark&autoplay=1', openMini: 'standard', title: 'NỐT Mini' },
  { name: '18-focus-vinyl-1920x1080', label: 'Focus Vinyl (1920x1080)', viewport: '1920x1080', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', title: 'NỐT' },
];

async function main() {
  if (!fs.existsSync(EXE)) {
    throw new Error(`Missing packaged M04-R20 executable: ${EXE}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(METRICS_OUT), { recursive: true });
  const results = [];

  for (const c of CASES) {
    const dataDir = path.join(os.tmpdir(), `not-m04-r20-vis-${c.name}`);
    fs.rmSync(dataDir, { recursive: true, force: true });
    const args = ['--migrate-m00', `--data-dir=${dataDir}`, `--url-query=${c.query}`];
    if (c.viewport) args.push(`--viewport=${c.viewport}`);
    if (c.openMini) args.push(`--open-mini=${c.openMini}`);

    const proc = spawn(EXE, args, { stdio: 'ignore', windowsHide: false });
    await sleep(c.openMini ? 2800 : 2500);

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
    results.push({ name: c.name, label: c.label, winDims, sizeBytes, outPng, domReport });
    console.log(`[CAPTURED] ${c.name}: ${winDims} (${sizeBytes} bytes)`);
  }

  fs.writeFileSync(METRICS_OUT, JSON.stringify({ capturedAt: new Date().toISOString(), results }, null, 2));

  const cardsHtml = results
    .map(
      (r) => `
      <div class="card">
        <h3>${r.label} <span>${r.winDims} · ${(r.sizeBytes / 1024).toFixed(1)} KB</span></h3>
        <img src="screenshots/${r.name}.png" alt="${r.label}" loading="lazy" />
      </div>`,
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>NỐT 2.0 — M04-R20 Stable UI Parity Visual Gallery</title>
  <style>
    body { font-family: 'Segoe UI', system-ui, sans-serif; background: #0e1016; color: #f5f6f8; margin: 0; padding: 24px; }
    h1 { margin: 0 0 8px; font-size: 22px; }
    p { color: #949cab; margin: 0 0 24px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(560px, 1fr)); gap: 20px; }
    .card { background: #161a23; border: 1px solid rgba(255,255,255,0.1); border-radius: 14px; padding: 14px; }
    .card h3 { margin: 0 0 10px; font-size: 14px; display: flex; justify-content: space-between; }
    .card h3 span { color: #949cab; font-weight: 400; font-size: 12px; }
    .card img { width: 100%; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); }
  </style>
</head>
<body>
  <h1>NỐT 2.0 — M04-R20 Stable UI Parity Visual Gallery</h1>
  <p>Captured ${new Date().toISOString()} from packaged <code>not-2-m04-r20-stable-ui.exe --migrate-m00</code> (882 real M00 tracks, isolated profile).</p>
  <div class="grid">${cardsHtml}</div>
</body>
</html>`;
  fs.writeFileSync(GALLERY_OUT, html);
  fs.copyFileSync(GALLERY_OUT, PKG_GALLERY_OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
