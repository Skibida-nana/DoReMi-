import test from 'node:test';
import assert from 'node:assert/strict';

import { parseLyricsAuto } from '../src/shared/utils/lyrics-parser.js';
import {
  normalizeNvePreferences,
  updateModeNvePreferences,
} from '../src/renderer/src/utils/presentation-lifecycle.js';
import {
  computeAdaptiveWaveformBarCount,
  resampleWaveformPeakPreserving,
  normalizeWaveformPeaks,
} from '../src/renderer/src/utils/waveform-seek.js';
import { sampleInterpolatedSpectrumBar } from '../src/renderer/src/utils/audio-telemetry.js';
import { computeVinylTonearmGeometry } from '../src/renderer/src/utils/vinyl-geometry.js';

test('WIN-UI-01: Standard LRC strips metadata tags and sorts timestamps', () => {
  const raw = [
    '[ti:Đêm Đô Thị]',
    '[ar:NỐT Test Artist]',
    '[al:Album Test]',
    '[by:Lyricist]',
    '[offset:0]',
    '[00:12.50]Dòng thứ hai',
    '[00:05.00]Dòng đầu tiên',
  ].join('\n');

  const parsed = parseLyricsAuto(raw);
  assert.equal(parsed.format, 'lrc');
  assert.equal(parsed.timedLines.length, 2);
  assert.equal(parsed.timedLines[0].text, 'Dòng đầu tiên');
  assert.equal(parsed.timedLines[1].text, 'Dòng thứ hai');
  assert.equal(
    parsed.plainLines.some((line) => line.includes('[ti:') || line.includes('[ar:') || line.includes('[by:')),
    false,
  );
});

test('WIN-UI-01: Enhanced LRC strips inline <mm:ss.xx> word tags from text while preserving words', () => {
  const raw = [
    '[ti:Enhanced Song]',
    '[by:Author]',
    '[00:10.00]<00:10.10>Một <00:10.50>ngày <00:11.00>mới',
    '[00:15.00][00:30.00]<00:15.20>Điệp <00:15.80>khúc',
  ].join('\n');

  const parsed = parseLyricsAuto(raw);
  assert.equal(parsed.format, 'lrc');
  assert.equal(parsed.timedLines.length, 3);
  assert.equal(parsed.timedLines[0].text, 'Một ngày mới');
  assert.ok(!parsed.timedLines[0].text.includes('<00:'));
  assert.equal(parsed.timedLines[0].words?.length, 3);
  assert.equal(parsed.timedLines[0].words?.[0].text.trim(), 'Một');
  assert.equal(parsed.timedLines[1].text, 'Điệp khúc');
  assert.equal(parsed.timedLines[2].timeSec, 30);
});

test('WIN-UI-01: Plain text fallback never leaks stray LRC metadata or timestamps', () => {
  const raw = [
    '[ti:Plain Title]',
    '[ar:Plain Artist]',
    '[00:01.00]Không có dấu đóng hợp lệ hoặc lẫn tag',
    'Lời thuần túy',
  ].join('\n');

  const parsed = parseLyricsAuto(raw, 'txt');
  assert.equal(parsed.format, 'txt');
  assert.equal(parsed.plainLines.includes('[ti:Plain Title]'), false);
  assert.equal(parsed.plainLines.includes('[ar:Plain Artist]'), false);
  assert.ok(parsed.plainLines.includes('Lời thuần túy'));
});

test('WIN-UI-05: Mode display preferences migrate safely and remain strictly isolated', () => {
  const migrated = normalizeNvePreferences({
    spectrumVisible: false,
    controlsVisible: false,
    lyricHighlight: true,
    tonearmVisible: true,
  });

  assert.equal(migrated.standard?.spectrumVisible, false);
  assert.equal(migrated.focus?.spectrumVisible, false);
  assert.equal(migrated.orbital?.horizontalVisualizerVisible, false);
  assert.equal(migrated.standard?.controlsVisible, false);

  const afterFocusChange = updateModeNvePreferences(migrated, 'focus', {
    spectrumVisible: true,
    controlsVisible: true,
    tonearmVisible: false,
  });

  assert.equal(afterFocusChange.focus?.spectrumVisible, true);
  assert.equal(afterFocusChange.focus?.controlsVisible, true);
  assert.equal(afterFocusChange.focus?.tonearmVisible, false);
  // Standard & Orbital must remain untouched
  assert.equal(afterFocusChange.standard?.spectrumVisible, false);
  assert.equal(afterFocusChange.standard?.controlsVisible, false);
  assert.equal(afterFocusChange.orbital?.horizontalVisualizerVisible, false);
  assert.equal(afterFocusChange.orbital?.controlsVisible, false);

  const afterStandardChange = updateModeNvePreferences(afterFocusChange, 'standard', {
    spectrumVisible: true,
  });
  assert.equal(afterStandardChange.standard?.spectrumVisible, true);
  assert.equal(afterStandardChange.orbital?.horizontalVisualizerVisible, false);
});

test('WIN-UI-02: Adaptive waveform bar count and peak-preserving resampling behave deterministically', () => {
  const heroSmall = computeAdaptiveWaveformBarCount(420, { compact: false, dpr: 1 });
  const heroLarge = computeAdaptiveWaveformBarCount(1440, { compact: false, dpr: 2 });
  const compactBar = computeAdaptiveWaveformBarCount(280, { compact: true, dpr: 1 });

  assert.ok(heroSmall >= 160 && heroSmall <= 440);
  assert.ok(heroLarge >= heroSmall && heroLarge <= 440);
  assert.ok(compactBar >= 72 && compactBar <= 180);

  const raw = new Array(360).fill(0.1);
  raw[180] = 0.96;
  const normalized = normalizeWaveformPeaks(raw, 360);
  const resampled = resampleWaveformPeakPreserving(normalized, 120);
  assert.equal(resampled.length, 120);
  assert.ok(Math.max(...resampled) >= 0.72, `Peak transient must survive resampling (got ${Math.max(...resampled)})`);
});

test('WIN-UI-03: Direct band-index spectrum sampling avoids silence noise, double-log warp, and plateau saturation', () => {
  const silence = new Uint8Array(64).fill(0);
  for (let i = 0; i < 64; i++) {
    const sample = sampleInterpolatedSpectrumBar(silence, 64, i / 64, (i + 1) / 64, 1);
    assert.equal(sample.normalized, 0);
    assert.equal(sample.rawPeak, 0);
  }

  // Simulate bass-heavy signal concentrated in bands 0..10 and falling off smoothly
  const bassHeavy = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    bassHeavy[i] = i < 12 ? Math.round(220 - i * 12) : i < 32 ? Math.round(80 - (i - 12) * 3) : 10;
  }

  const lowSample = sampleInterpolatedSpectrumBar(bassHeavy, 64, 0.02, 0.05, 1);
  const midSample = sampleInterpolatedSpectrumBar(bassHeavy, 64, 0.35, 0.38, 1);
  const highSample = sampleInterpolatedSpectrumBar(bassHeavy, 64, 0.85, 0.90, 1);

  assert.ok(lowSample.normalized > midSample.normalized, 'Low band should be stronger than mid band');
  assert.ok(midSample.normalized > highSample.normalized, 'Mid band should be stronger than high band');
  assert.ok(lowSample.normalized < 1.0, 'Soft-knee curve must avoid hard 1.0 plateau saturation');
});

test('WIN-UI-04: Vinyl-groove artwork variant expands artwork to ~84% and keeps tonearm outside artwork rim', () => {
  const labelGeo = computeVinylTonearmGeometry({
    isPlaying: true,
    isSwappingOff: false,
    progressRatio: 0.5,
    artworkVariant: 'label',
  });
  const grooveGeo = computeVinylTonearmGeometry({
    isPlaying: true,
    isSwappingOff: false,
    progressRatio: 0.5,
    artworkVariant: 'vinyl-groove',
  });

  const labelRatio = labelGeo.labelRadius / labelGeo.discRadius;
  const grooveRatio = grooveGeo.labelRadius / grooveGeo.discRadius;

  assert.ok(labelRatio < 0.5, 'Classic label ratio stays < 50%');
  assert.ok(grooveRatio >= 0.80 && grooveRatio <= 0.86, `Expected ~81% vinyl-groove ratio, got ${grooveRatio}`);
  assert.ok(
    grooveGeo.needleRadiusFromCenter > grooveGeo.labelRadius,
    `Tonearm needle (${grooveGeo.needleRadiusFromCenter}) must stay outside artwork rim (${grooveGeo.labelRadius})`,
  );
  assert.equal(grooveGeo.isNeedleOnGrooves, true);
});
