import { useEffect, useMemo, useState } from 'react';
import {
  buildWaveformCacheKey,
  decodeTrackWaveformViaWebAudio,
  downsampleWaveformBins,
  sharedWaveformCache,
} from './waveform-seek';

const SOURCE_ANALYSIS_BINS = 256;

export function useTrackWaveform(input: {
  trackId: string;
  modifiedAtMs?: number | null;
  fileSizeBytes?: number | null;
  isRemoteTrack: boolean;
  hasTrack: boolean;
  precomputedBars?: number[] | null;
}): number[] | null {
  const { trackId, modifiedAtMs, fileSizeBytes, isRemoteTrack, hasTrack, precomputedBars } = input;
  const [wholeTrackState, setWholeTrackState] = useState<{ key: string; bars: number[] } | null>(null);

  const cacheKey = useMemo(
    () => (hasTrack && trackId ? buildWaveformCacheKey(trackId, modifiedAtMs, fileSizeBytes) : ''),
    [hasTrack, trackId, modifiedAtMs, fileSizeBytes],
  );

  useEffect(() => {
    const activeKey = cacheKey || trackId;
    if (!hasTrack || !trackId || !activeKey) {
      setWholeTrackState(null);
      return;
    }
    if (precomputedBars && precomputedBars.length > 0) {
      setWholeTrackState({ key: activeKey, bars: precomputedBars });
      return;
    }
    if (precomputedBars !== undefined) {
      setWholeTrackState((prev) => (prev && prev.key === activeKey ? prev : null));
      return;
    }
    const cached = sharedWaveformCache.get(cacheKey);
    if (cached) {
      setWholeTrackState({ key: activeKey, bars: cached });
      return;
    }
    setWholeTrackState((prev) => (prev && prev.key === activeKey ? prev : null));
    if (isRemoteTrack || typeof window === 'undefined' || !window.losslessApi?.analyzeTrackSpectrum) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const applyBars = (downsampled: number[] | null) => {
        if (cancelled || !downsampled || downsampled.length === 0) return;
        sharedWaveformCache.set(cacheKey, downsampled);
        setWholeTrackState({ key: activeKey, bars: downsampled });
      };
      if (window.losslessApi?.analyzeTrackSpectrum) {
        void window.losslessApi
          .analyzeTrackSpectrum(trackId, { fftSize: 2048, channelMode: 'combined' })
          .then(async (report) => {
            if (report?.waveformBins?.length) {
              applyBars(downsampleWaveformBins(report.waveformBins, SOURCE_ANALYSIS_BINS));
              return;
            }
            applyBars(await decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes));
          })
          .catch(async () => {
            applyBars(await decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes));
          });
      } else {
        void decodeTrackWaveformViaWebAudio(trackId, fileSizeBytes).then(applyBars);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasTrack, trackId, cacheKey, isRemoteTrack, precomputedBars, fileSizeBytes]);

  const activeKey = cacheKey || trackId;
  return wholeTrackState && wholeTrackState.key === activeKey ? wholeTrackState.bars : null;
}
