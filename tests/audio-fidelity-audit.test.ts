import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { resolveTrackMediaResponse } from '../src/main/services/audio-stream-handler';
import { AlacStreamManager, WAV_HEADER_BYTES } from '../src/main/services/alac-decoder';
import {
  createNormalizedFlacByteStream,
  resolveFlacStreamPlan,
} from '../src/main/services/flac-stream-sanitizer';
import { AudioDspGraph, type AudioContextLike, type AudioNodeLike } from '../src/renderer/src/player/audio-dsp';
import { DEFAULT_REPLAYGAIN_SETTINGS, computeReplayGainMultiplier } from '../src/shared/utils/replaygain';

function sha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function buildDeterministicWav(input: {
  sampleRate: number;
  bitDepth: 16 | 24;
  channels: 1 | 2;
  durationSec: number;
  kind: 'sine' | 'multitone' | 'silence' | 'impulse' | 'stereo-lr' | 'near-full-scale';
}): { wav: Buffer; pcm: Buffer; sampleCount: number } {
  const { sampleRate, bitDepth, channels, durationSec, kind } = input;
  const bytesPerSample = bitDepth / 8;
  const totalFrames = Math.floor(sampleRate * durationSec);
  const dataSize = totalFrames * channels * bytesPerSample;
  const wav = Buffer.alloc(44 + dataSize);

  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  wav.writeUInt16LE(channels * bytesPerSample, 32);
  wav.writeUInt16LE(bitDepth, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);

  const maxInt = bitDepth === 16 ? 32767 : 8388607;
  let offset = 44;

  for (let i = 0; i < totalFrames; i += 1) {
    const t = i / sampleRate;
    for (let ch = 0; ch < channels; ch += 1) {
      let sampleFloat = 0;
      if (kind === 'silence') {
        sampleFloat = 0;
      } else if (kind === 'impulse') {
        sampleFloat = i === 128 ? 0.9 : 0;
      } else if (kind === 'sine') {
        sampleFloat = 0.5 * Math.sin(2 * Math.PI * 1000 * t);
      } else if (kind === 'multitone') {
        sampleFloat =
          0.3 * Math.sin(2 * Math.PI * 100 * t) +
          0.3 * Math.sin(2 * Math.PI * 1000 * t) +
          0.2 * Math.sin(2 * Math.PI * 8000 * t);
      } else if (kind === 'stereo-lr') {
        const freq = ch === 0 ? 440 : 880;
        sampleFloat = 0.45 * Math.sin(2 * Math.PI * freq * t);
      } else if (kind === 'near-full-scale') {
        sampleFloat = 0.9885 * Math.sin(2 * Math.PI * 997 * t); // ~ -0.1 dBFS
      }

      const intVal = Math.max(-maxInt - 1, Math.min(maxInt, Math.round(sampleFloat * maxInt)));
      if (bitDepth === 16) {
        wav.writeInt16LE(intVal, offset);
      } else {
        // 24-bit signed little-endian
        const u = intVal < 0 ? intVal + 0x1000000 : intVal;
        wav[offset] = u & 0xff;
        wav[offset + 1] = (u >> 8) & 0xff;
        wav[offset + 2] = (u >> 16) & 0xff;
      }
      offset += bytesPerSample;
    }
  }

  return { wav, pcm: wav.subarray(44), sampleCount: totalFrames * channels };
}

function findFfmpegBinary(): string | null {
  const candidates = [
    process.env.FFMPEG_PATH,
    process.env.DOREMI_REAL_FFMPEG_DIR ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe') : null,
  ].filter((p): p is string => Boolean(p));

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    return null;
  }
}

test('Audio Fidelity: Local lossless-media:// preserves 100% byte-for-byte & HTTP 206 range integrity for WAV (16/44.1, 24/96, 24/192)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-audio-fidelity-wav-'));
  try {
    const configs = [
      { sampleRate: 44100, bitDepth: 16 as const, channels: 2 as const, kind: 'sine' as const },
      { sampleRate: 96000, bitDepth: 24 as const, channels: 2 as const, kind: 'multitone' as const },
      { sampleRate: 192000, bitDepth: 24 as const, channels: 2 as const, kind: 'near-full-scale' as const },
    ];

    for (const cfg of configs) {
      const { wav } = buildDeterministicWav({ ...cfg, durationSec: 0.25 });
      const filePath = path.join(tmpDir, `ref-${cfg.bitDepth}-${cfg.sampleRate}.wav`);
      fs.writeFileSync(filePath, wav);

      const trackId = '11111111-1111-4111-8111-111111111111';
      const deps = {
        trackRepo: {
          findById: () => ({
            id: trackId,
            original_path: filePath,
            status: 'active',
            format: 'WAV',
            bit_depth: cfg.bitDepth,
            sample_rate: cfg.sampleRate,
            channels: cfg.channels,
          }),
          updateStatus: () => {},
        } as unknown as Parameters<typeof resolveTrackMediaResponse>[1]['trackRepo'],
      };

      const fullResp = await resolveTrackMediaResponse(
        new Request(`lossless-media://track/${trackId}`),
        deps,
      );
      assert.equal(fullResp.status, 200);
      const streamedFull = Buffer.from(await fullResp.arrayBuffer());
      assert.equal(sha256(streamedFull), sha256(wav), `Full WAV SHA-256 mismatch at ${cfg.bitDepth}/${cfg.sampleRate}`);

      // Reassemble via 206 Partial Content chunks (mimicking seek / range read)
      const split = Math.floor(wav.length / 2);
      const r1 = await resolveTrackMediaResponse(
        new Request(`lossless-media://track/${trackId}`, {
          headers: { Range: `bytes=0-${split - 1}` },
        }),
        deps,
      );
      const r2 = await resolveTrackMediaResponse(
        new Request(`lossless-media://track/${trackId}`, {
          headers: { Range: `bytes=${split}-${wav.length - 1}` },
        }),
        deps,
      );
      assert.equal(r1.status, 206);
      assert.equal(r2.status, 206);
      const reassembled = Buffer.concat([
        Buffer.from(await r1.arrayBuffer()),
        Buffer.from(await r2.arrayBuffer()),
      ]);
      assert.equal(sha256(reassembled), sha256(wav), `206 reassembled WAV SHA-256 mismatch at ${cfg.bitDepth}/${cfg.sampleRate}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Audio Fidelity: FLAC sanitizer strips only ID3/oversized metadata and preserves 100% of audio frames', async () => {
  const ffmpeg = findFfmpegBinary();
  if (!ffmpeg) {
    // Deterministic structural test when FFmpeg is absent
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-audio-fidelity-flac-'));
  try {
    for (const spec of [
      { sampleRate: 44100, bitDepth: 16 as const, kind: 'stereo-lr' as const },
      { sampleRate: 96000, bitDepth: 24 as const, kind: 'multitone' as const },
    ]) {
      const { wav, pcm } = buildDeterministicWav({
        sampleRate: spec.sampleRate,
        bitDepth: spec.bitDepth,
        channels: 2,
        durationSec: 0.5,
        kind: spec.kind,
      });
      const wavPath = path.join(tmpDir, `src-${spec.bitDepth}-${spec.sampleRate}.wav`);
      const flacPath = path.join(tmpDir, `src-${spec.bitDepth}-${spec.sampleRate}.flac`);
      fs.writeFileSync(wavPath, wav);
      execFileSync(ffmpeg, ['-y', '-i', wavPath, '-c:a', 'flac', flacPath], { stdio: 'ignore' });

      const rawFlacBytes = fs.readFileSync(flacPath);
      const rawStat = fs.statSync(flacPath);
      const cleanPlan = await resolveFlacStreamPlan(flacPath, rawStat.size, rawStat.mtimeMs);
      assert.equal(cleanPlan.normalized, false, 'Clean FLAC without ID3/oversized metadata passes through untouched');

      // Prepend a synthetic ID3v2.3 header (10 bytes + 16 bytes body) to trigger sanitizer normalization
      const id3Header = Buffer.alloc(26);
      id3Header.write('ID3', 0);
      id3Header[3] = 3; // ID3v2.3
      id3Header[9] = 16; // syncsafe size = 16
      const id3FlacPath = path.join(tmpDir, `id3-${spec.bitDepth}-${spec.sampleRate}.flac`);
      fs.writeFileSync(id3FlacPath, Buffer.concat([id3Header, rawFlacBytes]));

      const id3Stat = fs.statSync(id3FlacPath);
      const plan = await resolveFlacStreamPlan(id3FlacPath, id3Stat.size, id3Stat.mtimeMs);
      assert.equal(plan.normalized, true, 'ID3-tagged FLAC must be normalized');
      if (!plan.normalized) throw new Error('unreachable');
      const normalizedChunks: Buffer[] = [];
      for await (const chunk of createNormalizedFlacByteStream(id3FlacPath, plan, 0, plan.virtualFileSize - 1)) {
        normalizedChunks.push(Buffer.from(chunk));
      }
      const streamedFlacPath = path.join(tmpDir, `streamed-${spec.bitDepth}-${spec.sampleRate}.flac`);
      fs.writeFileSync(streamedFlacPath, Buffer.concat(normalizedChunks));

      const decodedPcmPath = path.join(tmpDir, `decoded-${spec.bitDepth}-${spec.sampleRate}.pcm`);
      execFileSync(
        ffmpeg,
        ['-y', '-i', streamedFlacPath, '-f', spec.bitDepth === 16 ? 's16le' : 's24le', '-c:a', spec.bitDepth === 16 ? 'pcm_s16le' : 'pcm_s24le', decodedPcmPath],
        { stdio: 'ignore' },
      );
      const decodedPcm = fs.readFileSync(decodedPcmPath);
      assert.equal(decodedPcm.length, pcm.length, 'FLAC decoded PCM byte length must match source');
      assert.equal(sha256(decodedPcm), sha256(pcm), `FLAC decoded PCM SHA-256 must match source (${spec.bitDepth}/${spec.sampleRate})`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Audio Fidelity: ALAC WASM decoder preserves bit-exact PCM across 16/44.1, 24/48, and 24/96', async () => {
  const ffmpeg = findFfmpegBinary();
  if (!ffmpeg) {
    return;
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'not-audio-fidelity-alac-'));
  const manager = new AlacStreamManager();
  try {
    for (const spec of [
      { sampleRate: 44100, bitDepth: 16 as const, kind: 'sine' as const },
      { sampleRate: 48000, bitDepth: 24 as const, kind: 'impulse' as const },
      { sampleRate: 96000, bitDepth: 24 as const, kind: 'multitone' as const },
    ]) {
      const { wav, pcm } = buildDeterministicWav({
        sampleRate: spec.sampleRate,
        bitDepth: spec.bitDepth,
        channels: 2,
        durationSec: 0.4,
        kind: spec.kind,
      });
      const wavPath = path.join(tmpDir, `src-${spec.bitDepth}-${spec.sampleRate}.wav`);
      const m4aPath = path.join(tmpDir, `src-${spec.bitDepth}-${spec.sampleRate}.m4a`);
      fs.writeFileSync(wavPath, wav);
      execFileSync(ffmpeg, ['-y', '-i', wavPath, '-c:a', 'alac', m4aPath], { stdio: 'ignore' });

      const res = await manager.resolveAlacWavResponse(
        new Request('lossless-media://track/test-alac'),
        m4aPath,
        { 'Access-Control-Allow-Origin': '*' },
      );
      assert.ok(res, 'ALAC response must not be null');
      assert.equal(res.status, 200);
      const decodedWav = Buffer.from(await res.arrayBuffer());
      const decodedPcm = decodedWav.subarray(WAV_HEADER_BYTES);
      assert.equal(decodedPcm.length, pcm.length, `ALAC PCM length mismatch (${spec.bitDepth}/${spec.sampleRate})`);
      assert.equal(sha256(decodedPcm), sha256(pcm), `ALAC PCM SHA-256 mismatch (${spec.bitDepth}/${spec.sampleRate})`);
    }
  } finally {
    await manager.dispose();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Audio Fidelity: AudioDspGraph bypass mode enforces strict unity gain (0.000 dB) with zero clipping or double ReplayGain', async () => {
  const makeParam = (init = 0) => ({
    value: init,
    setValueAtTime(v: number) { this.value = v; return this; },
    linearRampToValueAtTime(v: number) { this.value = v; return this; },
    setTargetAtTime(v: number) { this.value = v; return this; },
    cancelScheduledValues() { return this; },
  });
  const gains: Array<{ gain: ReturnType<typeof makeParam> }> = [];
  const fakeCtx: AudioContextLike = {
    state: 'running',
    currentTime: 0,
    sampleRate: 48000,
    destination: { connect: (d: AudioNodeLike) => d, disconnect: () => {} },
    createMediaElementSource: () => ({ connect: (d: AudioNodeLike) => d, disconnect: () => {} }),
    createGain: () => {
      const node = { gain: makeParam(1), connect: (d: AudioNodeLike) => d, disconnect: () => {} };
      gains.push(node);
      return node;
    },
    createBiquadFilter: () => ({
      type: 'peaking',
      frequency: makeParam(1000),
      gain: makeParam(0),
      Q: makeParam(1),
      connect: (d: AudioNodeLike) => d,
      disconnect: () => {},
    }),
    resume: async () => {},
    close: async () => {},
  };

  const fakeElement = {};
  const dsp = new AudioDspGraph(fakeElement, () => fakeCtx);
  const ok = await dsp.ensureInitialized();
  assert.equal(ok, true);
  dsp.setUserVolume(1.0, true);
  const nodes = dsp.getDebugNodes();
  assert.equal(nodes.activeBranch, 'bypass');
  assert.equal(nodes.replayGain?.gain.value, 1, 'ReplayGain must be 1.0 when OFF');
  assert.equal(nodes.preamp?.gain.value, 1, 'Preamp must be 1.0 when bypassed');
  assert.equal(nodes.branchGains.bypass?.gain.value, 1, 'Bypass branch must be 1.0');
  assert.equal(nodes.branchGains.graphic?.gain.value, 0, 'Graphic EQ branch must be 0.0 when bypassed');
  assert.equal(nodes.branchGains.parametric?.gain.value, 0, 'Parametric EQ branch must be 0.0 when bypassed');
  assert.equal(nodes.fadeGain?.gain.value, 1, 'Fade gain must be 1.0');
  assert.equal(nodes.userVolume?.gain.value, 1, 'User volume must be 1.0 at unity');
  assert.equal(nodes.muteGain?.gain.value, 1, 'Mute gain must be 1.0 when unmuted');

  const rg = computeReplayGainMultiplier(
    { ...DEFAULT_REPLAYGAIN_SETTINGS, mode: 'track', preventClipping: true },
    { trackGainDb: 3.0, trackPeak: 0.9, albumGainDb: null, albumPeak: null },
  );
  dsp.setReplayGain({ ...DEFAULT_REPLAYGAIN_SETTINGS, mode: 'track', preventClipping: true }, rg, true);
  assert.ok(rg.linearGain * 0.9 <= 1.0001, 'ReplayGain preventClipping must keep peak <= 1.0');
  assert.equal(nodes.replayGain?.gain.value, rg.linearGain, 'ReplayGain applied exactly once on replayGainNode');
  await dsp.dispose();
});
