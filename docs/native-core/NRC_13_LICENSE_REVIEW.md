# NRC_13_LICENSE_REVIEW.md — Dependency, Codec & Distribution License Review

**Workstream:** `NRC-13 — ACRA`
**Review Date:** 2026-12-06
**Note:** Technical engineering review only; final commercial distribution clearance requires legal/owner sign-off.

| Component / Dependency | Version / Source | License | Redistribution / Patent Notes | Decision |
| :--- | :--- | :--- | :--- | :--- |
| **Native Rust ACRA PoC** (`not-audio::acra`) | In-repo (`edition = 2024`, `--offline --locked`) | Same as NỐT repo | **Zero new Cargo crates added.** Self-contained WAV/FLAC/BS.1770/FFT/STFT implementation | **SAFE / APPROVED FOR POC** |
| **`symphonia`** (already in `not-audio`) | `0.5` (`flac`, `alac`, `wav`, `isomp4`, `pcm`) | MPL-2.0 | File-level copyleft; already vetted in NRC-03 (`Cargo.lock`) | **EXISTING / PRESERVED** |
| **FFmpeg** (external optional binary) | `9.1` (test env) | LGPL-2.1+ or GPL-2.0+/GPL-3.0 depending on build flags (`--enable-gpl` / `libx264` etc.) | Must verify build configuration before bundling; **currently NOT bundled** in `resources/codecs/` | **EXTERNAL / USER-PROVIDED** |
| **FLAC (`flac.exe`) / Opus (`opusenc.exe`) / WavPack** | foobar2000 Free Encoder Pack `2026-03-13` | BSD-3-Clause | Permissive with attribution (`*_license.txt`) | **COMPATIBLE WITH ATTRIBUTION** |
| **LAME (`lame.exe`)** | foobar2000 Pack | LGPL-2.0-or-later | External CLI invocation keeps LGPL boundary clean; not bundled by default | **EXTERNAL CLI** |
| **`fhgaacenc.exe` + `nsutil.dll` / `qaac`** | foobar2000 Pack / Apple CoreAudio | Proprietary / `fhgaacenc_license.txt` | **Do NOT bundle** (`redistributionStatus: license-verification-required`) | **NEVER BUNDLE** |
| **ALAC** | Open-sourced Apache-2.0 (Apple 2011) | Apache-2.0 | Royalty-free; FFmpeg `alac` encoder or `refalac` external CLI supported | **COMPATIBLE** |
