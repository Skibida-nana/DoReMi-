# NỐT 2.0 — M03 Native Core Architecture (`NOT_2_0_M03_NATIVE_CORE_ARCHITECTURE.md`)

- **Checkpoint:** `M03-R01` (Committed `9e8d244`, verified through `7ece673` & final regression)
- **Target:** Pure-Rust Audio Core shared between Tauri 2 (`not-2-m03-native`), Legacy Electron N-API (`not-windows`), and Android JNI (`not-audio` / `not-core`) without duplicating DSP/WASAPI logic.

## 1. Crate Layering & Dependency Separation

| Crate | Path | Type | Responsibility | N-API Dependency |
|---|---|---|---|---|
| `not-core` | `native/crates/not-core` | `rlib` | Domain contracts (`PlaybackRequestId`, `RepeatMode`, `EqSlotId`, `SleepTimerMode/Status`, `TransportQueueItem`, `SignalPathReport`), ADPO resource policy | `0` |
| `not-audio` | `native/crates/not-audio` | `rlib` | 7-codec decoder (`Symphonia 0.5` + `rusty-opus 1.2.3`), `AlacPacketDecoder`, resilient `OffsetCountedFile`, `compute_waveform_peaks_cancellable`, `decode_reference_pcm_sha256`, ACRA (`analyzer`, `converter`, `spectrum`), DSP `Processor` | `0` |
| `not-windows-audio` | `native/crates/not-windows-audio` | `rlib` | WASAPI Shared/Exclusive output (`output.rs`), COM-safe `EndpointMonitor` (`endpoint.rs`), `PlaybackEngine` (`engine.rs`), 256-pt Hann FFT & `PersistentDspState` (`dsp.rs`) | `0` |
| `not-2-m03-native` | `tauri-m03/src-tauri` | `bin`/`lib` | Tauri 2 lifecycle, SMTC (`smtc.rs`), ACRA/DSP/MiniPlayer/Shell commands (`m03.rs`, `commands.rs`), Profile Isolation Guard (`isolation.rs`) | `0` (`NAPI_MATCHES=0`) |
| `not-windows` | `native/crates/not-windows` | `cdylib` | Legacy Electron N-API adapter; refactored to delegate 100% to `not-windows-audio` (deleted duplicate `src/audio/{dsp,endpoint,output}.rs`, ~1,220 LOC removed) | Electron-only |

## 2. Verification Summary
- `cargo test --manifest-path native/Cargo.toml --workspace`: **44 passed, 0 failed** (3 legacy NRC-01/03 ignored).
- `cargo check --manifest-path native/Cargo.toml -p not-windows`: **PASS** (legacy Electron N-API compatibility preserved).
- `cargo tree --manifest-path tauri-m03/src-tauri/Cargo.toml | Select-String '\bnapi\b'`: **`0` matches**.
- Android `G:\NOT-Android-Phone` HEAD remains `637f740` (read-only verified; `not-audio` public `LocalDecoder` / `PcmFormat` / `normalize_alac_magic_cookie` signatures preserved).
