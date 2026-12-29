# NỐT 2.0 — Waveform & Realtime DSP Audit

## 1. Strict Pipeline Separation
| Pipeline | Purpose | Source & Algorithm | Caching | Renderer |
| :--- | :--- | :--- | :--- | :--- |
| **Static Waveform** | Whole-track seekbar contour (`WIN-UI-02`) | `not-audio::waveform::compute_waveform_peaks_cancellable` (360 bins, 0.62 RMS + 0.38 peak, 98th-percentile ref) | Memory LRU (`48` tracks) + `inflightNativeWaveforms` dedup + Rust FNV-1a disk cache (`data_dir/cache/waveforms/`) | `HybridWaveformSeekBar.tsx` (zero rAF, two-tier mirrored canvas, `160..440` adaptive bars) |
| **Realtime Spectrum** | Live audio-reactive visualizer (`WIN-UI-03`) | `not-windows-audio::dsp` (`WINDOW=1024`, Hann-windowed radix-2 FFT, `30 Hz` publish, 64 perceptual log-bands, `-68..-4 dBFS`) | In-memory ring telemetry (`BoundedAudioTelemetrySession`) | `NveSpectrumCanvas.tsx` (`horizontal: 180`, `arc: 260`, `orbital: 360`, `orbital-horizontal: 320`) |

## 2. DSP Remediation Details (`dsp.rs` & `audio-telemetry.ts`)
- **Before:** `WINDOW = 256` (`~172 Hz/bin` at `44.1 kHz` — insufficient low-end resolution), `sampleInterpolatedSpectrumBar` applied a second `log10` frequency lookup onto already log-mapped `spectrum64`, collapsing ~50% of bars onto `raw[0..2]`, plus `1.44×` pre-clamp boost causing ceiling saturation.
- **After:**
  - `dsp.rs`: `WINDOW = 1024` (`~43 Hz/bin`), fractional linear interpolation across narrow low-frequency bins, `65% RMS + 35% peak` band aggregation, `[-68..-4 dBFS]` dynamic window, publish rate `sample_rate_hz / 30`.
  - `audio-telemetry.ts`: Direct band-index Catmull-Rom cubic interpolation for `binCount <= 128` + soft-knee `tanh` (`Math.tanh(norm * 1.12) / Math.tanh(1.12)`) preserving silence at `0.0` and preventing plateau clipping.

## 3. Verified Test Coverage
- Rust `not-audio`: `waveform::tests::waveform_preserves_dynamic_contour_and_silence_floor`, `acra::spectrum::tests::sine_wave_fft_detects_exact_peak_frequency_bin`.
- Rust `not-windows-audio`: `dsp::tests::map_fft_to_bands...` + stress tests.
- TypeScript `tests/windows-ui-remediation.test.ts`: silence = `0`, distinct bass/mid/treble falloff without plateau `< 1.0`, peak-preserving waveform resampling.
