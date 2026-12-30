# NỐT 2.0 — Cross-Platform Audio Lab UI & Signal Path Audit (HOTFIX-05..08)

## 1. Windows Audio Lab (`HOTFIX-05` & `HOTFIX-06`)
- **Spectrum Decoupling (`src/renderer/src/components/FrequencyResponseGraph.tsx`):** Extracted `memo`-wrapped `AudioLabSpectrumCanvas` rendering 96 direct-sampled spectrum bars (`sampleInterpolatedSpectrumBar`) onto an isolated `<canvas>` layer so 30 Hz telemetry frames never trigger SVG Bode curve, axis grid, or EQ handle re-renders.
- **Layout Refinement (`src/renderer/src/pages/AudioLabPage.tsx`):** Placed `GraphicEqPanel` / `ParametricEqPanel` directly below `FrequencyResponseGraph` and tightened header/control hierarchy so EQ sliders remain immediately accessible without scrolling past auxiliary panels.
- **Verified:** Windows Round 3A `08-audio-lab-dark.png`, `09-audio-lab-light.png`, and `08-audio-lab-dark-f1..f4.png` **PASS**.

## 2. Android Audio Lab Mobile Adaptation & Signal Path (`HOTFIX-07` & `HOTFIX-08`)
- **Mobile-Native Layout (`G:\NOT-Android-Phone\src\renderer\src\pages\AudioLabPage.tsx`):** Single-line Audio Lab header with compact preset/slot chip and DSP toggle, collapsible/concise Signal Path card, segmented Graphic/Parametric switch, decoupled `AudioLabSpectrumCanvas`, and touch-friendly EQ sliders directly beneath the graph.
- **Honest Android Signal Path (`android-bridge.ts`, `android-api-shim.ts`, `AudioLabPage.tsx`):** Removed hardcoded desktop `Windows Shared Mixer` fallback. Added live `getAudioSignalPath()` reading actual `AudioTrack` / `NotDspAudioProcessor` bypass/DSP state (`Signal Path:Local Track · WAV → Bypass → AudioTrack (Device)`, `hasWindowsSharedMixer: false` verified on emulator).
- **EQ Mode Plumbing (`player-store.ts`):** Wired `eqMode: slot.mode` inside `updateDspConfig` so switching Graphic 10-Band vs Parametric 8-Band propagates cleanly to `NotDspAudioProcessor.kt`.
- **Verified:** Android Round 3C (`05-android-audio-lab-dark.png` PASS) & Round 3D (`06-android-audio-lab-light.png` PASS with dark status bar icons).
