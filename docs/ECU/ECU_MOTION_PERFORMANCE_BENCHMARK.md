# ECU Motion & Runtime Performance Benchmark

- **Environment:** Windows (Node v22+ / Electron 45.4.1 / Rust Native Core)
- **Measurement Method:** Deterministic Node harness (`tests/ecu07-adaptive-motion.test.ts` + `tests/ecu02-listening-history-foundation.test.ts`), production Vite build, and Electron smoke launch (`scripts/smoke-electron.mjs`).

## Measured Results

| Metric | Measured Result | Scope / Notes |
|---|---|---|
| Production Build (`electron-vite build`) | Main `1,084.88 kB` (`214ms`), Preload `27.32 kB` (`31ms`), Renderer `1,791 modules` | Measured after `ECU-07` edits |
| Large Library Search Scaling (`100` / `1,000` / `10,000` tracks) | `31.58 ms` total across all 3 scales (< `250 ms` threshold per scale) | Measured in `tests/ecu07-adaptive-motion.test.ts` |
| Cumulative ECU-02..07 + Regression Suite (`45` tests) | `45/45 PASS` in `4,471 ms` | Includes `VACUUM INTO` backup, `v10->v11` migration, FFmpeg FIX4, motion, and brand tests |
| Continuous Render Loops Introduced by ECU-03..07 | `0` new RAF loops | All ECU-05/06/07 transitions are CSS animation/transition event-driven; `Focus Vinyl` spin remains suspended when `data-app-hidden="true"` |

> Note: Sustained 15-minute live FPS & WASAPI Exclusive audio underrun soak profiling in a physical desktop session remains scheduled for Physical UAT-02 and `ECU-18` Optimization.
