# ADR-002: Native Rust Audio Engine Integration (N-API-Free `not-windows-audio` rlib)

- **Status:** Accepted (M02 POC Verified)
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
Windows v1.2.0 (`daf0901`) runs Rust audio (`not-audio`, `not-core`, `not-windows`) behind a Node.js N-API `cdylib` (`addon.node`) hosted inside an Electron `UtilityProcess` (~28 MiB Private / ~89 MiB WS extra process overhead). Moving Windows to Tauri 2 requires eliminating Electron, Node.js, and N-API from runtime while preserving 100% of verified decoding (`symphonia`), DSP (`not-audio::dsp`), lock-free SPSC PCM ring, and WASAPI Shared/Exclusive output.

## 2. Alternatives Considered
1. **Extract pure-Rust `not-windows-audio` (`rlib`) linked directly into `src-tauri`** *(Chosen)* — reuses `not-audio`, `not-core`, and `not-windows/src/audio/{output,endpoint,dsp,mod}.rs` directly in-process on a dedicated controller + WASAPI render thread.
2. **Keep `addon.node` via Node sidecar** — rejected; reintroduces Node.js runtime (~60+ MiB) and defeats Tauri migration goals.
3. **WebAudio / HTMLAudio fallback in WebView2** — rejected; loses WASAPI Exclusive, bit-exact integer PCM path, and native ALAC decoding.

## 3. Evidence
- Created `native/crates/not-windows-audio` (`rlib`) inside `native/Cargo.toml` with zero `napi` dependencies; legacy `not-windows` (`cdylib`) remains untouched and green (`cargo test --manifest-path native/Cargo.toml`: all 4 crates PASS).
- **Bit-exact Decoder & DSP Bypass Verification (`tests/poc_audio_verification.rs`):**
  - `WAV 16/44.1`, `FLAC 16/44.1`, `ALAC 16/44.1`: all 3 match FFmpeg raw `s16le` SHA-256 `75265CE3417FEF4FFC02830BF503C33B0AC8D82776E093BBA2F7A8D3000C9A58` (`705,600 B`) with `dsp_bypass_bit_exact = true`.
  - `FLAC 24/96` (`2,304,000 B`): matches FFmpeg packed `s24le` SHA-256 `CB842FF40D0361AD3C283DF919347684FCDAACA361BA81294BA679C13DECD7FF` (`dsp_bypass_bit_exact = true`).
  - `FLAC 24/192` (`4,608,000 B`): matches FFmpeg packed `s24le` SHA-256 `48F1BDA7F6798845A7DB27C5EF51D673344CD92B91530E95320CB9BD9AD805D4` (`dsp_bypass_bit_exact = true`).
- **Live WASAPI Verification (Realtek(R) Audio + 3 endpoints):** Shared playback, pause/freeze, seek, resume, end-of-track auto-advance, next/prev across all 5 lossless fixtures, **WASAPI Exclusive succeeded directly (`fallback_reason = None`)**, 25+ native 32-band spectrum telemetry frames (`max_peak = 0.0066` matching exact expected `0.125 × 0.35 × 0.15 = 0.0065625`), corrupt `.flac` fail-closed without crashing controller thread.
- **In-Process Safety Fix:** Replaced `output.rs:158` `std::process::abort()` (meant for UtilityProcess isolation) with graceful `Err(OutputError::ActivationTimeout)` + retired thread stop signal so a hung driver cannot terminate the desktop shell.

## 4. Decision
Link `not-windows-audio` (`rlib`) directly into Tauri 2 on a dedicated background controller thread (`not-audio-controller`) feeding the event-driven MMCSS `"Audio"` WASAPI render thread (`not-wasapi-render`) over the lock-free SPSC ring.

## 5. Rationale
Maximizes code reuse (>95% of proven WASAPI/DSP/decoder code), removes N-API/Node ABI maintenance, cuts audio worker memory overhead, and keeps zero raw PCM crossing WebView IPC.

## 6. Consequences
- **Positive:** Zero `addon.node`, zero UtilityProcess, direct Rust `Channel<TelemetryFrame>` telemetry, pure-Rust static waveform generation (`compute_waveform_peaks`, zero FFmpeg).
- **Trade-off:** Lossy codecs (`MP3`, `AAC`, `OGG`, `Opus`) are not yet enabled in `not-audio/Cargo.toml` (`symphonia` currently activates `flac, alac, wav, isomp4, pcm`); must enable additional Symphonia features in M03 for full format parity with Electron.

## 7. Migration Path
- **M03:** Enable `mp3/aac/ogg/vorbis` (and evaluate Opus crate) in `not-audio`, wire full 10-band Graphic/Parametric EQ, ReplayGain, crossfade/gapless, Sleep Timer, ACRA Analyzer `Channel`, and Windows SMTC (`SystemMediaTransportControls`).

## 8. Risks
- **Hardware DAC Exclusive Edge Cases:** No external USB DAC was attached during M02; Realtek onboard Exclusive passed, but external USB DAC 192/384 kHz Exclusive & hotplug still require physical UAT in M03/M08.
- **In-process audio driver bug:** A buggy third-party WASAPI driver faulting inside COM could affect the main process (mitigated by non-aborting activation timeout and clean `catch_unwind` boundaries).

## 9. Rollback Strategy
Windows Stable `v1.2.0` (`daf0901`) and `native/crates/not-windows` (`cdylib`) remain 100% untouched.

## 10. Acceptance Criteria (M03)
- Full codec parity (`FLAC`, `ALAC`, `WAV`, `MP3`, `AAC`, `OGG`, `Opus`), zero underruns on 60-min soak, verified hardware DAC Exclusive UAT, and zero leaked threads on shutdown.
