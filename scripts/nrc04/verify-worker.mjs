import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const [workerPath, addonPath, fixturePath, report] = process.argv.slice(2);
if (!workerPath || !addonPath || !fixturePath || !report) {
  throw new Error('Usage: node scripts/nrc04/verify-worker.mjs <worker.js> <addon.node> <fixture.wav> <report.json>');
}
const worker = pathToFileURL(path.resolve(workerPath)).href;
const directory = path.dirname(path.resolve(addonPath));
const filename = path.resolve(fixturePath);
const version = 1;
const trackId = 'be4ed3b3-0695-4d45-8bcd-4c0e126aa569';
const bootstrap = `
  process.argv = [process.execPath, process.argv[1], process.argv[2], process.argv[3]];
  process.parentPort = {
    postMessage: (message) => process.send(message),
    on: (type, receiver) => process.on(type, (data) => receiver({ data })),
  };
  process.crash = () => process.abort();
  await import(process.argv[1]);
`;
const checks = [];
const pass = (name, evidence) => checks.push({ name, status: 'pass', evidence });

function start(mode = '') {
  const child = spawn(process.execPath, ['--input-type=module', '--eval', bootstrap, worker, directory, mode], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  });
  const exit = once(child, 'exit');
  const startup = once(child, 'message');
  const events = [];
  child.on('message', (message) => {
    if (message.kind === 'event') events.push(message.event);
  });
  let nextId = 0;
  return {
    child, exit, events,
    async ready() {
      const [message] = await Promise.race([startup, exit, delay(4_000, [])]);
      assert.deepEqual(message, { kind: 'ready', version });
    },
    async request(command, props = {}, file) {
      const id = ++nextId;
      const reply = new Promise((resolve) => {
        const receive = (message) => {
          if (message.kind !== 'response' || message.id !== id) return;
          child.removeListener('message', receive);
          resolve(message.response);
        };
        child.on('message', receive);
      });
      child.send({ id, filename: file, request: { version, command, ...props } });
      return Promise.race([reply, exit.then(() => ({ ok: false, code: 'PROCESS_FAILURE' })), delay(4_000, null)]);
    },
    async close() {
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exit;
    },
  };
}

const processWorker = start();
try {
  await processWorker.ready();
  const open = await processWorker.request('open', { generation: 1, payload: { trackId } }, filename);
  assert.equal(open.result?.status, 'ready');
  const devices = (await processWorker.request('listOutputDevices')).result;
  assert.ok(Array.isArray(devices));
  const conflict = await processWorker.request('setPureAudio', { payload: { enabled: true } });
  assert.deepEqual(conflict, { ok: false, code: 'PURE_AUDIO_CONFLICT' });
  if (devices.some((device) => device.isDefault)) {
    assert.equal((await processWorker.request('play', { generation: 1 })).result?.status, 'playing');
    const stale = await processWorker.request('stop', { generation: 2 });
    assert.deepEqual(stale, { ok: false, code: 'STALE_GENERATION' });
    await delay(120);
    const state = (await processWorker.request('queryState')).result;
    assert.ok(state.positionSeconds > 0);
    const signal = (await processWorker.request('querySignalPath')).result;
    assert.equal(signal.activeOutputMode, 'shared');
    assert.ok(signal.verification.includes('BIT_PERFECT_UNAVAILABLE'));
    assert.ok(signal.verification.includes('HARDWARE_OUTPUT_NOT_VERIFIED'));
    assert.equal((await processWorker.request('pause', { generation: 1 })).result?.status, 'paused');
    assert.equal((await processWorker.request('setOutputMode', {
      payload: { mode: 'exclusive', fallbackPolicy: 'shared' },
    })).ok, true);
    assert.equal((await processWorker.request('setPureAudio', { payload: { enabled: true } })).ok, true);
    const resumed = await processWorker.request('resume', { generation: 1 });
    if (resumed.ok) {
      const pure = (await processWorker.request('querySignalPath')).result;
      assert.equal(pure.activeOutputMode, 'exclusive');
      assert.equal(pure.pureAudio, true);
      assert.equal(pure.digitalGain, 1);
      assert.ok(pure.verification.includes('NATIVE_FORMAT_MATCH'));
      assert.ok(pure.verification.includes('HARDWARE_OUTPUT_NOT_VERIFIED'));
      assert.equal((await processWorker.request('pause', { generation: 1 })).result?.status, 'paused');
    } else {
      assert.ok(['DEVICE_IN_USE', 'DEVICE_INVALIDATED', 'OUTPUT_FORMAT_UNSUPPORTED'].includes(resumed.code));
    }
  }
  assert.equal((await processWorker.request('seek', { generation: 1, payload: { positionSeconds: 1.25 } })).result?.positionSeconds, 1.25);
  assert.ok(processWorker.events.some((event) => event.type === 'seekCompleted' && event.generation === 1));
  assert.equal((await processWorker.request('stop', { generation: 1 })).result?.status, 'idle');
  const retired = await processWorker.request('open', { generation: 1, payload: { trackId } }, filename);
  assert.deepEqual(retired, { ok: false, code: 'STALE_GENERATION' });
  pass('built worker protocol, PCM session, generations and events', { activeEndpoints: devices.length });

  const crash = start('crash');
  try {
    await crash.ready();
    assert.deepEqual(await crash.request('queryCapabilities'), { ok: false, code: 'PROCESS_FAILURE' });
    assert.equal((await processWorker.request('queryCapabilities')).result?.enabled, true);
    pass('built worker abrupt crash isolated from healthy worker');
  } finally {
    await crash.close();
  }
  const stall = start('timeout');
  try {
    await stall.ready();
    const pending = stall.request('queryCapabilities');
    assert.equal(await Promise.race([pending, delay(250, 'timeout')]), 'timeout');
    await stall.close();
    assert.deepEqual(await pending, { ok: false, code: 'PROCESS_FAILURE' });
    pass('built worker unresponsive until external retirement');
  } finally {
    await stall.close();
  }
} finally {
  await processWorker.close();
}
const result = JSON.stringify({ host: 'Node IPC adapter for the built worker', checks }, null, 2) + '\n';
writeFileSync(report, result);
process.stdout.write(result);
