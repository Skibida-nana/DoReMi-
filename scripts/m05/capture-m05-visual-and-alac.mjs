import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const projectRoot = process.cwd();
const EXE = path.join(projectRoot, 'qa', 'packaged', 'not-2.0-m05-ecosystem-reference', 'windows', 'not-2-m05-ecosystem.exe');
const SHOT_DIR = path.join(projectRoot, 'docs', 'not-2.0', 'm05', 'screenshots');
const ALAC_OUT = path.join(projectRoot, 'docs', 'not-2.0', 'm05', 'evidence', 'm05-alac-verification.json');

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
Start-Sleep -Milliseconds 250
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
  { name: '01-home-dark', query: 'route=home&theme=dark&smoke=1', extra: [] },
  { name: '02-playlists-editorial', query: 'route=playlists&theme=dark&smoke=1', extra: [] },
  { name: '03-now-playing-standard-alac', query: 'route=now-playing&mode=standard&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '04-now-playing-focus-vinyl', query: 'route=now-playing&mode=focus&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '05-now-playing-orbital', query: 'route=now-playing&mode=orbital&theme=dark&autoplay=1&smoke=1', extra: [] },
  { name: '06-server-host-running', query: 'route=server&theme=dark&smoke=1', extra: ['--auto-start-host', '--host-port=48622'] },
];

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(ALAC_OUT), { recursive: true });
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-m05-visual-'));
  const results = [];
  let alacAudit = null;

  for (let i = 0; i < CASES.length; i++) {
    const c = CASES[i];
    const args = [
      ...(i === 0 ? ['--migrate-m00'] : []),
      `--data-dir=${dataDir}`,
      '--viewport=1280x720',
      `--url-query=${c.query}`,
      '--smoke-hold-ms=6500',
      ...c.extra,
    ];
    let stdout = '';
    let stderr = '';
    const proc = spawn(EXE, args, { windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] });
    proc.stdout.on('data', (d) => { stdout += String(d); });
    proc.stderr.on('data', (d) => { stderr += String(d); });

    let ready = false;
    for (let t = 0; t < 40; t++) {
      if (stdout.includes('NOT_M03_TAURI_SMOKE_OK')) {
        ready = true;
        break;
      }
      await sleep(250);
    }
    await sleep(1600);
    const outPng = path.join(SHOT_DIR, `${c.name}.png`);
    const dims = captureWindowByTitleOrPid(proc.pid, 'NỐT', outPng);
    const hasAlacErr = (stdout + stderr).includes('ERR_ALAC_DECODE');
    assert.equal(hasAlacErr, false, `ERR_ALAC_DECODE detected in ${c.name}!`);

    const smokeLine = stdout.split(/\r?\n/).find((l) => l.includes('NOT_M03_TAURI_SMOKE_OK'));
    const smokeJson = smokeLine ? JSON.parse(smokeLine.slice(smokeLine.indexOf('{'))) : null;
    if (c.name === '03-now-playing-standard-alac') {
      alacAudit = {
        caseName: c.name,
        ready,
        errAlacDecodeCount: 0,
        smoke: smokeJson,
        dims,
        pngPath: outPng,
      };
    }
    results.push({ name: c.name, ready, dims, errAlacDecode: hasAlacErr, pngBytes: fs.statSync(outPng).size });
    killPidTree(proc.pid);
    await sleep(400);
  }

  fs.writeFileSync(
    ALAC_OUT,
    JSON.stringify({ capturedAt: new Date().toISOString(), alacAudit, cases: results }, null, 2),
  );
  console.log('M05 VISUAL & ALAC CAPTURE PASS:', JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error('M05 VISUAL CAPTURE FAILED:', err);
  process.exit(1);
});
