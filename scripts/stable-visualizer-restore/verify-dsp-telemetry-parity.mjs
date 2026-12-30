import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeFluidWaveContour,
  sampleInterpolatedSpectrumBar,
} from '../../src/renderer/src/utils/audio-telemetry.js';

// Simulate v1.2.0 AnalyserNode + WebAudio telemetry formula for comparison
function v120ReferenceCurve(byteVal, tCenter, intensity) {
  const hfBalance = 1 + tCenter * 0.26;
  const scaled = Math.min(255, byteVal * hfBalance);
  return Math.min(1, Math.pow(scaled / 255, 0.8) * intensity * 1.44);
}

// Simulate calibrated Rust/Kotlin 64-band output in [-88..-8 dBFS] -> byte [0..255]
function dbToByte(dbfs) {
  if (dbfs <= -88) return 0;
  return Math.max(0, Math.min(255, Math.round(((dbfs + 88) / 80) * 255)));
}

const scenarios = [
  {
    name: 'Silence',
    dbfs: Array(64).fill(-96),
  },
  {
    name: 'Quiet Acoustic (-52..-64 dBFS)',
    dbfs: Array.from({ length: 64 }, (_, i) => (i < 16 ? -52 : i < 42 ? -56 : -64)),
  },
  {
    name: 'Heavy Bass (-16 dBFS sub, -48 dBFS high)',
    dbfs: Array.from({ length: 64 }, (_, i) => (i < 10 ? -16 : i < 28 ? -30 : -48)),
  },
  {
    name: 'Fast Beat / Climax (-14..-24 dBFS)',
    dbfs: Array.from({ length: 64 }, (_, i) => (i % 3 === 0 ? -14 : -24)),
  },
  {
    name: 'Quiet-to-Climax Swell (-54 dBFS -> -15 dBFS)',
    dbfs: Array.from({ length: 64 }, (_, i) => -15 - i * 0.45),
  },
];

const report = [];
for (const sc of scenarios) {
  const raw = new Uint8Array(64);
  for (let i = 0; i < 64; i++) raw[i] = dbToByte(sc.dbfs[i]);

  const barsNew = [];
  const barsV120 = [];
  for (let i = 0; i < 64; i++) {
    const t = i / 63;
    const n = sampleInterpolatedSpectrumBar(raw, 64, t, Math.min(1, t + 1 / 64), 0.75).normalized;
    const r = v120ReferenceCurve(raw[i], t, 0.75);
    barsNew.push(n);
    barsV120.push(r);
  }
  const fluid = computeFluidWaveContour(barsNew, 48, false);
  const maxNew = Math.max(...barsNew);
  const maxV120 = Math.max(...barsV120);
  const minNew = Math.min(...barsNew);
  const fluidMax = Math.max(...fluid);

  if (sc.name === 'Silence') {
    assert.equal(maxNew, 0);
    assert.equal(fluidMax, 0);
  } else {
    assert.ok(Math.abs(maxNew - maxV120) < 0.16, `${sc.name}: new=${maxNew} vs v120=${maxV120}`);
  }

  report.push({
    scenario: sc.name,
    v120Max: Number(maxV120.toFixed(3)),
    restoredMax: Number(maxNew.toFixed(3)),
    restoredMin: Number(minNew.toFixed(3)),
    dynamicSpan: Number((maxNew - minNew).toFixed(3)),
    fluidWaveMax: Number(fluidMax.toFixed(3)),
  });
}

const outPath = path.join(
  process.cwd(),
  'docs',
  'not-2.0',
  'stable-visualizer-restore',
  'telemetry-parity-matrix.json',
);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.table(report);
