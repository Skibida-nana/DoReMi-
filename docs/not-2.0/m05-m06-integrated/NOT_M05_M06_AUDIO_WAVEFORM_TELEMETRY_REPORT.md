# NỐT 2.0 — M05–M06 Audio Waveform & Telemetry Report (R02 / R03 / R05 / R09 / R10)

## 1. Root Causes Resolved
1. **Windows Live Spectrum Dead (`tauri-lossless-api.ts:1071`, `native-audio-adapter.ts:676`, `audio-engine.ts:748`):**
   - `queryVisualization` returned `{ bins: frame.spectrum64 }` without `spectrum: frame.spectrum64`, causing `audio-engine.ts` (`frame.spectrum.length === 0`) to reject every frame.
   - `native-audio-adapter.ts` updated `this.visualizationFrame` without refreshing `this.cachedSnapshot`.
   - `tauri-lossless-api.ts` referenced `frame.seq` instead of `frame.sequence` (fixed and verified by `tauri-m04` `tsc --noEmit`).
2. **Windows Static Waveform Flat & Stale Cache (`waveform.rs`, `waveform-seek.ts`, `HybridWaveformSeekBar.tsx`):**
   - `not-audio/src/waveform.rs` used pure block max normalization, flattening compressed/loudness-normalized tracks. Upgraded to `0.62 * rms + 0.38 * peak` normalized against the track's 98th percentile with `powf(0.85)` perceptual curve and strict `0.04` silence floor.
   - `waveform-seek.ts` leaked `inflightWebAudioWaveforms` on the `tauriPeakApi` early-return branch; fixed via `finally { queueMicrotask(...) }`.
   - `HybridWaveformSeekBar.tsx` now queries fast native `getTrackWaveformPeaks(trackId, 160)` first, clears stale bars immediately on track switch, and renders SoundCloud-style rounded-cap static bars with **zero animation**.
3. **Windows & Android FFT Dynamic Contrast (`dsp.rs`, `NotDspAudioProcessor.kt`):**
   - Upgraded `dsp.rs` (`map_fft_to_bands`) to perceptual `[-66..-6 dBFS]` mapping with `1.25` contrast exponent and strict `0.0` silence floor.
   - Upgraded `NotDspAudioProcessor.kt` (`computeRealSpectrum`) to `[-66..-6 dBFS]` with `1.35` contrast exponent and `0f` silence floor while preserving linear `0..24 kHz` band alignment with `audio-telemetry.ts` (`sampleInterpolatedSpectrumBar`).
4. **Android Focus Vinyl Lyrics/Visualizer Decoupling & Arc Alignment (`mobile-vinyl-geo.ts`, `MobileFocusVinylView.tsx`, `NveSpectrumCanvas.tsx`):**
   - Locked Portrait `discRadiusPx`, `cx`, `cy`, and `showArcSpectrum: true` regardless of `lyricsOpen`.
   - Added `startAngleRad`, `endAngleRad`, and `symmetricArc` to `NveSpectrumCanvas` + `computeSpectrumRingGeometry`, centering the Focus Vinyl arc spectrum symmetrically along the full visible lower vinyl rim (`Math.PI / 2 ± halfSpec`).
   - Mounted lyrics independently at `lyricsTopPx = arcLowestY + 14` with compositor-only `transform`/`opacity` transitions.
