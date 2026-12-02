import { useSyncExternalStore } from 'react';
import type { SleepTimerPreset, SleepTimerState } from '../../../shared/types/stage6';
import { SleepTimerController } from '../../../shared/utils/sleep-timer';
import { playerActions } from './player-store';

const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

const controller = new SleepTimerController({
  onExpire: () => {
    playerActions.stopPlayback('sleep-timer');
    notifyListeners();
  },
  onChange: () => {
    notifyListeners();
  },
});

playerActions.setAutoContinueBlocker(() => sleepTimerActions.shouldBlockNaturalContinuation());

if (typeof window !== 'undefined') {
  const handleWakeCheck = () => {
    controller.checkTick();
  };
  window.addEventListener('focus', handleWakeCheck);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        handleWakeCheck();
      }
    });
  }
}

export const sleepTimerActions = {
  getState: (): SleepTimerState => controller.getState(),
  start: (preset: SleepTimerPreset, options?: { customDurationMs?: number }): SleepTimerState => {
    const currentTrackId = playerActions.getPlaybackState().currentTrackId;
    return controller.start(preset, {
      currentTrackId,
      customDurationMs: options?.customDurationMs,
    });
  },
  cancel: (): SleepTimerState => controller.cancel(),
  checkDeadline: (): boolean => controller.checkTick(),
  shouldBlockNaturalContinuation: (): boolean => {
    if (controller.checkTick()) {
      return true;
    }
    return controller.handleNaturalTrackEnd();
  },
};

export function getSleepTimerSnapshot(): SleepTimerState {
  return controller.getState();
}

export function subscribeSleepTimer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSleepTimerState(): SleepTimerState {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange);
      return () => {
        listeners.delete(onStoreChange);
      };
    },
    () => controller.getState(),
  );
}
