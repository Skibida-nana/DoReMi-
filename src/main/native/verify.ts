import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { app, BrowserWindow, utilityProcess } from 'electron';
import { MAX_IN_FLIGHT, MAX_PAYLOAD_BYTES, NativeBridgeError, type NativeCapabilities } from './protocol';
import { NATIVE_SERVICE_NAME, NativeService } from './service';
import { registerQuitCleanup } from '../utils/quit-cleanup';

type ServiceOptions = ConstructorParameters<typeof NativeService>[0];

async function waitFor<T>(read: () => Promise<T | false> | T | false): Promise<T> {
  const deadline = performance.now() + 6_000;
  while (performance.now() < deadline) {
    const value = await read();
    if (value !== false) return value;
    await delay(25);
  }
  throw new Error('Verification condition timed out');
}

function metrics() {
  return app.getAppMetrics().map(({ name, type, pid, cpu, memory }) => ({
    name, type, pid, cpuPercent: cpu.percentCPUUsage,
    privateKiB: memory.privateBytes ?? null,
    workingSetKiB: memory.workingSetSize,
    peakWorkingSetKiB: memory.peakWorkingSetSize,
  }));
}

function expectCode(code: string) {
  return (error: unknown) => error instanceof NativeBridgeError && error.code === code;
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    throw error;
  }
}

export async function runNativeVerification(options: Pick<ServiceOptions, 'worker' | 'addonDirectory'> & {
  native: NativeService;
}): Promise<void> {
  const { native, ...paths } = options;
  const reportPath = process.env.DOREMI_NRC02_REPORT;
  if (!reportPath) throw new Error('DOREMI_NRC02_REPORT is required for verification');
  const failures: string[] = [];
  const checks: Array<{ name: string; pass: boolean; ms: number; detail?: unknown }> = [];
  const payloads: Array<{
    bytes: number; elapsedMs: number; samples: Array<{ roundTripMs: number; nativeCallMs: number }>;
    mainCpuMicroseconds: NodeJS.CpuUsage; before: ReturnType<typeof metrics>; after: ReturnType<typeof metrics>;
  }> = [];
  const lifecycle: Array<{ startupMs: number; shutdownMs: number; after: ReturnType<typeof metrics> }> = [];
  const ownedPids = new Set<number>();
  const temp = await mkdtemp(path.join(tmpdir(), 'nrc02-fixtures-'));
  const sample = async (count: number) => {
    metrics();
    const samples = [];
    for (let index = 0; index < count; index++) {
      await delay(1_000);
      samples.push(metrics());
    }
    return samples;
  };
  const check = async (name: string, verify: () => Promise<unknown>) => {
    const start = performance.now();
    try {
      const detail = await verify();
      checks.push({ name, pass: true, ms: performance.now() - start, detail });
    } catch (error) {
      failures.push(name);
      checks.push({ name, pass: false, ms: performance.now() - start, detail: String(error) });
    }
  };
  const track = (service: NativeService) => {
    if (service.pid !== undefined) ownedPids.add(service.pid);
  };
  const useService = async (overrides: Partial<ServiceOptions>, verify: (service: NativeService) => Promise<unknown>) => {
    const service = new NativeService({ ...paths, enabled: true, ...overrides });
    try {
      return await verify(service);
    } finally {
      track(service);
      await service.stop();
    }
  };
  const renderer = () => {
    const window = BrowserWindow.getAllWindows()[0];
    return window?.webContents.executeJavaScript(
      'Boolean(document.getElementById("root")?.childElementCount && window.losslessApi)',
    ).catch(() => false) ?? false;
  };
  let disabledIdle: Awaited<ReturnType<typeof sample>> | undefined;
  let readyIdle: Awaited<ReturnType<typeof sample>> | undefined;
  let capabilities: NativeCapabilities | undefined;
  let handshakeMs: number | undefined;
  try {
    await waitFor(renderer);
    await check('disabled, zero child', async () => {
      assert.equal(native.state, 'DISABLED');
      await assert.rejects(native.start(), expectCode('DISABLED'));
      await assert.rejects(native.request('ping'), expectCode('DISABLED'));
      disabledIdle = await sample(5);
      assert.ok(disabledIdle.flat().every((row) => row.name !== NATIVE_SERVICE_NAME));
    });
    await check('handshake, version, ping and ready idle', () => useService({}, async (service) => {
      const start = performance.now();
      capabilities = await service.start();
      handshakeMs = performance.now() - start;
      track(service);
      assert.equal(service.state, 'READY');
      assert.ok(service.pid);
      assert.equal(await service.request('ping'), true);
      assert.equal(await service.request('getVersion'), capabilities.version);
      assert.deepEqual(await service.request('getCapabilities'), capabilities);
      readyIdle = await sample(8);
      assert.ok(readyIdle.flat().some((row) => row.pid === service.pid));
    }));
    await check('binary checksum and four in-flight limit', () => useService({}, async (service) => {
      await service.start();
      track(service);
      const pings = Array.from({ length: MAX_IN_FLIGHT }, () => service.request('ping'));
      await assert.rejects(service.request('ping'), expectCode('BUSY'));
      assert.deepEqual(await Promise.all(pings), [true, true, true, true]);
      await assert.rejects(service.request('checksum', new Uint8Array(MAX_PAYLOAD_BYTES + 1)), expectCode('INVALID_REQUEST'));
      const view = new Uint8Array([0, 97, 98, 99, 0]).subarray(1, 4);
      assert.equal((await service.request('checksum', view)).checksum, 0x1a47e90b);
      assert.deepEqual(Array.from(view), [97, 98, 99]);
      for (const bytes of [4_096, 65_536, 262_144, 1_048_576, MAX_PAYLOAD_BYTES]) {
        const payload = new Uint8Array(bytes).fill(17);
        const expected = payload.reduce((hash, byte) => Math.imul(hash ^ byte, 0x01000193) >>> 0, 0x811c9dc5);
        const before = metrics();
        const mainCpu = process.cpuUsage();
        const start = performance.now();
        const samples = [];
        for (let index = 0; index < 32; index++) {
          const requestStart = performance.now();
          const result = await service.request('checksum', payload);
          assert.equal(result.checksum, expected);
          samples.push({ roundTripMs: performance.now() - requestStart, nativeCallMs: result.computeMs });
        }
        const elapsedMs = performance.now() - start;
        payloads.push({ bytes, elapsedMs, samples, mainCpuMicroseconds: process.cpuUsage(mainCpu), before, after: metrics() });
      }
      assert.equal(service.pendingCount, 0);
    }));
    await check('invalid message rejected by the worker', async () => {
      const child = utilityProcess.fork(paths.worker, [paths.addonDirectory], { stdio: 'ignore' });
      const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
      const messages: unknown[] = [];
      child.on('message', (message: unknown) => messages.push(message));
      try {
        await waitFor(() => messages.length > 0 && messages[0]);
        assert.ok(child.pid);
        ownedPids.add(child.pid);
        child.postMessage({ version: 1, id: 7, command: 'eval' });
        const response = await waitFor(() => messages.length > 1 && messages[1]);
        assert.deepEqual(response, { version: 1, id: 7, kind: 'response', ok: false, code: 'INVALID_REQUEST' });
      } finally {
        child.kill();
        await waitFor(() => child.pid === undefined);
        await exited;
      }
    });
    await check('missing addon fallback', () => useService({ addonDirectory: temp }, async (service) => {
      await assert.rejects(service.start(), expectCode('ADDON_MISSING'));
      assert.equal(await renderer(), true);
    }));
    await check('invalid addon fallback', async () => {
      await writeFile(path.join(temp, 'addon.node'), 'not a PE image');
      return useService({ addonDirectory: temp }, async (service) => {
        await assert.rejects(service.start(), expectCode('ADDON_LOAD_FAILED'));
        assert.equal(await renderer(), true);
      });
    });
    for (const [fixture, code] of [['bad-version', 'PROTOCOL_MISMATCH'], ['bad-arch', 'UNSUPPORTED_ARCH']] as const) {
      await check(fixture, () => useService({ fixture }, async (service) => {
        await assert.rejects(service.start(), expectCode(code));
        assert.equal(await renderer(), true);
      }));
    }
    await check('controlled Rust panic returns error and worker remains usable', () => useService({ fixture: 'panic' }, async (service) => {
      await service.start();
      track(service);
      await assert.rejects(service.request('ping'), expectCode('COMPUTATION_FAILED'));
      assert.equal(await service.request('ping'), true);
    }));
    for (const [fixture, code] of [['timeout', 'TIMEOUT'], ['crash', 'PROCESS_EXIT']] as const) {
      await check(fixture + ', pending cleanup and explicit restart', () => useService({
        fixture, requestTimeoutMs: fixture === 'timeout' ? 220 : 3_000,
      }, async (service) => {
        await service.start();
        track(service);
        const start = performance.now();
        await assert.rejects(service.request('ping'), expectCode(code));
        const detectionMs = performance.now() - start;
        assert.equal(service.state, 'FAILED');
        assert.equal(service.pendingCount, 0);
        assert.equal(await renderer(), true);
        await waitFor(() => service.pid === undefined);
        const restart = performance.now();
        await service.start();
        track(service);
        assert.ok(await service.request('getVersion'));
        return { detectionMs, restartMs: performance.now() - restart };
      }));
    }
    await check('OS termination of an owned child', () => useService({ fixture: 'timeout' }, async (service) => {
      await service.start();
      const pid = service.pid;
      assert.ok(pid);
      track(service);
      const pending = assert.rejects(service.request('ping'), expectCode('PROCESS_EXIT'));
      process.kill(pid, 'SIGKILL');
      await pending;
      assert.equal(service.pendingCount, 0);
      assert.equal(await renderer(), true);
    }));
    await check('shutdown during request and repeated lifecycle', () => useService({ fixture: 'timeout' }, async (service) => {
      for (let run = 0; run < 10; run++) {
        const start = performance.now();
        await service.start();
        track(service);
        const startupMs = performance.now() - start;
        const pending = assert.rejects(service.request('ping'), expectCode('STOPPED'));
        const stop = performance.now();
        await service.stop();
        await pending;
        assert.equal(service.state, 'STOPPED');
        assert.equal(service.pendingCount, 0);
        lifecycle.push({ startupMs, shutdownMs: performance.now() - stop, after: metrics() });
      }
      // Electron's metrics list can retain the last snapshot briefly after its exit event.
      await waitFor(() => [...ownedPids].every((pid) => !processExists(pid)));
      assert.ok(await waitFor(() => metrics().every((row) => !ownedPids.has(row.pid))));
      assert.equal(await renderer(), true);
    }));
  } catch (error) {
    failures.push(String(error));
  } finally {
    const shutdownService = new NativeService({ ...paths, enabled: true, fixture: 'timeout' });
    let shutdownRequest: Promise<void> | undefined;
    let shutdownPid: number | undefined;
    try {
      await shutdownService.start();
      shutdownPid = shutdownService.pid;
      shutdownRequest = assert.rejects(shutdownService.request('ping'), expectCode('STOPPED'));
      // The quit hook will await this. Attach a rejection handler before yielding to Electron.
      void shutdownRequest.catch(() => {});
    } catch (error) {
      failures.push('quit probe startup: ' + String(error));
    }
    registerQuitCleanup(app, async () => {
      await check('app quit with a request in flight', async () => {
        assert.ok(shutdownPid);
        const stop = performance.now();
        await shutdownService.stop();
        await shutdownRequest;
        assert.equal(shutdownService.pendingCount, 0);
        await waitFor(() => !processExists(shutdownPid));
        return { cleanupMs: performance.now() - stop };
      });
      await rm(temp, { recursive: true, force: true });
      await mkdir(path.dirname(reportPath), { recursive: true });
      await writeFile(reportPath, JSON.stringify({
        packaged: app.isPackaged, electron: process.versions.electron, node: process.versions.node,
        capabilities, handshakeMs, checks, failures, disabledIdle, readyIdle, payloads, lifecycle,
      }, null, 2));
    });
    app.quit();
  }
}
