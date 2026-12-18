# UNIFIED_FIX5_ROOT_CAUSE_REPORT.md — NỐT v1.2.0 UNIFIED-FIX5

## 1. DEFECT R13-02 — Google Drive M4A Playback Failure (`DEMUXER_ERROR_NO_SUPPORTED_STREAMS`)
- **Root Cause**: Chromium's built-in `FFmpegDemuxer` does not decode Apple Lossless (ALAC) inside M4A. Local playback (`audio-stream-handler.ts`) and Connect Remote (`connect-client.ts`) decode ALAC to seekable WAV PCM via `@mgz-dev/alac` (`AlacStreamManager` / `RemoteAlacStreamManager`), whereas `CloudMediaService.resolveMediaHttpResponse()` bypassed both and streamed raw M4A/ALAC bytes directly to Chromium. In addition, `cloud-library-service.ts` passed `tailBuf` (without `ftyp`) to `music-metadata`, leaving `codec = null` (`M4A (Unknown)`).
- **Fix**:
  - `src/main/services/cloud/cloud-media-service.ts`: Integrated `getAlacStreamManager().resolveAlacWavResponse()` for cached M4A/ALAC files and `RemoteAlacStreamManager` (`resolveEntry` + `createWavMediaResponse`) for streaming M4A/ALAC files via `provider.fetchMediaRange`, while passing AAC-LC M4A through standard HTTP 200/206 byte ranges.
  - `src/main/services/cloud/cloud-library-service.ts`: Added `scanMoovContainer(buf, 0, buf.length)` on both `headBuf` and `tailBuf` so `ALAC` / `AAC` + sample rate / bit depth / channels are accurately detected even when `moov` is at EOF.
  - `src/renderer/src/player/playback-error.ts`: Classified `DEMUXER_ERROR_NO_SUPPORTED_STREAMS` as `ERR_MEDIA_FORMAT_UNSUPPORTED` rather than `ERR_CONTAINER_CORRUPT_HEADER`.

## 2. DEFECT R13-03 — Repeated Utility Process Termination (`CHILD_PROCESS_GONE`, `exitCode=1`)
- **Root Cause**: `src/main/native/analyzer-ipc.ts` unconditionally forked `out/main/nrc15b-analyzer-worker.js` with `resources/nrc04/addon.node` even though `nrc04/addon.node` is absent in `UAT-R13`/`R14`. Every invocation exited with `1`, while `mini-player-bridge.ts` cleared `pendingAnalysisKey` in `.catch()` and re-invoked `ensureWaveformAnalyzed()` every 180ms inside `publishNow()` — creating a 13x/2s spawn/kill loop.
- **Fix**: Guarded `analyzer-ipc.ts` with `fsSync.existsSync(workerScript) && fsSync.existsSync(path.join(addonDir, 'addon.node'))` (throwing `ANALYZER_ADDON_UNAVAILABLE` without spawning a doomed Utility Process) and added `failedWaveformKeys` in `mini-player-bridge.ts` so failed keys never retry in a loop.

## 3. DEFECT R13-01 — Desktop Mini Player Waveform Remains Flat
- **Root Cause**: Because `analyzeTrackSpectrum` failed on every call when `nrc04/addon.node` was absent, `sharedWaveformCache` remained empty and `DesktopMiniPlayerApp` always rendered flat `0.22` fallback bars.
- **Fix**: Added `extractTimeDomainWaveformBins` + `decodeTrackWaveformViaWebAudio` in `src/renderer/src/utils/waveform-seek.ts` (decoding `lossless-media://track/<id>` via Chromium WebAudio `decodeAudioData` — covering FLAC, WAV, MP3, AAC M4A, OGG, Opus, and ALAC-to-WAV PCM — into 256 genuine time-domain `{ min, max, rms }` bins) and wired it as the automatic fallback in both `mini-player-bridge.ts` and `HybridWaveformSeekBar.tsx`.
