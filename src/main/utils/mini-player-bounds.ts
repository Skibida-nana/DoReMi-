import {
  MINI_PLAYER_DIMENSIONS,
  type MiniPlayerBounds,
  type MiniPlayerDisplayMode,
} from '../../shared/types/mini-player';

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResolveMiniPlayerBoundsInput {
  mode: MiniPlayerDisplayMode;
  savedBounds?: MiniPlayerBounds | null;
  workAreas: DisplayWorkArea[];
  primaryWorkArea: DisplayWorkArea;
  snapToEdges?: boolean;
  snapThresholdPx?: number;
  marginPx?: number;
}

export interface ResolvedMiniPlayerRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Resolves safe logical coordinates for NỐT Mini across single/multi-monitor & DPI setups.
 * - Defaults to bottom-right of primary work area above taskbar.
 * - Clamps remembered coordinates into an available display workArea.
 * - Falls back to primary work area if the previously used monitor was disconnected.
 */
export function resolveMiniPlayerBounds(
  input: ResolveMiniPlayerBoundsInput,
): ResolvedMiniPlayerRect {
  const dims = MINI_PLAYER_DIMENSIONS[input.mode] ?? MINI_PLAYER_DIMENSIONS.standard;
  const width = dims.width;
  const height = dims.height;
  const margin = input.marginPx ?? 20;
  const snapThreshold = input.snapThresholdPx ?? 16;

  const defaultArea = input.primaryWorkArea;
  const defaultX = Math.round(defaultArea.x + Math.max(0, defaultArea.width - width - margin));
  const defaultY = Math.round(defaultArea.y + Math.max(0, defaultArea.height - height - margin));

  const saved = input.savedBounds;
  if (
    !saved ||
    typeof saved.x !== 'number' ||
    typeof saved.y !== 'number' ||
    !Number.isFinite(saved.x) ||
    !Number.isFinite(saved.y)
  ) {
    return { x: defaultX, y: defaultY, width, height };
  }

  const areas = input.workAreas.length > 0 ? input.workAreas : [defaultArea];
  const centerX = saved.x + width / 2;
  const centerY = saved.y + height / 2;

  // Find display containing the remembered window center (or closest display)
  let targetArea = areas.find(
    (area) =>
      centerX >= area.x &&
      centerX <= area.x + area.width &&
      centerY >= area.y &&
      centerY <= area.y + area.height,
  );

  if (!targetArea) {
    // Check if window overlaps at least 40px with any connected display
    targetArea = areas.find(
      (area) =>
        saved.x + width > area.x + 40 &&
        saved.x < area.x + area.width - 40 &&
        saved.y + height > area.y + 40 &&
        saved.y < area.y + area.height - 40,
    );
  }

  // If the previous monitor was disconnected, restore to primary default corner
  if (!targetArea) {
    return { x: defaultX, y: defaultY, width, height };
  }

  const minX = targetArea.x;
  const maxX = targetArea.x + Math.max(0, targetArea.width - width);
  const minY = targetArea.y;
  const maxY = targetArea.y + Math.max(0, targetArea.height - height);

  let x = Math.round(Math.max(minX, Math.min(maxX, saved.x)));
  let y = Math.round(Math.max(minY, Math.min(maxY, saved.y)));

  if (input.snapToEdges) {
    if (Math.abs(x - minX) <= snapThreshold) x = minX;
    else if (Math.abs(x - maxX) <= snapThreshold) x = maxX;
    if (Math.abs(y - minY) <= snapThreshold) y = minY;
    else if (Math.abs(y - maxY) <= snapThreshold) y = maxY;
  }

  return { x, y, width, height };
}
