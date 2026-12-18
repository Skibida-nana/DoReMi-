import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  downsampleWaveformBins,
  extractTimeDomainWaveformBins,
} from '../src/renderer/src/utils/waveform-seek';
import { buildPlaybackErrorDetails } from '../src/renderer/src/player/playback-error';

test('UNIFIED-FIX5: extractTimeDomainWaveformBins + downsampleWaveformBins preserve quiet, silent, and loud passages', () => {
  const sampleRate = 4000;
  const totalSamples = sampleRate * 4; // 4 seconds: 1s quiet, 1s loud, 1s silence, 1s moderate
  const pcm = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i += 1) {
    const sec = Math.floor(i / sampleRate);
    const amp = sec === 0 ? 0.12 : sec === 1 ? 0.95 : sec === 2 ? 0.0 : 0.48;
    pcm[i] = amp * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
  }

  const rawBins = extractTimeDomainWaveformBins(pcm, 256);
  assert.equal(rawBins.length, 256);

  const bars = downsampleWaveformBins(rawBins, 72);
  assert.equal(bars.length, 72);
  for (const b of bars) {
    assert.ok(Number.isFinite(b) && b >= 0.12 && b <= 1.0);
  }

  const quietAvg = bars.slice(2, 16).reduce((a, b) => a + b, 0) / 14;
  const loudAvg = bars.slice(20, 34).reduce((a, b) => a + b, 0) / 14;
  const silenceAvg = bars.slice(38, 52).reduce((a, b) => a + b, 0) / 14;

  assert.ok(loudAvg > quietAvg + 0.45, `Expected loud (${loudAvg}) >> quiet (${quietAvg})`);
  assert.ok(quietAvg > silenceAvg + 0.05, `Expected quiet (${quietAvg}) > silence (${silenceAvg})`);
  assert.ok(silenceAvg <= 0.13, `Expected silence (${silenceAvg}) near floor 0.12`);
});

test('UNIFIED-FIX5: DEMUXER_ERROR_NO_SUPPORTED_STREAMS classifies as ERR_MEDIA_FORMAT_UNSUPPORTED rather than corrupt header', () => {
  const err = buildPlaybackErrorDetails({
    attemptId: 'pb-test',
    stage: 'runtime-media',
    mediaError: {
      code: 4,
      message: 'PipelineStatus::DEMUXER_ERROR_NO_SUPPORTED_STREAMS: FFmpegDemuxer: no supported streams',
    },
    track: {
      id: 'gdrive:acc1:file1',
      title: 'Test M4A',
      container: 'M4A',
      codec: null,
      original_path: 'gdrive://acc1/file1',
    } as unknown as import('../src/shared/types/track').TrackRecord,
  });
  assert.equal(err.code, 'ERR_MEDIA_FORMAT_UNSUPPORTED');
  assert.ok(!err.summary.includes('hỏng'));
});

test('UNIFIED-FIX5: M4A/ALAC cloud routing, moov codec probe, and UtilityProcess spawn guard are wired', () => {
  const cmsSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'main', 'services', 'cloud', 'cloud-media-service.ts'),
    'utf8',
  );
  assert.ok(cmsSrc.includes('RemoteAlacStreamManager'));
  assert.ok(cmsSrc.includes('resolveAlacWavResponse'));

  const clsSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'main', 'services', 'cloud', 'cloud-library-service.ts'),
    'utf8',
  );
  assert.ok(clsSrc.includes('scanMoovContainer'));

  const analyzerIpcSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'main', 'native', 'analyzer-ipc.ts'),
    'utf8',
  );
  assert.ok(analyzerIpcSrc.includes("ANALYZER_ADDON_UNAVAILABLE"));

  const bridgeSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'renderer', 'src', 'player', 'mini-player-bridge.ts'),
    'utf8',
  );
  assert.ok(bridgeSrc.includes('failedWaveformKeys'));
  assert.ok(bridgeSrc.includes('decodeTrackWaveformViaWebAudio'));
});
