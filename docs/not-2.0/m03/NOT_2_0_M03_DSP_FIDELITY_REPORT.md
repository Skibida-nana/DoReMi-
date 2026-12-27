# NỐT 2.0 — M03 DSP Fidelity Report (`NOT_2_0_M03_DSP_FIDELITY_REPORT.md`)

- **Checkpoint:** `M03-R05` (`native/crates/not-audio/src/dsp/`, `native/crates/not-windows-audio/src/dsp.rs`)

## 1. Protected DSP & Audio Lab Scope
- **10-Band Graphic EQ + 8-Band Parametric EQ + Preamp:** Backed by Rust `not-audio` RBJ biquad DSP (`tests/dsp.rs`: **9/9 PASS**, including zero-allocation render callback check, step-click-free EQ toggle transitions, and `unity_preserves_every_pcm_byte`).
- **Quick EQ A/B & Presets:** `PersistentDspState` maintains independent `Slot A` and `Slot B` configs + `7` built-in presets (`builtin_eq_presets()`), persisting across track and device changes.
- **Pure Audio & DSP Bypass:** When `pure_audio = true`, DSP is strictly bypassed (`dsp_bypassed = true`, `digital_gain = 1.0`) and verified bit-exact against reference PCM (`dsp_bypass_bit_exact: true`).
- **ReplayGain & Fade:** Track/Album ReplayGain with clipping prevention (`auto_headroom`, `prevent_clipping`) and frame-accurate fade envelopes verified in `dsp.rs` and `m03_engine_dsp_wasapi_stress.rs`.
- **Honest 4-Layer Signal Path:** `SignalPathReport` reports real engine state across `SourceStage`, `DecoderStage`, `DspStage`, and `OutputStage`, never fabricating output from source metadata and keeping `hardwareBitPerfectVerified = false`.
