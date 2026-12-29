# NỐT 2.0 — M05–M06 Task Ledger

| Task ID | Owner | Scope | Status | Dependency | Acceptance Criteria |
|---|---|---|---|---|---|
| R00 | Anti | Checkpoints (`1a05feb` / `53ef4d8`), integrated branches, shared memory, skill matrix | DONE | — | Clean checkpoints & branches; Stable untouched |
| R01 | Anti + Codex | Android reconnect loop (`android-api-shim.ts`, `connect-store*`, `MainActivity.kt`) | DONE | R00 | Failing test reproduced & fixed; 20× E2E stress PASS; 0 auto-reconnect |
| R02 | Anti + Codex | Windows & Android waveform/FFT (`waveform.rs`, `dsp.rs`, `tauri-lossless-api.ts`, `NotDspAudioProcessor.kt`) | DONE | R00 | Rust + TS + Gradle PASS; live 64-band FFT & dynamic waveform |
| R03 | Anti | Android Focus Vinyl lyrics/visualizer decoupling (`MobileFocusVinylView.tsx`, `mobile-vinyl-geo.ts`) | DONE | R00 | Disc size locked (`828×828`); spectrum stays mounted; compositor-only lyrics |
| G05 | Anti + Codex | Internal Technical Gate | DONE | R01–R03 | All 5 test suites PASS |
| R04–R14 | Anti + Codex | M06 Design Evolution (Static Waveform, Home, MiniPlayer, Standard, Focus Arc, Orbital, Dynamic Theme, Liquid Glass, Motion) | DONE | G05 | Heritage Lock preserved; PO locks respected; 26/26 Android & 6/6 Windows tests PASS |
| R15–R21 | Anti + Codex | Regressions, Two-Agent Codex Review (R1+R2), Clean Packaging, Visual Audit, Benchmarks, Emulator E2E | DONE | R04–R14 | Packaged EXE/Installer/APK SHA-256 verified; E2E & Visual PASS |
| R22 | Anti | 19 Mandatory Reports, Memory Sync, Gate Verdict | DONE | R15–R21 | All 19 reports consistent; hashes verified |
