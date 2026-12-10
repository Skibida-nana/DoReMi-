import type { PlaybackQueueState } from '../../../shared/types/player';

/**
 * Predicts the next playable trackId from the current queue state without mutating
 * queue order, shuffle state, or repeat counters.
 */
export function predictNextPlayableTrackId(
  queue: PlaybackQueueState,
  currentTrackId: string | null,
  isTrackPlayable: (trackId: string) => boolean,
): string | null {
  if (
    (queue.controls.repeatMode === 'one' || (queue.repeatRuntime.remainingReplays ?? 0) > 0) &&
    currentTrackId &&
    isTrackPlayable(currentTrackId)
  ) {
    return currentTrackId;
  }

  for (const entry of queue.upcoming) {
    if (isTrackPlayable(entry.trackId)) {
      return entry.trackId;
    }
  }

  if (queue.controls.repeatMode === 'all') {
    for (const entry of queue.history) {
      if (isTrackPlayable(entry.trackId)) {
        return entry.trackId;
      }
    }
    if (queue.context) {
      for (const trackId of queue.context.trackIds) {
        if (isTrackPlayable(trackId)) {
          return trackId;
        }
      }
    }
  }

  return null;
}
