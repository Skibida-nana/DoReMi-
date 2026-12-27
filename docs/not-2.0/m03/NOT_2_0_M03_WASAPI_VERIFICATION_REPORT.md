# NỐT 2.0 — M03 WASAPI Verification Report (`NOT_2_0_M03_WASAPI_VERIFICATION_REPORT.md`)

- **Checkpoint:** `M03-R04` (`native/crates/not-windows-audio/src/{endpoint.rs,output.rs,track.rs}`)

## 1. WASAPI Output & Device Management
- **COM Apartment Safety:** Fixed `EndpointMonitor` `Apartment(bool)` so `CoUninitialize()` is only invoked when `CoInitializeEx()` returned `S_OK`, preventing STA corruption when called from WebView2/Tauri threads (`RPC_E_CHANGED_MODE`).
- **Device Enumeration & Telemetry:** Enumerates active Windows audio endpoints with `id`, `friendly_name`, `is_default`, and `IAudioClient::GetMixFormat()` (`mix_sample_rate_hz`, `mix_channels`, `mix_bits_per_sample`).
- **Channel Mask & Activation Timeout:** Supplies default `dwChannelMask` (`0x4` mono / `0x3` stereo when `0`) and maps activation timeouts cleanly to `OutputError::ActivationTimeout` (zero `std::process::abort()` paths).
- **Negotiated Output Info:** `AudioOutputInfo` reports real `device_name`, `buffer_frames`, `sample_rate_hz`, `valid_bits`, `container_bits`, `channels`, `mode`, and `fallback_reason`.

## 2. Verification & Physical Pending Cases
- **Onboard Windows Audio (Shared & Exclusive-to-Shared Fallback):** **PASS** across all 7 codecs in `m03_engine_dsp_wasapi_stress.rs` and `poc_audio_verification.rs`, including invalid device ID recovery.
- **External USB DAC Bit-Perfect Hardware Verification:** **`NOT_RUN / PHYSICAL_PENDING`** (no external USB DAC connected in test environment). `SignalPathReport.hardware_bit_perfect_verified` remains strictly `false`.
