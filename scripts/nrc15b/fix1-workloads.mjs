import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const repoRoot = process.cwd();
const exePath = path.resolve(
  repoRoot,
  process.argv[2] || 'qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe',
);
const outFile = path.resolve(
  repoRoot,
  process.argv[3] || 'qa/logs/nrc15b-fix1/fix1-workloads.json',
);
await fs.mkdir(path.dirname(outFile), { recursive: true });

function writeSineWav(filePath, sampleRate = 44100, freqHz = 1000, durationSec = 10.0) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const channels = 2;
  const dataBytes = numSamples * channels * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);
  let offset = 44;
  const amp = 0.5 * 32767;
  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.round(amp * Math.sin((2 * Math.PI * freqHz * i) / sampleRate));
    buf.writeInt16LE(sample, offset);
    buf.writeInt16LE(sample, offset + 2);
    offset += 4;
  }
  return fs.writeFile(filePath, buf);
}

function getProcessTreeStats(rootPid) {
  const psScript = `
    $root = ${rootPid};
    $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, CommandLine, WorkingSetSize, PrivatePageCount;
    $children = @($root);
    $added = $true;
    while ($added) {
      $added = $false;
      foreach ($p in $all) {
        if ($children -contains $p.ParentProcessId -and -not ($children -contains $p.ProcessId)) {
          $children += $p.ProcessId;
          $added = $true;
        }
      }
    }
    $procs = $all | Where-Object { $children -contains $_.ProcessId } | ForEach-Object {
      $gp = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue;
      [PSCustomObject]@{
        pid = $_.ProcessId;
        name = $_.Name;
        cmd = $_.CommandLine;
        wsBytes = [int64]($_.WorkingSetSize);
        privateBytes = [int64]($_.PrivatePageCount);
        cpuSec = if ($gp) { [double]$gp.CPU } else { 0 };
      }
    };
    $procs | ConvertTo-Json -Compress
  `;
  const out = execFileSync('powershell', ['-NoProfile', '-Command', psScript], {
    encoding: 'utf8',
    timeout: 15_000,
  }).trim();
  if (!out) return [];
  const parsed = JSON.parse(out);
  return Array.isArray(parsed) ? parsed : [parsed];
}

function summarizeTree(procs) {
  return {
    processCount: procs.length,
    nodeServiceCount: procs.filter((p) => typeof p.cmd === 'string' && p.cmd.includes('node.mojom.NodeService')).length,
    privateBytesMiB: +(procs.reduce((s, p) => s + p.privateBytes, 0) / (1024 * 1024)).toFixed(2),
    workingSetMiB: +(procs.reduce((s, p) => s + p.wsBytes, 0) / (1024 * 1024)).toFixed(2),
    cpuSec: +procs.reduce((s, p) => s + p.cpuSec, 0).toFixed(3),
  };
}

const mediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nrc15b-fix1-media-'));
const wavPath = path.join(mediaDir, 'fix1-sine-1khz.wav');
await writeSineWav(wavPath, 44100, 1000, 12.0);
const electronExe = path.resolve(repoRoot, 'node_modules/electron/dist/electron.exe');
const seedId = crypto.randomUUID();
let dbPathForCleanup = null;

const cdpPort = 9349;
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const startedAt = Date.now();
const launchArgs = [`--remote-debugging-port=${cdpPort}`, '--diagnostic-profile', '--disable-gpu-sandbox'];
if (!exePath.includes('nrc15b-fix1-stable-candidate')) {
  launchArgs.push('--nrc15b');
}
const child = spawn(
  exePath,
  launchArgs,
  { cwd: path.dirname(exePath), env: childEnv, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: false },
);

let stderr = '';
child.stderr?.on('data', (d) => { stderr += d.toString(); });

try {
  let targets = [];
  for (let i = 0; i < 60; i += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Exited early code=${child.exitCode} stderr=${stderr.slice(0, 500)}`);
    }
    try {
      const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
      const all = await res.json();
      targets = all.filter((t) => t.type === 'page' && !t.url?.startsWith('devtools://') && t.webSocketDebuggerUrl);
      if (targets.length > 0) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(targets.length > 0, `CDP page target did not appear (stderr=${stderr.slice(0, 500)})`);

  const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));

  let seq = 1;
  const call = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = seq++;
      const onMsg = (e) => {
        const d = JSON.parse(e.data);
        if (d.id === id) {
          ws.removeEventListener('message', onMsg);
          d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
        }
      };
      ws.addEventListener('message', onMsg);
      ws.send(JSON.stringify({ id, method, params }));
    });

  await call('Runtime.enable');
  await call('Page.enable');
  const evalJs = async (expression) => {
    const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
    return r.result?.value;
  };

  for (let i = 0; i < 40; i += 1) {
    const ready = await evalJs(`Boolean(window.losslessApi && document.querySelector('aside'))`);
    if (ready) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  const ttiMs = Date.now() - startedAt;

  // W01: Idle
  await new Promise((r) => setTimeout(r, 3000));
  const w01Idle = summarizeTree(getProcessTreeStats(child.pid));

  // Seed temp WAV in SQLite
  const snapInit = await evalJs(`window.losslessApi.getLibrarySnapshot()`);
  dbPathForCleanup = snapInit.databasePath;
  execFileSync(
    electronExe,
    [
      '-e',
      `
        const Database = require('better-sqlite3');
        const fs = require('fs');
        const db = new Database(${JSON.stringify(dbPathForCleanup)});
        const st = fs.statSync(${JSON.stringify(wavPath)});
        const now = new Date().toISOString();
        db.prepare(\`
          INSERT OR REPLACE INTO tracks (
            id, title, artist, album, duration_ms, codec, container, sample_rate_hz, bit_depth, channels,
            file_size_bytes, modified_at_ms, original_path, normalized_path, status, added_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)
        \`).run(
          ${JSON.stringify(seedId)},
          'FIX1 Workload Sine 1kHz',
          'Test Tone',
          'NRC-15B-FIX1 QA',
          12000,
          'WAV',
          'wav',
          44100,
          16,
          2,
          st.size,
          Math.floor(st.mtimeMs),
          ${JSON.stringify(wavPath)},
          ${JSON.stringify(wavPath.toLowerCase())},
          now,
          now
        );
        db.close();
      `,
    ],
    { cwd: repoRoot, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'inherit' },
  );

  // Helper to minimize/restore the real Windows HWND
  const setWinState = (cmd) => {
    const sw = cmd === 'minimize' ? 6 : 9;
    execFileSync('powershell', [
      '-NoProfile',
      '-Command',
      `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class Win32 { [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hWnd, int nCmdShow); }'; $p = Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue; if ($p -and $p.MainWindowHandle -ne 0) { [Win32]::ShowWindowAsync($p.MainWindowHandle, ${sw}) | Out-Null }`,
    ], { timeout: 10_000 });
  };

  // W02: Minimized Idle
  setWinState('minimize');
  await new Promise((r) => setTimeout(r, 2500));
  const w02MinimizedIdle = summarizeTree(getProcessTreeStats(child.pid));

  // Restore window
  setWinState('restore');
  await new Promise((r) => setTimeout(r, 1000));

  // W03: Existing Engine Playback (HTMLAudioElement via lossless-media://)
  const audioPlayOk = await evalJs(`(async () => {
    const a = new Audio('lossless-media://track/${seedId}');
    a.volume = 0.01;
    window.__fix1Audio = a;
    await a.play();
    await new Promise(r => setTimeout(r, 1500));
    return { paused: a.paused, currentTime: a.currentTime, err: a.error ? a.error.code : null };
  })()`);
  const w03ExistingPlayback = summarizeTree(getProcessTreeStats(child.pid));

  // W04: Minimized Playback (Existing Engine)
  setWinState('minimize');
  await new Promise((r) => setTimeout(r, 2000));
  const w04MinimizedPlayback = summarizeTree(getProcessTreeStats(child.pid));
  await evalJs(`(() => { if (window.__fix1Audio) { window.__fix1Audio.pause(); window.__fix1Audio.src = ''; } })()`);
  setWinState('restore');
  await new Promise((r) => setTimeout(r, 800));

  // W05: Native Audio Worker Spawn & Stop + Idle Retirement (16s under critical pressure or listOutputDevices)
  const nativeListRes = await evalJs(`window.losslessApi.nativeAudioRequest({ version: 1, command: 'listOutputDevices' })`);
  await new Promise((r) => setTimeout(r, 1000));
  const w05NativeActive = summarizeTree(getProcessTreeStats(child.pid));

  // W06: Analyzer Active -> Close -> Wait 16s for both Analyzer & Native Worker idle shutdown
  const analyzerRes = await evalJs(`window.losslessApi.analyzeTrackSpectrum(${JSON.stringify(seedId)}, { fftSize: 4096, channelMode: 'combined' })`);
  const w06AnalyzerActive = summarizeTree(getProcessTreeStats(child.pid));

  // Wait 16s for Analyzer (15s idle timeout) to retire
  await new Promise((r) => setTimeout(r, 16_500));
  const w07After16sIdle = summarizeTree(getProcessTreeStats(child.pid));

  // W08: Connect Host OFF -> Start -> Stop
  const hostBefore = await evalJs(`window.losslessApi.connectGetHostSnapshot()`);
  const w08HostOff = summarizeTree(getProcessTreeStats(child.pid));
  let hostStartRes = null;
  let w09HostActive = null;
  let w10HostStopped = null;
  try {
    hostStartRes = await evalJs(`window.losslessApi.connectStartHost()`);
    await new Promise((r) => setTimeout(r, 1500));
    w09HostActive = summarizeTree(getProcessTreeStats(child.pid));
    await evalJs(`window.losslessApi.connectStopHost()`);
    await new Promise((r) => setTimeout(r, 1000));
    w10HostStopped = summarizeTree(getProcessTreeStats(child.pid));
  } catch (e) {
    hostStartRes = { error: String(e) };
  }

  // Graceful Shutdown
  await evalJs(`window.close()`);
  ws.close();
  await new Promise((r) => {
    const t = setTimeout(r, 6000);
    child.once('exit', () => { clearTimeout(t); r(); });
  });
  const gracefulExit = child.exitCode !== null;
  if (!gracefulExit) child.kill();
  const residualProcessCount = getProcessTreeStats(child.pid).length;

  const report = {
    capturedAt: new Date().toISOString(),
    exePath,
    ttiMs,
    w01Idle,
    w02MinimizedIdle,
    w03ExistingPlayback: { ...w03ExistingPlayback, audioState: audioPlayOk },
    w04MinimizedPlayback,
    w05NativeActive: { ...w05NativeActive, listDevicesOk: nativeListRes?.ok ?? false },
    w06AnalyzerActive: { ...w06AnalyzerActive, analyzerPeakDbfs: analyzerRes?.samplePeakDbfs ?? null },
    w07After16sIdle,
    w08HostOff: { ...w08HostOff, hostState: hostBefore?.state ?? null },
    w09HostActive,
    w10HostStopped,
    hostStartResult: hostStartRes?.state ?? hostStartRes?.ok ?? hostStartRes,
    gracefulExit,
    residualProcessCount,
  };
  await fs.writeFile(outFile, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  assert.equal(w01Idle.nodeServiceCount, 0);
  assert.equal(gracefulExit, true);
  assert.equal(residualProcessCount, 0);
} finally {
  if (dbPathForCleanup) {
    try {
      execFileSync(
        electronExe,
        ['-e', `const D=require('better-sqlite3'); const db=new D(${JSON.stringify(dbPathForCleanup)}); db.prepare('DELETE FROM tracks WHERE id=?').run(${JSON.stringify(seedId)}); db.close();`],
        { cwd: repoRoot, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } },
      );
    } catch {}
  }
  if (child.exitCode === null) {
    try { child.kill(); } catch {}
  }
  await new Promise((r) => setTimeout(r, 500));
  await fs.rm(mediaDir, { recursive: true, force: true }).catch(() => {});
}
