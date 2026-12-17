# UNIFIED_WAVEFORM_SEEK_ARCHITECTURE.md

- **Component:** `src/renderer/src/components/HybridWaveformSeekBar.tsx` + `src/renderer/src/utils/waveform-seek.ts`.
- **Whole-Track Waveform Source:** Lazily reuses `window.losslessApi.analyzeTrackSpectrum(trackId, { fftSize: 2048, channelMode: 'combined' })` (`report.waveformBins`) with a `350ms` debounce and stale-request cancellation.
- **Cache Strategy:** In-memory `BoundedWaveformCache` (LRU capped at 48 entries), keyed by `buildWaveformCacheKey(trackId, modifiedAtMs, fileSizeBytes)` so modified files invalidate cleanly without DB bloat.
- **Remote / Cloud Fallback:** Never downloads remote/Google Drive tracks to compute waveform; falls back cleanly to live `BoundedAudioTelemetrySession` bars when playing+permitted, or an honest resting baseline when paused/Pure Audio.
- **Interaction:** Pointer-capture drag-to-seek, click-to-seek, hover timestamp preview, and accessible `role="slider"` keyboard seeking (`ArrowLeft`/`ArrowRight`/`Home`/`End`).
