# RFE (NRC-14) — Final Runtime Architecture Owner Review Report

**Workstream:** **NRC-14 — RFE (Runtime Framework Evaluation: Electron vs Tauri)**
**Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
**Execution Mode:** Autonomous Antigravity × Codex Collaboration
**Verdict:** **`NRC_14_EXPERIMENTAL_PHYSICAL_COMPARISON_REQUIRED`** · **`RFE_READY_FOR_OWNER_RUNTIME_DECISION`** · **`RECOMMEND_HYBRID_CROSS_PLATFORM`** · **`RUNTIME_MIGRATION_DECISION_PENDING`** · `NRC_14M_NOT_STARTED` · `NRC_15_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `D13_PRESERVED` · `ANDROID_PAUSED`

---

## A. Executive Summary

- **Working Tauri v2 PoC Built:** [`NOT NRC-14 Tauri Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc14-tauri/NOT%20NRC-14%20Tauri%20Experimental.exe) (`SHA-256: 4597679540CF3159B2D53AB10AB9D552A69FF26E6C58FFEFF1D98A8FF1C7EA95`) built with `tauri v2.13.0`, `wry v0.58.2`, `webview2-com v0.39.1`, `rusqlite v0.32.1`, linking `not-core` + `not-audio` directly, and bundling **1,783 modules** of NỐT's unmodified shared React UI (`src/renderer/src/**`) via [`tauri-preload-shim.ts`](file:///g:/Source%20code%20DoReMi/qa/experiments/nrc14-tauri/tauri-preload-shim.ts).
- **Measured Resource Comparison (Same Machine: Windows 11 Pro, i5-14600K, 31.65 GiB RAM):**
  - Tauri PoC (`7` processes: `1` Rust + `6` `msedgewebview2.exe`) used **`206.97 MiB` Private Bytes** and **`377.50 MiB` Working Set** (`0.016 s` idle CPU / 10s), compared to full Electron (`4` processes) at **`280.04 MiB` Private Bytes** and **`404.86 MiB` Working Set** (`0.000 s` idle CPU, `335.9 ms` TTI, `100.6 FPS`).
  - **Key Finding:** Tauri's `~73 MiB` Private Bytes advantage is measured *without* an isolated WASAPI audio worker process or Connect/TLS/Tailscale/Metadata sidecar. Adding back those missing subsystems erases most of the memory gap while introducing **CRITICAL** Connect/WASAPI/Fault-Isolation migration costs.
- **Recommendation:** **Option B — Hybrid Cross-Platform Strategy (`RECOMMEND_HYBRID_CROSS_PLATFORM`)**: Retain Electron + Utility Process on Windows (`NRC_14M_NOT_STARTED`), while keeping `not-core` and `not-audio` (including `acra`) 100% runtime-neutral for future Android reuse.

---

## B. Agent Coordination

| Agent | Actual Contribution | Handoff | Evidence |
| :--- | :--- | :--- | :--- |
| **Codex** (`RFE-TAURI-BACKEND`) | Audited `not-core`/`not-audio`/`not-windows`; created `qa/experiments/nrc14-tauri/src-tauri/` (`4` Rust modules, `15` commands, `4` unit tests) & [`NRC_14_RUST_PORTABILITY_REPORT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_RUST_PORTABILITY_REPORT.md); hit quota limit at `2026-12-06T04:48:53Z` (offline sandbox blocked `index.crates.io`) | Automatic takeover by Antigravity | `qa/logs/rfe/codex-rfe-prompt.txt`, `.ai-context/RFE_TASK_STATE.json` |
| **Antigravity** (`RFE-AUDIT-UI-BENCH`) | Compiled & ran `4/4` Tauri Rust tests; built shared 1,783-module NỐT UI + `tauri-preload-shim.ts`; built release `NOT NRC-14 Tauri Experimental.exe`; ran matched Electron vs Tauri process-tree benchmarks + full regression; authored all audit & decision reports | Consolidated Gate | `qa/logs/rfe/rfe-benchmark.json`, `qa/logs/rfe/electron-nrc12-baseline.json`, `9/9` + `365/376` Node/Electron PASS |

---

## C. Baseline Environment

- **OS / CPU / RAM:** Microsoft Windows 11 Pro · Intel Core i5-14600K (20 logical CPUs) · 31.65 GiB RAM (`BatteryCount=0`)
- **Runtimes:** Electron `45.4.1` · Tauri `2.13.0` (`wry 0.58.2`, `tao 0.38.0`) · WebView2 Runtime `158.0.4370.61` · Rust `1.100.1` · FFmpeg `9.1`

---

## D–F. Architecture, Shared Code Reuse & Capability Matrix

Full matrix in [`RFE_RUNTIME_CAPABILITY_MATRIX.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/RFE_RUNTIME_CAPABILITY_MATRIX.md) and [`RFE_RUNTIME_CONTRACT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/RFE_RUNTIME_CONTRACT.md):
- **Direct Reuse (`0` modifications to `src/renderer/src/**`):** `1,783` Vite modules (React UI, Glass presets, Focus Vinyl, Radial Lyrics, Tailwind v4, Audio Lab, Settings IA) + `not-core` + `not-audio`.
- **PoC Implemented in Tauri:** Window, Glass UI, SQLite v10 bounded fixture queries (`1k–50k`), Preferences JSON persistence, Symphonia decoder + DSP plan staging, `ipc_ping`.
- **PoC Gaps (`PARTIAL` / `UNSUPPORTED`):**
  - `not-windows` WASAPI is `cdylib`-only NAPI-RS with `std::process::abort()` on driver timeout → requires crate extraction + worker process isolation for audible Tauri output.
  - Connect (`Host`, `Client`, TLS SPKI, Tailscale Funnel, `RemoteAlacStreamManager`), `music-metadata` scanner (`ADR-061`), `NỐT Mini` multi-window, and `CodecManager`/ACRA are `UNSUPPORTED`.

---

## G–J. Native Audio, Visual, SQLite v10 & Connect/Security

- **Native Audio & Fault Isolation:** Electron's `nrc04-worker` Utility Process contains WASAPI driver faults (`std::process::abort()`). Linking WASAPI directly into Tauri without a separate worker process weakens fault containment ([`NRC_14_RUST_PORTABILITY_REPORT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_RUST_PORTABILITY_REPORT.md)).
- **Visual & Glass UI:** Shared CSS `backdrop-filter` and editorial components compile cleanly under WebView2 `158.0.4370.61`; physical side-by-side visual check is guided in [`NRC_14_PHYSICAL_COMPARISON_GUIDE.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_PHYSICAL_COMPARISON_GUIDE.md).
- **SQLite v10:** `rusqlite 0.32.1` (`bundled`) verified `library_get_summary`, `library_query_page`, and `library_query_ids` on `user_version = 10` (`4/4` tests PASS).
- **Connect & Security:** Detailed in [`NRC_14_CONNECT_AND_SECURITY_FEASIBILITY.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_CONNECT_AND_SECURITY_FEASIBILITY.md) (`CRITICAL` migration cost; zero trust-boundary bypasses).

---

## K–R. Matched Process-Tree Benchmark (`rfe-benchmark.json` vs `electron-nrc12-baseline.json`)

| Metric | Electron (`NOT NRC-12 ISDE`, full product) | Tauri v2 PoC (`NOT NRC-14 Tauri`, partial PoC) | Delta / Parity Notes |
| :--- | ---: | ---: | :--- |
| **Process Count** | `4` | `7` (`1` Rust + `6` `msedgewebview2.exe`) | Level B partial PoC (no Connect/WASAPI worker) |
| **Idle Private Bytes** | **`280.04 MiB`** (`native-enabled`) | **`206.97 MiB`** (`after 18s`) | `-73.07 MiB` (`-26.1%` before sidecars/worker) |
| **Idle Working Set** | **`404.86 MiB`** | **`377.50 MiB`** | `-27.36 MiB` (`-6.8%`) |
| **Idle CPU (delta)** | **`0.000 s`** (fg) / `0.016 s` (min) | **`0.016 s`** (fg, 10s) | Noise-floor parity |
| **Handles / Threads** | `2,419` / `145` | `3,534` / `201` | WebView2 spawns more OS handles/threads |
| **Time to Interactive / FPS** | `335.9 ms` / `100.6 FPS` | Physical check pending | Measured via `measure-baseline.mjs` on Electron |
| **Disk Footprint** | `426.79 MB` (`407.02 MiB` unpacked) | `12.46 MB` (`11.88 MiB` single exe) | Excludes system WebView2 Runtime (`~150+ MB` shared) |

---

## S–T. Migration Cost & Android Portability

- Full dependency audit in [`NRC_14_ELECTRON_AND_NODE_AUDIT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_ELECTRON_AND_NODE_AUDIT.md) and Android analysis in [`NRC_14_ANDROID_PORTABILITY_REPORT.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_ANDROID_PORTABILITY_REPORT.md).
- Android Auto / AAOS / TV require native Android `MediaBrowserService` / `ForegroundService` / `AAudio` — **Tauri Mobile is not optimal for Android Car/TV**, whereas a native Kotlin shell + portable Rust `not-core`/`not-audio` gives maximum reuse.

---

## U–V. Hard Gates & Weighted Decision Matrix (Scale 0–5, Provisional where Physical Pending)

| Gate / Criterion | Status / Weight | Electron (Option A) | Hybrid (Option B) | Tauri Migration (Option C) |
| :--- | :--- | :---: | :---: | :---: |
| **Hard Gates A–E** (Fidelity, UI, Security, Data, Continuity) | Mandatory | **PASS** | **PASS** | **BLOCKED** (Connect `CRITICAL`, `not-windows` WASAPI extraction + crash isolation, `music-metadata`) |
| Audio fidelity & stability | `20%` | `4.8` | **`4.8`** | `3.5` (PoC decoder/DSP only; WASAPI worker pending) |
| Protected UI & feature parity | `20%` | `5.0` | **`5.0`** | `3.2` (Connect, Mini Player, Codec missing in PoC) |
| Resource efficiency | `20%` | `3.8` | `3.8` | **`4.3`** (`-26%` Private Bytes before sidecars) |
| Security & fault isolation | `15%` | `4.8` | **`4.8`** | `3.5` (no Utility Process boundary yet) |
| Migration & maintenance cost | `15%` | `4.8` | **`4.6`** | `2.0` (`CRITICAL` Connect + `HIGH` metadata/codec) |
| Cross-platform reuse | `10%` | `3.0` | **`4.6`** | `3.5` (WebView doesn't solve Android Car/TV) |
| **Weighted Total** | `100%` | `4.47` | **`4.60`** | `3.39` |

---

## W–X. Full Regression & Artifacts (11/11 SHA-256 Verified)

- **Native Rust (`native/`):** `fmt --check`, `clippy -D warnings`, `cargo test --offline --locked -- --include-ignored` — **`34/34 PASS`**.
- **Tauri PoC (`qa/experiments/nrc14-tauri/src-tauri/`):** `cargo test` — **`4/4 PASS`**.
- **Static & Smoke:** `npm run lint`, `npm run build`, `npm run docs:sync -- --check`, `npm run codecs:verify`, `smoke-electron.mjs` (`NOT NRC-12 ISDE Experimental.exe`) — **PASS**.
- **Full Suites (FFmpeg 9.1):** Node **`365 PASS / 0 FAIL / 11 SKIP`** (`376` total); Electron **`365 PASS / 0 FAIL / 11 SKIP`** (`376` total); Electron DB+NRC-09 **`7/7 PASS`**.
- **Artifacts:**
  - Electron Reference: [`qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc12/win-unpacked/NOT%20NRC-12%20ISDE%20Experimental.exe) (`SHA-256: F98A508E896AC0521ED0310C8445C7288AA907EF77E7F182ABEE7224676153AC`)
  - Tauri PoC: [`qa/packaged/nrc14-tauri/NOT NRC-14 Tauri Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc14-tauri/NOT%20NRC-14%20Tauri%20Experimental.exe) (`SHA-256: 4597679540CF3159B2D53AB10AB9D552A69FF26E6C58FFEFF1D98A8FF1C7EA95`)
  - All `10/10` prior protected binaries (`release/v1.0.0/*`, `nrc04..nrc12`, `acra_poc.exe`) preserved bit-for-bit.

---

## Y–Z. Remaining Blockers & Final Owner Decision

- **Physical Comparison Guide:** [`NRC_14_PHYSICAL_COMPARISON_GUIDE.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/NRC_14_PHYSICAL_COMPARISON_GUIDE.md) (`18` checks).
- **Recommended Choice:** **Option B — Hybrid Cross-Platform Strategy (`RECOMMEND_HYBRID_CROSS_PLATFORM`)** — keep Electron on Windows (`NRC_14M_NOT_STARTED`), keep `not-core` / `not-audio` portable for future Android. Awaiting Product Owner's final runtime decision before `NRC-15`.
