# ADPO Owner Review Report (`NRC-10` + `NRC-11`)

- **Workstream:** `ADPO — Adaptive Device & Power Optimization` (`NRC-10` + `NRC-11`)
- **Date:** `2026-12-05`
- **Branch / Base Commit:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`, with working-tree changes)
- **NRC-10 Verdict:** `NRC_10_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **NRC-11 Verdict:** `NRC_11_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **Combined ADPO Verdict:** `ADPO_EXPERIMENTAL_PHYSICAL_UAT_REQUIRED`
- **Preserved Independent Statuses:**
  - `NALI_UAT_FIX1_PRODUCT_OWNER_PASS` (**12 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN**) -> `NRC_08_PRODUCT_OWNER_UAT_PASS`, `NRC_09_PRODUCT_OWNER_UAT_PASS`, `NALI_PRODUCT_OWNER_UAT_PASS`
  - `NRC_04_PRODUCT_OWNER_UAT_PASS` (`29/29`), `IRO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26 PASS / 1 N/A / 1 NOT_RUN`)
  - `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_01_PARTIAL_PHYSICAL_BENCHMARK_REQUIRED` · `NRC_12_NOT_STARTED`

---

## A. Agent Coordination Summary

| Agent | Actual Contribution | Handoff / Evidence |
| --- | --- | --- |
| **Codex (`codex exec`, `task-1015`)** | Published `ADPO_ADAPTIVE_RUNTIME_CONTRACT.md`, extended `native/crates/not-core/src/resource.rs` (`AdpoPolicyEngine` with 6 orthogonal state dimensions, 5 validity tags, dwell/cooldown/hysteresis), added 5 ADPO unit tests (`native/crates/not-core/tests/resource.rs`), implemented `native/crates/not-audio/examples/dsp_bench.rs`, ran `ADPO-B05`/`B13` DSP benchmark (`qa/logs/adpo/dsp-benchmark.json`), verified `31/31` Rust tests, and wrote `ADPO_BACKEND_CHECKPOINT.md`. | Clean exit 0 (`2m18s`), zero file conflicts. |
| **Antigravity (Primary Orchestrator)** | Verified Stage 0 environment & 7/7 SHA-256 hashes, ran Stage 1 baseline (`baseline-fix1.json`), extended `IroResourceCoordinator` with orthogonal ADPO states (`libraryPageCacheBudget`, `allowNonessentialVisuals`, `idleSamplingMs`, Host protection), wired Main Visibility Authority + `powerMonitor` AC/Battery/Suspend/Resume + clean quit cleanup (`src/main/index.ts`, `channels.ts`, `ipc.ts`, `preload/index.ts`), suspended hidden spectrum `requestAnimationFrame` (`FrequencyResponseGraph.tsx`) + bridged Main visibility to `animation-policy.ts`, added `tests/adpo-policy-and-lifecycle.test.ts`, packaged `qa/packaged/nrc11/`, ran Before/After benchmarks (`adpo-after.json`), Packaged Audio Lab UI E2E (`adpo-packaged-e2e.json`), full Node/Electron regressions, and consolidated this review. | Single-writer ownership enforced; cross-verified against Codex checkpoint. |

---

## B. Hardware Environment & Baseline

- **Host Machine:** Windows 11 Pro (`Build 26200`), `Intel(R) Core(TM) i5-14600K` (14 cores / 20 logical), `31.65 GiB` RAM (`15.07 GiB` free), `BatteryCount: 0` (AC desktop), `NVIDIA GeForce RTX 3060 (100Hz)` + `skyPC Indirect Display Driver`.
- **Toolchain:** Rust `1.100.1` (`x86_64-pc-windows-msvc`), Electron `45.4.1`, FFmpeg `9.1`.
- **Physical Limitations:** `PHYSICAL_8GB_BENCHMARK_PENDING` (no physical 8 GB laptop on this desk), `BATTERY_HARDWARE_NOT_AVAILABLE` (`BatteryCount: 0`), `THERMAL_METRICS_NOT_AVAILABLE`, `GPU_UTILIZATION_NOT_AVAILABLE` (reported via frame timing / RAF FPS).

---

## C. Whole-App Before / After Comparison (`baseline-fix1.json` vs `adpo-after.json`)

Measured on the same machine with `scripts/nrc11/measure-baseline.mjs` (`NOT NRC-09 NALI UAT FIX1 Experimental.exe` vs `NOT NRC-11 ADPO Experimental.exe --nrc11-adpo`):

| Scenario / Metric | Baseline (`FIX1`) | ADPO (`--nrc11-adpo`) | Delta | Notes |
| --- | ---: | ---: | ---: | --- |
| Native Enabled · TTI | `324.6 ms` | `341.1 ms` | `+16.5 ms` | Within cold/warm variance |
| Native Enabled · Foreground FPS | `100.8 FPS` | `101.2 FPS` | `+0.4 FPS` | Matches 100 Hz display; Glass UI preserved |
| Native Enabled · Foreground CPU (5s) | `0.063 s` | `0.031 s` | `-0.032 s` | Near-zero idle |
| Native Enabled · Foreground Private Bytes | `281.49 MiB` | `278.41 MiB` | `-3.08 MiB` | `peak: 281.95 -> 278.80 MiB` |
| Native Enabled · Minimized Private Bytes | `280.65 MiB` | `277.06 MiB` | `-3.59 MiB` | `minimized CPU: 0.000 s` |
| Native Enabled · Minimized WS | `419.82 MiB` | `421.14 MiB` | `+1.32 MiB` | Reported separately from Private Bytes |
| Native Disabled · Foreground Private Bytes | `277.95 MiB` | `278.19 MiB` | `+0.24 MiB` | Within measurement noise |

### Native DSP Benchmark (`ADPO-B05` / `ADPO-B13`, `qa/logs/adpo/dsp-benchmark.json`)
10,000 stereo Float32 blocks (480 frames @ 48 kHz = 100s audio per case):
- `pure_unity_bypass`: `p99 = 0.1 µs`, `max = 2.0 µs`, `0` blocks > 10 ms
- `graphic_10_band`: `p99 = 27.8 µs`, `max = 157.0 µs`, `0` blocks > 10 ms
- `parametric_8_band`: `p99 = 32.7 µs`, `max = 374.5 µs`, `0` blocks > 10 ms
- `eq_toggle_transition`: `p99 = 26.2 µs`, `max = 222.4 µs`, `0` blocks > 10 ms

---

## D. Performance Debt Register (`ADPO-B01..B15`)

| ID | Status | Evidence / Notes |
| --- | --- | --- |
| `ADPO-B01` | `LAB_MEASURED` | Whole-app CPU Before/After in `baseline-fix1.json` & `adpo-after.json` |
| `ADPO-B02` | `LAB_MEASURED` | Whole-app Private Bytes & WS separately in `baseline-fix1.json` & `adpo-after.json` |
| `ADPO-B03` | `LAB_MEASURED_WITH_LIMITATION` | `101.2 FPS` foreground RAF measured; `GPU_UTILIZATION_NOT_AVAILABLE` |
| `ADPO-B04` | `PHYSICAL_8GB_BENCHMARK_PENDING` | Deterministic 4/8 GB policy tests PASS; reusable runner `scripts/nrc11/measure-baseline.mjs` ready |
| `ADPO-B05` | `LAB_MEASURED` | `qa/logs/adpo/dsp-benchmark.json` (`27.8–32.7 µs` p99 vs 10 ms budget) |
| `ADPO-B06` / `B12` / `B14` / `B15` | `LAB_MEASURED` | NRC-09 1k–50k benchmark (`library-benchmark.json`, `97.85%–99.96%` IPC reduction, `5.19 ms` summary, `58.92 ms` page100); adaptive `libraryPageCacheBudget` (`8..24`) |
| `ADPO-B07` | `AUTOMATED_VERIFIED` | Hidden spectrum `requestAnimationFrame` & `vinylSpinAllowed` stopped when minimized/hidden (`0`s minimized CPU) |
| `ADPO-B08` | `LAB_MEASURED` | `native-enabled` adds ~`0.2–3.5 MiB` Private Bytes over `native-disabled`, `processCount = 4`, clean quit cleanup |
| `ADPO-B09` | `NOT_AVAILABLE` | `BatteryCount = 0` on AC desktop; battery-aware policy unit-tested (`not-core` + `adpo-policy-and-lifecycle.test.ts`) |
| `ADPO-B10` | `PENDING_PHYSICAL_OR_LAB_NETWORK` | Protected existing Remote ALAC path preserved |
| `ADPO-B11` | `PENDING_PHYSICAL_SOAK` | Previous IRO 60-min Owner UAT preserved; accelerated lifecycle tests pass |
| `ADPO-B13` | `AUTOMATED_VERIFIED` | Rust DSP PCM + `dsp_bench` + FIX1 pre-WASAPI measurements |

---

## E. Regression & Artifact Verification (All Run After Final Edit)

| Check | Result | Notes |
| --- | --- | --- |
| Rust (`fmt --check`, `clippy -D warnings`, `cargo test --include-ignored`) | **31 PASS / 0 FAIL** | `not-audio` 18, `not-core` 10, `not-windows` 3 |
| `npm run lint`, `build`, `docs:sync -- --check`, `codecs:verify` | **PASS** | 0 errors |
| Full Node Suite (`npm test`, FFmpeg 9.1, concurrency=4) | **361 PASS / 0 FAIL / 11 SKIP** | `qa/logs/adpo/full-node-test.log` |
| Full Electron Suite (`npm run test:electron`, FFmpeg 9.1) | **361 PASS / 0 FAIL / 11 SKIP** | `qa/logs/adpo/full-electron-test.log` |
| Electron SQLite + NRC-09 Library | **7 PASS / 0 FAIL** | 50k IPC reduction `99.95%` |
| Packaged `NOT NRC-11 ADPO Experimental.exe` (`smoke-electron` disabled & enabled) | **PASS (both)** | `DOREMI_ENABLE_ADPO=0/1`, `DOREMI_ENABLE_NATIVE_AUDIO=0/1` |
| Packaged Audio Lab UI E2E (`verify-packaged-ui.mjs`) | **PASS** | `0` console/runtime errors (`qa/logs/adpo/adpo-packaged-e2e.json`) |

- **New Experimental Artifact:** `qa/packaged/nrc11/win-unpacked/NOT NRC-11 ADPO Experimental.exe`
  - **SHA-256:** `2C2DFEF62C7437C1853B86AF50CEDAE290B05FA4F131DBEC5C399D24BFB39EF9`
  - **Activation (PowerShell):**
    ```powershell
    $env:DOREMI_ENABLE_NATIVE_AUDIO = "1"
    $env:DOREMI_ENABLE_ADPO = "1"
    & ".\qa\packaged\nrc11\win-unpacked\NOT NRC-11 ADPO Experimental.exe" --nrc11-adpo
    ```
- **Protected SHA-256 Hashes (7/7 PRESERVED):**
  - `NOT-1.0.0-x64-setup.exe`: `3B42FDDAB987B4344758C9EAB9E09B5E47EAD9B41F00EDF2462A0A6234C59AF1`
  - `NOT-1.0.0-x64-portable.exe`: `E6CC411E451FA024DC1F5116C71C0967B42B8CDF15E08E461A89365613D70092`
  - `NOT-1.0.0-x64-portable.zip`: `E29BD55EFC4C446391AF2E00C84C34933CC25872E50FF849277F55BCF901EC7E`
  - `NOT NRC-04 Experimental.exe`: `83F7388D39235BCAD58F8D50C0ABD95F91DEDF9B9C641D7AC51E118BBE0EECE3`
  - `NOT NRC-07 IRO Experimental.exe`: `76112DE9612029AC2A72ED2B895C5D31B8A9E5916F7C51DCDA83642CD17F1C91`
  - `NOT NRC-09 NALI Experimental.exe`: `30F624B36B33B9E689D609214B9B0A4684D04F9EB20B27E13015D3FEBF2D1669`
  - `NOT NRC-09 NALI UAT FIX1 Experimental.exe`: `B7F365362F545C9D9FC708CDBA3678137F6EBB394A2B967E983B43EC0F06425C`

---

## F. NRC-12 Proposal (Proposal Only — Not Implemented)
- **NRC-12 — LAN / Remote Streaming Optimization:** Extend `RemotePlaybackBuffer` adaptive prefetch/Range coalescing (`ADPO-B10` Remote ALAC 4-Range -> 1–2 Range first PCM), optional Rust/Symphonia HTTP Range demuxer evaluation for Remote lossless, and Host bandwidth-aware stream pacing under battery/background policy.
