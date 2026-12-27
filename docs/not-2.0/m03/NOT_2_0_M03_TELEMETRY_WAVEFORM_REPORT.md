# NỐT 2.0 — M03 Telemetry & Waveform Report (`NOT_2_0_M03_TELEMETRY_WAVEFORM_REPORT.md`)

- **Checkpoint:** `M03-R06` (`not-audio/src/waveform.rs`, `not-windows-audio/src/dsp.rs`, `tauri-m03/src/api/tauri-player-store-shim.ts`)

## 1. Real-Data Pipelines (Zero Fake / Random Data)
1. **Static Waveform (`HybridWaveformSeekBar`):** Uses pure-Rust `compute_waveform_peaks_cancellable(&Path, bins, &AtomicBool)` on `spawn_blocking`. Rapid track switches cancel the prior in-flight waveform job (`WaveformJobs::begin()`), never blocking audio playback.
2. **Realtime Spectrum (`Focus Vinyl` 260-bar arc & `Orbital` 360° ring):** Computed in Rust via 256-point Hann-windowed `radix2_fft_magnitudes`, outputting 64 perceptual log-frequency FFT bands (`spectrum_64`) + backward-compatible `spectrum` (32 bands) over Tauri's bounded `Channel<TelemetryFrame>` (never raw PCM over IPC).
3. **Live Waveform (`NỐT Mini`):** 24-bar real time-domain envelope (`live_waveform`) tracking active playback energy.
4. **ACRA Native Spectrum Analyzer (`AudioSpectrumAnalyzerModal`):** Streams `Channel<AnalyzeProgressDto>` from `not_audio::acra::spectrum::analyze_spectrum_file` on `spawn_blocking` with cancellation (`AnalyzeJobs::cancel()`).

## 2. Silence, Lifecycle & Resource Hygiene
- **Silence Test:** When paused, idle, silent PCM, or `Pure Audio` is active, `spectrum_64` and `live_waveform` output strict `0.0`, and `playerActions.readSpectrumData()` returns `false`.
- **Subscription Lifecycle:** `telemetry_channels` is keyed by `window.label()` (`main`, `mini-player`) and unsubscribes on component unmount, `channel_id` match, and `WindowEvent::Destroyed` (verified with 100× subscribe/unsubscribe stress test returning `activeTelemetrySubscribers = 0`).
- **Hidden-Window Throttling:** Minimizing or hiding `main` (when `mini-player` is closed) disables engine telemetry emission and restores `user_telemetry_wanted` on restore/show.
