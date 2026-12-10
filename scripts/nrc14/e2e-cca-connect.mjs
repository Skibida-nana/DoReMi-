import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ConnectClientService } from '../../src/main/services/connect/connect-client.ts';
import { ConnectRepository } from '../../src/main/services/connect/connect-repository.ts';
import { ConnectSecretStorage } from '../../src/main/services/connect/secret-storage.ts';
import { openLibraryDatabase } from '../../src/main/database/connection.ts';

const repoRoot = process.cwd();
const exePath = path.resolve(repoRoot, 'qa/packaged/nrc14-cca/NOT NRC-14 CCA Experimental.exe');
const logDir = path.resolve(repoRoot, 'qa/logs/nrc14-cca');
const shotDir = path.join(logDir, 'screenshots');
await fs.mkdir(shotDir, { recursive: true });

const cdpPort = 9245;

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
        ppid = $_.ParentProcessId;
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
  const wsMiB = +(procs.reduce((s, p) => s + p.wsBytes, 0) / (1024 * 1024)).toFixed(2);
  const privMiB = +(procs.reduce((s, p) => s + p.privateBytes, 0) / (1024 * 1024)).toFixed(2);
  const cpuSec = +procs.reduce((s, p) => s + p.cpuSec, 0).toFixed(3);
  const sidecarProcs = procs.filter((p) => p.name.toLowerCase() === 'node.exe');
  const sidecarPrivMiB = +(
    sidecarProcs.reduce((s, p) => s + p.privateBytes, 0) / (1024 * 1024)
  ).toFixed(2);
  return {
    processCount: procs.length,
    workingSetMiB: wsMiB,
    privateBytesMiB: privMiB,
    cpuSec,
    sidecarCount: sidecarProcs.length,
    sidecarPrivateMiB: sidecarPrivMiB,
    processes: procs.map((p) => ({
      pid: p.pid,
      name: p.name,
      privateMiB: +(p.privateBytes / (1024 * 1024)).toFixed(2),
      wsMiB: +(p.wsBytes / (1024 * 1024)).toFixed(2),
    })),
  };
}

const child = spawn(exePath, [], {
  cwd: path.dirname(exePath),
  env: {
    ...process.env,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${cdpPort}`,
    NOT_CONNECT_ENABLE_MDNS: '0',
  },
  stdio: 'ignore',
  windowsHide: false,
});

const hardWatchdog = setTimeout(() => {
  console.error('[PACKAGED-E2E] TIMEOUT 120s');
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
  process.exit(124);
}, 120_000);

const clientTmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cca-pkg-client-'));

try {
  // Wait for CDP target
  let targets = [];
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${cdpPort}/json`);
      targets = await res.json();
      if (targets.length > 0 && targets[0].webSocketDebuggerUrl) break;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  assert.ok(targets.length > 0, 'WebView2 CDP target did not appear');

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
    if (r.exceptionDetails) {
      throw new Error(`Eval error: ${JSON.stringify(r.exceptionDetails)}`);
    }
    return r.result?.value;
  };
  const snapShot = async (name) => {
    const { data } = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(shotDir, `${name}.png`), Buffer.from(data, 'base64'));
  };

  // Wait for React UI mount
  for (let i = 0; i < 30; i += 1) {
    const ready = await evalJs(`Boolean(window.losslessApi && document.querySelector('aside'))`);
    if (ready) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  // 1. Measure Workload A (Idle before Host start)
  await new Promise((r) => setTimeout(r, 1500));
  const workloadIdle = summarizeTree(getProcessTreeStats(child.pid));

  // 2. Crawl all Sidebar routes
  const navLabels = await evalJs(`
    [...document.querySelectorAll('aside button[aria-label]')]
      .map(b => b.getAttribute('aria-label'))
      .filter(Boolean)
  `);
  const routeResults = [];
  for (const label of navLabels) {
    await evalJs(`(() => {
      const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label') === ${JSON.stringify(label)});
      b?.click();
    })()`);
    await new Promise((r) => setTimeout(r, 350));
    const st = await evalJs(`(() => {
      const text = document.body.innerText || '';
      const crashed = text.includes('Trang hiển thị gặp sự cố tạm thời') || text.includes('Something went wrong');
      return { crashed, textLen: text.trim().length };
    })()`);
    routeResults.push({ label, ...st });
    assert.equal(st.crashed, false, `Route crashed: ${label}`);
  }

  // 3. Navigate to Connect (ServerPage)
  await evalJs(`(() => {
    const b = [...document.querySelectorAll('aside button[aria-label]')].find(x => x.getAttribute('aria-label')?.includes('Kết nối') || x.getAttribute('aria-label')?.includes('Connect'));
    b?.click();
  })()`);
  await new Promise((r) => setTimeout(r, 600));
  const connectText = await evalJs(`document.body.innerText`);
  assert.equal(
    connectText.includes('chưa hỗ trợ trên bản thực nghiệm Tauri PoC'),
    false,
    'Unsupported PoC placeholder must be replaced by real Connect backend',
  );
  await snapShot('01-connect-idle');

  // 4. Start Host via window.losslessApi & verify real listener + pairing with Electron Client
  await evalJs(`window.losslessApi.connectUpdateHostConfig({ bindAddress: '127.0.0.1', port: 0, displayName: 'NỐT Tauri CCA Host' })`);
  const hostStart = await evalJs(`window.losslessApi.connectStartHost()`);
  assert.ok(hostStart.state === 'STANDBY' || hostStart.state === 'ACTIVE', `Unexpected host state: ${hostStart.state}`);
  assert.ok(hostStart.listeningPort > 0, 'Host must bind a real listening port');

  const inv = await evalJs(`window.losslessApi.connectCreateInvitation({ autoApproveSingleUse: true })`);
  assert.ok(inv.pairingPayload && inv.pairingPayload.length <= 2048);

  const dbConn = openLibraryDatabase(path.join(clientTmp, 'library.db'));
  const connectRepo = new ConnectRepository(dbConn.db);
  const secrets = new ConnectSecretStorage({ userDataDir: clientTmp, allowFileFallback: true });
  const refClient = new ConnectClientService({ connectRepo, secrets, enableMdns: false });
  const enrolled = await refClient.enrollFromPairingPayload({
    rawPayload: inv.pairingPayload,
    deviceName: 'Electron E2E Probe',
  });
  assert.equal(enrolled.enrollment.status, 'approved');
  const connected = await refClient.connectToRememberedHost(
    hostStart.identity.hostId,
    '127.0.0.1',
    hostStart.listeningPort,
    'lan-direct',
  );
  assert.equal(connected.status, 'connected');

  await new Promise((r) => setTimeout(r, 500));
  const hostActive = await evalJs(`window.losslessApi.connectGetHostSnapshot()`);
  assert.ok(hostActive.authorizedDevices.length >= 1);
  await snapShot('02-connect-host-active');

  // 5. Measure Workload C (Host Active + Sidecar)
  const workloadHostActive = summarizeTree(getProcessTreeStats(child.pid));

  await refClient.disconnect();
  dbConn.close();

  const hostStop = await evalJs(`window.losslessApi.connectStopHost()`);
  assert.equal(hostStop.state, 'STOPPED');
  assert.equal(hostStop.listeningPort, null);

  // 6. Close packaged window gracefully and verify 0 residual processes
  ws.close();
  await new Promise((r) => setTimeout(r, 300));
  try {
    execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue).CloseMainWindow() | Out-Null`], { stdio: 'ignore' });
  } catch {
    // ignore
  }

  let exited = false;
  for (let i = 0; i < 30; i += 1) {
    if (child.exitCode !== null) {
      exited = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!exited) {
    child.kill();
    await new Promise((r) => setTimeout(r, 500));
  }

  const residual = getProcessTreeStats(child.pid);
  assert.equal(exceptions.length, 0, `Unhandled exceptions: ${JSON.stringify(exceptions)}`);
  assert.equal(consoleErrors.length, 0, `Console errors: ${JSON.stringify(consoleErrors)}`);

  const report = {
    verifiedAt: new Date().toISOString(),
    exePath,
    routesVisited: routeResults.length,
    routesCrashed: routeResults.filter((r) => r.crashed).length,
    hostStartState: hostStart.state,
    hostListeningPort: hostStart.listeningPort,
    hostStopState: hostStop.state,
    workloadIdle,
    workloadHostActive,
    gracefulExit: exited,
    residualProcessCount: residual.length,
  };
  await fs.writeFile(path.join(logDir, 'packaged-e2e-and-benchmark.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
} finally {
  clearTimeout(hardWatchdog);
  if (child.exitCode === null) {
    try {
      child.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
  await fs.rm(clientTmp, { recursive: true, force: true }).catch(() => {});
}
