import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import type http from 'node:http';
import test from 'node:test';
import { RemotePlaybackBuffer } from '../src/main/services/connect/remote-playback-buffer';
import { createUpstreamWebStream } from '../src/main/services/connect/connect-client';

test('UXR-02: ServerPage.tsx renders valid Vietnamese UTF-8 without ? corruption', () => {
  const serverPagePath = path.resolve(process.cwd(), 'src/renderer/src/pages/ServerPage.tsx');
  const source = fs.readFileSync(serverPagePath, 'utf8');
  assert.ok(source.includes('Mở thư viện máy chủ'), 'Expected "Mở thư viện máy chủ" in ServerPage.tsx');
  assert.ok(!/M\?\s*th\?/i.test(source), 'Found corrupted Vietnamese placeholder in ServerPage.tsx');
});

test('UXR-04: RemotePlaybackBuffer scales adaptive buffer target by transport, bitrate, and latency', () => {
  const buf = new RemotePlaybackBuffer();
  assert.equal(buf.computeAdaptiveBufferTargetBytes(900_000, 'lan-direct'), 0);
  assert.equal(buf.computeAdaptiveBufferTargetBytes(320_000, 'remote-https'), 1536 * 1024);
  assert.equal(buf.computeAdaptiveBufferTargetBytes(900_000, 'remote-https'), 3 * 1024 * 1024);
  assert.equal(buf.computeAdaptiveBufferTargetBytes(2_800_000, 'remote-https'), 4 * 1024 * 1024);

  // High TTFB (>= 120ms) scales up to 4 MiB even for standard lossless bitrate
  buf.observeNetwork(256 * 1024, 300, 180, 900_000);
  assert.equal(buf.computeAdaptiveBufferTargetBytes(900_000, 'remote-https'), 4 * 1024 * 1024);

  // Respects reduced rawBudgetBytes cap
  buf.setByteBudgets(2 * 1024 * 1024, 2 * 1024 * 1024);
  assert.equal(buf.computeAdaptiveBufferTargetBytes(2_800_000, 'remote-https'), 2 * 1024 * 1024);
});

test('UXR-05: createUpstreamWebStream recovers from multiple mid-stream drops with byte parity', async () => {
  const totalBytes = 64 * 1024;
  const expected = Buffer.alloc(totalBytes);
  for (let i = 0; i < totalBytes; i += 1) {
    expected[i] = (i * 31 + 7) & 0xff;
  }

  const makeMockUpstream = (slice: Buffer, completeAtEnd: boolean): http.IncomingMessage => {
    const stream = new PassThrough() as PassThrough & { complete: boolean };
    stream.complete = false;
    setTimeout(() => {
      stream.write(slice);
      if (completeAtEnd) {
        stream.complete = true;
        stream.end();
      } else {
        stream.destroy(new Error('Simulated Tailscale Funnel socket reset'));
      }
    }, 5);
    return stream as unknown as http.IncomingMessage;
  };

  let recoveryCalls = 0;
  let completedInfo: { bytesDelivered: number; errorCode: string | null; complete: boolean } | null = null;

  const webStream = createUpstreamWebStream({
    upstream: makeMockUpstream(expected.subarray(0, 16 * 1024), false),
    expectedBytes: totalBytes,
    bufferTargetBytes: 32 * 1024,
    maxConsecutiveRecoveries: 5,
    maxTotalRecoveries: 10,
    recover: async (delivered) => {
      recoveryCalls += 1;
      const nextEnd = Math.min(totalBytes, delivered + 16 * 1024);
      const isFinal = nextEnd === totalBytes;
      return makeMockUpstream(expected.subarray(delivered, nextEnd), isFinal);
    },
    onComplete: (bytesDelivered, errorCode, complete) => {
      completedInfo = { bytesDelivered, errorCode, complete };
    },
  });

  const reader = webStream.getReader();
  const received: Buffer[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received.push(Buffer.from(value));
  }

  const actual = Buffer.concat(received);
  assert.equal(actual.length, totalBytes);
  assert.ok(actual.equals(expected), 'Recovered stream bytes must match source byte-for-byte');
  assert.equal(recoveryCalls, 3, 'Expected 3 consecutive mid-stream recoveries');
  assert.deepEqual(completedInfo, {
    bytesDelivered: totalBytes,
    errorCode: null,
    complete: true,
  });
});
