import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeAdaptiveMultilineLyricLayout,
  computeFocusRadialLayout,
  computeUnifiedVinylPlacement,
  computeVinylRadialChordX,
  estimateLyricGroupHeightPx,
  quantizeLyricSlotWidthPx,
} from '../src/renderer/src/utils/focus-radial-layout';
import {
  getForegroundResumeSnapshot,
  resolveUiAnimationPolicy,
} from '../src/renderer/src/utils/animation-policy';

const REPRESENTATIVE_MATRIX: Array<{ width: number; height: number; zoom: number }> = [
  { width: 1024, height: 600, zoom: 0.8 },
  { width: 1024, height: 600, zoom: 0.9 },
  { width: 1024, height: 600, zoom: 1.0 },
  { width: 1024, height: 600, zoom: 1.25 },
  { width: 1024, height: 600, zoom: 1.5 },
  { width: 1280, height: 720, zoom: 1.0 },
  { width: 1280, height: 720, zoom: 1.1 },
  { width: 1280, height: 720, zoom: 1.25 },
  { width: 1366, height: 768, zoom: 1.0 },
  { width: 1536, height: 864, zoom: 1.0 }, // 1920x1080 @ 125% Windows DPI
  { width: 1600, height: 900, zoom: 1.0 },
  { width: 1600, height: 900, zoom: 1.25 },
  { width: 1920, height: 1080, zoom: 1.0 },
  { width: 1920, height: 1080, zoom: 1.5 },
  { width: 2560, height: 1440, zoom: 1.0 },
  { width: 2560, height: 1440, zoom: 1.5 },
];

test('FIX3 UI-REGRESSION-01: FocusMinimalLyrics preserves original arc-following layout without global shift or scrollbars', () => {
  const lyricsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/renderer/src/components/FocusMinimalLyrics.tsx'),
    'utf8',
  );
  const nowPlayingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/renderer/src/pages/NowPlayingPage.tsx'),
    'utf8',
  );

  // Must NOT contain FIX2-R2 global tonearm shift or scrollable normal-flow regressions
  assert.equal(lyricsSrc.includes('tonearmRightPx'), false, 'tonearmRightPx global inset must be removed');
  assert.equal(lyricsSrc.includes('safeInsetPx'), false, 'safeInsetPx column flattening must be removed');
  assert.equal(lyricsSrc.includes('overflow-y-auto'), false, 'scrollable Focus lyrics pane must be removed');
  assert.equal(nowPlayingSrc.includes('tonearmRightPx'), false, 'NowPlayingPage must not pass global tonearm inset');

  // Must preserve GPU 2D arc transform & overflow-visible stage
  assert.match(lyricsSrc, /overflow-visible/);
  assert.match(lyricsSrc, /translate3d\(\$\{renderDxPx\}px,\s*\$\{renderYPx\}px,\s*0\)/);

  // Verify curved per-group horizontal offsets across desktop viewports (Reference A geometry)
  const singleLineGroups = Array.from({ length: 11 }, (_, idx) => ({
    lines: [`Câu hát thử nghiệm đường cong vòng cung số ${idx + 1}`],
  }));

  for (const [vw, vh] of [
    [1280, 720],
    [1366, 768],
    [1600, 900],
    [1920, 1080],
    [2560, 1440],
  ] as const) {
    const placement = computeUnifiedVinylPlacement({
      viewportWidth: vw,
      viewportHeight: vh,
      isFocusMode: true,
    });
    const radial = computeFocusRadialLayout({
      viewportWidth: vw,
      viewportHeight: vh,
      placement,
      hasLyrics: true,
    });
    const c = radial.groupCLyrics;
    const focusArcRadiusPx = Math.max(120, c.guideRadius - radial.minGapPx);

    const layout = computeAdaptiveMultilineLyricLayout({
      lyricGroups: singleLineGroups,
      centerIndex: 5,
      preferredVisibleCount: c.visibleSlotCount,
      groupTopPx: c.topPx,
      maxWindowHeightPx: c.maxWindowHeightPx,
      maxWidthPx: c.maxWidthPx,
      baseLeftPx: c.baseLeftPx,
      guideCenterX: c.guideCenterX,
      guideCenterY: c.guideCenterY,
      guideRadius: c.guideRadius,
      focusArcRadiusPx,
      minGapPx: radial.minGapPx,
      centerFontPx: c.centerFontPx,
      adjFontPx: c.adjFontPx,
      outerFontPx: c.outerFontPx,
      adj3FontPx: c.adj3FontPx,
      farFontPx: c.farFontPx,
    });

    const deltas = Array.from(layout.positionsByDelta.keys()).sort((a, b) => a - b);
    assert.ok(deltas.length >= 5, `Expected >= 5 visible slots at ${vw}x${vh}`);

    const uniqueDx = new Set(deltas.map((d) => layout.positionsByDelta.get(d)!.dxPx));
    assert.ok(
      uniqueDx.size >= 4,
      `Expected curved distinct dxPx values (not flattened column) at ${vw}x${vh}, got ${[...uniqueDx].join(',')}`,
    );

    const centerPos = layout.positionsByDelta.get(0)!;
    const lowerPos = layout.positionsByDelta.get(2)!;
    assert.ok(
      lowerPos.dxPx < centerPos.dxPx,
      `Lower lyric slot must curve inward left along Vinyl rim at ${vw}x${vh}: lower=${lowerPos.dxPx} vs center=${centerPos.dxPx}`,
    );
    assert.ok(
      centerPos.dxPx <= 28,
      `Active center lyric must remain anchored near baseLeftPx without global horizontal shift at ${vw}x${vh}, got dx=${centerPos.dxPx}`,
    );

    // Verify strict typography & opacity hierarchy
    const adjPos = layout.positionsByDelta.get(1)!;
    assert.ok(centerPos.fontSizePx > adjPos.fontSizePx && adjPos.fontSizePx > lowerPos.fontSizePx);
    assert.equal(centerPos.opacity, 1.0);
    assert.equal(adjPos.opacity, 0.66);
    assert.equal(lowerPos.opacity, 0.44);
  }
});

test('FIX3 UI-BACKLOG-06: Dynamic 1-4+ line Vietnamese, English, CJK & long-token lyrics never overlap across viewport and zoom matrix', () => {
  // Synthetic lyrics modeling Reference C wrapping + 1/2/3/4-line & unspaced edge cases
  const syntheticFixtures = [
    // Fixture A: Reference C synthetic equivalent (2-line wrapped active lyric followed by short next1)
    [
      { lines: ['Câu mở đầu ngắn gọn trên đường cong'] },
      { lines: ['Một dòng lời thứ hai vừa đủ dài để ôm nhẹ theo viền đĩa than'] },
      { lines: ['Bước qua những thanh âm trong trẻo của buổi chiều muộn êm đềm'] },
      { lines: ['Cảm xúc lắng đọng khi giai điệu ngân vang qua từng khoảng lặng cuối thu'] },
      { lines: ['Câu hỏi ngắn phía dưới?'] },
      { lines: ['Dòng tiếp theo giữ nguyên khoảng cách và độ mờ theo thiết kế gốc'] },
      { lines: ['Khép lại khung cửa sổ lời nhạc đồng bộ mềm mại'] },
    ],
    // Fixture B: 3-line & 4-line active lyrics + bilingual CJK + long unspaced token
    [
      { lines: ['Opening English context line along the radial curve'] },
      {
        lines: [
          'Đây là câu hát tổng hợp dài ba đến bốn dòng nhằm kiểm tra cơ chế đo chiều cao thực tế và hội tụ hai bước chiều rộng trên đường vòng cung mà không cắt chữ hay gây chồng dòng lên câu kế tiếp',
          '日本語のサブタイトル行 · 한국어 보조 가사 라인',
        ],
      },
      { lines: ['chuỗikýựdàikhôngcóấuáchđểkiểmtrangắtdòngantoàntrênmọikíchthướccửasổ'.repeat(2)] },
      { lines: ['Fourth context line verifying clean downward spacing after tall active group'] },
      { lines: ['Fifth context line tapering smoothly in font size and opacity'] },
    ],
  ];

  for (const { width, height, zoom } of REPRESENTATIVE_MATRIX) {
    const cssW = Math.round(width / zoom);
    const cssH = Math.round(height / zoom);
    const placement = computeUnifiedVinylPlacement({
      viewportWidth: cssW,
      viewportHeight: cssH,
      isFocusMode: true,
    });
    const radial = computeFocusRadialLayout({
      viewportWidth: cssW,
      viewportHeight: cssH,
      placement,
      hasLyrics: true,
      hasMultilineLyrics: true,
    });
    const c = radial.groupCLyrics;
    const focusArcRadiusPx = Math.max(120, c.guideRadius - radial.minGapPx);

    for (const groups of syntheticFixtures) {
      for (let centerIdx = 0; centerIdx < groups.length; centerIdx += 1) {
        // Simulate real DOM height cache keyed STRICTLY by quantizeLyricSlotWidthPx(widthPx)
        const domMeasuredCache = new Map<string, number>();

        const passA = computeAdaptiveMultilineLyricLayout({
          lyricGroups: groups,
          centerIndex: centerIdx,
          preferredVisibleCount: c.visibleSlotCount,
          groupTopPx: c.topPx,
          maxWindowHeightPx: c.maxWindowHeightPx,
          maxWidthPx: c.maxWidthPx,
          baseLeftPx: c.baseLeftPx,
          guideCenterX: c.guideCenterX,
          guideCenterY: c.guideCenterY,
          guideRadius: c.guideRadius,
          focusArcRadiusPx,
          minGapPx: radial.minGapPx,
          centerFontPx: c.centerFontPx,
          adjFontPx: c.adjFontPx,
          outerFontPx: c.outerFontPx,
          adj3FontPx: c.adj3FontPx,
          farFontPx: c.farFontPx,
          getMeasuredHeight: (idx, fontPx, wPx) =>
            domMeasuredCache.get(`${idx}:${Math.round(fontPx)}:${quantizeLyricSlotWidthPx(wPx)}`),
        });

        // Populate simulated DOM heights even 28% taller than heuristic (representing text-wrap: pretty / custom font)
        for (const [, pos] of passA.positionsByDelta) {
          const bucketW = quantizeLyricSlotWidthPx(pos.widthPx);
          const simulatedDomH = Math.ceil(
            estimateLyricGroupHeightPx(
              groups[pos.groupIndex].lines,
              pos.fontSizePx,
              bucketW,
              pos.slotDelta === 0,
            ) * 1.28,
          );
          domMeasuredCache.set(`${pos.groupIndex}:${Math.round(pos.fontSizePx)}:${bucketW}`, simulatedDomH);
        }

        const passB = computeAdaptiveMultilineLyricLayout({
          lyricGroups: groups,
          centerIndex: centerIdx,
          preferredVisibleCount: c.visibleSlotCount,
          groupTopPx: c.topPx,
          maxWindowHeightPx: c.maxWindowHeightPx,
          maxWidthPx: c.maxWidthPx,
          baseLeftPx: c.baseLeftPx,
          guideCenterX: c.guideCenterX,
          guideCenterY: c.guideCenterY,
          guideRadius: c.guideRadius,
          focusArcRadiusPx,
          minGapPx: radial.minGapPx,
          centerFontPx: c.centerFontPx,
          adjFontPx: c.adjFontPx,
          outerFontPx: c.outerFontPx,
          adj3FontPx: c.adj3FontPx,
          farFontPx: c.farFontPx,
          getMeasuredHeight: (idx, fontPx, wPx) =>
            domMeasuredCache.get(`${idx}:${Math.round(fontPx)}:${quantizeLyricSlotWidthPx(wPx)}`),
        });

        const sorted = Array.from(passB.positionsByDelta.values()).sort((a, b) => a.yPx - b.yPx);
        for (let i = 1; i < sorted.length; i += 1) {
          const prev = sorted[i - 1];
          const curr = sorted[i];
          assert.ok(
            prev.yPx + prev.heightPx + 8 <= curr.yPx,
            `Overlap detected at ${width}x${height}@${zoom}x (center=${centerIdx}): slot ${prev.slotDelta} bottom=${prev.yPx + prev.heightPx} vs slot ${curr.slotDelta} top=${curr.yPx}`,
          );
        }

        for (const pos of sorted) {
          const leftScreenPx = c.baseLeftPx + pos.dxPx;
          const rightScreenPx = leftScreenPx + pos.widthPx;
          assert.ok(leftScreenPx >= 0, `Negative screen left at ${width}x${height}@${zoom}x`);
          assert.ok(
            rightScreenPx <= cssW + 1,
            `Horizontal overflow at ${width}x${height}@${zoom}x: right=${rightScreenPx} > cssW=${cssW}`,
          );
          if (!radial.isCompactFallback) {
            const rimTop = computeVinylRadialChordX(
              c.topPx + pos.yPx,
              c.guideCenterX,
              c.guideCenterY,
              focusArcRadiusPx,
            );
            assert.ok(
              leftScreenPx >= rimTop + 18,
              `Slot ${pos.slotDelta} must clear Focus progress arc rim at ${width}x${height}@${zoom}x`,
            );
          }
        }
      }
    }
  }
});

test('FIX4 Stage D: Vinyl spin policy honors profile presets, Reduced Motion, and recovers from initial hidden-window startup', () => {
  const basePrefs = {
    uiQualityPreset: 'balanced' as const,
    reducedMotion: false,
    vinylAnimation: true,
    backgroundEffects: true,
    dynamicAlbumColors: true,
  };

  //Balanced, High, AND Power Saver all permit 33 1/3 RPM Vinyl rotation when vinylAnimation=true & !reducedMotion
  for (const preset of ['high', 'balanced', 'power-saver'] as const) {
    const pol = resolveUiAnimationPolicy({ ...basePrefs, uiQualityPreset: preset }, {
      osReducedMotion: false,
      isWindowHidden: false,
    });
    assert.equal(pol.vinylSpinAllowed, true, `Preset ${preset} must allow vinyl spin`);
  }

  // Hidden window suppresses ONLY vinylSpinAllowed while keeping modeTransitionMs/lyricsTransitionMs intact
  const hiddenPol = resolveUiAnimationPolicy(basePrefs, {
    osReducedMotion: false,
    isWindowHidden: true,
  });
  assert.equal(hiddenPol.vinylSpinAllowed, false);
  assert.ok(hiddenPol.modeTransitionMs > 0);

  // Accessibility: either app reducedMotion or OS prefers-reduced-motion stops Vinyl spin
  assert.equal(
    resolveUiAnimationPolicy({ ...basePrefs, reducedMotion: true }, { osReducedMotion: false, isWindowHidden: false }).vinylSpinAllowed,
    false,
  );
  assert.equal(
    resolveUiAnimationPolicy(basePrefs, { osReducedMotion: true, isWindowHidden: false }).vinylSpinAllowed,
    false,
  );
  assert.equal(
    resolveUiAnimationPolicy({ ...basePrefs, vinylAnimation: false }, { osReducedMotion: false, isWindowHidden: false }).vinylSpinAllowed,
    false,
  );

  // Simulate Electron BrowserWindow({ show: false }) hidden state followed by visible pointer interaction without visibilitychange
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const origDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')
      ?? Object.getOwnPropertyDescriptor(document, 'hidden');
    let mockHidden = true;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => mockHidden,
    });
    try {
      document.dispatchEvent(new Event('visibilitychange'));
      assert.equal(getForegroundResumeSnapshot().isHidden, true);

      // Window becomes visible on screen without firing visibilitychange; user clicks inside window
      mockHidden = false;
      window.dispatchEvent(new Event('pointerdown'));
      assert.equal(getForegroundResumeSnapshot().isHidden, false);
      assert.equal(document.documentElement.dataset.appHidden, 'false');
    } finally {
      if (origDesc) {
        Object.defineProperty(document, 'hidden', origDesc);
      } else {
        delete (document as { hidden?: boolean }).hidden;
      }
      document.dispatchEvent(new Event('visibilitychange'));
    }
  }
});
