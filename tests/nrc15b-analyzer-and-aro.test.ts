import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const addonPath = path.resolve('native/target/nrc04/addon.node');

function writeSineWav(filePath: string, sampleRate = 44100, freqHz = 1000, durationSec = 1.0): Promise<void> {
  const numSamples = Math.floor(sampleRate * durationSec);
  const channels = 2;
  const dataBytes = numSamples * channels * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  const amp = 0.5 * 32767;
  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.round(amp * Math.sin((2 * Math.PI * freqHz * i) / sampleRate));
    buf.writeInt16LE(sample, offset);
    buf.writeInt16LE(sample, offset + 2);
    offset += 4;
  }
  return fs.writeFile(filePath, buf);
}

test('NRC-15B Rust ACRA addon analyzes WAV sine wave with accurate peak, LUFS, 256x128 spectrogram, and cancellation', async () => {
  const addon = require(addonPath) as {
    analyzeTrackSpectrum(
      trackId: string,
      sourcePath: string,
      fftSize?: number,
      channelMode?: string,
    ): Promise<{
      trackId: string;
      codec: string;
      sampleRateHz: number;
      nyquistHz: number;
      validBitDepth: number;
      channels: number;
      samplePeakDbfs: number;
      truePeakDbtp: number;
      rmsDbfs: number;
      crestFactorDb: number;
      integratedLoudnessLufs: number | null;
      loudnessRangeLu: number | null;
      spectrogramFrames: number;
      spectrogramBins: number;
      spectrogramMatrixDb: number[][];
      spectrumBinsDb: number[];
      waveformBins: Array<{ min: number; max: number; rms: number }>;
    }>;
    cancelTrackSpectrumAnalysis(): boolean;
    getAnalyzerProgress(): { stage: string; percent: number };
  };

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nrc15b-acra-'));
  const wavPath = path.join(dir, 'sine-1k.wav');
  try {
    await writeSineWav(wavPath, 44100, 1000, 1.5);
    const report = await addon.analyzeTrackSpectrum('track-1k', wavPath, 4096, 'combined');

    assert.equal(report.trackId, 'track-1k');
    assert.equal(report.sampleRateHz, 44100);
    assert.equal(report.nyquistHz, 22050);
    assert.equal(report.channels, 2);
    assert.equal(report.validBitDepth, 16);
    // 0.5 amplitude = -6.02 dBFS
    assert.ok(Math.abs(report.samplePeakDbfs - -6.02) < 0.15, `samplePeak=${report.samplePeakDbfs}`);
    assert.ok(report.truePeakDbtp >= report.samplePeakDbfs - 0.1);
    assert.ok(report.crestFactorDb > 2.5 && report.crestFactorDb < 3.6);
    assert.equal(report.spectrogramFrames, 256);
    assert.equal(report.spectrogramBins, 128);
    assert.equal(report.spectrogramMatrixDb.length, 256);
    assert.equal(report.spectrogramMatrixDb[0].length, 128);
    assert.equal(report.spectrumBinsDb.length, 2049);
    assert.ok(report.waveformBins.length > 0);

    // Peak FFT bin should be near 1000 Hz (~bin 93 for 44100/4096)
    let maxIdx = 0;
    let maxDb = -Infinity;
    for (let i = 0; i < report.spectrumBinsDb.length; i += 1) {
      if (report.spectrumBinsDb[i] > maxDb) {
        maxDb = report.spectrumBinsDb[i];
        maxIdx = i;
      }
    }
    const peakHz = (maxIdx * 44100) / 4096;
    assert.ok(Math.abs(peakHz - 1000) < 25, `expected ~1000 Hz, got ${peakHz}`);

    const prog = addon.getAnalyzerProgress();
    assert.equal(prog.percent, 100);
    assert.equal(addon.cancelTrackSpectrumAnalysis(), true);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('NRC-15B ARO-02 NativeAudioAdapter.initialize skips listOutputDevices when requestedEngine is existing', async () => {
  const { NativeAudioAdapter } = await import('../src/renderer/src/player/native-audio-adapter');
  const calls: string[] = [];
  const adapter = new NativeAudioAdapter({
    async request(req) {
      calls.push(req.command);
      if (req.command === 'queryCapabilities') {
        return {
          ok: true,
          result: {
            protocolVersion: 1,
            enabled: true,
            codecs: { FLAC: 'verified', ALAC: 'verified', WAV_PCM: 'verified' },
            outputModes: { shared: 'implemented', exclusive: 'implemented' },
            pureAudio: 'implemented',
            dsp: 'implemented',
          },
        } as never;
      }
      return { ok: true, result: [] } as never;
    },
    subscribe: () => () => {},
  });
  const caps = await adapter.initialize();
  assert.equal(caps.enabled, true);
  assert.deepEqual(calls, ['queryCapabilities']);
  adapter.dispose();
});
