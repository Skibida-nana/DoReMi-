# ADR-006: Typed IPC Architecture, Bounded Telemetry & Tauri 2 Security Model

- **Status:** Accepted (M02 POC Verified)
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
Electron v1.2.0 exposes `185` of `216` string-based IPC channels through `contextBridge` with ad-hoc event listeners and a multiplexed `native-audio:request` channel. Migrating 216 channels blindly would copy legacy technical debt and expand attack surface inside Tauri 2's WebView2 shell.

## 2. Alternatives Considered
1. **Consolidated Typed Tauri Commands + `tauri::ipc::Channel<T>` + Least-Privilege ACL Capabilities + Strict CSP** *(Chosen)* — reduces `216` Electron channels to ~`110` typed commands + `2` bounded Channels + `10` events (`35` deferred/gated, `23` retired).
2. **1:1 Shim of all 216 Electron IPC channels** — rejected; keeps dead unexposed `codec:*` / `collections:*` channels, duplicates playback authority, and weakens capability scoping.
3. **Global wildcard `fs:allow-read` / `shell:allow-execute` capabilities** — rejected; violates defense-in-depth security requirements.

## 3. Evidence
- **Complete 216-Channel Audit (`NOT_2_0_M02_IPC_MIGRATION_MATRIX.md`):** Reconciled `102` direct + `56` consolidated + `35` deferred/gated + `23` dropped = `216`.
- **Security Capability Verification (`NOT_2_0_M02_SECURITY_CAPABILITY_MATRIX.md`):**
  - `tauri-poc/src-tauri/capabilities/default.json` enables ONLY explicit `core:window:allow-*`, `dialog:allow-open`, and `global-shortcut:allow-is-registered`; `tauri-plugin-fs` and `tauri-plugin-shell` are **not installed**.
  - Strict CSP (`media-src 'none'`, `script-src 'self'`, `object-src 'none'`, `connect-src 'self' ipc: http://ipc.localhost`).
  - `isolation::assert_path_isolated()` rejects `%APPDATA%\Lossless Player` & path traversal (`exit 91`).
  - Single-slot `Channel<TelemetryFrame>` with monotonic `generation` guard prevents stale events and subscription leaks across repeated mount/unmount cycles.

## 4. Decision
Standardize all NỐT 2.0 Windows IPC on:
1. **Tauri Commands (`invoke`)** for request/response mutations & queries with backend Rust validation.
2. **Tauri Channels (`Channel<T>`)** for bounded realtime telemetry (`TelemetryFrame` ≤15 Hz when playing/visible, 0 Hz when hidden/paused) and offline Analyzer progress.
3. **Tauri Events (`app.emit`)** for low-frequency state notifications (`playback:event`, `shell:single-instance`, `library:delta`).
4. **Rust-side Enforcement** for all path guards, extension checks, LAN-only IP rules, and `NOT_CANDIDATE_FEATURE_FREEZE` gates.

## 5. Rationale
Eliminates entire classes of WebView XSS → RCE/exfiltration bugs, eliminates stale playback state & listener leaks, and simplifies maintenance by cutting IPC surface by >43%.

## 6. Consequences
- **Positive:** Single playback authority in Rust, 1:1 `serde` ↔ TypeScript contracts, zero raw PCM over IPC, zero wildcard filesystem/shell permissions.
- **Trade-off:** Frontend `PlatformApi` adapter (`src/renderer/src/api/`) must be cleanly refactored in M03–M06 instead of assuming `window.losslessApi` Electron internals.

## 7. Migration Path (M03–M06)
Introduce `PlatformApi` contract tests (`ts-rs` or JSON-schema fixtures) validating Rust `serde` output against TypeScript interfaces across every migrated domain (Audio M03 → Storage M04 → Connect M05 → UI/MiniPlayer M06).

## 8. Risks
- **WebView2 `asset://` Cache Scope:** Must keep artwork cache strictly under `$APPLOCALDATA/cache/**` and never widen scope to user music folders.

## 9. Rollback Strategy
Electron preload (`src/preload/index.ts`) remains untouched on Stable `v1.2.0` (`daf0901`) and M01 (`c1d8eeb`).

## 10. Acceptance Criteria (M03–M09)
- Zero wildcard fs/shell permissions, automated negative security tests passing (traversal, invalid commands, disabled feature gates), and `activeTelemetrySubscribers <= 1` across 20 mount/unmount cycles.
