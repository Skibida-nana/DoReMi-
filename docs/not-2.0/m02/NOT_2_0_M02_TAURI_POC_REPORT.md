# NỐT 2.0 M02 — Tauri 2 Desktop Shell & Packaging Report (M02-R01 / R02 / R07)

- **Branch:** `feature/not-2.0-tauri-poc` (branched cleanly from M01 checkpoint `c1d8eeb`)
- **Project Location:** `tauri-poc/` (isolated `package.json` & `src-tauri/Cargo.toml`; root Electron `package.json` untouched)
- **Packaged Delivery:** `qa/packaged/not-2.0-m02-tauri-poc/`
  - Standalone Portable Executable: `not-2-m02-poc.exe` (`16,935,424 B` / `16.15 MiB`, SHA-256 `7CBD923A77DAD1B22ABA6DEB3C509F69A8750C5AC916D6711D1B54E5AC8B37C3`)
  - Windows x64 NSIS Installer: `NOT-2.0-M02-POC-x64-setup.exe` (`6,590,701 B` / `6.29 MiB`, SHA-256 `E926EDCEAFB6873A037F5AF17D12611A25D2DF0DB99B5E33417022921AD2936B`)

## 1. Toolchain Readiness (M02-R01)

| Tool / SDK | Verified Version | Status |
|---|---|---|
| Rust / Cargo | `1.100.1` (`x86_64-pc-windows-msvc` + Android targets) | **READY** |
| Visual Studio / MSVC | VS Community 2026 (`18.13.12514.329`) | **READY** |
| Windows SDK | `10.0.26100.0` | **READY** |
| WebView2 Runtime | `159.0.4402.78` | **READY** |
| Node.js / npm (build/test only) | `v26.13.1` / `11.20.0` | **READY (Zero runtime coupling)** |
| Tauri 2 CLI / Core | `@tauri-apps/cli@2.13.1` / `tauri@2.13.1` | **READY (Pinned inside `tauri-poc/`)** |
| NSIS Bundler | `nsis-3.13` + `nsis_tauri_utils-v0.6.1` | **READY (Built 6.29 MiB setup.exe)** |

## 2. Desktop Shell Checklist Verification (All 17 Items, M02-R02)

| # | Shell Capability | Implementation in `tauri-poc` | Verification Status |
|---|---|---|---|
| 1 | Tauri startup (Dev & Packaged) | `tauri::Builder` + Vite dist embedded in binary | **PASS** (`390.63 ms` cold wall median) |
| 2 | Render representative React 19 UI | 4-tab typed POC (`Native Audio`, `SQLite Clone`, `Rust Host`, `Shell & Isolation`) | **PASS** (`tsc` + `vite build` `1.07s`) |
| 3 | Frontend-to-Rust typed command | `30` `#[tauri::command]` handlers via `notTauriApi` | **PASS** |
| 4 | Rust Event & Channel streaming | `tauri::ipc::Channel<TelemetryFrame>` + `app.emit("playback:event")` | **PASS** (`10.7 Hz` ON / `0 Hz` OFF) |
| 5–9 | Minimize, Maximize, Restore, Fullscreen, Resize | `commands::window_action` + explicit capability permissions | **PASS** |
| 10 | Single-Instance | `tauri-plugin-single-instance` focuses window & emits `shell:single-instance` | **PASS (Implemented & Built)** |
| 11 | System Tray Integration | `TrayIconBuilder` (`Show/Hide`, `Play/Pause`, `Next`, `Quit`) | **PASS** (`trayReady: true` in smoke) |
| 12–14 | File Picker, Folder Picker, Open Audio File | `tauri-plugin-dialog` (`dialog:allow-open`) + backend extension/local/isolation checks | **PASS** |
| 15 | Clean App Shutdown | `RunEvent::Exit` joins `PlaybackEngine` thread & stops `HostPocServer` + mDNS | **PASS** (`0` residual processes) |
| 16 | Global Media Shortcuts | `tauri-plugin-global-shortcut` (`MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`) | **PASS (Best-effort non-fatal)** |
| 17 | Safe Scoped Asset Access | `assetProtocol` scoped strictly to `$APPLOCALDATA/cache/**` + strict CSP | **PASS** |

## 3. Standalone Packaged Runtime Verification (M02-R07)
- **Zero Electron / Node / N-API / Dev FFmpeg:** Binary & directory inspection confirmed `electronOrNodeOrNapiFound: false`, zero `node.exe`, zero `addon.node`, zero `.asar`, zero dev FFmpeg paths.
- **Stripped-`PATH` Execution:** Passed `10/10` cold smoke runs and `5/5` warm runs with `PATH=C:\Windows\System32;C:\Windows` and no Vite dev server running.
- **Profile Isolation Preflight Guard:** Negative test passing `--data-dir="%APPDATA%\Lossless Player"` aborted immediately with **exit code `91`** (`ISOLATION_VIOLATION`); production DB SHA-256 remained 100% untouched.
- **Updater Feasibility:** Analyzed fully in `ADR-007_PACKAGING_AND_UPDATER.md` (Ed25519 signed updates via GitHub Releases supported natively; stock `tauri-plugin-updater` lacks `.blockmap` byte-delta patching, though full Tauri NSIS size is ~6–12 MiB vs Electron 130 MiB).
