import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { RemoteAlacStreamManager, type RemoteByteRangeFetcher } from '../src/main/services/connect/remote-alac-decoder';

const ffmpeg = process.env.FFMPEG_PATH;
const report = process.argv[2];
if (!ffmpeg || !report) throw new Error('Set FFMPEG_PATH and provide an output report path.');

const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-alac-demand-'));
const profiles = [
  { name: 'fast', requestDelayMs: 5, bytesPerSecond: 1024 * 1024 },
  { name: 'higher-rtt', requestDelayMs: 110, bytesPerSecond: 96 * 1024 },
];
const samples = [];

try {
  for (const fixture of [
    { name: 'alac16-faststart', format: 's16p', decimalBits: 16, rate: 44100, faststart: true },
    { name: 'alac24-eof', format: 's32p', decimalBits: 24, rate: 48000, faststart: false },
  ]) {
    const file = path.join(temp, fixture.name + '.m4a');
    execFileSync(ffmpeg, [
      '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=10',
      '-ac', '2', '-ar', String(fixture.rate), '-c:a', 'alac',
      '-sample_fmt', fixture.format, '-bits_per_raw_sample', String(fixture.decimalBits),
      ...(fixture.faststart ? ['-movflags', '+faststart'] : []), file,
    ], { windowsHide: true });
    const bytes = await fs.readFile(file);
    for (const profile of profiles) {
      for (let run = 1; run <= 5; run++) {
        const decoder = new RemoteAlacStreamManager();
        const reads: Array<{
          start: number;
          end: number;
          bytes: number;
          requestedAtMs: number;
          returnedAtMs: number;
          modeledDelayMs: number;
        }> = [];
        const started = performance.now();
        const fetcher: RemoteByteRangeFetcher = async (start, end, signal) => {
          const requestedAtMs = performance.now() - started;
          const slice = bytes.subarray(start, end + 1);
          const modeledDelayMs = profile.requestDelayMs + slice.length * 1000 / profile.bytesPerSecond;
          await delay(modeledDelayMs, undefined, { signal });
          reads.push({
            start, end, bytes: slice.length, requestedAtMs, modeledDelayMs,
            returnedAtMs: performance.now() - started,
          });
          return { status: 206, totalSize: bytes.length, buffer: slice };
        };
        try {
          const entry = await decoder.resolveEntry(fixture.name, fetcher);
          assert.equal(entry.codec, 'alac');
          if (entry.codec !== 'alac') throw new Error('Expected indexed ALAC fixture');
          const indexMs = performance.now() - started;
          const probeCount = reads.length;
          const response = await decoder.createWavMediaResponse({
            entry, method: 'GET', rangeHeader: 'bytes=0-', corsHeaders: {}, fetcher,
          });
          const responseReadyMs = performance.now() - started;
          const reader = response.body!.getReader();
          const header = await reader.read();
          const wavHeaderReadyMs = performance.now() - started;
          assert.equal(header.value?.length, 44);
          const firstPcm = await reader.read();
          assert.ok(firstPcm.value?.length);
          const firstPcmMs = performance.now() - started;
          await reader.cancel();
          samples.push({
            fixture: fixture.name, profile: profile.name, run,
            indexMs, firstPcmMs, firstPcmBytes: firstPcm.value.length,
            compressedBytesForFirstWindow: reads.slice(probeCount).reduce((sum, read) => sum + read.bytes, 0),
            requestsToFirstPcm: reads.length,
            responseReadyMs, wavHeaderReadyMs, probeCount,
            probeBytes: reads.slice(0, probeCount).reduce((sum, read) => sum + read.bytes, 0),
            downloadedBytesToFirstPcm: reads.reduce((sum, read) => sum + read.bytes, 0),
            reads,
          });
        } finally {
          decoder.clear();
        }
      }
    }
  }
  await fs.writeFile(report, JSON.stringify({
    method: 'Fresh decoder manager per sample. In-memory range fetch returns a complete body after a fixed latency and byte-rate delay. There is no HTTP connection, header/TTFB split, or renderer.',
    profiles, samples,
  }, null, 2));
} finally {
  await fs.rm(temp, { recursive: true, force: true });
}
