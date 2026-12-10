import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const repoRoot = process.cwd();
const exePath = path.resolve(
  repoRoot,
  'qa/packaged/nrc15b-final-rc/win-unpacked/NOT NRC-15B Final Windows RC.exe',
);
const addonPath = path.resolve(
  repoRoot,
  'qa/packaged/nrc15b-final-rc/win-unpacked/resources/nrc04/addon.node',
);
const logDir = path.resolve(repoRoot, 'qa/logs/nrc15b');
const shotDir = path.join(logDir, 'screenshots');
await fs.mkdir(shotDir, { recursive: true });

async function sha256File(p) {
  const buf = await fs.readFile(p);
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function writeSineWav(filePath, sampleRate = 44100, freqHz = 1000, durationSec = 2.0) {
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
    $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, WorkingSetSize, PrivatePageCount;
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

const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'nrc15b-e2e-'));
const mediaDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nrc15b-media-'));
const wavPath = path.join(mediaDir, 'nrc15b-sine-1khz.wav');
const lrcPath = path.join(mediaDir, 'nrc15b-sine-1khz.lrc');
await writeSineWav(wavPath, 44100, 1000, 3.0);
await fs.writeFile(lrcPath, '[00:00.00]NRC-15B Test Tone\n[00:01.50]Audio Fidelity Check\n', 'utf8');

const electronExe = path.resolve(repoRoot, 'node_modules/electron/dist/electron.exe');
const seedId = crypto.randomUUID();

const cdpPort = 9345;
const startedAt = Date.now();
const childEnv = { ...process.env };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(
  exePath,
  [`--remote-debugging-port=${cdpPort}`, '--diagnostic-profile', '--disable-gpu-sandbox', '--nrc15b'],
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
  const exceptions = [];
  const consoleErrors = [];
  const call = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = seq++;
      const onMsg = (e) => {
        const d = JSON.parse(e.data);
        if (d.id === id) {
          ws.removeEventListener('message', onMsg);
          d.error ? rej(new Error(JSON.stringify(d.error))) : res(d.result);
        } else if (d.method === 'Runtime.exceptionThrown') {
          exceptions.push(d.params);
        } else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') {
          consoleErrors.push(d.params.args.map((a) => a.value || a.description).join(' '));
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

  await new Promise((r) => setTimeout(r, 3000));
  const idleStats = summarizeTree(getProcessTreeStats(child.pid));

  const nativeCaps = await evalJs(`window.losslessApi.nativeAudioRequest({ version: 1, command: 'queryCapabilities' })`);
  const adpoState = await evalJs(`window.losslessApi.getAdpoPolicyState()`);
  const analyzerAvailable = await evalJs(`typeof window.losslessApi.analyzeTrackSpectrum === 'function'`);
  assert.equal(nativeCaps.ok, true);
  assert.equal(nativeCaps.result.enabled, true);
  assert.equal(analyzerAvailable, true);

  const snapInit = await evalJs(`window.losslessApi.getLibrarySnapshot()`);
  execFileSync(
    electronExe,
    [
      '-e',
      `
        const Database = require('better-sqlite3');
        const fs = require('fs');
        const db = new Database(${JSON.stringify(snapInit.databasePath)});
        const st = fs.statSync(${JSON.stringify(wavPath)});
        const now = new Date().toISOString();
        db.prepare(\`
          INSERT OR REPLACE INTO tracks (
            id, title, artist, album, duration_ms, codec, container, sample_rate_hz, bit_depth, channels,
            file_size_bytes, modified_at_ms, original_path, normalized_path, status, added_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)
        \`).run(
          ${JSON.stringify(seedId)},
          'NRC-15B Sine 1kHz',
          'Test Tone',
          'NRC-15B QA',
          3000,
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
  await call('Page.reload', { ignoreCache: true });
  for (let i = 0; i < 40; i += 1) {
    try {
      const ready = await evalJs(`Boolean(window.losslessApi && document.querySelector('aside'))`);
      if (ready) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  await new Promise((r) => setTimeout(r, 500));

  const snap = await evalJs(`window.losslessApi.getLibrarySnapshot()`);
  assert.ok(snap.tracks.length >= 1, 'Expected seeded WAV track');
  const trackId = snap.tracks[0].id;

  // Verify Lyrics sidecar resolution
  const lyricsRes = await evalJs(`window.losslessApi.getTrackLyrics(${JSON.stringify(trackId)})`);
  assert.equal(lyricsRes.source, 'sidecar');
  assert.equal(lyricsRes.timedLines.length, 2);

  // Run Audio Analyzer via IPC + verify cache hit on 2nd call
  const firstAnalyze = await evalJs(`window.losslessApi.analyzeTrackSpectrum(${JSON.stringify(trackId)}, { fftSize: 4096, channelMode: 'combined' })`);
  assert.equal(firstAnalyze.cached, false);
  assert.equal(firstAnalyze.spectrogramFrames, 256);
  assert.equal(firstAnalyze.spectrogramBins, 128);
  assert.ok(Math.abs(firstAnalyze.samplePeakDbfs - -6.02) < 0.2);

  const activeStats = summarizeTree(getProcessTreeStats(child.pid));

  const secondAnalyze = await evalJs(`window.losslessApi.analyzeTrackSpectrum(${JSON.stringify(trackId)}, { fftSize: 4096, channelMode: 'combined' })`);
  assert.equal(secondAnalyze.cached, true);

  // Navigate to Library and click Quét lại so libraryStore refreshes from SQLite
  await evalJs(`(() => {
    const libBtn = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Thư viện'));
    libBtn?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 400));
  await evalJs(`(() => {
    const rescanBtn = [...document.querySelectorAll('button')].find(b => (b.textContent || '').includes('Quét lại'));
    rescanBtn?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 800));

  // Navigate to Audio Lab and open Analyzer Modal
  await evalJs(`(() => {
    const labBtn = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Audio Lab'));
    labBtn?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 400));

  const audioLabHasAnalyzer = await evalJs(`Boolean(document.querySelector('[data-testid="audio-lab-analyzer-section"]'))`);
  assert.equal(audioLabHasAnalyzer, true, 'Audio Lab Analyzer section must be visible');

  for (let w = 0; w < 20; w += 1) {
    const enabled = await evalJs(`(() => {
      const btn = document.querySelector('[data-testid="audio-lab-analyze-btn"]');
      return Boolean(btn && !btn.disabled);
    })()`);
    if (enabled) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  let cyclesPassed = 0;
  for (let c = 0; c < 20; c += 1) {
    await evalJs(`(() => {
      const btn = document.querySelector('[data-testid="audio-lab-analyze-btn"]');
      if (!btn || btn.disabled) {
        const sec = document.querySelector('[data-testid="audio-lab-analyzer-section"]')?.innerText || '';
        throw new Error('audio-lab-analyze-btn is disabled; sec=' + sec);
      }
      btn.click();
    })()`);
    let modalOpen = false;
    for (let m = 0; m < 15; m += 1) {
      await new Promise((r) => setTimeout(r, 100));
      modalOpen = await evalJs(`Boolean(document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]'))`);
      if (modalOpen) break;
    }
    const debugAfter = await evalJs(`({
      hostHtml: document.querySelector('[data-testid="doremi-overlay-host"]')?.innerHTML?.slice(0, 300) || null,
      bodyText: document.body.innerText?.slice(0, 300) || null,
      btnDisabled: document.querySelector('[data-testid="audio-lab-analyze-btn"]')?.disabled ?? null,
    })`);
    assert.equal(modalOpen, true, `Cycle ${c}: modal did not open; debug=${JSON.stringify(debugAfter)} exceptions=${JSON.stringify(exceptions)} consoleErrors=${JSON.stringify(consoleErrors)}`);
    if (c === 0) {
      await new Promise((r) => setTimeout(r, 350));
      const shot = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(shotDir, 'nrc15b-analyzer-modal.png'), Buffer.from(shot.data, 'base64'));
    }
    if (c % 2 === 0) {
      await evalJs(`document.querySelector('[data-testid="analyzer-close-btn"]')?.click()`);
    } else {
      await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    }
    await new Promise((r) => setTimeout(r, 100));
    const modalStillOpen = await evalJs(`Boolean(document.querySelector('[data-testid="audio-spectrum-analyzer-modal"]'))`);
    assert.equal(modalStillOpen, false, `Cycle ${c}: modal did not close`);
    cyclesPassed += 1;
  }

  // Visit all Sidebar routes
  const navLabels = await evalJs(`
    [...document.querySelectorAll('aside button[aria-label]')].map(b => b.getAttribute('aria-label')).filter(Boolean)
  `);
  let routesVisited = 0;
  let routesCrashed = 0;
  for (const label of navLabels) {
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label') === ${JSON.stringify(label)});
      b?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 250));
    const crashed = await evalJs(`(() => {
      const t = document.body.innerText || '';
      return t.includes('Trang hiển thị gặp sự cố tạm thời') || t.includes('Something went wrong');
    })()`);
    routesVisited += 1;
    if (crashed) routesCrashed += 1;
  }

  const shotMain = await call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(shotDir, 'nrc15b-candidate.png'), Buffer.from(shotMain.data, 'base64'));

  await evalJs(`window.close()`);
  ws.close();
  await new Promise((r) => {
    const t = setTimeout(r, 6000);
    child.once('exit', () => { clearTimeout(t); r(); });
  });
  const gracefulExit = child.exitCode !== null;
  if (!gracefulExit) child.kill();

  const residual = getProcessTreeStats(child.pid).length;
  const result = {
    verifiedAt: new Date().toISOString(),
    exePath,
    exeSha256: await sha256File(exePath),
    addonSha256: await sha256File(addonPath),
    ttiMs,
    idleStats,
    activeStats,
    nativeCaps: nativeCaps.result,
    adpoState,
    importCount: snap.tracks.length,
    lyricsSource: lyricsRes.source,
    analyzerFirstCached: firstAnalyze.cached,
    analyzerSecondCached: secondAnalyze.cached,
    analyzerSamplePeakDbfs: +firstAnalyze.samplePeakDbfs.toFixed(2),
    analyzerCyclesPassed: cyclesPassed,
    routesVisited,
    routesCrashed,
    exceptions: exceptions.length,
    consoleErrors: consoleErrors.length,
    gracefulExit,
    residualProcessCount: residual,
  };
  await fs.writeFile(path.join(logDir, 'nrc15b-e2e-and-benchmark.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));

  assert.equal(idleStats.nodeServiceCount, 0, 'Idle must NOT eagerly spawn Native Audio Utility Process');
  assert.equal(routesCrashed, 0);
  assert.equal(exceptions.length, 0);
  assert.equal(consoleErrors.length, 0);
  assert.equal(cyclesPassed, 20);
  assert.equal(gracefulExit, true);
  assert.equal(residual, 0);
} finally {
  if (child.exitCode === null) {
    try { child.kill(); } catch {}
  }
  await new Promise((r) => setTimeout(r, 500));
  await fs.rm(userData, { recursive: true, force: true }).catch(() => {});
  await fs.rm(mediaDir, { recursive: true, force: true }).catch(() => {});
}
