import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  computeFluidWaveContour,
  sampleInterpolatedSpectrumBar,
} from '../src/renderer/src/utils/audio-telemetry.js';

const root = process.cwd();
const readSrc = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Stable Visualizer Restore: sampleInterpolatedSpectrumBar preserves silence=0, quiet acoustic warmth, bass/mid/treble dynamics, and zero plateau clipping', () => {
  const silence = new Uint8Array(64).fill(0);
  for (let i = 0; i < 64; i += 1) {
    assert.equal(sampleInterpolatedSpectrumBar(silence, 64, i / 64, (i + 1) / 64, 1).normalized, 0);
  }

  // Quiet acoustic passage (-48 dBFS -> ~0.50 in [-88..-8 dBFS] -> byte ~128)
  const acoustic = new Uint8Array(64).fill(95);
  const quietVal = sampleInterpolatedSpectrumBar(acoustic, 64, 0.25, 0.30, 0.75).normalized;
  assert.ok(quietVal > 0.35 && quietVal < 0.70, `Expected lively acoustic response, got ${quietVal}`);

  // Dynamic bass -> mid -> treble contrast at max intensity
  const dynamicSignal = new Uint8Array(64);
  for (let i = 0; i < 64; i += 1) {
    dynamicSignal[i] = i < 10 ? 225 - i * 10 : i < 32 ? 120 - (i - 10) * 3 : 35;
  }
  const low = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.02, 0.05, 1).normalized;
  const mid = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.32, 0.36, 1).normalized;
  const high = sampleInterpolatedSpectrumBar(dynamicSignal, 64, 0.85, 0.90, 1).normalized;
  assert.ok(low > mid * 1.35, `Expected bass > mid contrast (low=${low}, mid=${mid})`);
  assert.ok(mid > high * 1.8, `Expected mid > treble contrast (mid=${mid}, high=${high})`);
  assert.ok(low < 1.0, `Must not saturate flat at 1.0 (got ${low})`);
});

test('Stable Visualizer Restore: computeFluidWaveContour produces organic smooth contour, zero synthetic signal on silence, and circular continuity', () => {
  const silent = new Float32Array(128).fill(0);
  const silentOut = computeFluidWaveContour(silent, 64, true);
  assert.equal(silentOut.length, 64);
  assert.ok(silentOut.every((v) => v === 0));

  // Jagged spectrum input with alternating spikes (symmetrically folded like 360° Orbital)
  const jagged = new Float32Array(128);
  for (let i = 0; i < 128; i += 1) {
    const dist = i <= 64 ? i / 64 : (128 - i) / 64;
    jagged[i] = (i % 2 === 0 ? 0.85 : 0.25) * (1 - dist * 0.55);
  }
  const fluid = computeFluidWaveContour(jagged, 64, true);
  assert.equal(fluid.length, 64);

  // Measure high-frequency step roughness: fluid must be substantially smoother than raw alternating input
  let rawRoughness = 0;
  for (let i = 1; i < jagged.length; i += 1) {
    rawRoughness += Math.abs(jagged[i] - jagged[i - 1]);
  }
  let fluidRoughness = 0;
  for (let i = 1; i < fluid.length; i += 1) {
    fluidRoughness += Math.abs(fluid[i] - fluid[i - 1]);
  }
  assert.ok(
    fluidRoughness / fluid.length < (rawRoughness / jagged.length) * 0.4,
    'Fluid contour must smooth jagged bin-to-bin jitter into organic waves',
  );
  // Circular wrap continuity (no seam between last knot and first knot)
  assert.ok(Math.abs(fluid[0] - fluid[fluid.length - 1]) < 0.08);
  // Bass region (near 0) retains higher energy than treble region (near midpoint 32)
  assert.ok(fluid[2] > fluid[32]);
});

test('Stable Visualizer Restore: NveSpectrumCanvas separates Sound Wave (bars) & Sound Fluid (fluid) without Math.random', () => {
  const src = readSrc('src/renderer/src/components/NveSpectrumCanvas.tsx');
  assert.match(src, /fluidSmoothedRef/);
  assert.match(src, /computeFluidWaveContour/);
  assert.match(src, /\? 0\.56\s*:\s*0\.18/);
  assert.match(src, /\? 0\.34\s*:\s*0\.12/);
  assert.doesNotMatch(src, /Math\.random/);
});

test('Stable Visualizer Restore: Rust dsp.rs and engine.rs use [-88..-8 dBFS] calibration and 30Hz (33ms) telemetry', () => {
  const dsp = readSrc('native/crates/not-windows-audio/src/dsp.rs');
  const engine = readSrc('native/crates/not-windows-audio/src/engine.rs');
  assert.match(dsp, /\(db \+ 88\.0\) \/ 80\.0/);
  assert.match(dsp, /smoothed_mags_32/);
  assert.match(dsp, /smoothed_mags_64/);
  assert.match(engine, /Duration::from_millis\(33\)/);
});

test('Disc Center Refinement: VinylTurntable shrinks center spindle to 60% diameter (15% -> 9%) without changing disc/label geometry', () => {
  const vt = readSrc('src/renderer/src/components/VinylTurntable.tsx');
  const geo = readSrc('src/renderer/src/utils/vinyl-geometry.ts');
  assert.match(vt, /data-testid="vinyl-center-spindle"/);
  assert.match(vt, /data-spindle-diameter-pct="9"/);
  assert.match(vt, /h-\[9%\] w-\[9%\]/);
  assert.match(geo, /export const VINYL_DISC_RADIUS = 418;/);
  assert.match(geo, /export const VINYL_GROOVE_LABEL_RADIUS = 338;/);
});

test('Protected Scope: Windows MiniBar v1.2.0 restore remains 100% untouched', () => {
  const mini = readSrc('src/renderer/src/components/MiniPlayer.tsx');
  const seekBar = readSrc('src/renderer/src/components/HybridWaveformSeekBar.tsx');
  assert.match(mini, /h-\[78px\]/);
  assert.match(seekBar, /const SOURCE_ANALYSIS_BINS = 256/);
  assert.doesNotMatch(seekBar, /horizonY/);
});
