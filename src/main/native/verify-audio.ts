import { app } from 'electron';
import { writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

import {
  NATIVE_AUDIO_PROTOCOL_VERSION as version,
  type NativeAudioCommand,
  type NativeAudioEvent,
  type NativeAudioRequest,
  type NativeAudioResults,
} from '../../shared/types/native-audio';
import { NativeAudioService, type AudioWorkerOptions } from './audio-service';

const trackId = 'be4ed3b3-0695-4d45-8bcd-4c0e126aa569';

export async function verifyNativeAudio(options: AudioWorkerOptions): Promise<void> {
  const report = process.env.DOREMI_NRC04_REPORT;
  const fixture = process.env.DOREMI_NRC04_FIXTURE;
  const enabled = process.argv.includes('--nrc04-native-audio');
  if (!report || !fixture) {
    app.exit(1);
    return;
  }
  const checks: { name: string; status: 'pass' | 'physical-uat' | 'fail'; evidence?: unknown }[] = [];
  const events: NativeAudioEvent[] = [];
  const audio = new NativeAudioService(options, (event) => events.push(event));
  let started = performance.now();
  const pass = (name: string, evidence?: unknown) => checks.push({ name, status: 'pass', evidence });
  const physical = (name: string, evidence?: unknown) => checks.push({ name, status: 'physical-uat', evidence });
  function requireCheck(value: unknown, label: string): asserts value {
    if (!value) throw new Error(label);
  }
  async function call<C extends NativeAudioCommand>(request: Extract<NativeAudioRequest, { command: C }>, filename?: string): Promise<NativeAudioResults[C]> {
    const response = await audio.request(request, filename);
    if (!response.ok) throw new Error(`${request.command}: ${response.code}`);
    return response.result as NativeAudioResults[C];
  }
  try {
    await app.whenReady();
    started = performance.now();
    if (!enabled) {
      requireCheck(audio.pid === undefined, 'disabled startup spawned audio worker');
      pass('disabled experiment worker absent');
    } else {
      const caps = await call<'queryCapabilities'>({ version, command: 'queryCapabilities' });
      requireCheck(caps.enabled && caps.codecs.ALAC === 'verified', 'capabilities');
      pass('worker capabilities', { handshakeMs: performance.now() - started });
      const devices = await call<'listOutputDevices'>({ version, command: 'listOutputDevices' });
      pass('endpoint enumeration', { activeEndpoints: devices.length, hasDefault: devices.some((item) => item.isDefault) });
      const open = { version, command: 'open', generation: 1, payload: { trackId } } as const;
      const loadStart = performance.now();
      const opened = await call<'open'>(open, fixture);
      requireCheck(opened.status === 'ready' && (opened.durationSeconds ?? 0) > 1, 'fixture open');
      pass('open and duration', { openMs: performance.now() - loadStart, durationSeconds: opened.durationSeconds });
      const early = await audio.request(open, fixture);
      requireCheck(!early.ok && early.code === 'STALE_GENERATION', 'stale open');
      pass('generation rejection');
      const pure = await audio.request({ version, command: 'setPureAudio', payload: { enabled: true } });
      requireCheck(!pure.ok && pure.code === 'PURE_AUDIO_CONFLICT', 'shared Pure Audio conflict');
      pass('Pure Audio shared conflict');
      if (!devices.some((item) => item.isDefault)) {
        const play = await audio.request({ version, command: 'play', generation: 1 });
        requireCheck(!play.ok && play.code === 'DEVICE_NOT_FOUND', 'missing default endpoint');
        physical('WASAPI shared and exclusive', { code: play.code });
      } else {
        const playStarted = performance.now();
        const result = await audio.request({ version, command: 'play', generation: 1 });
        if (!result.ok) {
          physical('WASAPI shared and exclusive', { code: result.code });
        } else {
          let state = opened;
          const deadline = performance.now() + 2_000;
          while (state.positionSeconds === 0 && performance.now() < deadline) {
            await delay(30);
            state = await call<'queryState'>({ version, command: 'queryState' });
          }
          requireCheck(state.positionSeconds > 0 && state.status !== 'error', 'shared clock did not advance');
          const signal = await call<'querySignalPath'>({ version, command: 'querySignalPath' });
          requireCheck(signal?.activeOutputMode === 'shared' &&
            signal.verification.includes('BIT_PERFECT_UNAVAILABLE'), 'shared signal path');
          const resources = app.getAppMetrics().find((metric) => metric.pid === audio.pid);
          pass('WASAPI shared clock and signal path', {
            firstClockMs: performance.now() - playStarted, positionSeconds: state.positionSeconds,
            workingSetKiB: resources?.memory.workingSetSize, cpuPercent: resources?.cpu.percentCPUUsage,
          });
          await call<'pause'>({ version, command: 'pause', generation: 1 });
          await call<'setOutputMode'>({ version, command: 'setOutputMode', payload: { mode: 'exclusive', fallbackPolicy: 'stop' } });
          await call<'setPureAudio'>({ version, command: 'setPureAudio', payload: { enabled: true } });
          const exclusive = await audio.request({ version, command: 'resume', generation: 1 });
          if (exclusive.ok) {
            const path = await call<'querySignalPath'>({ version, command: 'querySignalPath' });
            requireCheck(path?.activeOutputMode === 'exclusive' && path.digitalGain === 1 &&
              path.verification.includes('HARDWARE_OUTPUT_NOT_VERIFIED'), 'exclusive signal path');
            pass('WASAPI exclusive negotiation and Pure Audio');
            await call<'pause'>({ version, command: 'pause', generation: 1 });
          } else {
            physical('WASAPI exclusive negotiation', { code: exclusive.code });
            if (exclusive.code === 'OUTPUT_FORMAT_UNSUPPORTED' || exclusive.code === 'DEVICE_IN_USE') {
              await call<'setPureAudio'>({ version, command: 'setPureAudio', payload: { enabled: false } });
              await call<'setOutputMode'>({ version, command: 'setOutputMode', payload: { mode: 'exclusive', fallbackPolicy: 'shared' } });
              const fallback = await audio.request({ version, command: 'resume', generation: 1 });
              if (fallback.ok) {
                const path = await call<'querySignalPath'>({ version, command: 'querySignalPath' });
                requireCheck(path?.activeOutputMode === 'shared' && path.fallbackReason === exclusive.code, 'exclusive fallback signal');
                pass('WASAPI exclusive fallback', { code: path.fallbackReason });
                await call<'pause'>({ version, command: 'pause', generation: 1 });
              } else {
                physical('WASAPI fallback on selected endpoint', { code: fallback.code });
              }
            }
          }
        }
      }
      const sought = await call<'seek'>({ version, command: 'seek', generation: 1, payload: { positionSeconds: 1.25 } });
      requireCheck(Math.abs(sought.positionSeconds - 1.25) < 0.001 &&
        events.some((event) => event.type === 'seekCompleted'),
        `seek clock and acknowledgement (pos=${sought.positionSeconds}, events=${events.map((e) => e.type).join(',')})`);
      await call<'stop'>({ version, command: 'stop', generation: 1 });
      pass('seek and stop');
      for (const fixtureMode of ['crash', 'timeout'] as const) {
        const failures: NativeAudioEvent[] = [];
        const inst = new NativeAudioService({ ...options, fixture: fixtureMode, timeoutMs: 1_500 }, (event) => failures.push(event));
        try {
          const expected = fixtureMode === 'crash' ? 'PROCESS_FAILURE' : 'TIMEOUT';
          const reply = await inst.request({ version, command: 'queryCapabilities' });
          requireCheck(!reply.ok && reply.code === expected && !inst.pid &&
            failures.some((event) => event.type === 'processFailure' && event.data.code === expected), `${fixtureMode} isolation`);
          pass(`${fixtureMode} isolation and worker retirement`);
        } finally {
          await inst.close();
        }
      }
      requireCheck((await call<'queryCapabilities'>({ version, command: 'queryCapabilities' })).enabled, 'healthy worker after failure');
      pass('healthy worker after isolated failures');
    }
  } catch (error) {
    checks.push({ name: 'verification', status: 'fail', evidence: error instanceof Error ? error.message : String(error) });
  } finally {
    await audio.close();
    writeFileSync(report, JSON.stringify({ packaged: app.isPackaged, enabled, checks, elapsedMs: performance.now() - started }, null, 2));
    app.exit(checks.some((check) => check.status === 'fail') ? 1 : 0);
  }
}
