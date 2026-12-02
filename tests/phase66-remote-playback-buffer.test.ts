import assert from 'node:assert/strict';
import type http from 'node:http';
import test from 'node:test';
import { ConnectAudioStreamingService } from '../src/main/services/connect/audio-streaming-service';
import type { SharedFilesystemGuard } from '../src/main/services/connect/filesystem-guard';
import { ResourceBudgetManager } from '../src/main/services/connect/resource-budget';
import {
  REMOTE_BUFFER_BLOCK_BYTES, RemotePlaybackBuffer, validateCacheableAudioRange,
} from '../src/main/services/connect/remote-playback-buffer';

test('FIX2 stream admission prioritizes foreground without counting an abort as released', () => {
  const budget = new ResourceBudgetManager({ maxActiveClients: 2, maxRequestsPerDevice: 8, maxGlobalRequests: 16 });
  const base = { deviceId: 'a', deviceName: 'Fixture', trackId: 'track', rootId: 'root', isPartial: true };
  assert.equal(budget.registerStreamSession({ ...base, intent: 'warmup' }).accepted, false);
  const first = budget.registerStreamSession(base);
  const readAhead = budget.registerStreamSession({ ...base, intent: 'read-ahead' });
  const second = budget.registerStreamSession({ ...base, intent: 'seek' });
  const third = budget.registerStreamSession({ ...base, intent: 'recovery' });
  assert.ok(first.accepted && readAhead.accepted && second.accepted && third.accepted);
  assert.equal(budget.registerStreamSession({ ...base, intent: 'warmup' }).accepted, false);
  assert.equal(budget.registerStreamSession(base).accepted, false);
  assert.equal(readAhead.signal.aborted, true);
  assert.ok([first, second, third].every((entry) => !entry.signal.aborted));
  assert.equal(budget.registerStreamSession(base).accepted, false);
  readAhead.finish();
  readAhead.finish();
  const next = budget.registerStreamSession(base);
  assert.ok(next.accepted);
  const other = budget.registerStreamSession({ ...base, deviceId: 'b' });
  assert.ok(other.accepted);
  assert.equal(budget.registerStreamSession({ ...base, deviceId: 'b', intent: 'warmup' }).accepted, false);
  assert.deepEqual(budget.registerStreamSession({ ...base, deviceId: 'c' }), {
    accepted: false, code: 'CLIENT_LIMIT_REACHED',
  });
  assert.equal(budget.abortStreamsForDevice('a'), 4);
  assert.equal(budget.registerStreamSession(base).accepted, false);
  for (const entry of [first, second, third, next, other]) entry.finish();
  assert.equal(budget.hasActiveStreams(), false);
});

test('Phase 6.6.7 a Client abort during Host file resolution never claims a stream slot', async () => {
  type Resolution = Awaited<ReturnType<SharedFilesystemGuard['resolveAuthorizedAudioFile']>>;
  let release!: (result: Resolution) => void;
  const pendingResolution = new Promise<Resolution>((resolve) => { release = resolve; });
  let closed = 0;
  const fsGuard = {
    resolveAuthorizedAudioFile: () => pendingResolution,
  } as unknown as SharedFilesystemGuard;
  const budget = {
    canStartPlaybackStream: () => ({ ok: true }),
    registerStreamSession: () => assert.fail('Abandoned request entered stream admission'),
  } as unknown as ResourceBudgetManager;
  const stream = new ConnectAudioStreamingService({ fsGuard, budget });
  const req = { method: 'GET', headers: { range: 'bytes=0-' }, socket: { destroyed: false } };
  const res = { destroyed: false };
  const work = stream.handleStreamRequest({
    req: req as unknown as http.IncomingMessage,
    res: res as unknown as http.ServerResponse,
    deviceId: 'fixture-device', deviceName: 'Fixture', trackId: 'fixture-track',
  });
  res.destroyed = true;
  release({ ok: true, handle: { close: async () => { closed++; } } } as unknown as Resolution);
  await work;
  assert.equal(closed, 1);
  assert.equal(stream.getRecentTraces()[0]?.errorCode, 'CLIENT_DISCONNECTED');
});

function headers(start: number, end: number, total = 1024, revision = total + ':1234') {
  return {
    'content-range': 'bytes ' + start + '-' + end + '/' + total,
    'content-length': String(end - start + 1),
    'content-type': 'audio/wav',
    'x-doremi-source-revision': revision,
    'x-doremi-transfer-mode': 'direct-original',
    etag: '"doremi-fixture-' + revision + '"',
  };
}

function validated(start: number, end: number, total = 1024, revision?: string) {
  const result = validateCacheableAudioRange(206, headers(start, end, total, revision), 'bytes=' + start + '-' + end);
  assert.ok(result);
  return result;
}

test('Phase 6.6 cache requires exact authenticated range headers, accepts EOF, rejects unsuitable HTTP', () => {
  const valid = headers(512, 1023);
  assert.ok(validateCacheableAudioRange(206, valid, 'bytes=512-9000'));
  assert.ok(validateCacheableAudioRange(206, valid, 'bytes=512-'));
  for (const invalid of [
    { 'content-range': 'bytes 512-1022/1024' },
    { 'content-range': 'bytes 512-1023/*' },
    { 'content-range': 'bytes 512-1023/9007199254740993' },
    { 'content-length': '511' },
    { 'content-type': 'application/json' },
    { 'x-doremi-source-revision': undefined },
    { 'x-doremi-source-revision': '1023:1234' },
    { 'x-doremi-transfer-mode': 'remote-flac-normalized' },
    { 'content-encoding': 'gzip' },
    { etag: 'W/"weak"' },
  ]) assert.equal(validateCacheableAudioRange(206, { ...valid, ...invalid }, 'bytes=512-'), null);
  for (const status of [200, 401, 403, 416]) {
    assert.equal(validateCacheableAudioRange(status, valid, 'bytes=512-'), null);
  }
  assert.equal(validateCacheableAudioRange(206, valid, 'bytes=0-1,512-1023'), null);
  assert.equal(validateCacheableAudioRange(206,
    headers(0, REMOTE_BUFFER_BLOCK_BYTES, REMOTE_BUFFER_BLOCK_BYTES + 1), 'bytes=0-'), null);
});

test('Phase 6.6 bounded cache composes adjacent ranges and invalidates conflict or new revision', async () => {
  const cache = new RemotePlaybackBuffer();
  function insert(start: number, bytes: number[]) {
    const capture = cache.capture('device/track', validated(start, start + bytes.length - 1));
    assert.ok(capture);
    capture.append(Uint8Array.from(bytes));
    capture.finish(true);
  }
  try {
    insert(0, [0, 1, 2]);
    insert(2, [2, 3]);
    insert(4, [4, 5, 6]);
    assert.equal(cache.snapshot().duplicateDownloadedBytes, 1);
    assert.equal(cache.mayReuse('device/track', 'bytes=1-5'), true);
    const body = cache.read('device/track', validated(1, 5));
    assert.ok(body);
    assert.equal(cache.snapshot().reservedBytes, 5);
    const { value } = await body.getReader().read();
    assert.deepEqual(value, Buffer.from([1, 2, 3, 4, 5]));
    assert.equal(value?.buffer.byteLength, 5);
    assert.equal(cache.snapshot().reservedBytes, 0);
    assert.equal(cache.read('other/track', validated(1, 5)), null);
    assert.equal(cache.read('device/track', validated(1, 7)), null);
    insert(2, [99, 3]);
    assert.equal(cache.snapshot().managedBytes, 0);
    insert(0, [1, 2]);
    assert.equal(cache.read('device/track', validated(0, 1, 1024, '1024:1235')), null);
    assert.equal(cache.snapshot().managedBytes, 0);
  } finally {
    cache.clear();
  }
});

test('Phase 6.6 reservations cap concurrent captures and reject incomplete, cancelled, and stale writes', () => {
  const cache = new RemotePlaybackBuffer();
  const cancel = new AbortController();
  const block = REMOTE_BUFFER_BLOCK_BYTES;
  const range = validated(0, block - 1, block * 2);
  const capture = cache.capture('cancelled', range, cancel.signal)!;
  const incomplete = cache.capture('incomplete', range)!;
  const stale = cache.capture('stale', range)!;
  const exceeded = cache.capture('oversize', range)!;
  exceeded.append(new Uint8Array(block + 1));
  incomplete.append(new Uint8Array(block - 1));
  incomplete.finish(true);
  cancel.abort();
  capture.append(new Uint8Array(block));
  capture.finish(true);
  const pending = Array.from({ length: 9 }, () => cache.capture('concurrent', range));
  assert.ok(pending.some((entry) => entry === null));
  assert.ok(cache.snapshot().reservedBytes <= 2 * 1024 * 1024);
  cache.clear();
  stale.append(new Uint8Array(block));
  stale.finish(true);
  assert.equal(cache.snapshot().managedBytes, 0);
  assert.equal(cache.snapshot().reservedBytes, 0);
});

test('Phase 6.6 keeps unread responses in the work budget until consumption, cancellation, or invalidation', async () => {
  const cache = new RemotePlaybackBuffer();
  const block = REMOTE_BUFFER_BLOCK_BYTES;
  const range = validated(0, block - 1, block * 2);
  const capture = cache.capture('track', range)!;
  capture.append(Buffer.alloc(block, 3));
  capture.finish(true);
  const abort = new AbortController();
  const responses = Array.from({ length: 7 }, (_, index) => cache.read('track', range, index === 0 ? abort.signal : undefined)!);
  assert.ok(responses.every(Boolean));
  assert.equal(cache.snapshot().reservedBytes, block * 7);
  assert.equal(cache.read('track', range), null);
  assert.equal(cache.capture('track', range), null);
  abort.abort();
  await assert.rejects(responses[0].getReader().read(), { name: 'AbortError' });
  await responses[1].cancel();
  assert.equal(cache.snapshot().reservedBytes, block * 5);
  assert.equal(cache.snapshot().reusedBytes, 0);
  cache.clear();
  await assert.rejects(responses[2].getReader().read(), { name: 'AbortError' });
  assert.equal(cache.snapshot().reservedBytes, 0);
});

test('Phase 6.6 evicts oldest blocks and drops an in-flight old revision before commit', async () => {
  const cache = new RemotePlaybackBuffer();
  const block = REMOTE_BUFFER_BLOCK_BYTES;
  const total = 20 * block;
  try {
    for (let index = 0; index < 20; index++) {
      const capture = cache.capture('track', validated(index * block, (index + 1) * block - 1, total))!;
      capture.append(Buffer.alloc(block, index));
      capture.finish(true);
    }
    assert.equal(cache.snapshot().managedBytes, 4 * 1024 * 1024);
    assert.equal(cache.mayReuse('track', 'bytes=0-255'), false);
    assert.equal(cache.mayReuse('track', 'bytes=' + (20 * block - 256) + '-'), true);
    const old = cache.capture('track', validated(0, 7, total))!;
    const replacement = cache.capture('track', validated(0, 7, total, total + ':999'))!;
    replacement.append(Buffer.alloc(8, 1));
    replacement.finish(true);
    old.append(Buffer.alloc(8, 2));
    old.finish(true);
    const body = cache.read('track', validated(0, 7, total, total + ':999'));
    assert.ok(body);
    assert.deepEqual((await body.getReader().read()).value, Buffer.alloc(8, 1));
    assert.equal(cache.snapshot().reservedBytes, 0);
  } finally {
    cache.clear();
  }
});
