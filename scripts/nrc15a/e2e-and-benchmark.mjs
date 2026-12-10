import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const repoRoot = process.cwd();
const exePath = path.resolve(
  repoRoot,
  'qa/packaged/nrc15a/win-unpacked/NOT NRC-15A Native Core Experimental.exe',
);
const addonPath = path.resolve(
  repoRoot,
  'qa/packaged/nrc15a/win-unpacked/resources/nrc04/addon.node',
);
const logDir = path.resolve(repoRoot, 'qa/logs/nrc15a');
const shotDir = path.join(logDir, 'screenshots');
await fs.mkdir(shotDir, { recursive: true });

async function sha256File(p) {
  const buf = await fs.readFile(p);
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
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
    privateBytesMiB: +(procs.reduce((s, p) => s + p.privateBytes, 0) / (1024 * 1024)).toFixed(2),
    workingSetMiB: +(procs.reduce((s, p) => s + p.wsBytes, 0) / (1024 * 1024)).toFixed(2),
    cpuSec: +procs.reduce((s, p) => s + p.cpuSec, 0).toFixed(3),
  };
}

async function runProfile(label, args, cdpPort, captureScreenshots) {
  const userData = await fs.mkdtemp(path.join(os.tmpdir(), `nrc15a-${label}-`));
  const startedAt = Date.now();
  const childEnv = { ...process.env };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(
    exePath,
    [`--remote-debugging-port=${cdpPort}`, `--user-data-dir=${userData}`, '--diagnostic-profile', '--disable-gpu-sandbox', ...args],
    {
      cwd: path.dirname(exePath),
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: false,
    },
  );
  let stderr = '';
  child.stderr?.on('data', (d) => { stderr += d.toString(); });

  try {
    let targets = [];
    for (let i = 0; i < 60; i += 1) {
      if (child.exitCode !== null) {
        throw new Error(`${label}: exited early code=${child.exitCode} stderr=${stderr.slice(0, 500)}`);
      }
      try {
        const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
        const all = await res.json();
        targets = all.filter((t) => t.type === 'page' && !t.url?.startsWith('devtools://') && t.webSocketDebuggerUrl);
        if (targets.length > 0) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert.ok(targets.length > 0, `${label}: CDP page target did not appear (stderr=${stderr.slice(0, 500)})`);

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
      const r = await call('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails) {
        throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
      }
      return r.result?.value;
    };

    for (let i = 0; i < 30; i += 1) {
      const ready = await evalJs(`Boolean(window.losslessApi && document.querySelector('aside'))`);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    const ttiMs = Date.now() - startedAt;

    await new Promise((r) => setTimeout(r, 2000));
    const idleStats = summarizeTree(getProcessTreeStats(child.pid));

    const nativeCaps = await evalJs(
      `window.losslessApi.nativeAudioRequest({ version: 1, command: 'queryCapabilities' })`,
    );
    const adpoState = await evalJs(`window.losslessApi.getAdpoPolicyState()`);

    let routesVisited = 0;
    let routesCrashed = 0;
    if (captureScreenshots) {
      const navLabels = await evalJs(`
        [...document.querySelectorAll('aside button[aria-label]')]
          .map(b => b.getAttribute('aria-label'))
          .filter(Boolean)
      `);
      for (const label of navLabels) {
        await evalJs(`(() => {
          const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label') === ${JSON.stringify(label)});
          b?.click();
        })()`);
        await new Promise((r) => setTimeout(r, 300));
        const st = await evalJs(`(() => {
          const text = document.body.innerText || '';
          const crashed = text.includes('Trang hiển thị gặp sự cố tạm thời') || text.includes('Something went wrong');
          return { crashed };
        })()`);
        routesVisited += 1;
        if (st.crashed) routesCrashed += 1;
      }
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(shotDir, `${label}.png`), Buffer.from(data, 'base64'));
    }

    await evalJs(`window.close()`).catch(() => {});
    ws.close();

    let exited = false;
    for (let i = 0; i < 30; i += 1) {
      if (child.exitCode !== null) {
        exited = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!exited) {
      child.kill();
      await new Promise((r) => setTimeout(r, 400));
    }
    const residual = getProcessTreeStats(child.pid).length;

    return {
      label,
      ttiMs,
      idleStats,
      nativeCaps,
      adpoState,
      routesVisited,
      routesCrashed,
      exceptions: exceptions.length,
      consoleErrors: consoleErrors.length,
      gracefulExit: exited,
      residualProcessCount: residual,
    };
  } finally {
    if (child.exitCode === null) {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
    }
    await fs.rm(userData, { recursive: true, force: true }).catch(() => {});
  }
}

const baseline = await runProfile('baseline-default', [], 9250, false);
const candidate = await runProfile('nrc15a-candidate', ['--nrc15a'], 9251, true);

console.log('BASELINE:', JSON.stringify(baseline));
console.log('CANDIDATE:', JSON.stringify(candidate));

assert.equal(candidate.routesCrashed, 0);
assert.equal(candidate.exceptions, 0);
assert.equal(candidate.consoleErrors, 0);
assert.equal(candidate.residualProcessCount, 0);
assert.equal(candidate.nativeCaps.ok, true);
assert.equal(candidate.nativeCaps.result.enabled, true);

const report = {
  verifiedAt: new Date().toISOString(),
  exePath,
  exeSha256: await sha256File(exePath),
  addonSha256: await sha256File(addonPath),
  baseline,
  candidate,
};
await fs.writeFile(path.join(logDir, 'nrc15a-e2e-and-benchmark.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
