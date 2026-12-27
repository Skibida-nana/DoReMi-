# ADR-008: Native Core Consolidation, Opus Decoder Integration & Single-Engine Shell

- **Status:** Accepted (`M03-R01` / `M03-R02` / `M03-R08`)
- **Date:** 2026-12-27

## Context
M02 introduced `not-windows-audio` (`rlib`) alongside legacy `not-windows` (`cdylib`), leaving ~1,220 LOC of duplicated WASAPI/DSP/endpoint code and lacking lossy codecs (MP3, AAC, Vorbis, Opus) in the Rust core. Additionally, `symphonia-opus 0.1.3` required `symphonia-core 0.6.1`, incompatible with the workspace's `symphonia 0.5.5`.

## Decision
1. **Consolidate into `not-windows-audio`:** `not-windows` delegates 100% of audio output, endpoint enumeration, and DSP to `not-windows-audio`; duplicate `not-windows/src/audio/{dsp,endpoint,output}.rs` files were deleted.
2. **Adopt `rusty-opus 1.2.3` (`BSD-3-Clause`):** Implemented `SymphoniaOpusDecoder` in `not-audio/src/opus_adapter.rs` registered with `shared_codec_registry()`, avoiding FFmpeg runtime dependencies and `symphonia-core` version conflicts.
3. **Single `PlaybackEngine` Authority:** Windows SMTC (`smtc.rs`), global media shortcuts, system tray, and `NỐT Mini` secondary window (`WebviewWindow`) all command the single `PlaybackEngine` instance in `AppRuntimeState`.
