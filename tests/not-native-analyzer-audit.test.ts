import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { downsampleWaveformBins } from '../src/renderer/src/utils/waveform-seek';

const require = createRequire(import.meta.url);
const addonPath = path.resolve('native/target/nrc04/addon.node');

interface NativeAnalyzerReport {
  trackId: string;
  sourcePath: string;
  sourceFileSizeBytes: number;
  codec: string;
  sampleRateHz: number;
  nyquistHz: number;
  validBitDepth: number;
  channels: number;
  totalFrames: number;
  durationSec: number;
  fftSize: number;
  channelMode: string;
  samplePeakDbfs: number;
  truePeakDbtp: number;
  rmsDbfs: number;
  crestFactorDb: number;
  integratedLoudnessLufs?: number | null;
  shortTermMaxLufs?: number | null;
  loudnessRangeLu?: number | null;
  dcOffsetPerChannel: number[];
  channelBalanceDb?: number | null;
  clippedSamples: number;
  clippedSegments: number;
  silenceDurationSec: number;
  bandwidthIndicator: string;
  waveformBins: Array<{ min: number; max: number; rms: number }>;
  spectrumBinsDb: number[];
  peakSpectrumBinsDb: number[];
  spectrogramFrames: number;
  spectrogramBins: number;
  spectrogramMatrixDb: number[][];
  cached: boolean;
}

interface NativeAddon {
  analyzeTrackSpectrum(
    trackId: string,
    sourcePath: string,
    fftSize?: number,
    channelMode?: string,
  ): Promise<NativeAnalyzerReport>;
  cancelTrackSpectrumAnalysis(): boolean;
  getAnalyzerProgress(): { stage: string; percent: number };
  getVersion(): string;
  getCapabilities(): { protocolVersion: number; maxPayloadBytes: number };
  ping(): boolean;
  checksum(bytes: Buffer): number;
  AudioTrack: unknown;
  AudioDevices: unknown;
  AudioResourcePolicy: unknown;
}

async function writeStereoSineWav(
  filePath: string,
  options: {
    sampleRate?: number;
    leftFreqHz?: number;
    rightFreqHz?: number;
    durationSec?: number;
    leftAmp?: number;
    rightAmp?: number;
  } = {},
): Promise<void> {
  const sampleRate = options.sampleRate ?? 44100;
  const leftFreqHz = options.leftFreqHz ?? 1000;
  const rightFreqHz = options.rightFreqHz ?? 4000;
  const durationSec = options.durationSec ?? 1.0;
  const leftAmp = options.leftAmp ?? 0.5;
  const rightAmp = options.rightAmp ?? 0.5;

  const numSamples = Math.floor(sampleRate * durationSec);
  const channels = 2;
  const dataBytes = numSamples * channels * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const l = Math.round(leftAmp * 32767 * Math.sin(2 * Math.PI * leftFreqHz * t));
    const r = Math.round(rightAmp * 32767 * Math.sin(2 * Math.PI * rightFreqHz * t));
    buf.writeInt16LE(l, offset);
    buf.writeInt16LE(r, offset + 2);
    offset += 4;
  }
  await fs.writeFile(filePath, buf);
}

function findPeakFrequencyHz(binsDb: number[], sampleRateHz: number, fftSize: number): number {
  let maxIdx = 0;
  let maxDb = -Infinity;
  for (let i = 0; i < binsDb.length; i += 1) {
    if (binsDb[i] > maxDb) {
      maxDb = binsDb[i];
      maxIdx = i;
    }
  }
  return (maxIdx * sampleRateHz) / fftSize;
}

test('Native Analyzer Audit 1: Export availability and end-to-end application wiring guard', () => {
  assert.ok(fsSync.existsSync(addonPath), `Expected built native addon at ${addonPath}`);
  const addon = require(addonPath) as NativeAddon;

  assert.equal(typeof addon.analyzeTrackSpectrum, 'function');
  assert.equal(typeof addon.cancelTrackSpectrumAnalysis, 'function');
  assert.equal(typeof addon.getAnalyzerProgress, 'function');
  assert.equal(typeof addon.getVersion, 'function');
  assert.equal(typeof addon.getCapabilities, 'function');
  assert.equal(typeof addon.ping, 'function');
  assert.equal(typeof addon.checksum, 'function');
  assert.equal(typeof addon.AudioTrack, 'function');
  assert.equal(typeof addon.AudioDevices, 'function');
  assert.equal(typeof addon.AudioResourcePolicy, 'function');
  assert.equal(addon.ping(), true);

  // Guard every link in the application integration chain against silent dead-code regression
  const channelsSrc = fsSync.readFileSync(path.resolve('src/shared/contracts/channels.ts'), 'utf8');
  assert.ok(channelsSrc.includes("AUDIO_ANALYZE_SPECTRUM: 'audio:analyze-spectrum'"));
  assert.ok(channelsSrc.includes("AUDIO_ANALYZE_CANCEL: 'audio:analyze-cancel'"));
  assert.ok(channelsSrc.includes("AUDIO_ANALYZE_PROGRESS: 'audio:analyze-progress'"));

  const preloadSrc = fsSync.readFileSync(path.resolve('src/preload/index.ts'), 'utf8');
  assert.ok(preloadSrc.includes('analyzeTrackSpectrum:'));
  assert.ok(preloadSrc.includes('cancelTrackSpectrumAnalysis:'));
  assert.ok(preloadSrc.includes('onAudioAnalyzeProgress:'));

  const regIpcSrc = fsSync.readFileSync(path.resolve('src/main/ipc/register-ipc.ts'), 'utf8');
  assert.ok(regIpcSrc.includes('registerAudioAnalyzerIpc('));

  const analyzerIpcSrc = fsSync.readFileSync(path.resolve('src/main/native/analyzer-ipc.ts'), 'utf8');
  assert.ok(analyzerIpcSrc.includes('activeJob.cacheFile === cacheFile'), 'IPC must coalesce identical concurrent requests');

  const workerSrc = fsSync.readFileSync(path.resolve('src/main/native/analyzer-worker.ts'), 'utf8');
  assert.ok(!workerSrc.includes('ANALYZER_BUSY'), 'Worker must serialize superseding requests instead of failing with ANALYZER_BUSY');
  assert.ok(workerSrc.includes('normalizeNullableReportFields'));

  for (const consumerRel of [
    'src/renderer/src/components/AudioSpectrumAnalyzerModal.tsx',
    'src/renderer/src/components/HybridWaveformSeekBar.tsx',
    'src/renderer/src/utils/use-track-waveform.ts',
    'src/renderer/src/player/mini-player-bridge.ts',
  ]) {
    const src = fsSync.readFileSync(path.resolve(consumerRel), 'utf8');
    assert.ok(src.includes('analyzeTrackSpectrum'), `${consumerRel} must stay connected to analyzeTrackSpectrum`);
  }
});

test('Native Analyzer Audit 2: Full result conversion, waveform/spectrum contract, and repeated channel/FFT analysis', async () => {
  const addon = require(addonPath) as NativeAddon;
  addon.cancelTrackSpectrumAnalysis();
  assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'not-analyzer-contract-'));
  const stereoPath = path.join(dir, 'stereo-1k-left-5k-right.wav');
  try {
    // 3.2s stereo WAV so BS.1770 short-term (3.0s) and LRA are also populated
    await writeStereoSineWav(stereoPath, {
      sampleRate: 48000,
      leftFreqHz: 1000,
      rightFreqHz: 5000,
      durationSec: 3.2,
      leftAmp: 0.5,
      rightAmp: 0.25,
    });

    const leftReport = await addon.analyzeTrackSpectrum('trk-stereo', stereoPath, 2048, 'left');
    assert.equal(leftReport.trackId, 'trk-stereo');
    assert.equal(leftReport.codec, 'wav-pcm');
    assert.equal(leftReport.sampleRateHz, 48000);
    assert.equal(leftReport.nyquistHz, 24000);
    assert.equal(leftReport.validBitDepth, 16);
    assert.equal(leftReport.channels, 2);
    assert.equal(leftReport.fftSize, 2048);
    assert.equal(leftReport.channelMode, 'left');
    assert.equal(leftReport.cached, false);
    assert.equal(leftReport.spectrumBinsDb.length, 1025);
    assert.equal(leftReport.peakSpectrumBinsDb.length, 1025);
    assert.equal(leftReport.spectrogramFrames, 256);
    assert.equal(leftReport.spectrogramBins, 128);
    assert.equal(leftReport.spectrogramMatrixDb.length, 256);
    assert.equal(leftReport.spectrogramMatrixDb[0].length, 128);
    assert.equal(leftReport.dcOffsetPerChannel.length, 2);
    assert.ok(typeof leftReport.integratedLoudnessLufs === 'number' && Number.isFinite(leftReport.integratedLoudnessLufs));
    assert.ok(typeof leftReport.shortTermMaxLufs === 'number' && Number.isFinite(leftReport.shortTermMaxLufs));
    assert.ok(typeof leftReport.channelBalanceDb === 'number' && leftReport.channelBalanceDb > 5.5);

    // Waveform contract & HybridWaveformSeekBar / Focus Vinyl downsampling compatibility
    assert.equal(leftReport.waveformBins.length, 256);
    for (const bin of leftReport.waveformBins) {
      assert.ok(Number.isFinite(bin.min) && bin.min >= -1 && bin.min <= 1);
      assert.ok(Number.isFinite(bin.max) && bin.max >= -1 && bin.max <= 1);
      assert.ok(bin.min <= bin.max);
      assert.ok(Number.isFinite(bin.rms) && bin.rms >= 0 && bin.rms <= 1);
    }
    const downsampled = downsampleWaveformBins(leftReport.waveformBins, 72);
    assert.equal(downsampled.length, 72);
    assert.ok(downsampled.every((v) => Number.isFinite(v) && v >= 0.12 && v <= 1.0));

    // Spectrum & peak spectrum contract
    for (let i = 0; i < leftReport.spectrumBinsDb.length; i += 1) {
      const avg = leftReport.spectrumBinsDb[i];
      const peak = leftReport.peakSpectrumBinsDb[i];
      assert.ok(Number.isFinite(avg) && avg >= -120 && avg <= 6);
      assert.ok(Number.isFinite(peak) && peak >= -120 && peak <= 6);
      assert.ok(peak >= avg - 1e-6);
    }
    const leftPeakHz = findPeakFrequencyHz(leftReport.spectrumBinsDb, 48000, 2048);
    assert.ok(Math.abs(leftPeakHz - 1000) < 35, `Expected ~1000 Hz on left channel, got ${leftPeakHz}`);

    // Repeated analysis on Right channel with 4096 FFT
    const rightReport = await addon.analyzeTrackSpectrum('trk-stereo', stereoPath, 4096, 'right');
    assert.equal(rightReport.fftSize, 4096);
    assert.equal(rightReport.channelMode, 'right');
    assert.equal(rightReport.spectrumBinsDb.length, 2049);
    const rightPeakHz = findPeakFrequencyHz(rightReport.spectrumBinsDb, 48000, 4096);
    assert.ok(Math.abs(rightPeakHz - 5000) < 25, `Expected ~5000 Hz on right channel, got ${rightPeakHz}`);

    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'done', percent: 100 });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('Native Analyzer Audit 3: Empty input, unsupported format, missing file, and state reset', async () => {
  const addon = require(addonPath) as NativeAddon;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'not-analyzer-errors-'));
  try {
    // 1. Empty path
    await assert.rejects(
      () => addon.analyzeTrackSpectrum('err-empty-path', '', 4096, 'combined'),
      /empty/i,
    );
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

    // 2. Empty 0-byte file
    const zeroPath = path.join(dir, 'empty.wav');
    await fs.writeFile(zeroPath, Buffer.alloc(0));
    await assert.rejects(
      () => addon.analyzeTrackSpectrum('err-zero', zeroPath, 4096, 'combined'),
      /0 bytes/i,
    );
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

    // 3. Valid 44-byte WAV header with 0 audio frames (empty PCM payload)
    const zeroFrameWav = path.join(dir, 'zero-frames.wav');
    await writeStereoSineWav(zeroFrameWav, { durationSec: 0 });
    try {
      const rep = await addon.analyzeTrackSpectrum('zero-frames', zeroFrameWav, 1024, 'combined');
      assert.equal(rep.totalFrames, 0);
      assert.ok(rep.spectrumBinsDb.every((v) => Number.isFinite(v)));
    } catch (err) {
      assert.ok(err instanceof Error);
      assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });
    }

    // 4. Unsupported format (.mp3 / invalid bytes)
    const unsupportedPath = path.join(dir, 'fake.mp3');
    await fs.writeFile(unsupportedPath, Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00UNSUPPORTED_PAYLOAD'));
    await assert.rejects(
      () => addon.analyzeTrackSpectrum('err-unsupported', unsupportedPath, 4096, 'combined'),
      /Analysis failed|Unsupported/i,
    );
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

    // 5. Missing file
    await assert.rejects(
      () => addon.analyzeTrackSpectrum('err-missing', path.join(dir, 'does-not-exist.flac'), 4096, 'combined'),
      /not found/i,
    );
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

    // 6. Immediate recovery on valid WAV after errors
    const validWav = path.join(dir, 'recover.wav');
    await writeStereoSineWav(validWav, { durationSec: 0.25, leftFreqHz: 2000, rightFreqHz: 2000 });
    const recovered = await addon.analyzeTrackSpectrum('ok-recover', validWav, 2048, 'combined');
    assert.equal(recovered.trackId, 'ok-recover');
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'done', percent: 100 });
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('Native Analyzer Audit 4: Progress reporting, immediate/mid-flight cancellation, and concurrent analyses', async () => {
  const addon = require(addonPath) as NativeAddon;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'not-analyzer-concurrency-'));
  try {
    const longWav = path.join(dir, 'long-8s.wav');
    const shortWavA = path.join(dir, 'conc-a.wav');
    const shortWavB = path.join(dir, 'conc-b.wav');
    await writeStereoSineWav(longWav, { sampleRate: 96000, durationSec: 6.0, leftFreqHz: 1200, rightFreqHz: 1200 });
    await writeStereoSineWav(shortWavA, { sampleRate: 44100, durationSec: 0.8, leftFreqHz: 700, rightFreqHz: 700 });
    await writeStereoSineWav(shortWavB, { sampleRate: 44100, durationSec: 0.8, leftFreqHz: 3500, rightFreqHz: 3500 });

    // 1. Immediate cancellation right after queuing (race regression test)
    const immediatePromise = addon.analyzeTrackSpectrum('cancel-immediate', longWav, 8192, 'combined');
    assert.equal(addon.cancelTrackSpectrumAnalysis(), true);
    await assert.rejects(() => immediatePromise, /ANALYSIS_CANCELLED/);
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'idle', percent: 0 });

    // 2. Cancel Task 1 and IMMEDIATELY start Task 2 without waiting for Task 1 unwind
    const supersededPromise = addon.analyzeTrackSpectrum('superseded', longWav, 8192, 'combined');
    const seenStages = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      const p = addon.getAnalyzerProgress();
      seenStages.add(p.stage);
      if (p.percent >= 5 && p.stage !== 'starting' && p.stage !== 'idle') break;
      await new Promise((r) => setTimeout(r, 2));
    }
    addon.cancelTrackSpectrumAnalysis();
    const replacementPromise = addon.analyzeTrackSpectrum('replacement', shortWavB, 2048, 'combined');

    await assert.rejects(() => supersededPromise, /ANALYSIS_CANCELLED/);
    const replacementReport = await replacementPromise;
    assert.equal(replacementReport.trackId, 'replacement');
    const peakB = findPeakFrequencyHz(replacementReport.spectrumBinsDb, 44100, 2048);
    assert.ok(Math.abs(peakB - 3500) < 35, `Expected ~3500 Hz, got ${peakB}`);
    assert.deepEqual(addon.getAnalyzerProgress(), { stage: 'done', percent: 100 });

    // 3. True concurrent analysis via Promise.all
    const [repA, repB] = await Promise.all([
      addon.analyzeTrackSpectrum('parallel-a', shortWavA, 2048, 'combined'),
      addon.analyzeTrackSpectrum('parallel-b', shortWavB, 4096, 'combined'),
    ]);
    assert.equal(repA.trackId, 'parallel-a');
    assert.equal(repB.trackId, 'parallel-b');
    assert.ok(Math.abs(findPeakFrequencyHz(repA.spectrumBinsDb, 44100, 2048) - 700) < 35);
    assert.ok(Math.abs(findPeakFrequencyHz(repB.spectrumBinsDb, 44100, 4096) - 3500) < 25);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
