# CCA-FIX-02 — Full Regression Recovery & Test Runner Lifecycle Report

**Workstream:** NRC-14 CCA-FIX-02  
**Status:** `COMPLETE` (`383 PASS / 0 FAIL / 11 SKIP` on both Node and Electron, natural exit)

---

## A. Full Suite Hang Root Cause & Repair
- **Observed Incident:** `npm test` (`task-273`) ran ~1 hour without printing the final summary when launched without `DOREMI_REAL_FFMPEG_DIR` and without a runner watchdog.
- **Confirmed Causes:**
  1. `scripts/run-tests-node.mjs` and `scripts/run-tests-electron.mjs` had **no per-test timeout**, **no overall deadline watchdog**, and **no heartbeat**, allowing any contended worker (especially multi-process Chromium E2E tests under `--test-concurrency=4`) to stall silently.
  2. When all 100 test files were bisected individually with a 30s per-file cap (`task-306` + `task-310`), **100/100 files passed** (`max 19.37s`), proving the stall was an unbounded runner/concurrency wait rather than a permanent single-file deadlock.
- **Repair:** Added `--test-timeout=120000`, `20s` heartbeat, and `900s` full / `180s` targeted parent watchdog (`SIGKILL` + exit `124` on expiry) to both `scripts/run-tests-node.mjs` and `scripts/run-tests-electron.mjs`.

## B. Five Failed RFE Regression Tests (Category B — Historical Profile Assertions)
| Test | Root Cause | Repair | Coverage Preserved | Result |
|---|---|---|---|---|
| `RFE-FIX-02` | Hardcoded `FIX[2345]` regex on `tauri.conf.json` while CCA uses `NOT NRC-14 CCA Experimental` (`com.losslessplayer.nrc14.tauri.cca`) | Updated regex to accept `CCA` + added explicit assertion against Electron production ID | Dialog plugin, `dialogue:allow-open`, SQLite v10, `TrackRecord` | **PASS** |
| `RFE-FIX-03` | Hardcoded `FIX[345]` regex + `fix5-r2-library.db` string check | Updated regex to accept `CCA` & `cca-library.db` | `verify_track`, `symphonia`, `ensure_alac_pcm_wav`, `resolve_artwork_file` | **PASS** |
| `RFE-FIX-04` | Hardcoded `FIX[45]` regex + `fix4..fix5-r2-library.db` check | Updated regex to accept `CCA` & `cca-library.db` | `HEAD`, `416`, `MAX_UNRANGED_BYTES`, `lossless-media.localhost/artwork/` | **PASS** |
| `RFE-FIX-05` | Hardcoded `FIX5` regex + `fix5..fix5-r2-library.db` check | Updated regex to accept `CCA` & `cca-library.db` | `seed_completed`, `exclusions`, `RemoveTracksResult`, `not_audio::acra` | **PASS** |
| `RFE-FIX5-R2` | Hardcoded `NOT NRC-14 Tauri UAT FIX5 R2 Experimental` | Updated regex to accept `CCA` & `cca-library.db` | `lyrics_engine`, `track_lyrics`, `AudioSpectrumAnalyzerModal`, `formatFileSize` | **PASS** |

## C. FFmpeg Environment Restoration
- **Path:** `C:\Users\Admin\AppData\Local\Temp\not-final-audit-ffmpeg\ffmpeg-9.1-essentials_build\bin` (`ffmpeg.exe` + `ffprobe.exe`, FFmpeg `9.1-essentials_build`).
- **Configuration:** `DOREMI_REAL_FFMPEG_DIR` + `PATH` set session-scoped before running suites.
- **Restored Coverage:** `codec-real-integration.test.ts` + `phase451-regression.test.ts` + `phase667-fix4-transition-and-warmup.test.ts` -> **23 PASS / 0 FAIL / 8 SKIP** (the 8 skips are strictly optional proprietary foobar2000/QAAC external encoders not staged in workspace).

## D. Full Regression Results (After Final Edit)
| Suite | PASS | FAIL | SKIP | TIMEOUT | Duration | Natural Exit |
|---|---:|---:|---:|---:|---:|---|
| `npm run lint` (`tsc --noEmit`) | 1 | 0 | 0 | 0 | <1s | Yes (`code=0`) |
| `npm run build` + `verify:build` | 1 | 0 | 0 | 0 | 0.6s | Yes (`code=0`) |
| `npm run docs:sync -- --check` | 1 | 0 | 0 | 0 | 0.4s | Yes (`code=0`) |
| `npm run codecs:verify` | 1 | 0 | 0 | 0 | 0.3s | Yes (`code=0`) |
| `npm run smoke:electron` | 1 | 0 | 0 | 0 | <2s | Yes (`code=0`) |
| Native Rust (`cargo test` in `native/`) | 31 | 0 | 3 (ignored) | 0 | 1.2s | Yes (`code=0`) |
| Tauri Rust (`cargo test` in `nrc14-tauri/`) | 14 | 0 | 0 | 0 | 0.2s | Yes (`code=0`) |
| RFE FIX1–FIX5-R2 Targeted | 14 | 0 | 0 | 0 | 0.17s | Yes (`code=0`) |
| Full Node Suite (`npm test`) | **383** | **0** | **11** | **0** | **28.73s** | Yes (`code=0`) |
| Full Electron Suite (`npm run test:electron`) | **383** | **0** | **11** | **0** | **23.24s** | Yes (`code=0`) |
