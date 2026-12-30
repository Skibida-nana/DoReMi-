/**
 * Pure auto-centering scroll math for synchronized LRC lyrics viewports.
 * Works identically for single-line and wrapped multi-line lyric rows.
 */

export const LYRICS_MANUAL_SCROLL_RESUME_MS = 4500;

export interface CenteredLyricScrollInput {
  containerScrollTop: number;
  containerTop: number;
  containerHeight: number;
  activeTop: number;
  activeHeight: number;
  scrollHeight: number;
}

/**
 * Computes the `scrollTop` that places the active lyric element's vertical midpoint
 * at the exact vertical center (50%) of the scrollable lyrics viewport, clamped to valid bounds.
 */
export function computeCenteredLyricScrollTop(input: CenteredLyricScrollInput): number {
  const {
    containerScrollTop,
    containerTop,
    containerHeight,
    activeTop,
    activeHeight,
    scrollHeight,
  } = input;

  if (
    !Number.isFinite(containerScrollTop) ||
    !Number.isFinite(containerTop) ||
    !Number.isFinite(containerHeight) ||
    !Number.isFinite(activeTop) ||
    !Number.isFinite(activeHeight) ||
    containerHeight <= 0
  ) {
    return 0;
  }

  const maxScrollTop = Math.max(0, scrollHeight - containerHeight);
  const activeMidOffsetInViewport = activeTop - containerTop + activeHeight * 0.5;
  const targetTop = containerScrollTop + activeMidOffsetInViewport - containerHeight * 0.5;

  return Math.max(0, Math.min(maxScrollTop, targetTop));
}
