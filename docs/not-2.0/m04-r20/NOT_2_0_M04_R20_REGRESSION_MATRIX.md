# NỐT 2.0 — M04-R20 Regression Matrix

| Suite / Check | Result | Scope & Notes | Evidence |
|---|---|---|---|
| `native/Cargo.toml --workspace` | **PASS (0 failed; 3 hardware tests `#[ignore]`)** | `not-core`, `not-audio`, `not-windows-audio`, `not-storage` | [native-workspace-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/native-workspace-tests.log) |
| `tauri-m04/src-tauri` tests | **PASS (9/9, 0 failed)** | Isolation guard, Tauri M04/R20 commands, `lossless-media` | [tauri-m04-r20-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/tauri-m04-r20-tests.log) |
| `cargo check -p not-windows` | **PASS** | Legacy Electron N-API crate compiles cleanly | [not-windows-check.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/not-windows-check.log) |
| `tauri-m04` `tsc --noEmit && vite build` | **PASS (0 errors)** | Restored `src/renderer/src/app/App.tsx` (1,836 modules, 3.35s) | — |
| Root `npm.cmd run lint` | **PASS** | Shared & Electron TypeScript clean | [root-lint.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/root-lint.log) |
| `tests/fix1-protected-parity.test.ts` | **PASS (4/4)** | Protected parity contract untouched | [fix1-protected-parity.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/fix1-protected-parity.log) |
| Security & Production Guard (`exit 91`) + 7 Baselines | **PASS (7/7 untouched)** | Zero wildcards, strict CSP, zero Electron/Node/N-API/`better-sqlite3` | [m04-r20-security-audit.json](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04-r20/evidence/m04-r20-security-audit.json) |
| Android Repository (`G:\NOT-Android-Phone`) | **UNCHANGED (`637f740`)** | Verified read-only via `git rev-parse HEAD` | — |
