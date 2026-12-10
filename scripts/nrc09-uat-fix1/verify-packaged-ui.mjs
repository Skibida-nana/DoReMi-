import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const exePath = path.resolve(
  process.argv[2] ?? 'qa/packaged/nrc09-uat-fix1/win-unpacked/NOT NRC-09 NALI UAT FIX1 Experimental.exe',
);
const outJson = path.resolve(process.argv[3] ?? 'qa/logs/nali-uat-fix1/fix1-packaged-e2e.json');
const outPng = path.resolve(process.argv[4] ?? 'qa/logs/nali-uat-fix1/fix1-packaged-audiolab.png');

const port = 54888;
const userData = await fs.mkdtemp(path.join(os.tmpdir(), 'nali-fix1-ui-e2e-'));

const childEnv = { ...process.env, DOREMI_ENABLE_NATIVE_AUDIO: '1' };
delete childEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(
  exePath,
  [`--remote-debugging-port=${port}`, `--user-data-dir=${userData}`, '--diagnostic-profile', '--disable-gpu-sandbox'],
  {
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);

let stderr = '';
child.stderr.on('data', (d) => {
  stderr += d.toString();
});

async function waitForTarget() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
        if (page?.webSocketDebuggerUrl) return page;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for CDP target (exit=${child.exitCode}): ${stderr.slice(0, 500)}`);
}

let cdp;
let msgId = 0;
const pending = new Map();
const consoleErrors = [];
const runtimeExceptions = [];

function sendCdp(method, params = {}) {
  const id = ++msgId;
  cdp.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
  });
}

async function evalJs(expression) {
  const res = await sendCdp('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`Eval error: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result?.value;
}

try {
  const target = await waitForTarget();
  cdp = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    cdp.addEventListener('open', resolve, { once: true });
    cdp.addEventListener('error', reject, { once: true });
  });
  cdp.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      runtimeExceptions.push(JSON.stringify(msg.params?.exceptionDetails ?? {}));
    }
  });

  await sendCdp('Runtime.enable');
  await sendCdp('Page.enable');

  // Wait for sidebar nav to appear
  for (let i = 0; i < 40; i += 1) {
    const ready = await evalJs('Boolean(document.querySelector("[data-testid=sidebar-nav-audio-lab]"))');
    if (ready) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  // Navigate to Audio Lab -> Library -> Audio Lab 3 times
  for (let round = 0; round < 3; round += 1) {
    await evalJs('document.querySelector("[data-testid=sidebar-nav-audio-lab]")?.click()');
    await new Promise((r) => setTimeout(r, 400));
    const hasAudioLab = await evalJs('Boolean(document.querySelector("[data-testid=audio-lab-page]"))');
    if (!hasAudioLab) {
      throw new Error(`Audio Lab failed to mount on round ${round + 1}`);
    }
    if (round < 2) {
      await evalJs('document.querySelector("[data-testid=sidebar-nav-library]")?.click()');
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // Toggle EQ On, switch to Parametric, switch back to Graphic
  await evalJs('document.querySelector("[data-testid=audio-lab-enable-toggle]")?.click()');
  await new Promise((r) => setTimeout(r, 200));
  await evalJs('document.querySelector("[data-testid=audio-lab-mode-parametric]")?.click()');
  await new Promise((r) => setTimeout(r, 250));
  const hasParametric = await evalJs('Boolean(document.querySelector("[data-testid=parametric-eq-panel]"))');
  await evalJs('document.querySelector("[data-testid=audio-lab-mode-graphic]")?.click()');
  await new Promise((r) => setTimeout(r, 250));
  const hasGraphic = await evalJs('Boolean(document.querySelector("[data-testid=graphic-eq-panel]"))');
  const routeText = await evalJs('document.body.innerText.slice(0, 600)');

  const shot = await sendCdp('Page.captureScreenshot', { format: 'png' });
  await fs.mkdir(path.dirname(outPng), { recursive: true });
  await fs.writeFile(outPng, Buffer.from(shot.data, 'base64'));

  const result = {
    exePath,
    passed:
      consoleErrors.length === 0 &&
      runtimeExceptions.length === 0 &&
      hasParametric &&
      hasGraphic &&
      !routeText.includes('Trang hiển thị gặp sự cố tạm thời'),
    hasParametric,
    hasGraphic,
    consoleErrors,
    runtimeExceptions,
    routeTextPreview: routeText.slice(0, 240),
  };
  await fs.mkdir(path.dirname(outJson), { recursive: true });
  await fs.writeFile(outJson, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) {
    process.exitCode = 1;
  }
} finally {
  try {
    cdp?.close();
  } catch {}
  try {
    child.kill();
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
  await fs.rm(userData, { recursive: true, force: true }).catch(() => {});
}
