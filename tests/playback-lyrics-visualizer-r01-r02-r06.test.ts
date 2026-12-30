import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeHorizontalBarLayout } from '../src/renderer/src/utils/audio-telemetry';
import {
  computeCenteredLyricScrollTop,
  LYRICS_MANUAL_SCROLL_RESUME_MS,
} from '../src/renderer/src/utils/lyrics-autoscroll';

function readSrc(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

test('R01: computeHorizontalBarLayout covers 100% canvas width across 360px..1920px viewports without right-edge gap', () => {
  for (const width of [360, 768, 1280, 1440, 1920]) {
    const layout = computeHorizontalBarLayout(width, 160, 1.5, 2.2, 36);
    assert.ok(layout.renderBars >= 36 && layout.renderBars <= 160, `width=${width} bars=${layout.renderBars}`);
    assert.ok(layout.barWidth >= 1.5, `width=${width} barWidth=${layout.barWidth}`);
    assert.ok(
      Math.abs(layout.lastBarRightEdgePx - width) < 0.05,
      `width=${width} expected flush right edge, got ${layout.lastBarRightEdgePx}`,
    );
  }
});

test('R01: Standard NowPlaying strip is full-bleed (px-0) and NveSpectrumCanvas uses ResizeObserver & interpolated horizontal bars', () => {
  const np = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');
  const canvas = readSrc('src/renderer/src/components/NveSpectrumCanvas.tsx');
  const dsp = readSrc('native/crates/not-windows-audio/src/dsp.rs');

  assert.match(np, /data-testid="now-playing-horizontal-spectrum-strip"[\s\S]*?px-0/);
  assert.match(canvas, /ResizeObserver/);
  assert.match(canvas, /computeHorizontalBarLayout/);
  assert.match(canvas, /rightQuarterNonZeroBins/);
  assert.match(dsp, /nyquist\.min\(14_000\.0\)/);
  assert.match(dsp, /0\.70 \* peak \+ 0\.30 \* rms/);
});

test('R02: VinylTurntable center spindle is shrunk to 5% diameter (h-[5%] w-[5%])', () => {
  const vt = readSrc('src/renderer/src/components/VinylTurntable.tsx');
  assert.match(vt, /data-testid="vinyl-center-spindle"/);
  assert.match(vt, /data-spindle-diameter-pct="5"/);
  assert.match(vt, /h-\[5%\] w-\[5%\]/);
});

test('R06: computeCenteredLyricScrollTop centers single-line & tall multi-line active lyrics and clamps bounds', () => {
  const single = computeCenteredLyricScrollTop({
    containerScrollTop: 200,
    containerTop: 100,
    containerHeight: 400,
    activeTop: 420,
    activeHeight: 36,
    scrollHeight: 1600,
  });
  // active mid in viewport = (420 - 100) + 18 = 338; center = 200 -> delta = +138 -> 338
  assert.equal(single, 338);

  const multiline = computeCenteredLyricScrollTop({
    containerScrollTop: 400,
    containerTop: 100,
    containerHeight: 400,
    activeTop: 380,
    activeHeight: 120,
    scrollHeight: 1600,
  });
  // active mid = (380 - 100) + 60 = 340; center = 200 -> 400 + 140 = 540
  assert.equal(multiline, 540);

  // Clamp top and bottom
  assert.equal(
    computeCenteredLyricScrollTop({
      containerScrollTop: 0,
      containerTop: 100,
      containerHeight: 400,
      activeTop: 110,
      activeHeight: 30,
      scrollHeight: 1200,
    }),
    0,
  );
  assert.equal(
    computeCenteredLyricScrollTop({
      containerScrollTop: 700,
      containerTop: 100,
      containerHeight: 400,
      activeTop: 950,
      activeHeight: 40,
      scrollHeight: 1200,
    }),
    800,
  );
  assert.equal(LYRICS_MANUAL_SCROLL_RESUME_MS, 4500);
});

test('R06: NowPlayingPage & NowPlayingLyricsPanel use centered auto-follow with manual-scroll auto-resume', () => {
  const np = readSrc('src/renderer/src/pages/NowPlayingPage.tsx');
  const panel = readSrc('src/renderer/src/components/NowPlayingLyricsPanel.tsx');
  assert.match(np, /computeCenteredLyricScrollTop/);
  assert.match(np, /LYRICS_MANUAL_SCROLL_RESUME_MS/);
  assert.match(np, /programmaticScrollUntilRef/);
  assert.match(panel, /paddingTop:\s*'46%'/);
  assert.match(panel, /paddingBottom:\s*'48%'/);
});
