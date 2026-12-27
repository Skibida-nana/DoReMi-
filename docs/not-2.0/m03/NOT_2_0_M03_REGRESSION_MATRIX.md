# NỐT 2.0 — M03 Regression Matrix (`NOT_2_0_M03_REGRESSION_MATRIX.md`)

- **Checkpoint:** `M03-R12`

| Suite | Command | Passed | Failed | Ignored | Log |
|---|---|---:|---:|---:|---|
| **Native Rust Workspace** (`not-audio`, `not-core`, `not-windows-audio`, `not-windows`) | `cargo test --manifest-path native/Cargo.toml --workspace` | **44** | 0 | 3 (NRC-01/03) | [native-workspace-tests.log](evidence/native-workspace-tests.log) |
| **Tauri M03 Rust Shell & SMTC/ACRA/Isolation** | `cargo test --manifest-path tauri-m03/src-tauri/Cargo.toml` | **9** | 0 | 0 | [tauri-shell-tests.log](evidence/tauri-shell-tests.log) |
| **Tauri M03 Frontend TypeCheck & Vite Build** | `npm.cmd run build --prefix tauri-m03` | **PASS** | 0 | 0 | `dist/index.html` + JS/CSS built |
| **Legacy Electron N-API Check** | `cargo check --manifest-path native/Cargo.toml -p not-windows` | **PASS** | 0 | 0 | [legacy-not-windows-check.log](evidence/legacy-not-windows-check.log) |
| **Root Electron TypeScript Lint** | `npm.cmd run lint` (`tsc --noEmit`) | **PASS** | 0 | 0 | [root-tsc-lint.log](evidence/root-tsc-lint.log) |
| **FIX1 Protected Feature Parity** | `npx.cmd tsx tests/fix1-protected-parity.test.ts` | **4** | 0 | 0 | [fix1-protected-parity.log](evidence/fix1-protected-parity.log) |
| **Android Repo Lineage (Read-Only)** | `git -C "G:\NOT-Android-Phone" rev-parse HEAD` | **`637f740`** | 0 | — | [android-head-readonly.log](evidence/android-head-readonly.log) |
| **Packaged Smoke, Isolation (exit 91) & Benchmark** | `node scripts/m03/run-m03-security-and-benchmark.mjs` | **PASS** | 0 | — | [m03-r10-security-audit.json](evidence/m03-r10-security-audit.json), [m03-r11-benchmark-raw.json](evidence/m03-r11-benchmark-raw.json) |
| **Visual Heritage WebView2 Regression** | `node scripts/m03/capture-m03-visual-heritage.mjs` | **13** | 0 | — | [visual-heritage-metrics.json](evidence/visual-heritage-metrics.json) |
| **External USB DAC Bit-Perfect / Honor X9e Pro / 2h Soak** | Physical hardware / 2h elapsed time | — | — | **NOT_RUN / PHYSICAL_PENDING** | Requires physical DAC, phone & 2h window |
