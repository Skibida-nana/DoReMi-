import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

function resolveFfmpegPath(): string {
  const candidates = [
    process.env.FFMPEG_PATH,
    process.env.DOREMI_REAL_FFMPEG_DIR
      ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe')
      : undefined,
    'C:/Users/Admin/AppData/Local/Temp/not-final-audit-ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe',
  ].filter((v): v is string => Boolean(v));
  for (const c of candidates) {
    if (fsSync.existsSync(c)) return c;
  }
  throw new Error('FFmpeg binary not found');
}

function createToneWav(durationSec: number, sampleRate: number, bits: 16 | 24): Buffer {
  const channels = 2;
  const bps = bits / 8;
  const frames = Math.round(sampleRate * durationSec);
  const dataSize = frames * channels * bps;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * bps, 28);
  buf.writeUInt16LE(channels * bps, 32);
  buf.writeUInt16LE(bits, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  let off = 44;
  for (let i = 0; i < frames; i += 1) {
    const val = Math.sin((2 * Math.PI * 1000 * i) / sampleRate) * 0.5;
    for (let ch = 0; ch < channels; ch += 1) {
      if (bits === 16) {
        buf.writeInt16LE(Math.round(val * 32767), off);
      } else {
        const s24 = Math.round(val * 8388607);
        buf[off] = s24 & 0xff;
        buf[off + 1] = (s24 >> 8) & 0xff;
        buf[off + 2] = (s24 >> 16) & 0xff;
      }
      off += bps;
    }
  }
  return buf;
}

async function run() {
  const ffmpeg = resolveFfmpegPath();
  const acraExe = path.resolve('native/target/release/examples/acra_poc.exe');
  assert.ok(fsSync.existsSync(acraExe), `Missing ${acraExe}`);

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-acra-vs-ffmpeg-'));
  const reportPath = path.resolve('qa/logs/acra/native-vs-ffmpeg-benchmark.json');
  await fs.mkdir(path.dirname(reportPath), { recursive: true });

  try {
    const comparisons = [];
    for (const spec of [
      { name: '16bit_44100_10s', sampleRate: 44100, bits: 16 as const, durationSec: 10 },
      { name: '24bit_96000_10s', sampleRate: 96000, bits: 24 as const, durationSec: 10 },
    ]) {
      const wavIn = path.join(tempDir, `${spec.name}.wav`);
      await fs.writeFile(wavIn, createToneWav(spec.durationSec, spec.sampleRate, spec.bits));
      const inputBytes = (await fs.stat(wavIn)).size;

      // Native Rust WAV -> FLAC
      const nativeFlac = path.join(tempDir, `${spec.name}.native.flac`);
      const tNat0 = performance.now();
      const natOut = execFileSync(acraExe, ['convert', wavIn, nativeFlac], { encoding: 'utf8', windowsHide: true });
      const natWallMs = Number((performance.now() - tNat0).toFixed(2));
      const natParsed = JSON.parse(natOut.trim());
      const nativeFlacBytes = (await fs.stat(nativeFlac)).size;

      // FFmpeg WAV -> FLAC (compression_level 5)
      const ffFlac = path.join(tempDir, `${spec.name}.ffmpeg.flac`);
      const tFf0 = performance.now();
      execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', wavIn, '-c:a', 'flac', '-compression_level', '5', ffFlac], {
        windowsHide: true,
      });
      const ffWallMs = Number((performance.now() - tFf0).toFixed(2));
      const ffFlacBytes = (await fs.stat(ffFlac)).size;

      // Analyzer comparison: Native Rust vs FFmpeg ebur128
      const tAnaNat0 = performance.now();
      const anaOut = execFileSync(acraExe, ['analyze', wavIn], { encoding: 'utf8', windowsHide: true });
      const anaNatMs = Number((performance.now() - tAnaNat0).toFixed(2));
      const anaParsed = JSON.parse(anaOut);

      const tAnaFf0 = performance.now();
      const ffEbuRes = spawnSync(
        ffmpeg,
        ['-hide_banner', '-nostats', '-i', wavIn, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
        { encoding: 'utf8', windowsHide: true },
      );
      const anaFfMs = Number((performance.now() - tAnaFf0).toFixed(2));
      const ebuText = ffEbuRes.stderr ?? '';
      const iMatch = ebuText.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)\s+LUFS/);
      const tpMatch = ebuText.match(/True peak:\s+Peak:\s+(-?[\d.]+)\s+dBFS/);

      comparisons.push({
        fixture: spec.name,
        inputBytes,
        converter: {
          nativeRust: { wallMs: natWallMs, outputBytes: nativeFlacBytes, pcmVerified: natParsed.pcmVerified },
          ffmpeg9_1: { wallMs: ffWallMs, outputBytes: ffFlacBytes },
        },
        analyzer: {
          nativeRustMs: anaNatMs,
          ffmpegEbur128Ms: anaFfMs,
          nativeSamplePeakDbfs: anaParsed.signalMetrics.samplePeakDbfs,
          nativeTruePeakDbtp: anaParsed.signalMetrics.truePeakDbtp,
          ffmpegTruePeakDbtp: tpMatch ? Number(tpMatch[1]) : null,
          nativeRmsDbfs: anaParsed.signalMetrics.rmsDbfs,
          nativeIntegratedLufs: anaParsed.signalMetrics.integratedLoudnessLufs,
          ffmpegIntegratedLufs: iMatch ? Number(iMatch[1]) : null,
        },
      });
    }

    await fs.writeFile(
      reportPath,
      `${JSON.stringify({ benchmark: 'NRC-13-ACRA-Native-vs-FFmpeg', comparisons }, null, 2)}\n`,
      'utf8',
    );
    console.log(`Wrote comparison benchmark to ${reportPath}`);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
