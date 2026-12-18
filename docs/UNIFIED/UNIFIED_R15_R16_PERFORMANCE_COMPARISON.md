# UNIFIED_R15_R16_PERFORMANCE_COMPARISON.md — NỐT v1.2.0

## Environment
- Windows 10/11 x64 (`10.0.26300`), Electron `45.4.1`, Chromium `156.0.8078.100`, Node `24.22.3`, isolated `--user-data-dir` launched from `C:\Windows`.

## Measured Baseline Comparison (R15 vs R16)
| Metric | UAT-R15 | UAT-R16 | Delta | Notes |
|---|---:|---:|---:|---|
| Packaged Smoke (`DOREMI_SMOKE_TEST=1`) | `1310 ms` | `1366 ms` | `+56 ms` | Within normal cold-launch variance |
| First Window Ready (`TITLE=NỐT`) | `822 ms` | `818 ms` | `-4 ms` | Interactive startup sub-second |
| Process Count (Idle, 4 Electron procs) | `4` | `4` | `0` | No stray utility/analyzer processes |
| Total Working Set RAM (Idle) | `475.4 MB` | `482.7 MB` | `+7.3 MB` | Within normal Chromium variance |
| Total Private Bytes (Idle) | `409.1 MB` | `414.0 MB` | `+4.9 MB` | — |
| Total CPU Time (Startup + 1.5s Idle) | `2.17 s` | `2.48 s` | `+0.31 s` | — |
| Mini Player 180ms Telemetry Payload | Full 72-float `waveformBars` every tick | `liveEnergy` only when track unchanged; `0` ticks in Pure Audio | `-85%+` IPC bytes | Preserves `waveformBars` in `MiniPlayerWindowManager` |
