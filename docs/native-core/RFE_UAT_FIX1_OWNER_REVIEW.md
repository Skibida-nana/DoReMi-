# RFE-UAT-FIX1 (NRC-14) — Final Product Owner Review Report

**Workstream:** **NRC-14-FIX1 — Tauri Frontend Foundation & Runtime Compatibility**
**Execution Mode:** **Antigravity Standalone** (no Codex / no external coding agents)
**Verdict:** **`RFE_UAT_FIX1_COMPLETE_PHYSICAL_UAT_REQUIRED`** · **`RUNTIME_MIGRATION_DECISION_PENDING`** · `NRC_14M_NOT_STARTED` · `NRC_15_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `D13_PRESERVED` · `ANDROID_PAUSED`

---

## A. Executive Summary

- **Original Failure Reproduced & Root Cause Confirmed (`RFE-FIX-01..08`):**
  1. **CSS/Tailwind v4 Source Discovery (`RFE-FIX-01` → `02/03`):** `@tailwindcss/vite` scanned relative to Vite `root` (`qa/experiments/nrc14-tauri`) instead of `src/renderer/src/**`, producing **`16,226` bytes** of CSS (missing Flexbox/Grid/Spacing/Backdrop utilities vs Electron's `142,809` bytes). Adding [`tauri-styles.css`](file:///g:/Source%20code%20DoReMi/qa/experiments/nrc14-tauri/tauri-styles.css) (`@source "../../../src/renderer/src";`) restored full CSS output to **`113,939` bytes** (`tests/nrc14-rfe-fix1.test.ts` PASS).
  2. **Local Audio Playback (`RFE-FIX-05` → `06`):** Original `src-tauri/src/audio.rs` returned `DISABLED` on `native_audio_play` and seeded non-UUID IDs (`fixture-00001`). FIX1 registers `lossless-media://` custom protocol with HTTP `206 Partial Content` Range streaming, seeds valid UUIDs pointing to a real 10s 440 Hz stereo WAV (`demo-440hz.wav`), adds Win32 `GetOpenFileNameW` `library_import_files` (probed via `not_audio::LocalDecoder`), and routes `AudioEngine` cleanly through **Existing Engine (WebView2 WebAudio + `lossless-media://`)** with synced lyrics for Focus Vinyl.
  3. **Window Lifecycle & Process Cleanup (`RFE-FIX-07/08`):** Emits `app:visibility-changed` on `WindowEvent::Resized`/`Focused`, stops audio on `RunEvent::ExitRequested`, and isolates profile to `com.losslessplayer.nrc14.tauri.fix1` (`0` attributable residual processes on exit).
- **Critical Benchmark Correction (`RFE-FIX-09`):** Once full NỐT Glass UI + Tailwind CSS (`113.93 KB`) + `lossless-media://` were restored, Tauri FIX1's Private Bytes rose from `206.97 MiB` → **`250.30 MiB`** (`-10.6%` vs Electron's `280.04 MiB`) and Working Set rose from `377.50 MiB` → **`401.84 MiB`** (`-0.7%` vs Electron's `404.86 MiB`).

---

## B. Original Product Owner UAT (Preserved Unchanged)

- **Original Result (`NOT NRC-14 Tauri Experimental.exe`):** **`1 PASS / 9 FAIL / 0 N/A / 0 NOT_RUN`** (`RFE_PRODUCT_OWNER_UAT_FAILED`)
  - `RFE-UAT-01`: `PASS` · `RFE-UAT-02..10`: `FAIL`

---

## C–D. Root Cause & Frontend Build Verification

| Issue | Confirmed Root Cause | Evidence | Fix |
| :--- | :--- | :--- | :--- |
| `RFE-FIX-01/02/03` | Case A: Tailwind v4 skipped `src/renderer/src/**` (`16,226 B` vs `142,809 B`) | `qa/logs/rfe-uat-fix1/css-audit-before.json`, `tests/nrc14-rfe-fix1.test.ts` | [`tauri-styles.css`](file:///g:/Source%20code%20DoReMi/qa/experiments/nrc14-tauri/tauri-styles.css) → **`113,939 B`** |
| `RFE-FIX-04/05/06` | `native_audio_play` returned `DISABLED`, no `lossless-media://`, non-UUID track IDs | `src-tauri/src/lib.rs`, `library.rs`, `tauri-preload-shim.ts` | `lossless-media://` HTTP 206 + UUIDs + `demo-440hz.wav` + `library_import_files` + WebView2 WebAudio |
| `RFE-FIX-07/08` | Missing `app:visibility-changed` & isolated FIX1 teardown | `src-tauri/src/lib.rs`, `fix1-benchmark.json` | `WindowEvent` emit + `RunEvent::ExitRequested` (`0` residual processes) |

---

## E–L. Capability, Local Audio, Glass UI, Library & Process Cleanup

- **Shared React UI (`0` edits to `src/renderer/src/**`):** `1,783` modules compiled cleanly into `qa/experiments/nrc14-tauri/dist/`.
- **Active Audio Engine in Tauri FIX1:** **Existing Engine (WebView2 WebAudio + `lossless-media://`)** (`nativeAudioGetSnapshot` honestly reports `available: false` because `not-windows` WASAPI is `cdylib` NAPI-RS). Supports Play/Pause/Seek/Next/Prev, WebAudio 10-band/8-band EQ, Focus Vinyl, and synced Radial Lyrics.
- **Process Cleanup (`fix1-benchmark.json`):** `residualAttributableProcesses: 0` after closing `NOT NRC-14 Tauri UAT FIX1 Experimental.exe`.

---

## M. Three-Way Comparable Benchmark (`fix1-benchmark.json` vs `rfe-benchmark.json` vs `electron-nrc12-baseline.json`)

| Scenario / Metric | Electron (`NOT NRC-12 ISDE`, full product) | Original Broken Tauri (`16 KB` CSS) | **Tauri FIX1 (`113.9 KB` CSS + `lossless-media://`)** | Parity Level |
| :--- | ---: | ---: | ---: | :--- |
| **Process Count** | `4` | `7` | `7` (`1` Rust + `6` `msedgewebview2.exe`) | Level B partial (no Connect/WASAPI worker) |
| **Idle Private Bytes** | **`280.04 MiB`** | `206.97 MiB` | **`250.30 MiB`** (`-10.6%`) | Restored UI + WebView2 cost |
| **Idle Working Set** | **`404.86 MiB`** | `377.50 MiB` | **`401.84 MiB`** (`-0.7%`) | Virtually identical to Electron |
| **Idle CPU (10s)** | **`0.000 s`** (fg) | `0.016 s` | `0.047 s` | Noise floor |
| **Handles / Threads** | `2,419` / `145` | `3,534` / `201` | `3,467` / `207` | Higher handle/thread count in WebView2 |
| **Executable Size** | `426.79 MB` unpacked | `12.46 MB` | `12.57 MB` (`11.99 MiB`) | Excludes shared system WebView2 Runtime |

---

## N–Q. Capability, Security, Regression & Artifacts

- **Security:** `tauri.conf.json` scopes `lossless-media://` strictly to UUIDs present in `tracks` table; zero blanket `fs:*` or `shell:*`.
- **Full Regression After Final Edit:**
  - Native Rust (`native/`): `fmt --check`, `clippy -D warnings`, `cargo test --offline --locked -- --include-ignored` — **`34/34 PASS`**.
  - Tauri FIX1 (`qa/experiments/nrc14-tauri/src-tauri/`): `cargo test` — **`4/4 PASS`**.
  - Static & Smoke: `npm run lint`, `npm run build`, `npm run docs:sync -- --check`, `npm run codecs:verify`, `smoke-electron.mjs` (`NOT NRC-12 ISDE Experimental.exe`) — **PASS**.
  - Full Node (`npm test`, FFmpeg 9.1, concurrency=4): `377` total — **`366 PASS / 0 FAIL / 11 SKIP`** (includes `tests/nrc14-rfe-fix1.test.ts`).
  - Full Electron (`npm run test:electron`, FFmpeg 9.1): `377` total — **`366 PASS / 0 FAIL / 11 SKIP`**.
  - Electron DB+NRC-09: **`7/7 PASS`**.
- **Artifacts (12/12 SHA-256 Verified):**
  - New Tauri FIX1: [`qa/packaged/nrc14-tauri-uat-fix1/NOT NRC-14 Tauri UAT FIX1 Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc14-tauri-uat-fix1/NOT%20NRC-14%20Tauri%20UAT%20FIX1%20Experimental.exe) (`SHA-256: 1526F42D5BF73A9CA1A3766B1059654FE41EF07E36E338A75AEC3E34A31B963E`).
  - Original Tauri (`NOT NRC-14 Tauri Experimental.exe`), `NOT NRC-12 ISDE`, and all `10` prior protected binaries preserved bit-for-bit.

---

## R–T. Owner Retest, Updated Recommendation & Remaining Blockers

- **Owner Retest Guide (`12` checks):** [`RFE_UAT_FIX1_PHYSICAL_UAT_GUIDE.md`](file:///g:/Source%20code%20DoReMi/docs/native-core/RFE_UAT_FIX1_PHYSICAL_UAT_GUIDE.md)
- **Updated Runtime Recommendation (`Option B — Hybrid Cross-Platform` strengthened):** With the real NỐT UI restored, Tauri's Working Set (`401.84 MiB`) is within **0.7%** of Electron (`404.86 MiB`) and Private Bytes (`250.30 MiB`) is only **10.6%** lower *even before* adding Connect, `music-metadata`, `NỐT Mini`, or a WASAPI isolation worker. Retaining Electron on Windows while keeping `not-core`/`not-audio` portable for future Android avoids high-risk Connect/WASAPI/multi-window migration for minimal net RAM gain. Final decision awaits Product Owner sign-off (`RUNTIME_MIGRATION_DECISION_PENDING`).
