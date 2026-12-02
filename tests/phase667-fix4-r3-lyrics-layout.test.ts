import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FocusMinimalLyrics,
  buildFocusLyricHeightCacheKey,
  cancelSlotAnimations,
  computeFocusLyricExitClearanceDx,
  computeFocusLyricExitKeyframes,
  computeFocusLyricTransitionStarts,
  resolveFocusLyricTransitionDirection,
  trackSlotAnimations,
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

function focusRadialFor(viewportWidth: number, viewportHeight: number, hasMultilineLyrics = true) {
  const viewport = { viewportWidth, viewportHeight };
  return computeFocusRadialLayout({
    ...viewport,
    placement: computeUnifiedVinylPlacement({ ...viewport, isFocusMode: true }),
    hasLyrics: true,
    hasMultilineLyrics,
  });
}

function layoutInput(viewportWidth: number, viewportHeight: number, hasMultilineLyrics = true) {
  const radial = focusRadialFor(viewportWidth, viewportHeight, hasMultilineLyrics);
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

const oversizedGroups = [
  { firstLineIndex: 0, timeSec: 0, lines: ['W'.repeat(500)] },
  { firstLineIndex: 0, timeSec: 0, lines: Array(22).fill(vietnamese) as string[] },
];

test('FIX4-R3: only oversized single slots are clipped, with their normal font size and arc', () => {
  const input = layoutInput(960, 600);
  const markup = (group: TimedLyricGroup) => renderToStaticMarkup(createElement(FocusMinimalLyrics, {
    focusRadial: focusRadialFor(960, 600), lyricGroups: [group], activeGroupIndex: 0,
    trackKey: 'test', isFocusActive: true, transitionMs: 0,
    accentColor: '#f00', textPrimary: '#fff', textSecondary: '#ccc', textMuted: '#aaa',
    buttonBg: '#111', buttonFg: '#fff', buttonBorder: '#aaa', onSeekToLine: () => {},
  }));
  for (const group of oversizedGroups) {
    const layout = computeAdaptiveMultilineLyricLayout({ ...input, lyricGroups: [group], centerIndex: 0 });
    const slot = layout.positionsByDelta.get(0)!;
    assert.equal(layout.visibleSlotCount, 1);
    assert.equal(slot.clipsOverflow, true);
    assert.equal(slot.fontSizePx, input.centerFontPx);
    assert.equal(slot.heightPx, input.maxWindowHeightPx);
    assert.equal(layout.stageHeightPx, input.maxWindowHeightPx);
    assert.ok(estimateLyricGroupHeightPx(group.lines, slot.fontSizePx, slot.widthPx, true) > slot.heightPx);
    assert.match(markup(group), new RegExp(`max-height:${slot.heightPx}px;overflow:clip`));
  }

  const normal = computeAdaptiveMultilineLyricLayout({
    ...input, lyricGroups: groups.map(() => ({ lines: ['Trời xanh'] })), centerIndex: 7, maxWindowHeightPx: 75,
  }).positionsByDelta.get(0)!;
  assert.equal(normal.clipsOverflow, undefined);
  assert.equal(normal.fontSizePx, input.centerFontPx);
  assert.doesNotMatch(markup(groups[0]), /overflow:clip|mask-image:/);
});

test('FIX4-R3: outgoing motion clears the rim from its start through the stacked target', () => {
  const radial = focusRadialFor(960, 600);
  const arc = radial.groupCLyrics;
  const radius = arc.guideRadius - radial.minGapPx;
  const margin = Math.max(24, radial.minGapPx - 14);
  const heightPx = 26;
  const clearanceAt = (yPx: number, height: number) =>
    computeFocusLyricExitClearanceDx(arc, radius, margin, yPx, height);
  assert.ok(clearanceAt(130, heightPx) > clearanceAt(235, heightPx),
    'the stacked target requires more clearance than the old synthetic Y');

  for (const [startY, endY] of [[167, 130], [100, -90], [130, 167]]) {
    const start = { dxPx: clearanceAt(startY, heightPx), yPx: startY, opacity: 0.66 };
    const end = { dxPx: clearanceAt(endY, heightPx), yPx: endY, opacity: 0 };
    const keyframes = computeFocusLyricExitKeyframes(start, end, heightPx, clearanceAt);
    const offsets = keyframes.map(({ transform }) => {
      const [, x, y] = /translate3d\(([-.\d]+)px, ([-.\d]+)px, 0\)/.exec(String(transform))!;
      return [Number(x), Number(y)];
    });
    assert.deepEqual(offsets.at(-1), [end.dxPx, end.yPx]);
    for (let i = 1; i < offsets.length; i += 1) {
      const [[leftX, leftY], [rightX, rightY]] = offsets.slice(i - 1, i + 1);
      for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
        const x = arc.baseLeftPx + leftX + (rightX - leftX) * fraction;
        const y = leftY + (rightY - leftY) * fraction;
        for (let dy = 0; dy <= heightPx; dy += 1) {
          assert.ok(x >= computeVinylRadialChordX(arc.topPx + y + dy, arc.guideCenterX, arc.guideCenterY, radius));
        }
      }
    }
  }
});

test('FIX4-R3: finished animation handles are released and cleanup cancels active handles only', (t) => {
  const playing = new Map<HTMLButtonElement, Set<Animation>>();
  const element = {} as HTMLButtonElement;
  const fakeAnimation = () => ({ onfinish: null, cancel: t.mock.fn() }) as unknown as
    Animation & { cancel: ReturnType<typeof t.mock.fn> };
  const transform = fakeAnimation();
  const opacity = fakeAnimation();
  const finish = t.mock.fn();
  trackSlotAnimations(playing, element, [transform, opacity], finish);

  opacity.onfinish!.call(opacity, {} as AnimationPlaybackEvent);
  assert.deepEqual([...playing.get(element)!], [transform]);
  assert.deepEqual(finish.mock.calls[0].arguments, [opacity, false]);
  cancelSlotAnimations(playing);
  assert.equal(playing.size, 0);
  assert.equal(transform.onfinish, null);
  assert.equal(transform.cancel.mock.callCount(), 1);
  assert.equal(opacity.cancel.mock.callCount(), 0);

  const last = fakeAnimation();
  trackSlotAnimations(playing, element, [last], finish);
  last.onfinish!.call(last, {} as AnimationPlaybackEvent);
  assert.equal(playing.size, 0);
  assert.deepEqual(finish.mock.calls[1].arguments, [last, true]);
});

test('FIX4-R3: Electron renders safe outgoing rows, clears animation handles, and fits oversized lyrics', {
  timeout: 30_000,
}, async (t) => {
  const component = resolve('src/renderer/src/components/FocusMinimalLyrics.tsx');
  const layout = resolve('src/renderer/src/utils/focus-radial-layout.ts');
  const stylesheet = resolve('src/renderer/src/styles/index.css');
  const compiler = await compile(await readFile(stylesheet, 'utf8'), {
    base: dirname(stylesheet),
    onDependency: () => {},
  });
  const candidates = new Scanner({ sources: [] }).scanFiles([{
    content: await readFile(component, 'utf8'),
    extension: 'tsx',
  }]);
  const css = compiler.build(candidates);
  const radial = focusRadialFor(960, 600);
  const renderer = await build({
    stdin: {
      loader: 'ts',
      resolveDir: process.cwd(),
      contents: `
        import { createElement } from 'react';
        import { flushSync } from 'react-dom';
        import { createRoot } from 'react-dom/client';
        import { FocusMinimalLyrics, type FocusMinimalLyricsProps } from ${JSON.stringify(component)};
        import { computeVinylRadialChordX } from ${JSON.stringify(layout)};

        const radial = ${JSON.stringify(radial)};
        const groups = ${JSON.stringify(groups)};
        const stage = document.querySelector<HTMLElement>('#focus-stage')!;
        stage.style.cssText = 'position: fixed; width: ' + radial.groupCLyrics.maxWidthPx
          + 'px; top: ' + radial.groupCLyrics.topPx + 'px; left: ' + radial.groupCLyrics.baseLeftPx + 'px';
        let root: ReturnType<typeof createRoot> | undefined;

        function check(condition: unknown, detail: string): asserts condition {
          if (!condition) throw new Error(detail);
        }
        const frames = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const lyrics = () => stage.querySelector<HTMLElement>('[data-testid="focus-minimal-lyrics"]')!;
        const lyricStage = () => lyrics().firstElementChild as HTMLElement;
        const exits = () => [...stage.querySelectorAll<HTMLElement>('[data-lyric-index][aria-hidden="true"]')]
          .filter(row => Number(row.dataset.slotY) > 0);
        const returnPill = () => stage.querySelector<HTMLElement>('[data-testid="focus-return-to-active-lyric"]')!;
        const animations = () => stage.getAnimations({ subtree: true });
        const browseBackThree = () => new Promise<void>((resolve, reject) => {
          const container = lyrics();
          const from = Number(container.dataset.viewedIndex);
          const expected = Math.max(0, from - 3);
          // React commits continuous wheel events asynchronously.
          const observer = new MutationObserver(() => {
            if (Number(container.dataset.viewedIndex) !== expected) return;
            observer.disconnect();
            clearTimeout(timeout);
            resolve();
          });
          const timeout = setTimeout(() => {
            observer.disconnect();
            reject(new Error('Expected wheel browse from ' + from + ' to ' + expected
              + ', got ' + container.dataset.viewedIndex));
          }, 2000);
          observer.observe(container, { attributes: true, attributeFilter: ['data-viewed-index'] });
          container.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -108 }));
        });
        const setTime = (handles: Animation[], elapsedMs: number) => {
          for (const animation of handles) {
            animation.pause();
            animation.currentTime = elapsedMs;
          }
        };

        async function mount(viewedIndex: number, lyricGroups = groups, browse = true) {
          root?.unmount();
          const renderRoot = root = createRoot(stage);
          let props: FocusMinimalLyricsProps = {
            focusRadial: radial, lyricGroups, activeGroupIndex: browse ? 10 : 0,
            trackKey: 'first-track', isFocusActive: true, transitionMs: 400,
            persistedBrowseState: browse ? { trackId: 'first-track', viewedIndex } : null,
            accentColor: '#f00', textPrimary: '#fff', textSecondary: '#ccc', textMuted: '#aaa',
            buttonBg: '#111', buttonFg: '#fff', buttonBorder: '#aaa', onSeekToLine: () => {},
          };
          const render = (patch: Partial<FocusMinimalLyricsProps> = {}) => {
            props = { ...props, ...patch };
            flushSync(() => renderRoot.render(createElement(FocusMinimalLyrics, props)));
          };
          render();
          await document.fonts.ready;
          if (browse) await frames();
          return render;
        }

        window.testTransitions = async () => {
          check(window.innerWidth === 960 && window.innerHeight === 600, 'Expected a 960x600 CSS viewport');
          for (const from of [5, 3]) {
            const render = await mount(from);
            check(Number(lyrics().dataset.viewedIndex) === from, 'Expected the persisted browse index');
            await browseBackThree();
            check(exits().length > 0, 'The browse step must produce exiting bottom rows');
            const handles = animations();
            check(handles.length > 0, 'The step must start Web Animations');
            const rowTargets = exits().map(row => ({
              x: radial.groupCLyrics.baseLeftPx + Number(row.dataset.slotDx),
              y: radial.groupCLyrics.topPx + Number(row.dataset.slotY),
              height: row.getBoundingClientRect().height,
            }));
            const { guideCenterX, guideCenterY, guideRadius } = radial.groupCLyrics;
            const arcRadius = Math.max(120, guideRadius - radial.minGapPx);
            const rimAtRow = (top: number, bottom: number) => computeVinylRadialChordX(
              Math.max(top, Math.min(bottom, guideCenterY)), guideCenterX, guideCenterY, arcRadius,
            );
            for (const target of rowTargets) {
              check(target.x >= rimAtRow(target.y, target.y + target.height) + Math.max(24, radial.minGapPx - 14) - 1,
                'Exit target must clear the rim at its stacked Y after browsing from ' + from);
            }

            const duration = Number(handles[0].effect!.getTiming().duration);
            let visibleSamples = 0;
            let clippedSamples = 0;
            for (let percent = 0; percent <= 100; percent += 2) {
              setTime(handles, duration * percent / 100);
              const pill = returnPill().getBoundingClientRect();
              check(pill.top >= 0 && pill.bottom <= 600,
                'Return to Current Lyric left the 960x600 viewport at ' + from + ' / ' + percent + '%');
              const clipPath = getComputedStyle(lyricStage()).clipPath;
              check(clipPath === 'inset(-960px -960px 0px)',
                'The stage must clip at its bottom throughout the exit, got ' + clipPath);
              const clipBottom = lyricStage().getBoundingClientRect().bottom;
              for (const row of exits()) {
                if (Number(getComputedStyle(row).opacity) <= 0) continue;
                const { left, top, bottom } = row.getBoundingClientRect();
                const visibleBottom = Math.min(bottom, clipBottom);
                if (bottom > pill.top) clippedSamples += 1;
                if (top >= visibleBottom) continue;
                visibleSamples += 1;
                check(left >= rimAtRow(top, bottom) - 0.02, 'Visible row crossed the rim at ' + from + ' / ' + percent + '%');
                check(visibleBottom <= pill.top, 'Visible row overlapped Return to Current Lyric at ' + from + ' / ' + percent + '%');
              }
            }
            check(visibleSamples > 0, 'The test must sample the visible fade');
            check(clippedSamples > 0, 'The test must exercise outgoing rows that reach the return pill');

            for (const animation of handles) animation.finish();
            await frames();
            check(exits().length === 0, 'Finished rows must be removed from the stage');
            check(getComputedStyle(lyricStage()).clipPath === 'none' && getComputedStyle(lyricStage()).overflowY === 'visible',
              'The stage must allow visible overflow at rest');
            check(returnPill().getBoundingClientRect().bottom <= 600, 'Return to Current Lyric must fit at rest');
            render({ trackKey: 'after-finish' });
            check(handles.every(handle => handle.playState === 'finished'), 'Finished handles must be released before cleanup');
          }

          const render = await mount(5);
          await browseBackThree();
          const interrupted = animations();
          setTime(interrupted, 35);
          await browseBackThree();
          check(interrupted.length && interrupted.every(handle => handle.playState === 'idle'), 'Retargeting must cancel interrupted motion');
          const retargeted = animations();
          render({ transitionMs: 0 });
          check(retargeted.length && retargeted.every(handle => handle.playState === 'idle'), 'Reduced Motion must cancel active motion');

          const switchTrack = await mount(5);
          await browseBackThree();
          const oldTrackAnimations = animations();
          switchTrack({ trackKey: 'second-track' });
          check(oldTrackAnimations.length && oldTrackAnimations.every(handle => handle.playState === 'idle'), 'Track changes must cancel animations');

          await mount(5);
          await browseBackThree();
          const unmountedAnimations = animations();
          root!.unmount();
          root = undefined;
          check(unmountedAnimations.length && unmountedAnimations.every(handle => handle.playState === 'idle'), 'Unmount must cancel animations');
        };

        window.testOversizedLyrics = async () => {
          for (const group of ${JSON.stringify(oversizedGroups)}) {
            await mount(0, [group], false);
            const row = stage.querySelector<HTMLElement>('[data-lyric-index="0"]')!;
            check(lyrics().dataset.visibleSlotCount === '1', 'Oversized lyrics must use the single-slot fallback');
            check(getComputedStyle(row).overflowY === 'clip', 'Oversized slot must clip overflow without scrolling');
            check(row.getBoundingClientRect().bottom <= 600, 'Oversized row must fit inside the CSS viewport');
            check(row.scrollHeight > row.clientHeight, 'The fallback must bound content larger than the visible row');
            check(getComputedStyle(row.querySelector('span span')!).fontSize === radial.groupCLyrics.centerFontPx + 'px',
              'The center lyric must retain its normal font size');
          }
          await mount(0, groups.slice(0, 1), false);
          const normal = stage.querySelector<HTMLElement>('[data-lyric-index="0"]')!;
          check(getComputedStyle(normal).overflowY === 'visible', 'Normal lyrics must render without clipping');
        };
      `,
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    define: { 'process.env.NODE_ENV': '"production"' },
    write: false,
  });

  const dir = await mkdtemp(join(tmpdir(), 'doremi-focus-lyrics-'));
  try {
    await Promise.all([
      writeFile(join(dir, 'index.html'), '<!doctype html><link rel="stylesheet" href="styles.css"><div id="focus-stage"></div><script src="renderer.js"></script>'),
      writeFile(join(dir, 'styles.css'), css),
      writeFile(join(dir, 'renderer.js'), renderer.outputFiles[0].text),
      writeFile(join(dir, 'main.cjs'), `
        const { app, BrowserWindow } = require('electron');
        const path = require('node:path');
        app.setPath('userData', path.join(__dirname, 'profile'));
        app.whenReady().then(async () => {
          const win = new BrowserWindow({
            width: 1200, height: 750, useContentSize: true, show: false,
            webPreferences: {
              nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false, zoomFactor: 1.25,
            },
          });
          await win.loadFile(path.join(__dirname, 'index.html'));
          await win.webContents.executeJavaScript('window.testTransitions()', true);
          await win.webContents.executeJavaScript('window.testOversizedLyrics()', true);
          win.destroy();
          app.exit(0);
        }).catch(error => { console.error(error); app.exit(1); });
      `),
    ]);
    const electron: string = createRequire(import.meta.url)('electron');
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    try {
      await promisify(execFile)(electron, [join(dir, 'main.cjs')], { env, timeout: 12_000, windowsHide: true });
    } catch (error) {
      const stderr = (error as { stderr?: string }).stderr ?? '';
      if (!stderr.includes('Sandboxed processes cannot read')) throw error;
      t.skip('Windows ACLs block Chromium startup from this Electron install directory');
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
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
