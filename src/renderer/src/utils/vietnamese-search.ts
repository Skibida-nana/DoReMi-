/**
 * Pure utilities for Vietnamese accent-insensitive + CJK/Unicode-safe search,
 * locale-aware Unicode sorting, synced lyrics lookup, and editorial gallery positioning.
 */

export { matchesNormalizedVietnameseQuery, matchesVietnameseQuery, normalizeVietnameseText } from '../../../shared/utils/library-search';

const unicodeCollator = new Intl.Collator(undefined, {
  sensitivity: 'base',
  numeric: true,
});

/**
 * Locale-aware Unicode comparator suitable for mixed Vietnamese, English,
 * Chinese, Japanese, and Korean metadata titles/artists/albums.
 */
export function compareUnicodeText(a: string, b: string): number {
  return unicodeCollator.compare(a.normalize('NFC'), b.normalize('NFC'));
}

export interface TimedLyricLine {
  timeSec: number;
  text: string;
}

/**
 * Returns the index of the active lyric line at currentTimeSec, or -1 if before the first timestamp.
 */
export function getActiveLyricIndex(lines: readonly TimedLyricLine[], currentTimeSec: number): number {
  if (lines.length === 0 || !Number.isFinite(currentTimeSec)) {
    return -1;
  }
  const threshold = currentTimeSec + 0.05;
  let lo = 0;
  let hi = lines.length - 1;
  let active = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].timeSec <= threshold) {
      active = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return active;
}

/**
 * Maps a circular list of `totalCount` items into 7 visual gallery slots (0..6),
 * where slot 3 is always `centerIndex`.
 */
export function getCircularGallerySlots(totalCount: number, centerIndex: number): number[] {
  if (totalCount <= 0) {
    return [];
  }
  const safeCenter = ((centerIndex % totalCount) + totalCount) % totalCount;
  const offsets = [-3, -2, -1, 0, 1, 2, 3];
  return offsets.map((offset) => ((safeCenter + offset) % totalCount + totalCount) % totalCount);
}

export interface EditorialSlotPlacement {
  itemIndex: number;
  slotIndex: number; // 0..6 where 3 is always center
  offset: number; // -3..3 where 0 is always center
}

/**
 * Computes non-repeating gallery placements for any playlist count:
 * - 0 items -> []
 * - 1 item  -> [{ itemIndex: 0, slotIndex: 3, offset: 0 }]
 * - 2..6 items -> balanced non-repeating slots centered on slot 3 (NEVER duplicates items!)
 * - 7+ items -> full 7-card layered circular stage (slots 0..6)
 */
export function getNonRepeatingEditorialSlots(
  totalCount: number,
  centerIndex: number,
  maxVisibleSlots = 7,
): EditorialSlotPlacement[] {
  if (totalCount <= 0) {
    return [];
  }

  const safeCenter = ((centerIndex % totalCount) + totalCount) % totalCount;
  const effectiveMax = Math.max(1, Math.min(7, maxVisibleSlots));
  const countToShow = Math.min(totalCount, effectiveMax);

  // Ordered offsets radiating outwards from center (0) so odd/even counts stay balanced
  const offsetOrder = [0, -1, 1, -2, 2, -3, 3];
  const placements: EditorialSlotPlacement[] = [];
  const usedItems = new Set<number>();

  for (let i = 0; i < offsetOrder.length && placements.length < countToShow; i += 1) {
    const offset = offsetOrder[i];
    const itemIndex = ((safeCenter + offset) % totalCount + totalCount) % totalCount;
    if (usedItems.has(itemIndex)) {
      continue;
    }
    usedItems.add(itemIndex);
    placements.push({
      itemIndex,
      slotIndex: 3 + offset,
      offset,
    });
  }

  return placements.sort((a, b) => a.slotIndex - b.slotIndex);
}
