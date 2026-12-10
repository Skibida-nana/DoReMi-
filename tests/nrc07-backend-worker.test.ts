import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

import type { NativeAudioEvent, NativeAudioRequest, NativeAudioResponse } from '../src/shared/types/native-audio';
import { QueuedAudioSeek } from '../src/main/native/audio-seek-queue';
import { parseResourceMetrics } from '../src/main/native/resource-protocol';

const build = process.env.DOREMI_IRO_BACKEND_BUILD;
const fixture = process.env.DOREMI_IRO_BACKEND_FIXTURE;
const boot = `
  import { pathToFileURL } from 'node:url';
  process.argv = [process.execPath, process.argv[1], process.argv[2], ''];
  process.parentPort = {
    postMessage: (message) => process.send(message),
    on: (type, receive) => process.on(type, (data) => receive({ data })),
  };
  await import(pathToFileURL(process.argv[1]).href);
`;

test('built IRO worker preserves pause, reports pressure, and releases native buffers', {
  skip: build && fixture ? false : 'Set DOREMI_IRO_BACKEND_BUILD and DOREMI_IRO_BACKEND_FIXTURE',
  timeout: 20_000,
}, async (context) => {
  const directory = path.resolve(build!);
  const child = spawn(process.execPath, ['--input-type=module', '--eval', boot, path.join(directory, 'audio-worker.mjs'), directory], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    windowsHide: true,
  });
  const exit = once(child, 'exit');
  const events: NativeAudioEvent[] = [];
  const samples: NonNullable<ReturnType<typeof parseResourceMetrics>>[] = [];
  const tracks = new Map<number, (response: NativeAudioResponse) => void>();
  let id = 0;
  const version = 1 as const;
  const generation = 1;
  const trackId = 'be4ed3b3-0695-4d45-8bcd-4c0e126aa569';
  child.on('message', (raw) => {
    const message = raw as { kind: string; id: number; event: NativeAudioEvent; response: NativeAudioResponse; snapshot: unknown };
    if (message.kind === 'response') {
      tracks.get(message.id)?.(message.response);
      tracks.delete(message.id);
    } else if (message.kind === 'event') {
      events.push(message.event);
    } else if (message.kind === 'resource-metrics') {
      const parsed = parseResourceMetrics(message.snapshot);
      assert.ok(parsed, 'worker must publish a bounded contract snapshot');
      samples.push(parsed);
    }
  });
  async function call(request: NativeAudioRequest, filename?: string, superseded = 0): Promise<NativeAudioResponse> {
    const requestId = ++id;
    const abort = new AbortController();
    const response = new Promise<NativeAudioResponse>((finish) => { tracks.set(requestId, finish); });
    child.send({ id: requestId, request, filename, superseded });
    try {
      return await Promise.race([
        response,
        exit.then(() => { throw new Error('Worker exited'); }),
        delay(4_000, null, { signal: abort.signal }).then(() => { throw new Error('Worker request timed out'); }),
      ]);
    } finally {
      abort.abort();
      tracks.delete(requestId);
    }
  }
  async function waitForSample(check: (sample: (typeof samples)[number]) => boolean) {
    const deadline = performance.now() + 4_000;
    while (performance.now() < deadline) {
      const matching = samples.find(check);
      if (matching) return matching;
      await delay(50);
    }
    context.diagnostic(JSON.stringify({
      samples: samples.slice(-3),
      events: events.filter((event) => event.type === 'error' || event.type === 'ended'),
    }));
    throw new Error('Expected resource snapshot');
  }
  try {
    const [ready] = await once(child, 'message', { signal: AbortSignal.timeout(4_000) });
    assert.deepEqual(ready, { kind: 'ready', version });
    assert.ok((await call({ version, command: 'open', generation, payload: { trackId } }, path.resolve(fixture!))).ok);
    assert.ok((await call({ version, command: 'pause', generation })).ok);
    const seeks = new QueuedAudioSeek(generation);
    const replies = Array.from({ length: 10 }, (_, index) =>
      seeks.replace({ version, command: 'seek', generation, payload: { positionSeconds: index / 10 } }));
    const work = seeks.take();
    work.finish(await call(work.request, undefined, work.superseded));
    const results = await Promise.all(replies);
    const accepted = results.at(-1);
    assert.ok(accepted?.ok && accepted.result && 'positionSeconds' in accepted.result);
    assert.equal(accepted.result.status, 'paused');
    assert.equal(accepted.result.positionSeconds, 0.9);
    assert.equal(events.filter((event) => event.type === 'seekCompleted').length, 1);
    assert.deepEqual(await call({ version, command: 'seek', generation: 2, payload: { positionSeconds: 0 } }),
      { ok: false, code: 'STALE_GENERATION' });
    const paused = await waitForSample((sample) => sample.buffer.value?.staleRejections === 10);
    assert.equal(paused.buffer.value?.seekCancellations, 9);
    assert.equal(paused.buffer.value?.revision, 1);
    assert.equal(paused.buffer.value?.capacityFrames, 0);
    assert.equal(paused.budgets.find((item) => item.owner === 'native.source-read-ahead')?.allocatedBytes, 65_536);

    const played = await call({ version, command: 'resume', generation });
    let active: (typeof samples)[number] | undefined;
    if (played.ok) {
      active = await waitForSample((sample) => (sample.buffer.value?.capacityFrames ?? 0) > 0);
      assert.ok(active.buffer.value && active.buffer.value.bytesReused > 0);
    } else {
      assert.equal(played.code, 'DEVICE_NOT_FOUND');
    }

    for (let index = 0; index < 4; index++) {
      child.send({ kind: 'resource-policy', version, sample: { pressure: { kind: 'measured', value: 'critical' } } });
      await delay(550);
    }
    const recovery = await waitForSample((sample) => sample.mode.value === 'pressure-recovery');
    if (active) {
      assert.equal(recovery.buffer.value?.capacityFrames, active.buffer.value?.capacityFrames);
      assert.ok((recovery.buffer.value?.occupancyFrames ?? 0) > 0);
    }
    const pause = await call({ version, command: 'pause', generation });
    assert.ok(pause.ok);
    const reclaimed = await waitForSample((sample) =>
      sample.sampledAtMs > recovery.sampledAtMs && sample.buffer.value?.capacityFrames === 0);
    assert.equal(reclaimed.budgets.find((item) => item.owner === 'native.decoder-scratch')?.allocatedBytes, 0);
    let resumedFrames: number | undefined;
    if (active?.buffer.value) {
      assert.ok((await call({ version, command: 'seek', generation, payload: { positionSeconds: 0.25 } })).ok);
      const resumed = await call({ version, command: 'resume', generation });
      assert.ok(resumed.ok);
      const resized = await waitForSample((sample) =>
        sample.sampledAtMs > reclaimed.sampledAtMs && !!sample.buffer.value?.capacityFrames);
      assert.ok(resized.buffer.value && resized.buffer.value.capacityFrames < active.buffer.value.capacityFrames);
      assert.ok(resized.buffer.value.revision > active.buffer.value.revision);
      resumedFrames = resized.buffer.value.capacityFrames;
    }
    assert.ok((await call({ version, command: 'stop', generation })).ok);
    const idle = await waitForSample((sample) => sample.sampledAtMs > reclaimed.sampledAtMs && sample.buffer.kind === 'unknown');
    assert.deepEqual(idle.budgets, []);
    assert.ok(samples.slice(1).every((sample, index) => sample.sampledAtMs - samples[index].sampledAtMs >= 450));
    context.diagnostic(JSON.stringify({
      pressureMode: recovery.mode.value,
      nativePlayback: played.ok,
      activeBuffer: active?.buffer.value,
      pausedSeek: paused.buffer.value,
      recoveryBuffer: recovery.buffer.value,
      resumedFrames,
      activeScratchBytes: active?.budgets.find((item) => item.owner === 'native.decoder-scratch')?.allocatedBytes,
      scratchBytesAfterPause: reclaimed.budgets.find((item) => item.owner === 'native.decoder-scratch')?.allocatedBytes,
      snapshots: samples.length,
    }));
  } finally {
    child.kill();
    await exit;
  }
});
