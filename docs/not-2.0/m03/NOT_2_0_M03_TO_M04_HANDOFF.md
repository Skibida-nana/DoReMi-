# NỐT 2.0 — M03 to M04 Handoff (`NOT_2_0_M03_TO_M04_HANDOFF.md`)

- **From:** `M03` (`feature/not-2.0-m03-native-runtime`) — **Gate G03: `M03_TECHNICAL_PASS_PHYSICAL_PENDING`**
- **To:** `M04` — Rust Library, SQLite Migration & Durable Queue/Session (starts **ONLY** after Product Owner approves G03)

## 1. Ready Baseline for M04
- **Native Audio & Shell Runtime:** `tauri-m03/` (`not-2-m03-native`) provides a complete, Electron-free Tauri 2 + Rust playback engine, 7-codec decoder (`not-audio`), WASAPI output (`not-windows-audio`), Windows SMTC, `NỐT Mini` secondary window, ACRA Spectrum Analyzer, and Design Heritage-locked React UI.
- **Immutable Packaged Reference:** `qa/packaged/not-2.0-m03-native-reference/not-2-m03-native.exe` (`12.75 MiB`) & `NOT-2.0-M03-Native-x64-setup.exe` (`4.93 MiB`).
- **Profile Isolation Guard:** `tauri-m03/src-tauri/src/isolation.rs` actively rejects `%APPDATA%\Lossless Player` (`exit 91`). **M04 must preserve this guard** and operate strictly on isolated SQLite clones/fixtures until final cutover.

## 2. Explicit Scope Deferred to M04 / M05 / M06
- **M04:** Rust SQLite library scanner/indexer, playlist/queue persistence, listening statistics/session restore, metadata/lyrics/artwork sidecar management, replacing M03 QA fixture catalog (`m03-qa-catalog.ts`).
- **M05:** Full Host–Client LAN migration (`connect*` commands, TLS/mDNS/HTTP range streaming).
- **M06:** Design Evolution polish under [`NOT_2_0_DESIGN_HERITAGE_LOCK.md`](../NOT_2_0_DESIGN_HERITAGE_LOCK.md), including the 2 minor Sev3 notes (dimming `orbital-horizontal` wave behind lower Orbital lyrics; refining M03 header placement over Focus tonearm) and Android Light Mode fixes.
