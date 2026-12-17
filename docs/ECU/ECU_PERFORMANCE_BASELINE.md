# ECU_PERFORMANCE_BASELINE.md — Verified Baseline Metrics (v1.1.0)

Source of truth: [`docs/native-core/NRC15B_FINAL_OWNER_REVIEW.md`](../native-core/NRC15B_FINAL_OWNER_REVIEW.md) (measured on Windows `v1.1.0` Stable Candidate `NỐT.exe`, `ab1f5fb` baseline).

| Workload | Metric | Verified Baseline (`v1.1.0`) | ECU Regression Target |
|---|---|---|---|
| **Cold Startup** | TTI | `579 ms` (`310 ms` RC) | `<= 650 ms` |
| **Idle (`W01`)** | Processes / Private / WS | `4` procs / `283.22 MiB` / `407.88 MiB` | `<= +15 MiB` when Cloud idle |
| **Minimized Idle (`W02`)** | Private / CPU | `279.66 MiB` / `+0.062s` CPU | `0` background animation loops |
| **Existing Playback (`W03`)** | Private | `308.90 MiB` (`err: null`) | `0` audio underruns during motion |
| **Minimized Playback (`W04`)** | Private / CPU | `306.14 MiB` / `+0.016s` CPU | `0` decorative animations |
| **Native Active (`W05`)** | Processes / Private | `6` procs / `303.76 MiB` | Preserved |
| **Analyzer Active (`W06`)** | Processes / Private | `7` procs / `367.73 MiB` | Retires cleanly after 15s (`W07`: `290.10 MiB`) |
| **Shutdown** | Graceful / Residual | `gracefulExit: true`, `0` residual | `0` residual processes |

**Note:** Live runtime FPS/frame-timing benchmarks for ECU Motion System will be captured in `ECU-03` and `ECU-18` using Electron CDP / DevTools tracing.
