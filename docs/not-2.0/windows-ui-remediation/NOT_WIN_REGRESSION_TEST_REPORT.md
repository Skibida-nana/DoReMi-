# NỐT 2.0 — Regression Test Report

| Check / Suite | Command | Scope | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| TypeScript Typecheck | `npm run lint` | Entire workspace (`tsc --noEmit`) | **PASS** | 0 errors |
| TS Unit & Regression Suites | `npx tsx --test tests/windows-ui-remediation.test.ts tests/m05-m06-design-and-theme.test.ts tests/iur-update-system.test.ts tests/fix1-protected-parity.test.ts` | Lyrics, Mode Isolation, Waveform, Spectrum, Vinyl Geometry, Theme, IUR, Parity | **PASS** | 25/25 passed, 0 failed, 0 skipped |
| Tauri Backend Cargo Tests | `cargo test --manifest-path tauri-m04/src-tauri/Cargo.toml` | Path isolation, `\\?\` canonical prefix matching, M03 waveform/analyze/spectrum, playback state | **PASS** | 9/9 passed, 0 failed |
| Native Rust Workspace Tests | `cargo test --manifest-path native/Cargo.toml` | `not-audio`, `not-connect` (Host V2), `not-core`, `not-storage`, `not-windows`, `not-windows-audio` | **PASS** | All runnable tests passed (`source_access_matrix` ignored upstream: requires 4s NRC-03 fixture) |
| Tauri Production Build & NSIS | `npm --prefix tauri-m04 run tauri:build` | Full Vite + Rust release + NSIS installer | **PASS** | Exited 0 |
| Packaged Smoke & Isolation Guard | `--smoke --data-dir=<temp>` & `--smoke --data-dir=%APPDATA%\Lossless Player` | Packaged `not-2-m05-m06-win-ui-remediation.exe` | **PASS** | `--smoke` exit `0`; production AppData guard exit `91` |
| Protected `release/v1.2.0/` | `git status --short -- release/v1.2.0` | Windows Stable v1.2.0 | **PASS** | Clean / untouched |
| Multi-Monitor / High-DPI (`125%–200%`, `2560×1440`, Ultrawide) | — | Scaling & ultrawide hardware | **NOT_RUN** | Single `1920×1080` @ `100%` display |
| Live Windows–Android Physical Device UAT | — | Honor X9e Pro + Windows Host | **NOT_RUN** | Requires Owner hardware (Gate I) |
