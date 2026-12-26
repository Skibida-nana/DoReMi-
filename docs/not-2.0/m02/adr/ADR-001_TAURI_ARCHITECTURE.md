# ADR-001: Windows Desktop Architecture Migration (Electron → Tauri 2 + Rust Core)

- **Status:** Accepted for M03 Core Migration (Pending Owner Design Selection for M06 UI)
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
NỐT Windows `v1.2.0` (`daf0901`) ships on Electron `45.4.1` + Node `24.22.3` + `better-sqlite3` (C++ N-API) + `addon.node` (Rust N-API inside an Electron `UtilityProcess`). This architecture bundles a private Chromium + Node runtime (`238.40 MiB` `NOT.exe`, `129.64 MiB` NSIS setup, `466.58 MiB` WS / `437.45 MiB` Private RAM at idle `t=30s`, `745.5 ms` cold start) and creates recurring Node ABI rebuild/packaging hazards (e.g., `M01-R11-PKG-001`). Previously, the NRC-14 CCA Tauri experiment failed to beat Electron on RAM (`299–582 MiB`) ONLY because it retained a bundled `node.exe` Connect sidecar (`35–73 MiB`) and left native audio disabled.

## 2. Alternatives Considered
1. **Tauri 2 + Pure Rust Core (Direct `not-windows-audio` rlib + `rusqlite` + Pure-Rust `tokio/axum/rustls` Host + Shared React/TS UI)** *(Chosen)* — eliminates Electron, Node.js, and N-API entirely from the shipped Windows runtime.
2. **Stay on Electron + Rust N-API (`addon.node`)** — rejected as long-term 2.0 foundation; retains >129 MiB installer, >437 MiB idle private RAM, Node ABI friction, and dual JS/Rust backend split.
3. **Pure Native Rust GUI (Slint / Iced / GPUI)** — rejected; destroys UI code sharing with Android Phone (`G:\NOT-Android-Phone`) and would force rebuilding Focus Vinyl arc lyrics, Orbital 360°, Editorial 7-card Gallery, and 7-layer Adaptive Glass from scratch.

## 3. Evidence (Measured on Same Host Machine: i5-14600K, 31.65 GB RAM, Win 11 26300)
- **Runtime Purity (`m02-r08-benchmark-raw.json`):** `not-2-m02-poc.exe` (`16.15 MiB`) and `NOT-2.0-M02-POC-x64-setup.exe` (`6.29 MiB`) contain **0 Electron binaries, 0 Node.js runtime, 0 `addon.node`, 0 dev FFmpeg paths**, and pass standalone smoke under stripped `PATH=C:\Windows\System32;C:\Windows`.
- **Full Process Tree RAM (Rust + ALL 6 `msedgewebview2.exe` processes @ `t=30s` Idle):** **`224.75 MiB` Private (`-48.6%` vs Electron `437.45 MiB`)**, **`380.87 MiB` WS (`-18.4%` vs Electron `466.58 MiB`)**, **`0.25%` idle CPU**, `0` residual processes after exit.
- **Rust Backend Alone:** `not-2-m02-poc.exe` process uses **`6.10 MiB` Private**; headless Pure-Rust LAN HTTPS Host uses **`3.27 MiB` Private** (>10× smaller than NRC-14 Node Connect sidecar!).
- **Startup (`10×` Cold / `5×` Warm):** Cold median **`390.63 ms`** wall-clock (`347.92 ms` internal; `-47.6%` vs Electron `745.5 ms`); warm median **`393.18 ms`** (`-49.7%` vs Electron `782.1 ms`).
- **Honest Scope Caveat:** The M02 POC UI is a focused 4-tab React shell (`256 KB` JS), not all 18 NỐT pages + Canvas spectrums. Full-app WebView2 renderer RAM will rise moderately in M06 (+30–80 MiB estimated), meaning final steady-state Private RAM is projected around `260–310 MiB` (still ~30–40% below Electron `437.45 MiB`) while binary/installer footprint shrinks by >85–90%.

## 4. Decision
Adopt **Tauri 2 + Pure Rust Core (`not-core`, `not-audio`, `not-windows-audio`, `rusqlite`, `tokio/axum/rustls/mdns-sd`)** as the Windows architecture for NỐT 2.0 (starting M03), completely eliminating Electron, Node.js runtime, and N-API from shipped Windows binaries.

## 5. Rationale
Proven end-to-end across all four high-risk pillars (direct WASAPI audio, existing SQLite clone compatibility, zero-change Android LAN streaming, and standalone NSIS packaging) with real resource savings and unified Rust backend maintainability.

## 6. Consequences
- **Positive:** Single compiled Rust backend shared with Android JNI (`not-core`/`not-audio`), `-95%` installer size (`6.29 MiB` POC vs `129.64 MiB`), `-48.6%` idle private RAM (POC), zero Node ABI rebuilds, stronger capability/CSP security boundary.
- **Trade-off:** Full migration spans M03 (Audio/Shell), M04 (SQLite/Library/Lyrics/Metadata), M05 (Connect Host/Client), M06 (UI/MiniPlayer), and M09 (Packaging/Updater). WebView2 runtime (`159.x`) is required on Windows 10/11 (preinstalled on Win 11, handled by embedded bootstrapper on Win 10).

## 7. Migration Path
Phased milestones per `NOT_2_0_MASTER_EXECUTION_PLAN.md`: **M03** (Full Audio + Shell + SMTC + Analyzer) → **M04** (`not-storage` SQLite/Scanner/Lyrics/Backup) → **M05** (`not-connect` LAN Host/Client + Android parity) → **M06** (Approved Design System + Full UI + Secondary MiniPlayer Window) → **M08/M09** (Soak, Physical UAT, Packaging/Updater).

## 8. Risks
- **Full-UI RAM Growth:** Monitor full-tree RAM (including WebView2) at every milestone gate against the `<= 350 MiB` Private budget.
- **Delta Updater Parity:** Stock `tauri-plugin-updater` lacks `.blockmap` byte-delta patching (addressed explicitly in `ADR-007`).
- **Missing Lossy Codecs in `not-audio`:** Enable MP3/AAC/OGG/Opus decoders in M03 so local library playback keeps 100% format parity.

## 9. Rollback Strategy
Windows Stable `v1.2.0` (`release/windows-v1.2.0`, `daf0901`, `release/v1.2.0/`) and M01 Electron Reference (`fix/not-2.0-m01-stabilization`, `c1d8eeb`) remain completely isolated and deployable at any time.

## 10. Acceptance Criteria (M03–M09)
- Zero Electron/Node runtime in final Windows package, full feature parity with Protected Contract, ≥20% cold-start and full-tree RAM improvement on equal full-app workload, and Owner Physical UAT PASS.
