import {
  computeAdaptiveFocusArcGeometry,
  computeEclipseFocusArcGeometry,
} from './circular-progress';
import { computeSpectrumRingGeometry } from './audio-telemetry';
import {
  buildRadialLyricSlotOffsets,
  computeFocusRadialLayout,
  computeOrbitalLyricsRegionLayout,
  computeUnifiedVinylPlacement,
  type FocusRadialLayout,
  type OrbitalLyricsRegionLayout,
  type UnifiedVinylPlacement,
} from './focus-radial-layout';
import {
  VINYL_DISC_RADIUS,
  VINYL_LABEL_RADIUS,
  VINYL_RING_RADIUS,
  VINYL_VIEWBOX_HEIGHT,
  VINYL_VIEWBOX_WIDTH,
  computeEclipseTonearmGeometry,
  computeVinylTonearmGeometry,
} from './vinyl-geometry';

export type AdaptiveLayoutState =
  | 'immersive'
  | 'lyrics'
  | 'interaction'
  | 'queue'
  | 'pure-view';

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface AdaptiveGeometryInput {
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio?: number;
  mode: 'standard' | 'focus' | 'orbital';
  layoutState: AdaptiveLayoutState;
  hasLyrics: boolean;
  isPlaying: boolean;
  isSwappingOff?: boolean;
  progressRatio?: number;
  keepTonearmOnGroove?: boolean;
  tonearmVisible?: boolean;
  spectrumVisible?: boolean;
  pureAudioRequested?: boolean;
  isOrbitalLyricsOpen?: boolean;
  isQueueOpen?: boolean;
  measuredTitleHeightPx?: number;
  hasMultilineLyrics?: boolean;
}

export interface AdaptiveGeometryModel {
  viewport: {
    width: number;
    height: number;
    aspectRatio: number;
    dpr: number;
    isUltrawide: boolean;
    isCompact: boolean;
  };
  availableContentBounds: RectBounds;
  mode: 'standard' | 'focus' | 'orbital';
  layoutState: AdaptiveLayoutState;
  placement: UnifiedVinylPlacement;
  focusRadial: FocusRadialLayout;
  orbitalLyricsRegion: OrbitalLyricsRegionLayout;
  disc: {
    centerX: number;
    centerY: number;
    radiusPx: number;
    diameterPx: number;
    labelRadiusPx: number;
    rimAnchorX: number;
    rimAnchorY: number;
    visibleArc: {
      startDeg: number;
      endDeg: number;
      sweepDeg: number;
    };
    visibleFraction: number;
  };
  waveform: {
    radiusPx: number;
    innerRadiusPx: number;
    outerRadiusPx: number;
    startDeg: number;
    endDeg: number;
    sweepDeg: number;
  };
  spectrum: {
    radiusPx: number;
    maxExtendPx: number;
    startDeg: number;
    endDeg: number;
  };
  tonearm: {
    pivotX: number;
    pivotY: number;
    stylusX: number;
    stylusY: number;
    angleDeg: number;
    visible: boolean;
    onGrooves: boolean;
  };
  regions: {
    trackIdentity: RectBounds;
    playbackControls: RectBounds;
    lyrics: RectBounds;
    queue: RectBounds & { open: boolean };
  };
  safeZones: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  collisionBounds: {
    discRightEdgePx: number;
    spectrumOuterRightEdgePx: number;
    contentRightLimitPx: number;
    minGapPx: number;
    hasCollision: boolean;
  };
}

function makeRect(left: number, top: number, width: number, height: number): RectBounds {
  const safeW = Math.max(0, Math.round(width));
  const safeH = Math.max(0, Math.round(height));
  const safeL = Math.round(left);
  const safeT = Math.round(top);
  return {
    left: safeL,
    top: safeT,
    width: safeW,
    height: safeH,
    right: safeL + safeW,
    bottom: safeT + safeH,
  };
}

/**
 * Unified Adaptive Geometry Engine for Focus Vinyl 2.0 & Orbital 2.0.
 *
 * Inspired by ZYX's rim-anchor principle: anchors the visible disc rim and safe
 * content zones first, then derives disc center, radius, radial waveform arc,
 * 360°/arc spectrum lane, tonearm pivot/stylus coordinates, and lyrics/controls/queue
 * regions from a single source of truth.
 */
export function computeAdaptiveGeometry(input: AdaptiveGeometryInput): AdaptiveGeometryModel {
  const vw = Math.max(480, Math.round(input.viewportWidth || 1366));
  const vh = Math.max(420, Math.round(input.viewportHeight || 768));
  const dpr =
    typeof input.devicePixelRatio === 'number' && Number.isFinite(input.devicePixelRatio)
      ? Math.max(1, Math.min(3, input.devicePixelRatio))
      : 1;
  const aspectRatio = vw / vh;
  const isUltrawide = aspectRatio >= 2.1;
  const isCompact = vw < 980 || vh < 620;

  // On ultrawide monitors (e.g. 3440x1440, 5120x1440), bound the active editorial stage
  // so elements stay cohesive instead of drifting thousands of pixels apart.
  const maxStageWidth = isUltrawide ? Math.min(vw, Math.round(vh * 1.95)) : vw;
  const stageLeftOffset = isUltrawide ? Math.round((vw - maxStageWidth) * 0.5) : 0;

  const safeZones = {
    top: 52,
    bottom: input.mode === 'orbital' ? 168 : 28,
    left: Math.max(20, stageLeftOffset + 20),
    right: Math.max(20, vw - (stageLeftOffset + maxStageWidth) + 24),
  };

  const queueReserveWidth =
    input.isQueueOpen && vw >= 1080 ? Math.min(380, Math.round(maxStageWidth * 0.26)) : 0;

  const availableContentBounds = makeRect(
    stageLeftOffset,
    safeZones.top,
    maxStageWidth - queueReserveWidth,
    vh - safeZones.top - safeZones.bottom,
  );

  // Use bounded stage width for placement/radial calculation on ultrawide, then offset if centered
  const effectiveStageVw = Math.max(640, maxStageWidth - (input.mode === 'focus' ? Math.round(queueReserveWidth * 0.45) : 0));

  const basePlacement = computeUnifiedVinylPlacement({
    viewportWidth: effectiveStageVw,
    viewportHeight: vh,
    isFocusMode: input.mode === 'focus',
    mode: input.mode,
    isOrbitalLyricsOpen: input.mode === 'orbital' && Boolean(input.isOrbitalLyricsOpen),
  });

  // IPX-01 FIX1: Separate geometry policies for Focus Eclipse (upper-right) & Orbital 2.1 (expanded)
  let adjustedPlacement: UnifiedVinylPlacement = basePlacement;
  if (input.mode === 'focus') {
    const discDiameterPerStage = (VINYL_DISC_RADIUS * 2) / VINYL_VIEWBOX_HEIGHT;
    const desiredDiscDiam = Math.round(
      vh * (effectiveStageVw >= 1440 ? 1.38 : effectiveStageVw >= 1120 ? 1.28 : 1.08),
    );
    const targetSizePx = Math.round(desiredDiscDiam / discDiameterPerStage);
    const scale = targetSizePx / basePlacement.baseSizePx;
    const discRadiusPx = Math.round(targetSizePx * (VINYL_DISC_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const labelRadiusPx = Math.round(targetSizePx * (VINYL_LABEL_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const ringRadiusPx = Math.round(targetSizePx * (VINYL_RING_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const arcOffsetPx = Math.round(Math.max(14, Math.min(22, vh * 0.02)));
    const focusArcRadiusPx = discRadiusPx + arcOffsetPx;
    const centerX = Math.round(stageLeftOffset + effectiveStageVw * (isCompact ? 0.86 : 0.82));
    const centerY = Math.round(vh * (isCompact ? 0.21 : 0.25));
    adjustedPlacement = {
      ...basePlacement,
      scale,
      targetSizePx,
      actualDiscDiameterPx: discRadiusPx * 2,
      discToViewportHeightRatio: (discRadiusPx * 2) / vh,
      centerX,
      centerY,
      translateX: Math.round(centerX - 0.5 * targetSizePx),
      translateY: Math.round(centerY - 0.5 * targetSizePx),
      ringRadiusPx,
      focusArcRadiusPx,
      discRadiusPx,
      labelRadiusPx,
    };
  } else if (input.mode === 'orbital') {
    const orbitalLyricsShifted = Boolean(input.isOrbitalLyricsOpen && vw >= 960);
    const expandedTargetSize = orbitalLyricsShifted
      ? Math.max(300, Math.min(Math.round(effectiveStageVw * 0.50), Math.round(vh * 0.70)))
      : Math.max(340, Math.min(Math.round(effectiveStageVw * 0.64), Math.round(vh * 0.80)));
    const scale = expandedTargetSize / basePlacement.baseSizePx;
    const discRadiusPx = Math.round(expandedTargetSize * (VINYL_DISC_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const labelRadiusPx = Math.round(expandedTargetSize * (VINYL_LABEL_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const ringRadiusPx = Math.round(expandedTargetSize * (VINYL_RING_RADIUS / VINYL_VIEWBOX_HEIGHT));
    const centerX = orbitalLyricsShifted
      ? Math.round(stageLeftOffset + effectiveStageVw * 0.31)
      : Math.round(stageLeftOffset + effectiveStageVw * 0.50);
    const centerY = Math.round(vh * 0.44);
    adjustedPlacement = {
      ...basePlacement,
      scale,
      targetSizePx: expandedTargetSize,
      actualDiscDiameterPx: discRadiusPx * 2,
      discToViewportHeightRatio: (discRadiusPx * 2) / vh,
      centerX,
      centerY,
      translateX: Math.round(centerX - 0.5 * expandedTargetSize),
      translateY: Math.round(centerY - 0.5 * expandedTargetSize),
      ringRadiusPx,
      focusArcRadiusPx: discRadiusPx + 16,
      discRadiusPx,
      labelRadiusPx,
    };
  } else if (stageLeftOffset > 0) {
    adjustedPlacement = {
      ...basePlacement,
      centerX: basePlacement.centerX + stageLeftOffset,
      translateX: basePlacement.translateX + stageLeftOffset,
    };
  }

  let finalPlacement = adjustedPlacement;
  if (input.mode === 'orbital') {
    const ringGeom = computeSpectrumRingGeometry('orbital', adjustedPlacement.discRadiusPx);
    const totalOrbitalRadius = ringGeom.baseRadiusPx + ringGeom.maxExtendPx;
    const maxAllowedRadiusY = Math.max(120, Math.min(adjustedPlacement.centerY - 46, vh - 172 - adjustedPlacement.centerY));
    const maxAllowedRadiusX =
      input.isOrbitalLyricsOpen && vw >= 960
        ? Math.max(120, adjustedPlacement.centerX - 18)
        : Math.max(120, Math.min(adjustedPlacement.centerX - 18, vw - adjustedPlacement.centerX - 18));
    const maxSafeOrbitalRadius = Math.min(maxAllowedRadiusY, maxAllowedRadiusX);

    if (totalOrbitalRadius > maxSafeOrbitalRadius && totalOrbitalRadius > 0) {
      const shrink = Math.max(0.65, maxSafeOrbitalRadius / totalOrbitalRadius);
      const nextTargetSize = Math.round(adjustedPlacement.targetSizePx * shrink);
      const nextScale = nextTargetSize / adjustedPlacement.baseSizePx;
      const nextDiscR = Math.round(adjustedPlacement.discRadiusPx * shrink);
      const nextLabelR = Math.round(adjustedPlacement.labelRadiusPx * shrink);
      const nextRingR = Math.round(adjustedPlacement.ringRadiusPx * shrink);
      finalPlacement = {
        ...adjustedPlacement,
        targetSizePx: nextTargetSize,
        scale: nextScale,
        discRadiusPx: nextDiscR,
        actualDiscDiameterPx: nextDiscR * 2,
        labelRadiusPx: nextLabelR,
        ringRadiusPx: nextRingR,
        focusArcRadiusPx: nextDiscR + 16,
        translateX: Math.round(adjustedPlacement.centerX - 0.5 * nextTargetSize),
        translateY: Math.round(adjustedPlacement.centerY - 0.5 * nextTargetSize),
      };
    }
  }

  const spectrumActive = Boolean(input.spectrumVisible && !input.pureAudioRequested);

  let focusRadial: FocusRadialLayout;
  if (input.mode === 'focus') {
    const leftMargin = stageLeftOffset + Math.max(36, Math.round(effectiveStageVw * 0.055));
    const minGapPx = effectiveStageVw >= 1440 ? 44 : 30;
    const focusSpectrumOuter = spectrumActive
      ? finalPlacement.discRadiusPx + 38 + 56
      : finalPlacement.focusArcRadiusPx;

    const titleFontPx = Math.round(Math.max(42, Math.min(76, effectiveStageVw * 0.040)));
    const approxTitleHeightPx =
      input.measuredTitleHeightPx && input.measuredTitleHeightPx > 32
        ? Math.round(input.measuredTitleHeightPx)
        : Math.round(titleFontPx * 1.08);
    const artistHeight = Math.round(Math.max(20, Math.min(28, effectiveStageVw * 0.0155)) * 1.3);

    // Lower center of gravity: grounded in lower-left diagonal when Lyrics OFF,
    // or mid-left editorial band when Lyrics ON so Title/Controls/Lyrics form one cohesive unit.
    const groupATop = input.hasLyrics
      ? Math.round(vh * (isCompact ? 0.16 : 0.24))
      : Math.round(vh * (isCompact ? 0.34 : 0.44));

    const dyAtGroupA = Math.abs(groupATop + approxTitleHeightPx * 0.5 - finalPlacement.centerY);
    const safeOuterXAtGroupA =
      dyAtGroupA < focusSpectrumOuter
        ? Math.round(finalPlacement.centerX - Math.sqrt(Math.max(0, focusSpectrumOuter * focusSpectrumOuter - dyAtGroupA * dyAtGroupA)))
        : Math.round(finalPlacement.centerX - finalPlacement.discRadiusPx * 0.35);

    const editorialMaxWidth = Math.max(
      270,
      Math.min(
        Math.round(effectiveStageVw * 0.46),
        safeOuterXAtGroupA - leftMargin - minGapPx,
        vw - leftMargin - queueReserveWidth - 36,
      ),
    );
    const groupBTop = Math.round(groupATop + approxTitleHeightPx + 8 + artistHeight + 20);
    const groupCTop = Math.round(groupBTop + 70);
    const maxWindowHeightPx = Math.max(150, vh - groupCTop - 32);

    const centerFontPx = Math.round(Math.max(24, Math.min(30, effectiveStageVw * 0.0165)));
    const adjFontPx = Math.round(Math.max(18, Math.min(22, effectiveStageVw * 0.012)));
    const outerFontPx = Math.round(Math.max(16, Math.min(18, effectiveStageVw * 0.010)));
    const adj3FontPx = Math.round(Math.max(14, Math.min(16, effectiveStageVw * 0.009)));
    const farFontPx = Math.round(Math.max(13, Math.min(15, effectiveStageVw * 0.008)));
    const visibleSlotCount: 5 | 7 | 9 = maxWindowHeightPx >= 340 ? 7 : 5;
    const geom = buildRadialLyricSlotOffsets(visibleSlotCount, vh >= 900 ? 1.0 : 0.92, input.hasMultilineLyrics ? 8 : 0);
    const half = Math.floor(visibleSlotCount / 2);
    const slotOpacities = Array.from({ length: visibleSlotCount }, (_, idx) => {
      const dist = Math.abs(idx - half);
      return dist === 0 ? 1 : dist === 1 ? 0.66 : dist === 2 ? 0.44 : 0.29;
    });
    const slotFontSizes = Array.from({ length: visibleSlotCount }, (_, idx) => {
      const dist = Math.abs(idx - half);
      return dist === 0 ? centerFontPx : dist === 1 ? adjFontPx : dist === 2 ? outerFontPx : adj3FontPx;
    });
    const guideRadius = 560;
    const guideCenterX = leftMargin - guideRadius;
    const guideCenterY = groupCTop + Math.round(maxWindowHeightPx * 0.46);

    focusRadial = {
      isCompactFallback: isCompact,
      contentRightLimitPx: leftMargin + editorialMaxWidth,
      vinylRightEdgePx: Math.round(finalPlacement.centerX + finalPlacement.focusArcRadiusPx),
      minGapPx,
      groupATrackIdentity: {
        leftPx: leftMargin,
        topPx: groupATop,
        maxWidthPx: editorialMaxWidth,
        titleArtistGapPx: 4,
        artistRadialOffsetPx: 0,
        approxTitleHeightPx,
      },
      groupBPlaybackInteraction: {
        leftPx: leftMargin,
        topPx: groupBTop,
        maxWidthPx: editorialMaxWidth,
        progressWidthPx: Math.min(editorialMaxWidth, 420),
        controlsToProgressGapPx: 10,
      },
      groupCLyrics: {
        baseLeftPx: leftMargin,
        topPx: groupCTop,
        maxWidthPx: editorialMaxWidth,
        slotStepY: geom.avgStepY,
        centerSlotYInGroup: geom.centerSlotYInGroup,
        guideCenterX,
        guideCenterY,
        guideRadius,
        centerFontPx,
        adjFontPx,
        outerFontPx,
        adj3FontPx,
        farFontPx,
        visibleSlotCount,
        slotTopOffsetsPx: geom.slotTopOffsetsPx,
        windowHeightPx: geom.windowHeightPx,
        maxWindowHeightPx,
        slotOpacities,
        slotFontSizes,
      },
      titleBand: { leftPx: leftMargin, maxWidthPx: editorialMaxWidth, topPx: groupATop },
      artistBand: { leftPx: leftMargin, maxWidthPx: editorialMaxWidth, topPx: groupATop + approxTitleHeightPx + 4 },
      controlsBand: { leftPx: leftMargin, maxWidthPx: editorialMaxWidth, topPx: groupBTop },
      lyricsBand: { leftPx: leftMargin, maxWidthPx: editorialMaxWidth, topPx: groupCTop },
    };
  } else {
    focusRadial = computeFocusRadialLayout({
      viewportWidth: stageLeftOffset > 0 ? Math.min(vw, stageLeftOffset + maxStageWidth) : vw,
      viewportHeight: vh,
      placement: finalPlacement,
      hasLyrics: input.hasLyrics,
      measuredTitleHeightPx: input.measuredTitleHeightPx,
      hasMultilineLyrics: input.hasMultilineLyrics,
      reserveSpectrumClearance: spectrumActive,
    });
  }

  const orbitalLyricsRegion = computeOrbitalLyricsRegionLayout({
    viewportWidth: vw,
    viewportHeight: vh,
    placement: finalPlacement,
    hasMultilineLyrics: input.hasMultilineLyrics,
  });

  const arcGeom =
    input.mode === 'focus'
      ? computeEclipseFocusArcGeometry({
          centerXSvg: 500,
          centerYSvg: 500,
          radiusSvg: 418 * (finalPlacement.focusArcRadiusPx / Math.max(1, finalPlacement.discRadiusPx)),
          centerViewportX: finalPlacement.centerX,
          centerViewportY: finalPlacement.centerY,
          arcRadiusPx: finalPlacement.focusArcRadiusPx,
          viewportWidth: vw,
          viewportHeight: vh,
          progressRatio: input.progressRatio ?? 0,
        })
      : computeAdaptiveFocusArcGeometry({
          centerXSvg: 500,
          centerYSvg: 500,
          radiusSvg: 418 * (finalPlacement.focusArcRadiusPx / Math.max(1, finalPlacement.discRadiusPx)),
          centerViewportX: finalPlacement.centerX,
          centerViewportY: finalPlacement.centerY,
          arcRadiusPx: finalPlacement.focusArcRadiusPx,
          viewportHeight: vh,
          progressRatio: input.progressRatio ?? 0,
        });

  const spectrumVariant = input.mode === 'orbital' ? 'orbital' : input.mode === 'focus' ? 'arc' : 'horizontal';
  const spectrumGeom = computeSpectrumRingGeometry(spectrumVariant, finalPlacement.discRadiusPx);

  const tonearmGeom =
    input.mode === 'focus'
      ? computeEclipseTonearmGeometry({
          isPlaying: input.isPlaying,
          isSwappingOff: Boolean(input.isSwappingOff),
          progressRatio: input.progressRatio,
          forceOnGroove: input.keepTonearmOnGroove,
        })
      : computeVinylTonearmGeometry({
          isPlaying: input.isPlaying,
          isSwappingOff: Boolean(input.isSwappingOff),
          progressRatio: input.progressRatio,
          forceOnGroove: input.keepTonearmOnGroove,
        });

  const stageScale = finalPlacement.scale;
  const stageLeft = finalPlacement.translateX;
  const stageTop = finalPlacement.translateY;
  const svgToScreenX = (sx: number) =>
    stageLeft + (sx / VINYL_VIEWBOX_WIDTH) * finalPlacement.baseSizePx * (VINYL_VIEWBOX_WIDTH / VINYL_VIEWBOX_HEIGHT) * stageScale;
  const svgToScreenY = (sy: number) =>
    stageTop + (sy / VINYL_VIEWBOX_HEIGHT) * finalPlacement.baseSizePx * stageScale;

  const trackIdentityRect =
    input.mode === 'focus'
      ? makeRect(
          focusRadial.groupATrackIdentity.leftPx,
          focusRadial.groupATrackIdentity.topPx,
          focusRadial.groupATrackIdentity.maxWidthPx,
          focusRadial.groupATrackIdentity.approxTitleHeightPx + 36,
        )
      : makeRect(Math.max(24, Math.round((vw - 640) * 0.5)), vh - 140, Math.min(640, vw - 48), 54);

  const playbackControlsRect =
    input.mode === 'focus'
      ? makeRect(
          focusRadial.groupBPlaybackInteraction.leftPx,
          focusRadial.groupBPlaybackInteraction.topPx,
          focusRadial.groupBPlaybackInteraction.progressWidthPx,
          64,
        )
      : makeRect(Math.max(24, Math.round((vw - 480) * 0.5)), vh - 86, Math.min(480, vw - 48), 68);

  const lyricsRect =
    input.mode === 'focus'
      ? makeRect(
          focusRadial.groupCLyrics.baseLeftPx,
          focusRadial.groupCLyrics.topPx,
          focusRadial.groupCLyrics.maxWidthPx,
          focusRadial.groupCLyrics.maxWindowHeightPx,
        )
      : makeRect(
          orbitalLyricsRegion.leftPx,
          orbitalLyricsRegion.topPx,
          orbitalLyricsRegion.maxWidthPx,
          orbitalLyricsRegion.maxHeightPx,
        );

  const queueWidth = Math.min(380, Math.round(vw * 0.28));
  const queueRect = {
    ...makeRect(vw - queueWidth - 16, safeZones.top + 8, queueWidth, vh - safeZones.top - 32),
    open: Boolean(input.isQueueOpen),
  };

  const discRightEdgePx = Math.round(finalPlacement.centerX + finalPlacement.discRadiusPx);
  const spectrumOuterRightEdgePx = spectrumActive
    ? Math.round(finalPlacement.centerX + spectrumGeom.baseRadiusPx + spectrumGeom.maxExtendPx)
    : Math.round(finalPlacement.centerX + finalPlacement.focusArcRadiusPx);

  const hasCollision =
    input.mode === 'focus'
      ? focusRadial.groupCLyrics.baseLeftPx + focusRadial.groupCLyrics.maxWidthPx >
        finalPlacement.centerX - Math.round(finalPlacement.discRadiusPx * 0.15)
      : false;

  return {
    viewport: {
      width: vw,
      height: vh,
      aspectRatio,
      dpr,
      isUltrawide,
      isCompact,
    },
    availableContentBounds,
    mode: input.mode,
    layoutState: input.layoutState,
    placement: finalPlacement,
    focusRadial,
    orbitalLyricsRegion,
    disc: {
      centerX: finalPlacement.centerX,
      centerY: finalPlacement.centerY,
      radiusPx: finalPlacement.discRadiusPx,
      diameterPx: finalPlacement.actualDiscDiameterPx,
      labelRadiusPx: finalPlacement.labelRadiusPx,
      rimAnchorX: Math.round(finalPlacement.centerX + finalPlacement.focusArcRadiusPx),
      rimAnchorY: finalPlacement.centerY,
      visibleArc: {
        startDeg: arcGeom.startAngleDeg,
        endDeg: arcGeom.endAngleDeg,
        sweepDeg: arcGeom.sweepAngleDeg,
      },
      visibleFraction: finalPlacement.visibleLabelAreaFraction,
    },
    waveform: {
      radiusPx: finalPlacement.focusArcRadiusPx,
      innerRadiusPx: Math.max(finalPlacement.discRadiusPx + 4, finalPlacement.focusArcRadiusPx - 10),
      outerRadiusPx: finalPlacement.focusArcRadiusPx + 12,
      startDeg: arcGeom.startAngleDeg,
      endDeg: arcGeom.endAngleDeg,
      sweepDeg: arcGeom.sweepAngleDeg,
    },
    spectrum: {
      radiusPx: spectrumGeom.baseRadiusPx,
      maxExtendPx: spectrumGeom.maxExtendPx,
      startDeg: (spectrumGeom.startAngle * 180) / Math.PI,
      endDeg: (spectrumGeom.endAngle * 180) / Math.PI,
    },
    tonearm: {
      pivotX: Math.round(svgToScreenX(tonearmGeom.pivotX)),
      pivotY: Math.round(svgToScreenY(tonearmGeom.pivotY)),
      stylusX: Math.round(svgToScreenX(tonearmGeom.needleX)),
      stylusY: Math.round(svgToScreenY(tonearmGeom.needleY)),
      angleDeg: tonearmGeom.angleDeg,
      visible: input.mode !== 'orbital' && (input.tonearmVisible ?? true),
      onGrooves: tonearmGeom.isNeedleOnGrooves,
    },
    regions: {
      trackIdentity: trackIdentityRect,
      playbackControls: playbackControlsRect,
      lyrics: lyricsRect,
      queue: queueRect,
    },
    safeZones,
    collisionBounds: {
      discRightEdgePx,
      spectrumOuterRightEdgePx,
      contentRightLimitPx: focusRadial.contentRightLimitPx,
      minGapPx: focusRadial.minGapPx,
      hasCollision,
    },
  };
}
