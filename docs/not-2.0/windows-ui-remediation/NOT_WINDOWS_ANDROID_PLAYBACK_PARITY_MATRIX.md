# NỐT 2.0 — Windows & Android Playback Parity Matrix

| Capability | Windows (`2.0.0-m05.ecosystem`) | Android Reference (`1.0.0-rc.14-hotfix.2`) | Parity Classification | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Static Waveform Seekbar** | Two-tier mirrored canvas (`160–440` hero, `72–180` compact), `360` Rust bins | Two-tier mirrored static waveform (`200–350` portrait) | Behavior + Design Language | **ALIGNED** |
| **Seek Commit & Preview** | Continuous `seekPreview`, commit on `pointerup`, `pointercancel` reset | Continuous preview, commit on release | Behavior (Identical) | **ALIGNED** |
| **Artwork Seek Parallax** | GPU `translate3d(±22px) scale(1.12)` (`reducedMotion` aware) | Horizontal artwork parallax during waveform scrub | Design Language | **ALIGNED** |
| **Vinyl Artwork Ratio** | `vinyl-groove` `338/418` (`80.9%`) + 2 outer LP grooves + outer-groove tonearm | Enlarged vinyl artwork (~80–84%) + 2 outer grooves | Design Language (Platform-adapted) | **ALIGNED** |
| **Enhanced LRC Parsing** | Strips `[ti:]/[ar:]/[by:]` & `<mm:ss.xx>`, preserves `words` | Clean LRC/Enhanced LRC display | Behavior (Identical) | **ALIGNED** |
| **Realtime Spectrum** | 1024-pt Hann FFT @ 30 Hz, direct Catmull-Rom + `tanh` soft-knee | Realtime audio-reactive spectrum | Platform-adapted DSP | **ALIGNED** |
| **Per-Mode Settings** | Isolated `standard` / `focus` / `orbital` persisted buckets | Mode-appropriate controls | Behavior | **ALIGNED** |
| **Host V2 / LAN Compatibility** | `not-connect` Rust workspace tests PASS; Android live emulator/device test not re-run in this Windows-only sprint | `a7fa244` | Host API Contract | **RUST PASS / LIVE DEVICE NOT_RUN** |
