# NỐT 2.0 — M02 to M03 Handoff

- **From:** `M02` (`M02_TECHNICAL_PASS_DESIGN_APPROVAL_PENDING`, branch `feature/not-2.0-tauri-poc`)
- **To:** `M03` (Core Tauri 2 Desktop Shell & Full Native Rust Audio Engine Migration)

## 1. Approved Technical Foundations Carried into M03
1. **Windows Runtime:** Tauri 2 (`2.13.x`) + Pure Rust (`ADR-001`), zero Electron/Node/N-API.
2. **Pure-Rust Audio Crate:** Build directly on `native/crates/not-windows-audio` (`rlib`) + `not-audio` + `not-core` (`ADR-002`).
3. **IPC & Security Model:** Use consolidated typed commands + `Channel<T>` telemetry + least-privilege ACL (`0` fs/shell plugins) + strict CSP + hard profile isolation preflight guard (`ADR-006`).
4. **Android Strategy:** Keep Kotlin + Media3 (`1.5.1`) + Rust JNI (`libnot_core.so`) unchanged (`ADR-005`).

## 2. Exact Technical Gaps & Action Items for M03–M09

| Milestone | Concrete Action Items Surfaced by M02 |
|---|---|
| **M03 (Audio & Shell)** | (1) Enable lossy codecs (`mp3`, `aac`, `ogg`/`vorbis`, evaluate `opus`) in `not-audio/Cargo.toml` alongside verified `flac`/`alac`/`wav`. (2) Wire full 10-band Graphic + 8-band Parametric EQ, ReplayGain, crossfade/gapless, Sleep Timer, ACRA Analyzer `Channel`, and Windows SMTC (`SystemMediaTransportControls`). (3) Implement secondary `WebviewWindow` for Floating Desktop MiniPlayer (`mini-player`). (4) Replace `rustls::crypto::ring::default_provider()` deprecation with `builder_with_provider()`. |
| **M04 (SQLite & Library)** | (1) Create `not-storage` using `rusqlite` (`bundled` + `backup`) porting all 11 repositories from `src/main/database/*`. (2) Normalize `COALESCE(album, '')` for `NULL` album rows caught in M02 (`130` vs `131`). (3) Implement non-destructive first-run migration from `%APPDATA%\Lossless Player\library.db` via SQLite Online Backup API into isolated NỐT 2.0 profile with atomic swap & rollback. |
| **M05 (Connect)** | (1) Upgrade `host_poc.rs` into production `not-connect`: chunked streaming `ReaderStream` for huge Hi-Res files, manual enrollment poll (`202 pending`), rate-limit lockouts (`429`), 60s token rotation grace, DPAPI key protection, Windows DHCP NIC refresh (`STG0-04`), and `rawContent`/`timedLines` lyrics alias. (2) Keep WAN Gateway (`remoteInternet`) feature-gated off by default. |
| **M06 (UI & Design System)** | **Blocked until Product Owner selects Design Concept (A / B / C / Synthesis A+B/C) & approves `IA-DEC-01..03`.** Fix all M02-U01 P0 defects on both Windows & Android (Android Light Mode Now Playing, Orbital error banner collision, Android 6-row Library bloat, landscape MiniPlayer overlap, dark MiniPlayer opacity floor, duplicate `keydown` bug, full `useI18n()` wiring). |
| **M09 (Packaging & Updater)** | Implement custom NSIS uninstall guard (`deleteAppDataOnUninstall = false`), portable `.zip`, Ed25519 signed GitHub Release updater per Owner's `ADR-007` choice (Option U-A full ~8–12 MiB vs Option U-B custom binary delta), and `STG0-09` rights closure (`public/assets/aistudio/`). |

## 3. Product Owner Decisions Needed at Gate G02
1. **Design Concept Selection:** Approve **Concept A**, **Concept B**, **Concept C**, or **Recommended Synthesis (Concept A + Focus/Orbital polish from B + Library/Queue efficiency from C)** + decisions `IA-DEC-01..03`.
2. **M03 Authorization:** Authorize starting **M03 (Core Tauri Audio & Shell Migration)** immediately (can begin right away even if final design refinements continue).
3. **M09 Updater Policy (`ADR-007`):** Choose Option U-A (signed full ~8–12 MiB NSIS) vs Option U-B (custom Rust delta patcher).
4. **Production DB v14 Note:** Confirm whether to leave `%APPDATA%\Lossless Player\library.db` as-is (all 882 tracks/playlists intact) or manually restore M00 v13 backup outside agent automation.

---

## 4. M03-D00 Product Owner Decision Resolution (2026-12-27)
1. **M03 Authorization:** **APPROVED** (`ANTIGRAVITY_ONLY` on branch `feature/not-2.0-m03-native-runtime` from M02 checkpoint `e67113e`).
2. **Design Governance:**
   - Concept A / B / C: **`RESEARCH_REFERENCES_ONLY`**.
   - Full Concept Replacement: **`REJECTED`**.
   - **Design Evolution Approach (`NỐT DESIGN EVOLUTION — Kế thừa bản sắc, cải tổ trải nghiệm`):** **`APPROVED`**.
   - Protected Design Components: **`LOCKED`** via [`../NOT_2_0_DESIGN_HERITAGE_LOCK.md`](../NOT_2_0_DESIGN_HERITAGE_LOCK.md).
   - `IA-DEC-01..03`: **`NOT_AUTO_APPROVED`** (must not be assumed approved in M03).
   - M06 Production Design: Restricted strictly to `NOT_2_0_DESIGN_HERITAGE_LOCK.md` + approved UX defect fixes.
