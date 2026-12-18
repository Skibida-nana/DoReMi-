# UNIFIED_MINI_PLAYER_WAVEFORM_RECOVERY.md — NỐT v1.2.0 UNIFIED-FIX4

## 1. Root Cause & Recovery
- `src/renderer/src/player/mini-player-bridge.ts` now proactively calls `window.losslessApi.analyzeTrackSpectrum(track.id, { fftSize: 2048, channelMode: 'combined' })` when a local track is active and missing from `sharedWaveformCache`, downsamples to 72 bars, stores in `sharedWaveformCache`, and immediately calls `publishNow()` when analysis finishes (even if Mini Player opened before analysis completed or Main Window is hidden).
- Added `liveEnergy?: number` (0..1) to `MiniPlayerSnapshot` (`src/shared/types/mini-player.ts`), computed from `engine.readSpectrumData` at 180ms intervals while `isPlaying && !pureAudioRequested` (0 when paused/Pure Audio).
- `HybridWaveformSeekBar` (`src/renderer/src/components/HybridWaveformSeekBar.tsx`) accepts `externalLiveEnergy` and applies smooth near-playhead audio-reactive emphasis in `DesktopMiniPlayerApp.tsx`.
