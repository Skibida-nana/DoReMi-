# NỐT 2.0 — M05–M06 Issue Ledger

| Issue ID | Severity | Component | Summary | Status |
|---|---|---|---|---|
| ISS-01 | P0 | Android Connect (`android-api-shim.ts`, `connect-store*`, `MainActivity.kt`) | Reconnect loop after active user disconnect | **RESOLVED** (R01 + Codex R1/R2 fixes) |
| ISS-02 | P0 | Windows Audio/Waveform (`tauri-lossless-api.ts`, `native-audio-adapter.ts`, `waveform-seek.ts`, `waveform.rs`, `dsp.rs`) | Flat static waveform & dead live FFT spectrum | **RESOLVED** (R02 + Codex R1 fixes) |
| ISS-03 | P0 | Android Focus Vinyl (`MobileFocusVinylView.tsx`, `mobile-vinyl-geo.ts`) | Lyrics toggle hid spectrum and shifted/resized disc | **RESOLVED** (R03) |
| ISS-04 | P1 | Android Focus Vinyl Arc (`NveSpectrumCanvas.tsx`, `audio-telemetry.ts`) | Spectrum arc skewed to lower-right | **RESOLVED** (R09 symmetric bottom arc) |
| ISS-05 | P1 | Android Orbital (`NotDspAudioProcessor.kt`) | 360° Orbital ring flat-height | **RESOLVED** (R02/R10 `[-66..-6 dBFS]` contrast + linear bin alignment) |
| ISS-06 | P1 | Dynamic Album Theme (`adaptive-artwork.ts`, `dynamic-color.ts`, `ui-store.ts`, `MainActivity.kt`) | Grayscale/monochrome artwork showed blue cast | **RESOLVED** (R11 + `meanPixelSaturation` + CORS header) |
| ISS-07 | P1 | Android Home & MiniPlayer (`HomePage.tsx`, `MiniPlayer.tsx`) | Metadata/privacy bloat on Home; live circular bars in MiniPlayer | **RESOLVED** (R06/R07 + bubble-phase seek fix) |
| ISS-08 | P1 | Android Standard Now Playing (`NowPlayingPage.tsx`) | Dead vertical gap in Portrait; Landscape layout alignment | **RESOLVED** (R08) |
