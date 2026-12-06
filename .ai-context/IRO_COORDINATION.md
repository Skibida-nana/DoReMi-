# IRO_COORDINATION.md — Autonomous Multi-Agent Coordination (NRC-05 + NRC-06 + NRC-07)

- **Last Updated:** 2026-12-05
- **Workstream:** `IRO — Intelligent Resource Optimization` (`NRC-05`, `NRC-06`, `NRC-07`)
- **Primary Orchestrator:** `Antigravity` (Agent B)
- **Backend / Rust Lead:** `Codex` (Agent A)
- **Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
- **Canonical Contract:** `docs/native-core/IRO_RESOURCE_CONTRACT.md`
- **Previous Acceptance:** `NRC_04_PRODUCT_OWNER_UAT_PASS` (`29/29 PASS`: Group A 8/8, Group B 7/7, Group C 7/7, Group D 7/7; `HARDWARE_BIT_PERFECT_NOT_VERIFIED`).

---

## 1. File Ownership Matrix

| Owner | Scope & Files |
|---|---|
| **AGENT A — CODEX** | `native/crates/not-core/**`, `native/crates/not-audio/**`, `native/crates/not-windows/**`, `src/main/native/**`, `src/shared/types/iro-resource.ts` (shared contract types), `scripts/nrc05*`, `scripts/nrc06*`, `scripts/nrc07*`, `tests/nrc05-*.test.ts`, `tests/nrc06-*.test.ts`, `tests/nrc07-*.test.ts`, `docs/native-core/IRO_RESOURCE_CONTRACT.md`, backend IRO reports. |
| **AGENT B — ANTIGRAVITY** | Workstream orchestration (`codex exec` / `resume`), `src/main/services/resource/**` (unified TS Resource Policy & Budget Coordinator, Background Work Scheduler, Artwork/Metadata cache budget integration), `src/main/services/connect/remote-playback-buffer.ts` & `connect-client.ts` (NRC-05 Phase 6.6 integration & ALAC Range optimization), `src/main/services/artwork-service.ts` & `library-service.ts` (cache/snapshot retention), `src/preload/index.ts`, `src/shared/types/ipc.ts`, `src/renderer/src/**` (visibility-aware resource awareness, diagnostics), `scripts/nrc07/build.ps1` / `qa/packaged/nrc07/`, `tests/iro-*.test.ts`, `docs/native-core/IRO_OWNER_REVIEW.md`, `.ai-context/*`. |
| **PROTECTED (DO NOT REGRESS)** | `release/v1.0.0/*` (Stable SHA-256), `qa/packaged/nrc04/*` (NRC-04 accepted artifact), `src/main/database/migrations.ts` (SQLite v10), `src/renderer/src/components/{FocusMinimalLyrics,EditorialPlaylistGallery,VinylTurntable}.tsx`, `src/renderer/src/utils/{focus-radial-layout,vinyl-geometry}.ts`, Android (`PAUSED`). |

---

## 2. Handoff & Stage Tracker

| Stage | Description | Owner | Status |
|---|---|---|---|
| Stage 0 | Baseline, Stable/NRC-04 SHA-256, Owner UAT 29/29, FFmpeg recovery | Antigravity | `IN_PROGRESS` |
| Stage 1 | Comparable baseline + `IRO_RESOURCE_CONTRACT.md` | Both (Codex contract, Antigravity baseline) | `READY` |
| Stage 2–3 | NRC-05 Intelligent Playback Buffering & Remote ALAC first-PCM | Codex (Rust/native) + Antigravity (Connect/TS) | `READY` |
| Stage 4 | NRC-06 Unified Resource Manager & Background Scheduler | Both | `READY` |
| Stage 5 | NRC-07 Cache & Memory Optimization + Soak | Both | `READY` |
| Stage 6–8 | Joint Integration, Before/After Benchmark, Full Regression & `qa/packaged/nrc07/` | Both (Antigravity orchestrates) | `READY` |
| Stage 9 | Consolidated `IRO_OWNER_REVIEW.md` & AI Context Sync | Antigravity | `READY` |
