# RFE_COORDINATION.md — NRC-14 Autonomous Antigravity × Codex Coordination

- **Workstream:** `NRC-14 — RFE (Runtime Framework Evaluation: Electron vs Tauri)`
- **Mode:** `AUTONOMOUS_ANTIGRAVITY_CODEX_COLLABORATION`
- **Primary Orchestrator:** Antigravity
- **Native Runtime Lead:** Codex (`codex exec`)
- **Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
- **Prior Baseline:**
  - `NRC_04_PRODUCT_OWNER_UAT_PASS` (`29/29`), `IRO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26/0/1/1`), `NALI_UAT_FIX1_PRODUCT_OWNER_PASS` (`12/12`), `ADPO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26/0/4/0`)
  - `NRC_12_PHYSICAL_UAT_PENDING` (`NOT NRC-12 ISDE Experimental.exe` SHA-256 `F98A508E896AC0521ED0310C8445C7288AA907EF77E7F182ABEE7224676153AC`)
  - `NRC_13_RESEARCH_COMPLETE_POC_VERIFIED` (`acra_poc.exe` SHA-256 `FBB51885C7B327B69F42658224D18BA7BC27285447B85D6F00C034055CDC11F8`)
  - `HARDWARE_BIT_PERFECT_NOT_VERIFIED`, `D13_PRESERVED`, Android `PAUSED`

## Ownership Matrix
| Owner | Scope | Files |
| :--- | :--- | :--- |
| **Codex** (`RFE-TAURI-BACKEND`) | Rust portability audit (`not-core`/`not-audio`/`not-windows`), isolated Tauri v2 Rust backend (`qa/experiments/nrc14-tauri/src-tauri/`), Native Audio/DSP/WASAPI commands, SQLite v10 fixture query command, Tauri capabilities, `NRC_14_RUST_PORTABILITY_REPORT.md` | `qa/experiments/nrc14-tauri/src-tauri/**`, `docs/native-core/NRC_14_RUST_PORTABILITY_REPORT.md` |
| **Antigravity** (`RFE-AUDIT-UI-BENCH`) | Electron/Node service audit, shared React/TypeScript Tauri PoC frontend & `AppRuntime` adapter, Glass UI / Focus Vinyl / Radial Lyrics WebView2 compatibility, matched Electron vs Tauri benchmarks (CPU, Private Bytes, Working Set, Startup, IPC, Package Size), full Electron/Rust regression, `RFE_OWNER_REVIEW.md`, `.ai-context/*` | `qa/experiments/nrc14-tauri/**` (non-`src-tauri`), `docs/native-core/RFE_*.md`, `docs/native-core/NRC_14_*.md`, `scripts/nrc14/**`, `tests/nrc14-*.test.ts`, `.ai-context/**` |
