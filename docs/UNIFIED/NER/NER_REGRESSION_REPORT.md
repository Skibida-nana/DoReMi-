# NER_REGRESSION_REPORT.md — NỐT v1.2.0 UAT-R18

## 1. Build & Static Checks
- `npm run lint` (`tsc --noEmit`): **PASS** (exit 0)
- `npm run build` (`electron-vite build && verify-build.mjs`): **PASS** (exit 0)
- `electron.vite.nrc04.config.ts`: **PASS** (`out/main/nrc15b-analyzer-worker.js`)
- `cargo test --manifest-path native/Cargo.toml --locked`: **32 PASS / 0 FAIL / 3 IGNORED**

## 2. Targeted NER-FIX1 + Recovery Suite
- `tests/ner-r17-recovery.test.ts` (6/6), `tests/ner-r18-fix1.test.ts` (4/4), `tests/unified-fix4-recovery.test.ts` (2/2): **12 PASS / 0 FAIL / 0 SKIPPED** (369.71ms)

## 3. Full 123-File Node Regression (`scripts/run-tests-node.mjs` w/ FFmpeg 9.1 env)
- **Result**: **458 PASS / 4 FAIL / 14 SKIPPED / 0 TIMEOUT** (35.42s)
- **4 Pre-Existing Baseline / Optional Failures**:
  1. `RFE-FIX-01`: Missing experimental Tauri dist (`qa/experiments/nrc14-tauri/dist/index.html`).
  2. `Phase 4.3A–H`: Obsolete source-contract string assertion (`key="hdr-exit-focus"`).
  3. `Phase 6.1.1 BUG-01`: Baseline source-contract assertion (`lineHeight >= 1.24` vs `1.22` in `NowPlayingPage.tsx`).
  4. `FIX1-05`: Predictive Auto Continue pre-resolves `...0011` ahead of track end (`['...0010', '...0011']` vs `['...0010']`).

## 4. Electron Regression (`npm run test:electron` w/ FFmpeg env, pre-final-LibraryPage-cleanup)
- **Result**: **456 PASS / 6 FAIL / 14 SKIPPED** (22.02s; all 11 `phase667-fix4` FFmpeg tests passed with `DOREMI_REAL_FFMPEG_DIR`; 6 failures = 4 above + `UNIFIED-FIX4` before test update + `UNIFIED-FIX6` in Electron ABI).

## 5. Packaged Verification (`UAT-R18`)
- `verify-packaged-deps.mjs`: **PASS** (`PACKAGED_DEPS_OK qrLen=1398`)
- `DOREMI_SMOKE_TEST=1`: **PASS** (`SMOKE_EXIT=0`, `SMOKE_MS=1046`)
