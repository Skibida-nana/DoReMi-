import { useEffect, useRef, useState } from 'react';

export interface PreloadedArtworkState {
  activeUrl: string;
  previousUrl: string | null;
  isCrossfading: boolean;
}

/**
 * ECU-06.1: Latest-wins preloaded artwork state machine.
 * Preloads incoming artwork before swapping, cancels stale requests on rapid Next/Previous,
 * falls back cleanly on error, and releases obsolete previous image references after crossfade.
 */
export function usePreloadedArtwork(
  targetUrl: string,
  fallbackUrl: string,
  reducedMotion: boolean,
  crossfadeMs = 480,
): PreloadedArtworkState {
  const safeTarget = targetUrl || fallbackUrl;
  const [state, setState] = useState<PreloadedArtworkState>({
    activeUrl: safeTarget,
    previousUrl: null,
    isCrossfading: false,
  });
  const latestReqIdRef = useRef(0);
  const cleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const nextUrl = targetUrl || fallbackUrl;
    if (nextUrl === state.activeUrl) {
      return;
    }

    const reqId = ++latestReqIdRef.current;
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    if (reducedMotion || crossfadeMs <= 0) {
      setState({ activeUrl: nextUrl, previousUrl: null, isCrossfading: false });
      return;
    }

    let cancelled = false;
    const applyNext = (resolvedUrl: string) => {
      if (cancelled || reqId !== latestReqIdRef.current) return;
      setState((prev) => ({
        activeUrl: resolvedUrl,
        previousUrl: prev.activeUrl !== resolvedUrl ? prev.activeUrl : null,
        isCrossfading: prev.activeUrl !== resolvedUrl,
      }));
      cleanupTimerRef.current = window.setTimeout(() => {
        if (reqId !== latestReqIdRef.current) return;
        setState((prev) => ({
          activeUrl: prev.activeUrl,
          previousUrl: null,
          isCrossfading: false,
        }));
        cleanupTimerRef.current = null;
      }, crossfadeMs);
    };

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => applyNext(nextUrl);
    img.onerror = () => applyNext(fallbackUrl);
    img.src = nextUrl;

    return () => {
      cancelled = true;
    };
  }, [targetUrl, fallbackUrl, reducedMotion, crossfadeMs, state.activeUrl]);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
        cleanupTimerRef.current = null;
      }
    };
  }, []);

  return state;
}
