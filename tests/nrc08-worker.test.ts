import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import type { NativeAudioCommand, NativeAudioRequest, NativeAudioResponse } from '../src/shared/types/native-audio';
import { createDefaultEqSlotConfig } from '../src/shared/utils/audio-dsp';
import { NALI_SPECTRUM_BINS, type NaliDspSettings, type VisualizationFrame } from '../src/shared/types/nali-dsp';

const build = process.env.DOREMI_NALI_BACKEND_BUILD;
const fixture = process.env.DOREMI_NALI_BACKEND_FIXTURE;
const boot = `
  import { pathToFileURL } from 'node:url';
  process.parentPort = {
    postMessage: (message) => process.send(message),
    on: (_, receive) => process.on('message', (data) => receive({ data })),
  };
  const [worker, directory] = process.argv.slice(1);
  process.argv = [process.execPath, worker, directory, ''];
  await import(pathToFileURL(worker).href);
`;

test('built NALI worker applies versioned DSP and retires visualization at transport boundaries', {
  skip: build && fixture ? false : 'Set DOREMI_NALI_BACKEND_BUILD and DOREMI_NALI_BACKEND_FIXTURE',
  timeout: 15_000,
}, async (context) => {
  const directory = path.resolve(build!);
  const child = spawn(process.execPath, ['--input-type=module', '--eval', boot, path.join(directory, 'audio-worker.mjs'), directory], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'], windowsHide: true,
  });
  const exit = once(child, 'exit');
  let id = 0;
  async function send<C extends NativeAudioCommand>(request: NativeAudioRequest<C>, filename?: string): Promise<NativeAudioResponse<C>> {
    const requestId = ++id;
    const controller = new AbortController();
    let receive: (msg: { kind: string; id: number; response: NativeAudioResponse<C> }) => void = () => {};
    try {
      const reply = new Promise<NativeAudioResponse<C>>((resolve) => {
        receive = (msg) => { if (msg.kind === 'response' && msg.id === requestId) resolve(msg.response); };
        child.on('message', receive);
      });
      child.send({ id: requestId, request, filename });
      return await Promise.race([
        reply, exit.then(() => { throw new Error('Worker exited'); }),
        delay(3500, null, { signal: controller.signal }).then(() => { throw new Error('Worker request timed out'); }),
      ]);
    } finally {
      controller.abort();
      child.removeListener('message', receive);
    }
  }
  async function call<C extends NativeAudioCommand>(request: NativeAudioRequest<C>, filename?: string) {
    const reply = await send<C>(request, filename);
    assert.ok(reply.ok, JSON.stringify(reply));
    return reply.result;
  }
  const version = 1 as const;
  const generation = 1;
  const load = { version, command: 'load', generation, payload: { trackId: 'be4ed3b3-0695-4d45-8bcd-4c0e126aa569' } } as const;
  const query = { version, command: 'queryVisualization', generation } as const;
  const slot = createDefaultEqSlotConfig();
  slot.graphicGainsDb[5] = 3;
  const settings: NaliDspSettings = {
    version, revision: 1, volume: 0.8, muted: false,
    audioLab: { slot, enabled: true, spectrumEnabled: true },
    replayGain: { mode: 'album', preventClipping: true },
    trackReplayGain: { trackGainDb: 6, trackPeak: 1, albumGainDb: null, albumPeak: null },
    transition: { enabled: false, durationSec: 1 },
  };
  const setDsp = { version, command: 'setDsp', generation, payload: settings } as const;
  try {
    const [ready] = await once(child, 'message', { signal: AbortSignal.timeout(3500) });
    assert.deepEqual(ready, { kind: 'ready', version });
    assert.equal((await call<'queryCapabilities'>({ version, command: 'queryCapabilities' })).dsp, 'implemented');
    await call<'load'>(load, path.resolve(fixture!));
    assert.equal((await call<'queryDsp'>({ version, command: 'queryDsp', generation })).revision, 0);
    const staged = await call<'setDsp'>(setDsp);
    assert.equal(staged.revision, 1);
    assert.ok(Math.abs(staged.digitalGain - 0.8 * 0.9885) < 1e-12);
    assert.equal(staged.dspBypassed, false);
    assert.deepEqual(await send<'setDsp'>(setDsp), { ok: false, code: 'STALE_GENERATION' });
    assert.deepEqual(await send<'queryVisualization'>({ ...query, generation: 2 }), { ok: false, code: 'STALE_GENERATION' });
    assert.equal(await call<'queryVisualization'>(query), null);

    const play = await send<'play'>({ version, command: 'play', generation });
    if (play.ok) {
      let frame: VisualizationFrame | null = null;
      for (let i = 0; i < 12 && !frame; i++) {
        await delay(100);
        frame = await call<'queryVisualization'>(query);
      }
      assert.ok(frame && frame.peak > 0 && frame.rms > 0);
      assert.equal(frame.generation, generation);
      assert.equal(frame.spectrum.length, NALI_SPECTRUM_BINS);
      assert.ok(frame.spectrum.every(Number.isFinite));
      const signal = await call<'querySignalPath'>({ version, command: 'querySignalPath' });
      assert.equal(signal?.dspBypassed, false);
      assert.equal(signal.digitalGain, staged.digitalGain);
      assert.ok(!signal.verification.includes('DSP_BYPASS_VERIFIED'));
      const muted = await call<'setDsp'>({ ...setDsp, payload: { ...settings, revision: 2, muted: true } });
      assert.equal(muted.digitalGain, 0);
      let silent: VisualizationFrame | null = null;
      for (let i = 0; i < 10 && silent?.peak !== 0; i++) {
        await delay(100);
        silent = await call<'queryVisualization'>(query);
      }
      assert.ok(silent && silent.peak === 0 && silent.rms === 0);
      await call<'pause'>({ version, command: 'pause', generation });
      assert.equal(await call<'queryVisualization'>(query), null);
    } else {
      assert.equal(play.code, 'DEVICE_NOT_FOUND');
      context.diagnostic('WASAPI endpoint absent. Settings, signal policy and generation checks exercised.');
    }

    await call<'setOutputMode'>({ version, command: 'setOutputMode', payload: { mode: 'exclusive', fallbackPolicy: 'shared' } });
    await call<'setPureAudio'>({ version, command: 'setPureAudio', payload: { enabled: true } });
    const pure = await call<'setDsp'>({ ...setDsp, payload: { ...settings, revision: 3, muted: true } });
    assert.deepEqual(pure, { version, generation, revision: 3, digitalGain: 1, dspBypassed: true, pureAudio: true });
    if (play.ok) {
      const exclusive = await send<'resume'>({ version, command: 'resume', generation });
      if (exclusive.ok) {
        const signal = await call<'querySignalPath'>({ version, command: 'querySignalPath' });
        assert.equal(signal?.activeOutputMode, 'exclusive');
        assert.ok(signal.verification.includes('DSP_BYPASS_VERIFIED'));
        assert.ok(signal.verification.includes('HARDWARE_OUTPUT_NOT_VERIFIED'));
        assert.equal(await call<'queryVisualization'>(query), null);
        await call<'pause'>({ version, command: 'pause', generation });
      } else {
        assert.ok(['DEVICE_IN_USE', 'OUTPUT_FORMAT_UNSUPPORTED'].includes(exclusive.code));
        context.diagnostic('Endpoint declined exact-exclusive playback: ' + exclusive.code);
      }
    }
    await call<'setPureAudio'>({ version, command: 'setPureAudio', payload: { enabled: false } });
    assert.equal((await call<'queryDsp'>({ version, command: 'queryDsp', generation })).digitalGain, 0);
    await call<'load'>({ ...load, generation: 2 }, path.resolve(fixture!));
    assert.equal((await call<'queryDsp'>({ version, command: 'queryDsp', generation: 2 })).revision, 0);
    await call<'stop'>({ version, command: 'stop', generation: 2 });
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await exit;
  }
});
