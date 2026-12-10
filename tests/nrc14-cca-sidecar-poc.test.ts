import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SIDECAR_PATH = path.resolve(
  'qa/experiments/nrc14-tauri/src-tauri/resources/connect-sidecar.cjs',
);

test('CCA-04 Sidecar PoC: handshake, snapshots, error rejection, media bridge auth, and clean shutdown', async () => {
  assert.ok(fs.existsSync(SIDECAR_PATH), `Sidecar bundle missing: ${SIDECAR_PATH}`);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cca-sidecar-poc-'));
  const mediaToken = 'cca-test-token-32bytes-hex-0123456789abcdef';

  try {
    const child = spawn(process.execPath, [SIDECAR_PATH], {
      env: {
        ...process.env,
        NOT_CONNECT_USER_DATA_DIR: tempDir,
        NOT_CONNECT_MEDIA_TOKEN: mediaToken,
        NOT_CONNECT_ENABLE_MDNS: '0',
      },
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    const pending = new Map<number, (msg: Record<string, unknown>) => void>();
    let readyResolve!: (payload: Record<string, unknown>) => void;
    const readyPromise = new Promise<Record<string, unknown>>((resolve) => {
      readyResolve = resolve;
    });

    let buffer = '';
    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const msg = JSON.parse(trimmed) as Record<string, unknown>;
        if (msg.event === 'ready') {
          readyResolve(msg.payload as Record<string, unknown>);
        } else if (typeof msg.id === 'number' && pending.has(msg.id)) {
          const cb = pending.get(msg.id)!;
          pending.delete(msg.id);
          cb(msg);
        }
      }
    });

    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });

    let nextId = 1;
    const rpc = (method: string, params: unknown[] = []): Promise<Record<string, unknown>> =>
      new Promise((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`RPC timeout for ${method}`));
        }, 10_000);
        pending.set(id, (msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
        child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
      });

    const ready = await readyPromise;
    assert.equal(ready.protocolVersion, 1);
    assert.ok(typeof ready.mediaBridgePort === 'number' && ready.mediaBridgePort > 0);
    assert.ok(Array.isArray(ready.capabilities) && ready.capabilities.includes('host.lifecycle'));

    const hs = await rpc('handshake');
    assert.equal(hs.ok, true);
    assert.equal((hs.result as Record<string, unknown>).protocolVersion, 1);

    const hostSnap = await rpc('connect.getHostSnapshot');
    assert.equal(hostSnap.ok, true);
    assert.equal((hostSnap.result as Record<string, unknown>).state, 'STOPPED');

    const clientSnap = await rpc('connect.getClientSnapshot');
    assert.equal(clientSnap.ok, true);
    assert.equal((clientSnap.result as Record<string, unknown>).status, 'disconnected');

    const badMethod = await rpc('connect.doesNotExist');
    assert.equal(badMethod.ok, false);
    assert.equal((badMethod.error as Record<string, unknown>).code, 'UNKNOWN_METHOD');

    // Verify loopback media bridge rejects unauthenticated requests with 403
    const unauthStatus = await new Promise<number>((resolve, reject) => {
      const req = http.get(
        `http://127.0.0.1:${ready.mediaBridgePort}/remote-track/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002`,
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
    });
    assert.equal(unauthStatus, 403);

    const exitPromise = new Promise<number | null>((resolve) => {
      child.once('exit', (code) => resolve(code));
    });
    const shut = await rpc('shutdown');
    assert.equal(shut.ok, true);
    const exitCode = await exitPromise;
    assert.equal(exitCode, 0, `Unexpected exit code ${exitCode}; stderr=${stderr}`);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
