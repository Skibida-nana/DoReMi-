import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFocusLyricHeightCacheKey,
  computeFocusLyricTransitionStarts,
  resolveFocusLyricTransitionDirection,
  updateFocusLyricHeightCache,
} from '../src/renderer/src/components/FocusMinimalLyrics';

import type { TimedLyricGroup } from '../src/shared/utils/lyrics-parser';
import {
  computeAdaptiveMultilineLyricLayout,
  computeFocusRadialLayout,
  computeUnifiedVinylPlacement,
  computeVinylRadialChordX,
  estimateLyricGroupHeightPx,
  quantizeLyricSlotWidthPx,
} from '../src/renderer/src/utils/focus-radial-layout';

const machineB = [1266, 784] as const;
const viewports = [[960, 600], machineB, [1366, 768], [1536, 864], [1920, 1080], [2560, 1440]] as const;
const vietnamese = 'Chiều xuống bên thềm, tiếng hát dịu dàng vương theo từng làn gió';
const groups: TimedLyricGroup[] = Array.from({ length: 15 }, (_, index) => ({
  firstLineIndex: index,
  timeSec: index * 2,
  lines: index % 5 === 2 ? [vietnamese, 'Những ngày ấy vẫn ở đây'] :
    index % 5 === 3 ? [vietnamese, 'Những ngày ấy vẫn ở đây', 'Giữ mãi những thanh âm'] : ['Trời xanh'],
}));

function layoutInput(viewportWidth: number, viewportHeight: number, hasMultilineLyrics = true) {
  const viewport = { viewportWidth, viewportHeight };
  const radial = computeFocusRadialLayout({
    ...viewport,
    placement: computeUnifiedVinylPlacement({ ...viewport, isFocusMode: true }),
    hasLyrics: true,
    hasMultilineLyrics,
  });
  const lyrics = radial.groupCLyrics;
  return {
    ...lyrics,
    preferredVisibleCount: lyrics.visibleSlotCount,
    groupTopPx: lyrics.topPx,
    focusArcRadiusPx: Math.max(120, lyrics.guideRadius - radial.minGapPx),
    minGapPx: radial.minGapPx,
  };
}

test('FIX4-R3: the bounded solve remeasures the final narrowed widths on Machine B', () => {
  const wraps = [
    [20, 48, 552, 113, 560],
    [36, 32, 552, 105, 544],
    [52, 46, 568, 93, 552],
    [52, 68, 616, 61, 568],
    [34, 74, 560, 73, 624],
  ];
  const heightAt = (index: number, width: number) => {
    const [base, firstHeight, firstBreak, secondHeight, secondBreak] = wraps[index];
    return base + (width < firstBreak ? firstHeight : 0) + (width < secondBreak ? secondHeight : 0);
  };
  const measuredWidths = new Map<number, number[]>();
  const layout = computeAdaptiveMultilineLyricLayout({
    ...layoutInput(...machineB, false),
    lyricGroups: groups.slice(0, 5),
    preferredVisibleCount: 5,
    centerIndex: 2,
    maxWindowHeightPx: 1000,
    getMeasuredHeight: (index, _font, width) => {
      const widths = measuredWidths.get(index) ?? [];
      widths.push(width);
      measuredWidths.set(index, widths);
      return heightAt(index, width);
    },
  });

  assert.equal(layout.visibleSlotCount, 5);
  assert.deepEqual(measuredWidths.get(1), [552, 552, 544, 536]);
  for (const slot of layout.positionsByDelta.values()) {
    assert.equal(slot.widthPx, measuredWidths.get(slot.groupIndex)?.at(-1));
    assert.equal(slot.heightPx, heightAt(slot.groupIndex, slot.widthPx));
  }
  const upper = layout.positionsByDelta.get(-2)!;
  const lower = layout.positionsByDelta.get(-1)!;
  assert.equal(upper.yPx, 0);
  assert.equal(lower.yPx - (upper.yPx + upper.heightPx), 13);
});

test('FIX4-R3: adjacent Vietnamese groups reserve their rendered widths and stay on the arc', () => {
  for (const [vw, vh] of viewports) {
    const input = layoutInput(vw, vh);
    for (const centerIndex of [0, 7, 8, 14]) {
      const layout = computeAdaptiveMultilineLyricLayout({ ...input, lyricGroups: groups, centerIndex });
      const slots = [...layout.positionsByDelta.values()];
      assert.ok(slots.length > 0);
      let bottom = -10;
      for (const position of slots) {
        const { groupIndex, slotDelta, widthPx, heightPx, yPx, dxPx, fontSizePx } = position;
        const context = `${vw}x${vh}, center=${centerIndex}, delta=${slotDelta}`;
        assert.equal(heightPx, estimateLyricGroupHeightPx(groups[groupIndex].lines, fontSizePx, widthPx, slotDelta === 0), context);
        assert.ok(yPx >= bottom + 10, context);
        assert.ok(widthPx <= quantizeLyricSlotWidthPx(input.maxWidthPx - Math.max(0, dxPx)), context);
        assert.ok(dxPx >= -44 && dxPx <= 34, context);
        const rim = computeVinylRadialChordX(
          input.groupTopPx + yPx, input.guideCenterX, input.guideCenterY, input.focusArcRadiusPx,
        );
        assert.ok(input.baseLeftPx + dxPx >= rim + 20, context);
        bottom = yPx + heightPx;
      }
    }
  }
});

test('FIX4-R3: all five slot counts remain reachable and short lines retain their height', () => {
  const input = layoutInput(1920, 1080);
  const shortGroups = groups.map(() => ({ lines: ['Ánh trăng'] }));
  for (const [height, count] of [[700, 9], [300, 7], [230, 5], [160, 3], [75, 1]]) {
    const layout = computeAdaptiveMultilineLyricLayout({
      ...input, lyricGroups: shortGroups, centerIndex: 7, preferredVisibleCount: 9, maxWindowHeightPx: height,
    });
    assert.equal(layout.visibleSlotCount, count, `height=${height}`);
    for (const position of layout.positionsByDelta.values()) {
      assert.equal(position.heightPx, Math.ceil(position.fontSizePx * 1.28));
    }
  }
  for (const [size, isCenter] of [[27, true], [20, false]] as const) {
    const lines = [vietnamese, 'Những ngày ấy vẫn ở đây', 'Giữ mãi những thanh âm'];
    const height = estimateLyricGroupHeightPx(lines, size, 280, isCenter);
    assert.equal(height, estimateLyricGroupHeightPx(lines.map((line) => line.normalize('NFD')), size, 280, isCenter));
    assert.ok(height > Math.ceil(size * 1.28 + 2 * ((size - 5) * 1.24 + 2)));
  }
});


test('FIX4-R3: browse dots and same-length lyric edits isolate height cache entries', () => {
  const width = 568;
  const font = 27;
  const withoutDot = buildFocusLyricHeightCacheKey('track', 7, font, width, false, ['Chiều ấy']);
  const withDot = buildFocusLyricHeightCacheKey('track', 7, font, width, true, ['Chiều ấy']);
  const edited = buildFocusLyricHeightCacheKey('track', 7, font, width, false, ['Chiều đó']);
  const heights = new Map([[withoutDot, 35]]);
  assert.equal(heights.get(withDot), undefined);
  assert.equal(heights.get(edited), undefined);
  heights.set(withDot, 70);
  assert.equal(heights.get(withoutDot), 35);
  assert.equal(heights.get(withDot), 70);
  assert.equal(buildFocusLyricHeightCacheKey('track', 7, font, width + 7, false, ['Chiều ấy']), withoutDot);

  const input = layoutInput(...machineB);
  const longToken = 'ế'.repeat(30);
  const lyricGroups = [{ lines: [longToken] }];
  const solve = (dotInset: number) => computeAdaptiveMultilineLyricLayout({
    ...input, lyricGroups, centerIndex: 0, getTextInsetPx: () => dotInset,
  }).positionsByDelta.get(0)!;
  assert.equal(solve(16).widthPx, solve(0).widthPx);
  assert.equal(solve(16).heightPx, 2 * solve(0).heightPx);
});

test('FIX4-R3: synchronous height writes request a revision and late reflow can reopen the budget', () => {
  const cache = new Map<string, number>();
  const stabilization = { count: 0 };
  const applyMeasurement = (height: number, fromObservedSizeChange = false) => updateFocusLyricHeightCache(
    cache, stabilization, [{ cacheKey: 'row', height }], fromObservedSizeChange,
  );

  for (let height = 35; height <= 40; height += 1) {
    assert.equal(applyMeasurement(height), true);
    assert.equal(cache.get('row'), height);
  }
  assert.equal(applyMeasurement(41), false);
  assert.equal(cache.get('row'), 40, 'leave the cache consistent with the scheduled revision');
  assert.equal(applyMeasurement(70, true), true);
  assert.equal(cache.get('row'), 70);
  assert.equal(stabilization.count, 1);
});

test('FIX4-R3: forward, backward and overlapping jumps start from disjoint rows at their new heights', () => {
  for (const [vw, vh] of viewports) {
    const input = layoutInput(vw, vh);
    for (const [from, to] of [[7, 8], [8, 7], [6, 10], [11, 7]] as const) {
      const solve = (centerIndex: number) => [
        ...computeAdaptiveMultilineLyricLayout({ ...input, lyricGroups: groups, centerIndex }).positionsByDelta.values(),
      ];
      const former = solve(from);
      const later = solve(to);
      const previous = new Map(former.map((slot) => [slot.groupIndex, slot]));
      const rows = later.map((target) => ({
        groupIndex: target.groupIndex,
        target,
        heightPx: target.heightPx,
        previous: previous.get(target.groupIndex),
      }));
      const direction = resolveFocusLyricTransitionDirection(from, to, true);
      assert.equal(direction, Math.abs(to - from) > 3 ? 'jump' : to > from ? 'forward' : 'backward');
      const starts = computeFocusLyricTransitionStarts(rows, direction);
      assert.equal(starts.size, rows.length);
      for (const row of rows) {
        const start = starts.get(row.groupIndex)!;
        if (row.previous) {
          assert.equal(start.dxPx, row.previous.dxPx);
          assert.ok(start.yPx >= row.previous.yPx);
        } else {
          assert.equal(start.opacity, 0);
        }
      }
      // A shared easing keeps every pair disjoint at each interpolated fraction.
      for (const fraction of [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1]) {
        let bottom = -Infinity;
        for (const row of rows) {
          const startY = starts.get(row.groupIndex)!.yPx;
          const top = startY + (row.target.yPx - startY) * fraction;
          assert.ok(top >= bottom + 4, `${vw}x${vh} ${direction}: row ${row.groupIndex} at ${fraction}`);
          bottom = top + row.heightPx;
        }
      }

      const reducedDirection = resolveFocusLyricTransitionDirection(from, to, false);
      assert.equal(reducedDirection, 'idle');
      assert.equal(computeFocusLyricTransitionStarts(rows, reducedDirection).size, 0);
    }
  }
});
