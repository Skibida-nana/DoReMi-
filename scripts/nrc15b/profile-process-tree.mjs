import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const exeArg = process.argv[2] || 'qa/packaged/nrc15a/win-unpacked/NOT NRC-15A Native Core Experimental.exe';
const exe = path.resolve(exeArg);
const outFile = path.resolve(process.argv[3] || 'qa/logs/nrc15b/aro01-baseline-breakdown.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });

function getBreakdown(rootPid) {
  const ps = `
    $root = ${rootPid}
    $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, WorkingSetSize, PrivatePageCount, ThreadCount, HandleCount
    $children = @($root)
    $added = $true
    while ($added) {
      $added = $false
      foreach ($p in $all) {
        if ($children -contains $p.ParentProcessId -and -not ($children -contains $p.ProcessId)) {
          $children += $p.ProcessId
          $added = $true
        }
      }
    }
    $all | Where-Object { $children -contains $_.ProcessId } | ForEach-Object {
      $type = if ($_.ProcessId -eq $root) { 'main' } elseif ($_.CommandLine -match '--type=([^ ]+)') { $matches[1] } else { 'other' }
      $sub = if ($_.CommandLine -match '--utility-sub-type=([^ ]+)') { $matches[1] } elseif ($_.CommandLine -match '--service-sandbox-type=([^ ]+)') { $matches[1] } else { '' }
      $gp = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue
      [PSCustomObject]@{
        pid = $_.ProcessId
        type = $type
        sub = $sub
        privateMiB = [math]::Round($_.PrivatePageCount / 1MB, 2)
        wsMiB = [math]::Round($_.WorkingSetSize / 1MB, 2)
        cpuSec = if ($gp) { [math]::Round([double]$gp.CPU, 3) } else { 0 }
        threads = $_.ThreadCount
        handles = $_.HandleCount
      }
    } | ConvertTo-Json -Compress
  `;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', timeout: 15000 }).trim();
  if (!out) return [];
  const parsed = JSON.parse(out);
  return Array.isArray(parsed) ? parsed : [parsed];
}

async function measure(label, extraArgs, waitMs = 5000) {
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), `aro01-${label}-`));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [`--user-data-dir=${ud}`, '--diagnostic-profile', ...extraArgs], {
    cwd: path.dirname(exe),
    env,
    stdio: 'ignore',
  });
  await new Promise((r) => setTimeout(r, waitMs));
  const procs = getBreakdown(child.pid);
  const summary = {
    processCount: procs.length,
    privateMiB: +procs.reduce((s, p) => s + p.privateMiB, 0).toFixed(2),
    wsMiB: +procs.reduce((s, p) => s + p.wsMiB, 0).toFixed(2),
    cpuSec: +procs.reduce((s, p) => s + p.cpuSec, 0).toFixed(3),
    threads: procs.reduce((s, p) => s + p.threads, 0),
    handles: procs.reduce((s, p) => s + p.handles, 0),
  };
  child.kill();
  await new Promise((r) => setTimeout(r, 800));
  try { fs.rmSync(ud, { recursive: true, force: true }); } catch {}
  return { label, summary, procs };
}

const b0 = await measure('b0-default', []);
const b2 = await measure('b2-nrc15a', ['--nrc15a']);
const report = { capturedAt: new Date().toISOString(), exe, b0, b2 };
fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
