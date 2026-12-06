import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Exercise the shipped UI in a disposable application profile using Chromium DevTools.
const [executable, label, developmentUrl] = process.argv.slice(2);
assert(executable && /^[\w-]+$/.test(label), 'Supply executable and evidence label');
if (developmentUrl) assert.equal(new URL(developmentUrl).hostname, '127.0.0.1');
const directory = path.resolve('qa/logs/nali-uat-fix1');
await mkdir(directory, { recursive: true });
const evidence = { label, developmentUrl, steps: [], console: [], exceptions: [] };
let stderr = '';
let endpoint;
const env = { ...process.env, DOREMI_ENABLE_NATIVE_AUDIO: '1' };
delete env.ELECTRON_RENDERER_URL;
delete env.ELECTRON_RUN_AS_NODE;
if (developmentUrl) env.ELECTRON_RENDERER_URL = developmentUrl;
const app = spawn(path.resolve(executable), [
  '--diagnostic-profile', '--remote-debugging-port=0', '--nrc04-native-audio', '--nrc07-iro',
], { windowsHide: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
app.stdout.resume();
app.stderr.on('data', data => {
  stderr = (stderr + data).slice(-24000);
  endpoint ??= stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1];
});

async function until(probe, message, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await probe();
    if (value) return value;
    if (app.exitCode !== null) throw Error('Application exited with ' + app.exitCode);
    await delay(75);
  }
  throw Error(message);
}

let socket;
let serial = 0;
const pending = new Map();
function send(method, params = {}) {
  const id = ++serial;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || 'Evaluation failed');
  return result.result.value;
}
const selector = id => 'document.querySelector(' + JSON.stringify('[data-testid="' + id + '"]') + ')';
async function click(id) {
  await until(() => evaluate('Boolean(' + selector(id) + ')'), 'Missing control ' + id);
  await evaluate(selector(id) + '.click()');
  evidence.steps.push(id);
}
try {
  await until(() => endpoint, 'Chromium DevTools unavailable');
  const page = await until(async () => {
    const pages = await (await fetch('http://127.0.0.1:' + endpoint + '/json/list')).json();
    return pages.find(target => target.type === 'page' && !target.url.startsWith('devtools:'));
  }, 'No renderer target');
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.id) {
      const request = pending.get(event.id);
      pending.delete(event.id);
      if (event.error) request.reject(Error(event.error.message)); else request.resolve(event.result);
    } else if (event.method === 'Runtime.consoleAPICalled') {
      evidence.console.push({ level: event.params.type, message: event.params.args.map(arg => arg.description ?? arg.value).join(' ') });
    } else if (event.method === 'Runtime.exceptionThrown') {
      evidence.exceptions.push(event.params.exceptionDetails.exception?.description ?? event.params.exceptionDetails.text);
    }
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await click('sidebar-nav-audio-lab');
  await until(() => evaluate('Boolean(' + selector('audio-lab-page') + ') || /#185|Maximum update depth/i.test(document.body.innerText)'), 'Route never rendered');
  await delay(300);
  evidence.routeText = await evaluate('document.body.innerText.slice(-6000)');
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(path.join(directory, label + '.png'), Buffer.from(shot.data, 'base64'));
  assert(await evaluate('Boolean(' + selector('audio-lab-page') + ')'), 'Audio Lab failed to mount');
  for (const control of ['audio-lab-mode-graphic', 'audio-lab-bypass-btn', 'audio-lab-mode-parametric',
    'audio-lab-slot-B', 'audio-lab-slot-A', 'audio-lab-auto-headroom-toggle', 'audio-lab-spectrum-btn',
    'audio-lab-reset-flat-btn', 'sidebar-nav-home', 'sidebar-nav-audio-lab']) await click(control);
  assert(await evaluate('Boolean(' + selector('audio-lab-page') + ')'));
  assert.equal(evidence.exceptions.length, 0);
  assert(!evidence.console.some(entry => /maximum update depth|#185|cached to avoid an infinite loop/i.test(entry.message)));
  evidence.verdict = 'PASS';
} catch (error) {
  evidence.error = String(error);
  process.exitCode = 1;
} finally {
  if (socket?.readyState === WebSocket.OPEN) {
    await Promise.race([send('Browser.close'), delay(500)]).catch(() => {});
    socket.close();
  }
  if (app.exitCode === null) app.kill();
  evidence.mainLog = stderr.replaceAll(process.cwd(), '<workspace>').replaceAll(process.env.USERPROFILE ?? '<unset>', '<profile>');
  await writeFile(path.join(directory, label + '.json'), JSON.stringify(evidence, null, 2));
  console.log(label, evidence.verdict ?? evidence.error, evidence.steps.length);
}
