# NỐT 2.0 M02 — Native Rust Audio Engine Integration Report (M02-R03)

- **Extracted Pure-Rust Crate:** `native/crates/not-windows-audio` (`rlib`, zero `napi` dependencies) linked directly into `tauri-poc/src-tauri` alongside `not-audio` (`rlib`) and `not-core` (`rlib`).
- **Legacy Preservation:** `native/crates/not-windows` (`cdylib` / `addon.node`) remains untouched and green (`cargo test --manifest-path native/Cargo.toml`: all 4 crates PASS).
- **Zero WebAudio / HTML Audio Workaround:** `tauri.conf.json` enforces CSP `media-src 'none'`; 100% of audio decoding, DSP, buffering, and WASAPI rendering runs in native Rust.
- **Raw Test & Benchmark Log:** `docs/not-2.0/m02/logs/m02-r03-audio-benchmark.log` (`4/4 PASS` in `--release` mode).

## 1. Reuse vs Rewrite Audit

| Component | Source | Disposition | Rationale |
|---|---|---|---|
| `not-audio` (`decoder.rs`, `dsp.rs`, `ring.rs`, `adaptive.rs`, `acra/*`) | `native/crates/not-audio` | **100% Reused As-Is** | Proven Symphonia FLAC/ALAC/WAV decoder, RBJ EQ/ReplayGain DSP, lock-free SPSC ring |
| `not-core` (`resource.rs`, `lib.rs`) | `native/crates/not-core` | **100% Reused As-Is** | ADPO policy engine & resource budget manager |
| `not-windows/src/audio/{output,endpoint,dsp,mod}.rs` | Extracted into `not-windows-audio` | **~95% Reused / N-API Stripped** | Removed `#[napi]` attributes (replaced with `serde`), replaced `output.rs:158` `std::process::abort()` with non-aborting `OutputError::ActivationTimeout` for in-process Tauri safety |
| `engine.rs` (`PlaybackEngine`), `compute_waveform_peaks`, `decode_reference_pcm_sha256` | New in `not-windows-audio` | **New Thin Controller (~450 LOC)** | Dedicated background playback controller thread, bounded 64-slot command channel, monotonic `generation` guard, pure-Rust static waveform (0 FFmpeg), and bit-exact verifier |
| `not-windows` N-API `addon.node` & Electron UtilityProcess | Legacy Electron only | **Eliminated from Tauri Runtime** | Zero Node ABI or UtilityProcess overhead |

## 2. Four-Layer Audio Verification Matrix (Zero False Bit-Perfect Claims)

| Verification Layer | Status | Concrete Evidence |
|---|---|---|
| **1. Decoder Bit-Exact Verification** | **PASS (5/5 Fixtures)** | Bit-identical SHA-256 against FFmpeg raw reference PCM across WAV 16/44.1, FLAC 16/44.1, ALAC 16/44.1 (`s16le`: `75265CE3...C9A58`, `705,600 B`), FLAC 24/96 (`s24le`: `CB842FF4...CD7FF`, `2,304,000 B`), and FLAC 24/192 (`s24le`: `48F1BDA7...805D4`, `4,608,000 B`) |
| **2. DSP Bypass Verification** | **PASS (5/5 Fixtures)** | Feeding decoded PCM through `not_audio::dsp::Processor` unity plan produced 100% identical SHA-256 (`dsp_bypass_bit_exact = true`) |
| **3. Windows WASAPI Output Verification** | **PASS (Onboard Realtek)** | Enumerated 3 active WASAPI endpoints (`Speakers (Realtek(R) Audio)` default, `DELL U2424H`, `DeskIn Virtual`). Verified Shared play/pause/resume/seek/next/prev/volume/end-of-track auto-advance across all 5 fixtures, **WASAPI Exclusive succeeded directly (`actual_mode = exclusive`, `fallback_reason = None`)**, and Exclusive→Shared fallback path preserved in code. Corrupt `.flac` & missing files failed closed (`CORRUPT_SOURCE`/`SOURCE_IO`) without crashing controller |
| **4. Physical External USB DAC Hardware Verification** | **`NOT_RUN / PHYSICAL_PENDING`** | No external USB DAC attached in M02; no bit-perfect hardware DAC claim is made until physical DAC UAT in M03/M08 |

## 3. Realtime Safety, Latency & Telemetry Measurements (`--release`)

- **Open → First Decode → WASAPI Play Start Latency:** **`8.46 ms`** average (budget target `<= 1,000 ms`).
- **IPC `serde_json` Snapshot Serialization Roundtrip:** **`1.96 µs`**.
- **Bounded Realtime Telemetry (`Channel<TelemetryFrame>`):** **`10.7 Hz`** (`16` frames / 1.5s, 32-band Hann-windowed DFT + peak/RMS; observed `max_peak = 0.0066` matching exact expected `0.125 × 0.35 × 0.15 = 0.0065625`) when ON, **`0.0 Hz`** (`0` frames) when OFF.
- **Realtime Rules Verified:** Zero DB/network/file I/O on WASAPI render callback, lock-free SPSC ring (`MAX_BYTES = 4 MiB`), lock-free seqlock DSP/meter mailboxes, clean `Drop` thread join (`0` deadlock, `0` leaked threads).
- **Known Scope Gap for M03:** `not-audio/Cargo.toml` currently activates Symphonia `flac, alac, wav, isomp4, pcm`; lossy formats (`MP3`, `AAC`, `OGG`, `Opus`) must be enabled in M03 for full library parity.
