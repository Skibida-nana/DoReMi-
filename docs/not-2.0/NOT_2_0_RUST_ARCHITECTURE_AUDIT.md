# NỐT 2.0 — RUST ARCHITECTURE AUDIT (M00)

## 1. Workspace & Crates hiện tại (`native/Cargo.toml`, Rust `1.100.1`, Edition `2024`)

| Crate | Đường dẫn | Loại | Trách nhiệm hiện tại | Dependencies chính | Nền tảng | Hướng xử lý NỐT 2.0 |
|---|---|---|---|---|---|---|
| `not-audio` | `native/crates/not-audio` | `rlib` | Decoder FLAC/ALAC/WAV (`decoder.rs`), `source_eval.rs`, DSP (`dsp.rs`: RBJ EQ, ReplayGain, auto-headroom, fades), lock-free SPSC `ring.rs`, `adaptive.rs`, `acra/{spectrum,analyzer,converter}.rs` | `symphonia@0.5` (`flac`, `alac`, `wav`, `isomp4`, `pcm`) | Cross-platform (Windows + Android) | **GIỮ NGUYÊN 100%**, không viết lại decoder đã PASS (`21` tests PASS) |
| `not-core` | `native/crates/not-core` | `rlib` | Domain contracts, `PROTOCOL_VERSION`, `MAX_PAYLOAD_BYTES`, `checksum`, `resource.rs` (`AdpoPolicyEngine`, `ResourceBudgetManager`) | Zero external deps | Cross-platform (Windows + Android) | **GIỮ NGUYÊN & MỞ RỘNG** thêm domain playback/queue/identity dùng chung |
| `not-windows` | `native/crates/not-windows` | `cdylib` (`addon.node`) | (1) `audio/{output,endpoint,dsp,mod}.rs`: WASAPI Shared/Exclusive + `IMMNotificationClient` + `IAudioClock`; (2) `analyzer.rs`: `AsyncTask` phân tích phổ; (3) `resource.rs`; (4) `lib.rs`: `#[napi]` exports | `not-core`, `not-audio`, `windows@0.58`, `windows-core@0.58`, `napi@3.16.3`, `napi-derive@3.7.2` | Windows only | **TÁCH RLIB**: tách `audio/{output,endpoint,dsp}` + `analyzer` core thành Rust `rlib` không phụ thuộc `napi`; giữ `cdylib` legacy hoặc feature-gate `napi` |
| `not-android-jni` | `G:\NOT-Android-Phone\native\crates\not-android-jni` | `cdylib` (`libnot_core.so`) | JNI bridge (`AlacPacketDecoder`, `LocalDecoder`, `analyze_spectrum_file`, vtable JNI 1.6+, `catch_unwind`) cho `arm64-v8a`, `armeabi-v7a`, `x86_64` | `not-core`, `not-audio` | Android only | **GIỮ NGUYÊN**; đồng bộ `Cargo.lock` & ABI provenance ở M05 |
| `nrc14-tauri` (PoC) | `qa/experiments/nrc14-tauri/src-tauri` | Tauri 2 PoC | Thử nghiệm cũ: `audio.rs`, `library.rs` (`rusqlite@0.32`), `lyrics_engine.rs`, `media_probe.rs`, `analyzer_bridge.rs`, `connect_bridge.rs` (sidecar Node), `preferences.rs` | `tauri@2`, `tauri-plugin-dialog@2`, `rusqlite@0.32`, `not-core`, `not-audio`, `symphonia` | Windows PoC | **THAM KHẢO KỸ THUẬT**; bỏ `connect-sidecar.cjs` (NỐT 2.0 dùng Rust HTTP/Connect thuần, không sidecar Node) |

## 2. Kết luận tách lớp cho Tauri 2 (M02–M03)
- `not-windows/src/audio/{output,endpoint,dsp}.rs` đã tách sạch khỏi `#[napi]` (chỉ `audio/mod.rs`, `analyzer.rs`, `resource.rs`, `lib.rs` chứa `#[napi]`).
- Chỉ cần trích phần pure-Rust WASAPI & Analyzer task vào crate `not-windows-audio` (`rlib`) hoặc feature `napi` opt-in trong `not-windows` để `src-tauri` link trực tiếp không qua N-API hay Utility Process Node.
