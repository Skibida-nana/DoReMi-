import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { RemoteAlacStreamManager } from '../src/main/services/connect/remote-alac-decoder';
import {
  REMOTE_BUFFER_BLOCK_BYTES,
  RemotePlaybackBuffer,
  validateCacheableAudioRange,
} from '../src/main/services/connect/remote-playback-buffer';

function buildTailMoovAlacFixture(): Buffer {
  // Build a synthetic valid MP4/M4A with ftyp + large mdat (> 128 KiB) + moov at EOF
  const ftypPayload = Buffer.from('M4A \0\0\0\0M4A mp42isom', 'ascii');
  const ftyp = Buffer.concat([
    Buffer.from([0, 0, 0, 8 + ftypPayload.length]),
    Buffer.from('ftyp', 'ascii'),
    ftypPayload,
  ]);
  // 160 KiB mdat so moov sits strictly past INITIAL_PROBE_BYTES (128 KiB)
  const mdatSize = 160 * 1024;
  const mdat = Buffer.alloc(mdatSize);
  mdat.writeUInt32BE(mdatSize, 0);
  mdat.write('mdat', 4, 4, 'ascii');

  // Minimal moov box with mvhd + trak(alac) so top-level box walk locates moov at tail
  const moovPayload = Buffer.alloc(1024);
  const moov = Buffer.alloc(8 + moovPayload.length);
  moov.writeUInt32BE(moov.length, 0);
  moov.write('moov', 4, 4, 'ascii');
  return Buffer.concat([ftyp, mdat, moov]);
}

test('ISDE-04/05: RemoteAlacDecoder tail-moov probe eliminates separate 16-byte box-header round trip', async () => {
  const fixture = buildTailMoovAlacFixture();
  const decoder = new RemoteAlacStreamManager();
  const ranges: Array<{ start: number; end: number; bytes: number }> = [];

  const simulatedRttMs = 40;
  const t0 = performance.now();
  await decoder.resolveEntry(
    'tail-moov-track',
    async (start: number, end: number) => {
      await new Promise((r) => setTimeout(r, simulatedRttMs));
      const clampedEnd = Math.min(end, fixture.length - 1);
      const slice = fixture.subarray(start, clampedEnd + 1);
      ranges.push({ start, end: clampedEnd, bytes: slice.length });
      return {
        status: 206,
        totalSize: fixture.length,
        buffer: Buffer.from(slice),
        revision: `${fixture.length}:1700000000000`,
        etag: '"rev-1"',
      };
    },
  );
  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  decoder.clear();

  // Previously: 3 requests (0..131071, 16-byte hdr, rest of moov). Now: 2 requests (0..131071, tail window).
  assert.equal(
    ranges.length,
    2,
    `Expected exactly 2 Range requests for tail-moov probe (got ${ranges.length}: ${JSON.stringify(ranges)})`,
  );
  assert.ok(ranges[1].bytes > 16, 'Second Range request must coalesce header + moov body');

  await fs.mkdir(path.resolve('qa/logs/isde'), { recursive: true });
  await fs.writeFile(
    path.resolve('qa/logs/isde/tail-moov-probe-benchmark.json'),
    `${JSON.stringify({ simulatedRttMs, elapsedMs, ranges }, null, 2)}\n`,
    'utf8',
  );
});

test('ISDE-11/14: RemotePlaybackBuffer validates Range integrity and invalidates on revision mismatch', async () => {
  const buf = new RemotePlaybackBuffer();
  const rev1 = '1024:100';
  const headersOk = {
    'content-range': 'bytes 0-511/1024',
    'content-length': '512',
    'content-type': 'audio/flac',
    'x-doremi-source-revision': rev1,
    'x-doremi-transfer-mode': 'direct-original',
    etag: '"e1"',
  };

  // Reject HTTP 200 full-file response as non-cacheable Range
  assert.equal(validateCacheableAudioRange(200, headersOk, 'bytes=0-511'), null);
  // Reject oversized > 256 KiB Range
  assert.equal(
    validateCacheableAudioRange(
      206,
      {
        ...headersOk,
        'content-range': `bytes 0-${REMOTE_BUFFER_BLOCK_BYTES}/${REMOTE_BUFFER_BLOCK_BYTES + 1024}`,
        'content-length': String(REMOTE_BUFFER_BLOCK_BYTES + 1),
        'x-doremi-source-revision': `${REMOTE_BUFFER_BLOCK_BYTES + 1024}:100`,
      },
      `bytes=0-${REMOTE_BUFFER_BLOCK_BYTES}`,
    ),
    null,
  );

  const valid = validateCacheableAudioRange(206, headersOk, 'bytes=0-511');
  assert.ok(valid);

  const payload = Buffer.alloc(512, 0xab);
  const captured = buf.capture('host1:track1', valid);
  assert.ok(captured);
  captured.append(payload);
  captured.finish(true);

  assert.equal(buf.mayReuse('host1:track1', 'bytes=0-511'), true);

  // Handover revision mismatch must NOT serve stale bytes
  const mismatched = validateCacheableAudioRange(
    206,
    { ...headersOk, 'x-doremi-source-revision': '1024:200', etag: '"e2"' },
    'bytes=0-511',
  );
  assert.ok(mismatched);
  const staleRead = buf.read('host1:track1', mismatched);
  assert.equal(staleRead, null);
});
