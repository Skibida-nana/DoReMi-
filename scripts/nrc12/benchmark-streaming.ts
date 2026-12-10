import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { ConnectAudioStreamingService } from '../../src/main/services/connect/audio-streaming-service';
import type { SharedFilesystemGuard } from '../../src/main/services/connect/filesystem-guard';
import { ResourceBudgetManager } from '../../src/main/services/connect/resource-budget';
import {
  RemoteAlacStreamManager,
  type RemoteByteRangeFetcher,
} from '../../src/main/services/connect/remote-alac-decoder';
import {
  REMOTE_BUFFER_BLOCK_BYTES,
  RemotePlaybackBuffer,
  validateCacheableAudioRange,
} from '../../src/main/services/connect/remote-playback-buffer';

interface NetworkProfile {
  name: 'fast-lan' | 'fast-remote' | 'restricted-remote';
  rttMs: number;
  bytesPerSecond: number;
}

const PROFILES: NetworkProfile[] = [
  { name: 'fast-lan', rttMs: 2, bytesPerSecond: 50 * 1024 * 1024 },
  { name: 'fast-remote', rttMs: 30, bytesPerSecond: 5 * 1024 * 1024 },
  { name: 'restricted-remote', rttMs: 150, bytesPerSecond: 384 * 1024 },
];

function resolveFfmpegPath(): string {
  const candidates = [
    process.env.FFMPEG_PATH,
    process.env.DOREMI_REAL_FFMPEG_DIR
      ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe')
      : undefined,
    'C:/Users/Admin/AppData/Local/Temp/not-final-audit-ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe',
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('FFmpeg binary not found. Set FFMPEG_PATH or DOREMI_REAL_FFMPEG_DIR.');
}

function sha256(buf: Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function createToneWavBuffer(durationSec: number, sampleRate: number, bits: 16 | 24): Buffer {
  const channels = 2;
  const bytesPerSample = bits / 8;
  const frameCount = Math.round(sampleRate * durationSec);
  const dataSize = frameCount * channels * bytesPerSample;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buf.writeUInt16LE(channels * bytesPerSample, 32);
  buf.writeUInt16LE(bits, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  let off = 44;
  for (let i = 0; i < frameCount; i += 1) {
    const val = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 12000);
    for (let ch = 0; ch < channels; ch += 1) {
      if (bits === 16) {
        buf.writeInt16LE(val, off);
      } else {
        const s24 = val << 8;
        buf[off] = s24 & 0xff;
        buf[off + 1] = (s24 >> 8) & 0xff;
        buf[off + 2] = (s24 >> 16) & 0xff;
      }
      off += bytesPerSample;
    }
  }
  return buf;
}

async function httpRangeRequest(
  baseUrl: string,
  trackId: string,
  start: number,
  end: number,
  profile: NetworkProfile,
  intent: string,
  signal?: AbortSignal,
): Promise<{
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  elapsedMs: number;
}> {
  const t0 = performance.now();
  await delay(profile.rttMs, undefined, { signal });
  const rangeHeader = `bytes=${start}-${end}`;
  const res = await fetch(`${baseUrl}/stream/${encodeURIComponent(trackId)}`, {
    method: 'GET',
    headers: {
      range: rangeHeader,
      'x-doremi-stream-intent': intent,
    },
    signal,
  });
  const body = Buffer.from(await res.arrayBuffer());
  const transferMs = (body.length * 1000) / profile.bytesPerSecond;
  if (transferMs >= 1) {
    await delay(transferMs, undefined, { signal });
  }
  const headers: Record<string, string> = {};
  res.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });
  return {
    status: res.status,
    headers,
    body,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}

async function runBenchmark() {
  const ffmpeg = resolveFfmpegPath();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-isde-bench-'));
  const reportPath = path.resolve(process.argv[2] ?? 'qa/logs/isde/streaming-benchmark.json');
  await fs.mkdir(path.dirname(reportPath), { recursive: true });

  const cpuStart = process.cpuUsage();
  const memStart = process.memoryUsage();
  const wallStart = performance.now();

  try {
    const wav24_96 = path.join(tempDir, 'src-24-96.wav');
    const wav24_48 = path.join(tempDir, 'src-24-48.wav');
    await fs.writeFile(wav24_96, createToneWavBuffer(6, 96000, 24));
    await fs.writeFile(wav24_48, createToneWavBuffer(6, 48000, 24));

    const flacPath = path.join(tempDir, 'track-24-96.flac');
    const alacFrontPath = path.join(tempDir, 'track-24-48-front.m4a');
    const alacTailPath = path.join(tempDir, 'track-24-48-tail.m4a');

    execFileSync(
      ffmpeg,
      ['-v', 'error', '-y', '-i', wav24_96, '-c:a', 'flac', '-compression_level', '5', flacPath],
      { windowsHide: true },
    );
    execFileSync(
      ffmpeg,
      [
        '-v', 'error', '-y', '-i', wav24_48,
        '-c:a', 'alac', '-sample_fmt', 's32p', '-bits_per_raw_sample', '24',
        '-movflags', '+faststart', alacFrontPath,
      ],
      { windowsHide: true },
    );
    execFileSync(
      ffmpeg,
      [
        '-v', 'error', '-y', '-i', wav24_48,
        '-c:a', 'alac', '-sample_fmt', 's32p', '-bits_per_raw_sample', '24',
        alacTailPath,
      ],
      { windowsHide: true },
    );

    const trackMap = new Map<string, { filePath: string; mime: string; bytes: Buffer; sha256: string; revision: string }>();
    for (const [id, filePath, mime] of [
      ['flac-24-96', flacPath, 'audio/flac'],
      ['alac-front', alacFrontPath, 'audio/mp4'],
      ['alac-tail', alacTailPath, 'audio/mp4'],
    ] as const) {
      const bytes = await fs.readFile(filePath);
      const stat = await fs.stat(filePath);
      trackMap.set(id, {
        filePath,
        mime,
        bytes,
        sha256: sha256(bytes),
        revision: `${stat.size}:${Math.trunc(stat.mtimeMs)}`,
      });
    }

    const budget = new ResourceBudgetManager({
      maxActiveClients: 4,
      maxRequestsPerDevice: 8,
      maxGlobalRequests: 16,
    });
    const fsGuard = {
      resolveAuthorizedAudioFile: async (trackId: string) => {
        const entry = trackMap.get(trackId);
        if (!entry) {
          return { ok: false, status: 404, code: 'TRACK_NOT_FOUND', message: 'Not found' };
        }
        const stat = await fs.stat(entry.filePath);
        const handle = await fs.open(entry.filePath, 'r');
        return {
          ok: true,
          trackId,
          track: { id: trackId },
          rootId: 'bench-root',
          realPath: entry.filePath,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
          handle,
        };
      },
    } as unknown as SharedFilesystemGuard;

    const streamingService = new ConnectAudioStreamingService({ fsGuard, budget });

    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const trackId = decodeURIComponent(url.pathname.replace(/^\/stream\//, ''));
      await streamingService.handleStreamRequest({
        req,
        res,
        deviceId: 'isde-bench-client',
        deviceName: 'ISDE Lab Client',
        trackId,
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind loopback HTTP server');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const profileResults: Record<string, unknown> = {};

      for (const profile of PROFILES) {
        // 1) FLAC 24/96 first block + seek + full-file parity
        const flacMeta = trackMap.get('flac-24-96')!;
        const remoteBuffer = new RemotePlaybackBuffer();
        const tFlacStart = performance.now();
        const firstBlock = await httpRangeRequest(
          baseUrl,
          'flac-24-96',
          0,
          Math.min(REMOTE_BUFFER_BLOCK_BYTES - 1, flacMeta.bytes.length - 1),
          profile,
          'playback',
        );
        const validatedFirst = validateCacheableAudioRange(
          firstBlock.status,
          firstBlock.headers,
          `bytes=0-${Math.min(REMOTE_BUFFER_BLOCK_BYTES - 1, flacMeta.bytes.length - 1)}`,
        );
        assert.ok(validatedFirst, 'FLAC first block must pass cache validation');
        const flacFirstBlockMs = Number((performance.now() - tFlacStart).toFixed(2));

        // Seed full file via 256 KiB managed blocks to test seek hit & byte parity
        const chunks: Buffer[] = [];
        let sampleRangeMeta: NonNullable<ReturnType<typeof validateCacheableAudioRange>> | null = null;
        for (let offset = 0; offset < flacMeta.bytes.length; offset += REMOTE_BUFFER_BLOCK_BYTES) {
          const end = Math.min(offset + REMOTE_BUFFER_BLOCK_BYTES - 1, flacMeta.bytes.length - 1);
          const r = await httpRangeRequest(baseUrl, 'flac-24-96', offset, end, profile, 'playback');
          const v = validateCacheableAudioRange(r.status, r.headers, `bytes=${offset}-${end}`);
          assert.ok(v, 'Range must be cacheable');
          sampleRangeMeta = v;
          const cap = remoteBuffer.capture('flac-24-96', v);
          assert.ok(cap, 'Capture must be accepted');
          cap.append(r.body);
          cap.finish(true);
          chunks.push(r.body);
        }
        const reassembled = Buffer.concat(chunks);
        assert.equal(sha256(reassembled), flacMeta.sha256, 'FLAC full-file SHA-256 must match source');

        // Cached seek latency check
        const seekOffset = Math.floor(flacMeta.bytes.length * 0.5);
        const seekEnd = Math.min(seekOffset + 65535, flacMeta.bytes.length - 1);
        assert.ok(sampleRangeMeta);
        const tSeekCached = performance.now();
        const cachedStream = remoteBuffer.read('flac-24-96', {
          ...sampleRangeMeta,
          start: seekOffset,
          end: seekEnd,
        });
        assert.ok(cachedStream, 'Expected cached hit on seek');
        const cachedReader = cachedStream.getReader();
        const cachedParts: Uint8Array[] = [];
        while (true) {
          const next = await cachedReader.read();
          if (next.done) break;
          cachedParts.push(next.value);
        }
        assert.equal(Buffer.concat(cachedParts).length, seekEnd - seekOffset + 1);
        const flacCachedSeekMs = Number((performance.now() - tSeekCached).toFixed(2));
        const bufStats = remoteBuffer.snapshot();
        remoteBuffer.clear();

        // 2) ALAC Front & Tail moov through real HTTP Range + RemoteAlacStreamManager
        const alacBench: Record<string, unknown> = {};
        for (const trackId of ['alac-front', 'alac-tail'] as const) {
          const alacManager = new RemoteAlacStreamManager();
          let rangeRequests = 0;
          let rangeBytes = 0;
          const fetcher: RemoteByteRangeFetcher = async (s, e, signal) => {
            const r = await httpRangeRequest(baseUrl, trackId, s, e, profile, 'playback', signal);
            rangeRequests += 1;
            rangeBytes += r.body.length;
            const cr = r.headers['content-range'];
            const totalMatch = cr?.match(/\/(\d+)$/);
            const totalSize = totalMatch ? Number(totalMatch[1]) : r.body.length;
            return {
              status: r.status,
              totalSize,
              buffer: r.body,
              revision: r.headers['x-doremi-source-revision'] ?? null,
              etag: r.headers.etag ?? null,
            };
          };

          const t0 = performance.now();
          const entry = await alacManager.resolveEntry(trackId, fetcher);
          assert.equal(entry.codec, 'alac');
          if (entry.codec !== 'alac') throw new Error('Expected ALAC entry');
          const indexMs = Number((performance.now() - t0).toFixed(2));
          const probeRequests = rangeRequests;
          const probeBytes = rangeBytes;

          const res = await alacManager.createWavMediaResponse({
            entry,
            method: 'GET',
            rangeHeader: 'bytes=0-',
            corsHeaders: {},
            fetcher,
          });
          const reader = res.body!.getReader();
          const hdrChunk = await reader.read();
          assert.equal(hdrChunk.value?.length, 44);
          const pcmChunk = await reader.read();
          assert.ok(pcmChunk.value && pcmChunk.value.length > 0);
          const firstPcmMs = Number((performance.now() - t0).toFixed(2));
          await reader.cancel();

          // Seek to 50% PCM offset
          const midOffset = 44 + Math.floor((entry.dataSize / 2) / entry.blockAlign) * entry.blockAlign;
          const tSeek = performance.now();
          const seekRes = await alacManager.createWavMediaResponse({
            entry,
            method: 'GET',
            rangeHeader: `bytes=${midOffset}-`,
            corsHeaders: {},
            fetcher,
          });
          const seekReader = seekRes.body!.getReader();
          const seekChunk = await seekReader.read();
          assert.ok(seekChunk.value && seekChunk.value.length > 0);
          const seekFirstPcmMs = Number((performance.now() - tSeek).toFixed(2));
          await seekReader.cancel();
          alacManager.clear();

          alacBench[trackId] = {
            indexMs,
            probeRequests,
            probeBytes,
            firstPcmMs,
            firstPcmBytes: pcmChunk.value.length,
            seekFirstPcmMs,
            totalRequests: rangeRequests,
            totalBytes: rangeBytes,
          };
        }

        // 3) Warmup track-switch simulation (ALAC tail moov)
        const warmManager = new RemoteAlacStreamManager();
        const makeAlacFetcher = (trackId: string, intent: string): RemoteByteRangeFetcher => async (s, e, signal) => {
          const r = await httpRangeRequest(baseUrl, trackId, s, e, profile, intent, signal);
          if (r.status !== 200 && r.status !== 206) {
            throw new Error(`HTTP ${r.status} for ${trackId} (${intent})`);
          }
          const cr = r.headers['content-range'];
          const totalMatch = cr?.match(/\/(\d+)$/);
          return {
            status: r.status,
            totalSize: totalMatch ? Number(totalMatch[1]) : r.body.length,
            buffer: r.body,
            revision: r.headers['x-doremi-source-revision'] ?? null,
            etag: r.headers.etag ?? null,
          };
        };
        let warmed = false;
        try {
          warmed = await warmManager.warmup(
            'alac-tail',
            makeAlacFetcher('alac-tail', 'warmup'),
            new AbortController().signal,
          );
        } catch {
          warmed = false;
        }
        const playbackWarmFetcher = makeAlacFetcher('alac-tail', 'playback');
        const tSwitchStart = performance.now();
        const warmEntry = await warmManager.resolveEntry('alac-tail', playbackWarmFetcher);
        assert.equal(warmEntry.codec, 'alac');
        if (warmEntry.codec === 'alac') {
          const switchRes = await warmManager.createWavMediaResponse({
            entry: warmEntry,
            method: 'GET',
            rangeHeader: 'bytes=0-',
            corsHeaders: {},
            fetcher: playbackWarmFetcher,
          });
          const swReader = switchRes.body!.getReader();
          await swReader.read(); // 44B WAV header
          const firstWarmPcm = await swReader.read();
          assert.ok(firstWarmPcm.value && firstWarmPcm.value.length > 0);
          await swReader.cancel();
        }
        const warmSwitchFirstPcmMs = Number((performance.now() - tSwitchStart).toFixed(2));
        warmManager.clear();

        profileResults[profile.name] = {
          rttMs: profile.rttMs,
          bandwidthBytesPerSec: profile.bytesPerSecond,
          flac24_96: {
            fileBytes: flacMeta.bytes.length,
            firstBlockMs: flacFirstBlockMs,
            cachedSeekMs: flacCachedSeekMs,
            sha256Match: true,
            bufferHits: bufStats.cacheHitCount,
            bufferMisses: bufStats.cacheMissCount,
            peakManagedBytes: bufStats.peakManagedBytes,
          },
          alac24_48: alacBench,
          warmed,
          warmSwitchFirstPcmMs,
        };
      }

      // 4) LAN <-> Remote handover byte integrity
      const handoverTrack = trackMap.get('flac-24-96')!;
      const splitPoint = Math.floor(handoverTrack.bytes.length / 2);
      const partLan = await httpRangeRequest(baseUrl, 'flac-24-96', 0, splitPoint - 1, PROFILES[0], 'playback');
      const partRemote = await httpRangeRequest(
        baseUrl,
        'flac-24-96',
        splitPoint,
        handoverTrack.bytes.length - 1,
        PROFILES[1],
        'recovery',
      );
      assert.equal(
        partLan.headers['x-doremi-source-revision'],
        partRemote.headers['x-doremi-source-revision'],
      );
      const handoverCombined = Buffer.concat([partLan.body, partRemote.body]);
      const handoverShaMatch = sha256(handoverCombined) === handoverTrack.sha256;
      assert.ok(handoverShaMatch, 'LAN->Remote handover bytes must match source SHA-256');

      const cpuDelta = process.cpuUsage(cpuStart);
      const memEnd = process.memoryUsage();
      const totalWallMs = Number((performance.now() - wallStart).toFixed(2));

      const report = {
        benchmark: 'ISDE-NRC12-Loopback-Streaming',
        executedAt: new Date().toISOString(),
        environment: 'loopback-simulated-rtt-shaping',
        tracks: {
          flac24_96Bytes: trackMap.get('flac-24-96')!.bytes.length,
          alacFrontBytes: trackMap.get('alac-front')!.bytes.length,
          alacTailBytes: trackMap.get('alac-tail')!.bytes.length,
        },
        profiles: profileResults,
        handover: {
          splitPoint,
          sourceRevision: partLan.headers['x-doremi-source-revision'],
          sha256Match: handoverShaMatch,
        },
        processMetrics: {
          totalWallMs,
          cpuUserMs: Number((cpuDelta.user / 1000).toFixed(2)),
          cpuSystemMs: Number((cpuDelta.system / 1000).toFixed(2)),
          rssBeforeBytes: memStart.rss,
          rssAfterBytes: memEnd.rss,
          heapUsedBeforeBytes: memStart.heapUsed,
          heapUsedAfterBytes: memEnd.heapUsed,
        },
      };

      await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
      console.log(`ISDE benchmark written to ${reportPath} (wall=${totalWallMs}ms, handoverShaMatch=${handoverShaMatch})`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
