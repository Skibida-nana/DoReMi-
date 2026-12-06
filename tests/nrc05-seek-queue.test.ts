import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueuedAudioSeek } from '../src/main/native/audio-seek-queue';

test('ten adjacent seeks settle nine stale requests and execute the last once', async () => {
  const batch = new QueuedAudioSeek(7);
  const replies = Array.from({ length: 10 }, (_, positionSeconds) => batch.replace({
    version: 1, command: 'seek', generation: 7, payload: { positionSeconds },
  }));
  const latest = batch.take();
  assert.equal(latest.request.payload.positionSeconds, 9);
  assert.equal(latest.superseded, 9);
  const paused = { ok: true, result: { generation: 7, status: 'paused', positionSeconds: 9, durationSeconds: 20 } } as const;
  latest.finish(paused);
  const results = await Promise.all(replies);
  assert.deepEqual(results.slice(0, 9), Array.from({ length: 9 }, () => ({ ok: false, code: 'STALE_GENERATION' })));
  assert.equal(results[9], paused);
});
