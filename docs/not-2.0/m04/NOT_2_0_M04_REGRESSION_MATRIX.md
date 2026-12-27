# NỐT 2.0 — M04 Regression Matrix

| Suite / Check | Result | Scope & Notes | Evidence |
|---|---|---|---|
| `not-storage` tests (`m04_identity_metadata_scanner`, `m04_migration_and_backup`, `m04_search_collections_queue_session`) | **PASS (9/9, 0 failed)** | Real 882-track M00 clone, v14, fault injection, 10K benchmark | [not-storage-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/not-storage-tests.log) |
| `native/Cargo.toml --workspace` | **PASS (0 failed; 3 hardware tests `#[ignore]`)** | All `not-core`, `not-audio`, `not-windows-audio`, `not-storage` unit & integration tests | [native-workspace-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/native-workspace-tests.log) |
| `tauri-m04/src-tauri` tests | **PASS (9/9, 0 failed)** | Isolation guard, Tauri M04 commands, `NAPI_MATCHES=0` | [tauri-m04-full-tests.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/tauri-m04-full-tests.log) |
| `cargo check -p not-windows` | **PASS** | Legacy Electron N-API crate compiles cleanly | [not-windows-check.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/not-windows-check.log) |
| `tauri-m04` `tsc --noEmit && vite build` | **PASS** | 3,271 modules bundled in 2.43s (NSIS) / 4.84s (standalone) | — |
| Root `npm.cmd run lint` | **PASS** | Legacy Electron/shared TypeScript lint untouched & green | [root-lint.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/root-lint.log) |
| `tests/fix1-protected-parity.test.ts` | **PASS** | Protected feature parity verified | [fix1-protected-parity.log](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/fix1-protected-parity.log) |
| Visual Heritage Verification (10 WebView2 captures, 882 M00 tracks) | **PASS (10/10, 0 Sev0/Sev1)** | Subagent text audit confirmed real M00 data + Heritage Lock | [m04-r12-visual-metrics.json](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/m04-r12-visual-metrics.json) |
| Security & Production Guard (`exit 91`) + Baseline Hashes | **PASS (6/6 untouched)** | Stripped `PATH`, zero wildcards, strict CSP | [m04-r13-security-audit.json](file:///G:/Source%20code%20DoReMi/docs/not-2.0/m04/evidence/m04-r13-security-audit.json) |
| Android Repository (`G:\NOT-Android-Phone`) | **UNCHANGED (`637f740`)** | Verified read-only via `git rev-parse HEAD` | — |
| USB DAC Exclusive / 2h Soak | **NOT_RUN / PHYSICAL_PENDING** | Hardware DAC & 2h soak deferred to physical UAT | — |
