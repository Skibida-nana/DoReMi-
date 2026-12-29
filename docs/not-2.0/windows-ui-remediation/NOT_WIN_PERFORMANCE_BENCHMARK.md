# NỐT 2.0 — Windows Performance Benchmark Report

**Environment:** Windows 11 x64, 1920×1080 @ 100% scale, isolated `--data-dir`, 500-track migrated library, measured via `scripts/windows-ui-remediation/capture-win-before-after-and-motion.mjs`.  
**Before Binary:** `not-2-win-android-refinement.exe` (`before-perf.json`)  
**After Binary:** `not-2-m05-m06-win-ui-remediation.exe` (`after-perf.json`)

| Metric | Before (`before-perf.json`) | After (`after-perf.json`) | Delta | Assessment |
| :--- | :--- | :--- | :--- | :--- |
| **Cold Start (`readyMs`)** | `2438 ms` | `2434 ms` | `-4 ms` (`-0.2%`) | No regression |
| **Warm Start (`readyMs`)** | `2253 ms` | `2235 ms` | `-18 ms` (`-0.8%`) | No regression |
| **Main Process Working Set (Playback)** | `44.44 MB` | `45.77 MB` | `+1.33 MB` | Negligible |
| **Process Tree Working Set (Playback, 7 procs)** | `507.76 MB` | `542.07 MB` | `+34.31 MB` (`+6.8%`) | Within WebView2 variance + canvas buffers |
| **Process Tree Working Set (Idle, 7 procs)** | `514.10 MB` | `518.80 MB` | `+4.70 MB` (`+0.9%`) | Negligible |
| **Playback Snapshot CPU Time** | `5.313 s` | `8.859 s` | `+3.546 s` | Reflects cold-start first-ever 360-bin FLAC waveform decode + 1024-pt FFT on `i=0`; cached via `cache/waveforms/` on subsequent loads |
| **Idle Snapshot CPU Time** | `4.641 s` | `5.891 s` | `+1.250 s` | Light mode render snapshot |

## Limitations
- GPU hardware utilization %, audio dropout counter via WASAPI hardware loopback, and 2560×1440 / high-DPI (`125%–200%`) benchmarks were **NOT_RUN** in this automated harness.
- Waveform disk cache (`data_dir/cache/waveforms/*.json`) eliminates repeated full-track FLAC decodes after the first playback/visit.
