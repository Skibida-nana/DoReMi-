# NRC_13_ANALYZER_ALGORITHM_REPORT.md — Signal Analysis Algorithms & Scientific Limitations

**Workstream:** `NRC-13 — ACRA`
**Implementation:** [`native/crates/not-audio/src/acra/analyzer.rs`](file:///g:/Source%20code%20DoReMi/native/crates/not-audio/src/acra/analyzer.rs)

## 1. Algorithms Implemented

1. **Incremental Decoding:** Reuses `LocalDecoder` (`symphonia`) in bounded blocks (`<= 4,096` frames) with `AtomicBool` cancellation and zero full-file PCM allocation.
2. **Sample Peak & RMS:** Exact per-format normalization (`Int16 / 32768`, `Int24 / 8388608`, `Int32 / 2147483648`, `Float32`); reported in linear and `20 * log10(x)` dBFS (`-120 dBFS` floor).
3. **True Peak (4x Polyphase FIR):** ITU-R BS.1770-4 Annex 2 4-phase × 12-tap normalized FIR interpolator (each phase sums to `1.0`). Verified against FFmpeg 9.1 `ebur128=peak=true` within **`0.016 dB`** (`-5.9964` / `-6.0153` dBTP vs `-6.0` dBTP).
4. **Loudness (ITU-R BS.1770 K-Weighting):** Stage 1 high-shelf + Stage 2 RLB high-pass biquads (exact 48 kHz coefficients + bilinear transform for other sample rates), 400 ms gating blocks (75% overlap, `-70 LUFS` absolute gate, `-10 LU` relative gate), 3.0 s short-term max, and `10th–95th` percentile LRA. Verified against FFmpeg `ebur128` within **`0.06 LU`** (`-6.0585` / `-6.0529` LUFS vs `-6.0` LUFS).
5. **Clipping & DC Diagnostics:** Counts samples `|x| >= 1.0 - 1/32768 - 1e-7` (includes 16-bit `+32767` full scale) and consecutive flat-top segments (`>= 3` samples), per-channel DC offset, L/R RMS balance (dB), and silence duration.
6. **Spectrum & Bounded Spectrogram:**
   - Spectrum: Radix-2 Cooley-Tukey FFT (`4096`-pt, Hann window, averaged power bins).
   - Spectrogram: `2048`-pt STFT, `1024`-pt hop, downsampled into `<= 128` time frames × `64` frequency bins (bounded memory regardless of track length).

## 2. Scientific Limitations (Never Misrepresented)

- **Source Provenance:** `FULL_BAND` / `POTENTIAL_BANDWIDTH_LIMITATION` only measures high-frequency energy drop (`17–20 kHz` vs `1–8 kHz`); it **never** proves whether a file is a "Fake FLAC" or genuine studio master (analog recordings, mastering LPFs, and historical equipment also roll off).
- **Loudness != Sound Quality:** LUFS measures perceived loudness, not fidelity or musical quality.
- **Offline != Hardware Output:** Offline PCM parity and peak measurements do not verify `HARDWARE_BIT_PERFECT_NOT_VERIFIED` on physical DACs.
