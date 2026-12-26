# NỐT 2.0 — M01 Audio Playback, Waveform & MiniPlayer Report

**Workstreams:** `M01-R03` (`STG0-13` playback/shuffle) & `M01-R04` (`STG0-06`, `STG0-12`)  
**Windows Commit:** `3d67fcd` (`fix/not-2.0-m01-stabilization`)  
**Android Commits:** `9c2d1b0`, `cb9c434` (`fix/not-2.0-m01-android-stabilization`)

## 1. Playback & Shuffle Reliability (`M01-R03`)
- **Fisher–Yates Shuffle Deck (`AndroidPlaybackCoordinator.kt`)**: Replaced `candidates.random()` with `buildFisherYatesDeck(size, excludeFirst)` + `shuffleDeck` cursor so every track in the queue plays once per cycle without premature repeats. Deck resets cleanly on `playQueue`, `playNext`, and `setShuffle`.
- **Async Shuffle Race Guard (`ui-store.ts`)**: Added monotonic `connectShuffleGeneration` counter so stale `connectHostShuffle` responses are discarded if the user switches tracks or re-shuffles while a request is in flight.
- **Rust Native Core Preserved**: `native/` (`not-audio`, `not-core`, `not-windows`) untouched and verified via `cargo test --manifest-path native/Cargo.toml --locked --workspace` (**PASS**).

## 2. Hardened Windows Host `trackWaveform` Endpoint (`M01-R04` / `STG0-06`)
- Added `trackWaveform: true` to `HostCapabilitiesDto` (`src/shared/types/connect.ts` and `host-service.ts`).
- Implemented `GET /api/v1/library/tracks/:trackId/waveform` in `host-service.ts` with:
  - **Zero hardcoded dev paths**: resolves FFmpeg strictly via `DOREMI_FFMPEG_PATH`, `FFMPEG_PATH`, `DOREMI_REAL_FFMPEG_DIR`, `process.resourcesPath`, or `PATH` (`ffmpeg`).
  - **`8_000ms` bounded timeout** with `settled` guard and process kill.
  - **`res.headersSent || res.destroyed || res.writableEnded`** guard before writing HTTP responses.
  - **Bounded `waveform-cache/` LRU eviction**: capped at `256` files / `8 MiB` (`pruneWaveformCache`).

## 3. Android MiniPlayer Live Waveform (`M01-R04` / `STG0-12`)
- Replaced static thin progress bar in `G:\NOT-Android-Phone\src\renderer\src\components\MiniPlayer.tsx` with `MiniPlayerLiveWaveform` (`data-testid="mini-player-live-waveform"`).
- Driven by real `playerActions.readSpectrumData(buf)` frames via `requestAnimationFrame` when `isPlaying && spectrumEnabled`, and settles to resting baseline (`0` / `16%` height) when paused or silent (no fake/random animation).
- Resolves `tests/android-aph-regression.test.ts:127` without modifying the test (**6/6 PASS**).
