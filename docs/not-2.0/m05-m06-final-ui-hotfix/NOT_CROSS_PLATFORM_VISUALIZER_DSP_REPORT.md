# NỐT 2.0 — Cross-Platform Realtime Visualizer DSP & Radial Spectrum Report (HOTFIX-03 & HOTFIX-04)

## 1. DSP Audit Findings
- **Over-wide dBFS Dynamic Window:** Previous `[-66..-6 dBFS]` mapping compressed typical mastered music (`-40..-8 dBFS`) into the upper 60% of bar height, flattening peaks and creating rectangular saturation blocks.
- **Android Linear-Band Clustering:** `NotDspAudioProcessor.kt` previously emitted 128 linear FFT bins, crowding low/mid frequencies into the first few bars while leaving high-band bars flat.
- **Focus Vinyl Canvas & Mapping (Android):** `MobileFocusVinylView.tsx` used invalid Tailwind class `z-15` (non-existent in Tailwind v3 scale) and 1-fold `normPos` on a 360° portrait ring where only the bottom 180°–200° arc is visible on screen.

## 2. Implemented Pipeline Improvements (Visualization Only — Audio Output Untouched)
1. **Native DSP Parity:**
   - **Windows (`native/crates/not-windows-audio/src/dsp.rs`):** Tightened `map_fft_to_bands` to `[-54..-4 dBFS]` with `+5.5 dB` high-frequency perceptual tilt across 1024-pt FFT @ 30 Hz.
   - **Android (`NotDspAudioProcessor.kt`):** Upgraded to `SPECTRUM_BANDS = 64` perceptual logarithmic bands (`36 Hz..18 kHz`) using `[-54..-4 dBFS]` + `+5.5 dB` HF tilt.
2. **Renderer Crest Preservation (`audio-telemetry.ts` & `NveSpectrumCanvas.tsx`):**
   - Direct band-index Catmull-Rom interpolation + `Math.pow(linearUnit, 1.38)` crest-preserving curve, `0.78 / 0.24` attack/release, and `1.5px` floor.
   - Seamless closed-ring boundary (`isOrbital || isFullCircleArc`).
3. **Android Focus Vinyl Radial Ring (`MobileFocusVinylView.tsx`, `mobile-vinyl-geo.ts`, `NveSpectrumCanvas.tsx`):**
   - Fixed `z-[15]`, expanded `arcMaxExtendPx` to `32px`/`36px`, and applied 2-fold symmetric triangle-wave `normPos` on 360° portrait Focus Vinyl so Bass anchors at 6 o'clock and Mids/Treble sweep symmetrically across the visible lower rim.

## 3. Verification
- **Rust DSP Unit Tests:** `cargo test -p not-windows-audio` PASS.
- **Android Unit Tests:** `.\gradlew.bat testDebugUnitTest` PASS.
- **Visual & Motion QA:** Windows Round 3A (`04`, `06`, `07`, `08` + motion bursts) PASS; Android Round 3C (`04` Orbital) PASS; Android Round 3F (`03-android-focus-vinyl-dark.png` & `03-f1..f4.png` playing `Dynamic_24bit_96k` `0:11 -> 0:14`) confirmed visible animating radial spectrum bars and smooth curved progress arc.
