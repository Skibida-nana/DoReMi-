import { useCallback, useEffect, useState } from 'react';
import {
  assertExperimentalFeatureEnabled,
  getExperimentalFeatureGates,
} from '../../../shared/contracts/feature-gates';
import type { TrackMomentUiItem } from '../components/MomentsSheet';

const LOCAL_MOMENTS_FALLBACK_KEY = 'not_moments_fallback_v1';

function readFallbackMoments(): TrackMomentUiItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_MOMENTS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as TrackMomentUiItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackMoments(items: TrackMomentUiItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_MOMENTS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function useTrackMoments(trackId: string | null, recordingIdentity: string, durationMs: number) {
  const enabled = getExperimentalFeatureGates().momentsMvp;
  const [moments, setMoments] = useState<TrackMomentUiItem[]>([]);

  const reload = useCallback(async () => {
    if (!enabled || !trackId) {
      setMoments([]);
      return;
    }
    try {
      const w = window as unknown as {
        __TAURI_INTERNALS__?: { invoke?: <T>(cmd: string, args?: unknown) => Promise<T> };
      };
      if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
        const res = await w.__TAURI_INTERNALS__.invoke<TrackMomentUiItem[]>('moments_list', { trackId });
        setMoments(Array.isArray(res) ? res : []);
        return;
      }
    } catch {
      // Fallback below
    }
    setMoments(readFallbackMoments().filter((m) => m.trackId === trackId));
  }, [enabled, trackId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveMoment = useCallback(
    async (timestampMs: number, label: string) => {
      assertExperimentalFeatureEnabled('momentsMvp');
      if (!trackId) return;
      const safeTs = Math.max(0, Math.round(timestampMs));
      const recId = recordingIdentity || `track:${trackId}`;
      try {
        const w = window as unknown as {
          __TAURI_INTERNALS__?: { invoke?: <T>(cmd: string, args?: unknown) => Promise<T> };
        };
        if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
          await w.__TAURI_INTERNALS__.invoke('moments_create', {
            input: {
              trackId,
              recordingIdentity: recId,
              timestampMs: safeTs,
              trackDurationMs: Math.max(0, Math.round(durationMs)),
              label,
              sourceDeviceId: 'windows-desktop',
            },
          });
          await reload();
          return;
        }
      } catch {
        // Fallback below
      }
      const nextItem: TrackMomentUiItem = {
        id: `mom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        trackId,
        recordingIdentity: recId,
        timestampMs: safeTs,
        trackDurationMs: Math.max(0, Math.round(durationMs)),
        label,
        updatedAt: new Date().toISOString(),
        status: 'available',
      };
      const all = [...readFallbackMoments(), nextItem];
      writeFallbackMoments(all);
      setMoments(all.filter((m) => m.trackId === trackId));
    },
    [trackId, recordingIdentity, durationMs, reload],
  );

  const renameMoment = useCallback(
    async (id: string, nextLabel: string) => {
      assertExperimentalFeatureEnabled('momentsMvp');
      try {
        const w = window as unknown as {
          __TAURI_INTERNALS__?: { invoke?: <T>(cmd: string, args?: unknown) => Promise<T> };
        };
        if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
          await w.__TAURI_INTERNALS__.invoke('moments_update', { id, label: nextLabel });
          await reload();
          return;
        }
      } catch {
        // Fallback
      }
      const all = readFallbackMoments().map((m) => (m.id === id ? { ...m, label: nextLabel } : m));
      writeFallbackMoments(all);
      setMoments(all.filter((m) => m.trackId === trackId));
    },
    [trackId, reload],
  );

  const deleteMoment = useCallback(
    async (id: string) => {
      assertExperimentalFeatureEnabled('momentsMvp');
      try {
        const w = window as unknown as {
          __TAURI_INTERNALS__?: { invoke?: <T>(cmd: string, args?: unknown) => Promise<T> };
        };
        if (typeof w.__TAURI_INTERNALS__?.invoke === 'function') {
          await w.__TAURI_INTERNALS__.invoke('moments_delete', { id });
          await reload();
          return;
        }
      } catch {
        // Fallback
      }
      const all = readFallbackMoments().filter((m) => m.id !== id);
      writeFallbackMoments(all);
      setMoments(all.filter((m) => m.trackId === trackId));
    },
    [trackId, reload],
  );

  return { enabled, moments, saveMoment, renameMoment, deleteMoment, reload };
}
