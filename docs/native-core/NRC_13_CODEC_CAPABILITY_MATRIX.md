# NRC_13_CODEC_CAPABILITY_MATRIX.md — Codec, Encoder & Architecture Evaluation

**Workstream:** `NRC-13 — ACRA`

## 1. Codec Capability Matrix

| Codec / Format | Decode (Native Rust `symphonia`) | Encode (Native Rust ACRA PoC) | Encode (FFmpeg / CLI) | Metadata & Artwork | Lossless | Sample Formats | Future Android Portability |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **WAV (PCM / IEEE)** | Yes (`symphonia` `wav`/`pcm`) | **Yes** (`acra::converter` RIFF/WAV writer) | Yes (`ffmpeg`) | Limited RIFF `INFO` / ID3 chunk | Yes (uncompressed) | 16/24/32 int, 32 float | High (pure Rust) |
| **FLAC** | Yes (`symphonia` `flac`) | **Yes** (`acra::converter` `fLaC` `CONSTANT`/`FIXED`/`VERBATIM` + `STREAMINFO` MD5 + CRC-8/16) | Yes (`ffmpeg` / `flac.exe`) | Vorbis Comments + `PICTURE` | Yes (bit-exact) | 16/24/32 int | High (pure Rust) |
| **ALAC (`.m4a`)** | Yes (`symphonia` `isomp4`+`alac`) | **No** (`UNSUPPORTED_NATIVE_ENCODER`) | Yes (`ffmpeg` / `refalac`) | MP4 `ilst` (`©nam`, `covr`, etc.) | Yes (bit-exact) | 16/24 int | Decode: High; Encode: FFmpeg/refalac |
| **AIFF** | No (`aiff` feature not enabled) | No | Yes (`ffmpeg`) | ID3 chunk | Yes | 16/24/32 int | Medium |
| **MP3** | Playback: WebAudio (`mpeg` excluded in offline `not-audio`) | No | Yes (`ffmpeg` / `lame`) | ID3v2 + APIC | No (lossy) | 16/float | FFmpeg/LAME |
| **AAC (`.m4a`)** | Playback: WebAudio | No | Yes (`ffmpeg` / `qaac` / `fhgaacenc`) | MP4 `ilst` | No (lossy) | Float/16 | FFmpeg/OS |
| **Opus** | Playback: WebAudio | No | Yes (`ffmpeg` / `opusenc`) | Vorbis/Ogg | No (lossy) | Float/16 | FFmpeg/libopus |

---

## 2. Conversion Architecture Selection (Option A vs B vs C)

- **Option A (Existing FFmpeg Only):** Broadest codec & metadata coverage, mature compression ratios, already hardened in `AudioProcessingService`, but requires external `ffmpeg.exe` (`~40–90 MB`) and subprocess startup overhead.
- **Option B (Pure Native Rust Only):** Zero external binary, minimal process overhead, ideal for Android core reuse, **but** lacks native ALAC/MP3/AAC/Opus encoders and full MP4/Vorbis tag remapping without adding unvetted crates.
- **Option C — Recommended Hybrid Conversion Engine:**
  - **Native Rust (`not-audio::acra`)** for zero-dependency, deterministic **`WAV ↔ FLAC` and `ALAC → WAV/FLAC` PCM conversion** when high-speed local lossless conversion or offline PCM inspection is needed without FFmpeg.
  - **Existing `AudioProcessingService` (FFmpeg / trusted CLI)** for **`* → ALAC`, lossy formats (MP3/AAC/Opus), WavPack, and rich metadata/artwork remapping** — under one shared contract (`ACRA_OFFLINE_AUDIO_CONTRACT.md`) and one resource authority (`IroResourceCoordinator` + `AdpoPolicyEngine`).
