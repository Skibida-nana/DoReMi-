# NALI_COORDINATION.md — Autonomous Multi-Agent Coordination (NRC-08 + NRC-09)

- **Last Updated:** 2026-12-05
- **Workstream:** `NALI — Native Audio Processing & Intelligent Library` (`NRC-08`, `NRC-09`)
- **Primary Orchestrator:** `Antigravity` (Agent B)
- **Backend / Rust Lead:** `Codex` (Agent A)
- **Branch / Base:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)
- **Canonical Contracts:**
  - `docs/native-core/NALI_NATIVE_DSP_CONTRACT.md` (NRC-08)
  - `docs/native-core/NALI_LIBRARY_CONTRACT.md` (NRC-09)
- **Previous Acceptance:** `IRO_PRODUCT_OWNER_UAT_PASS_WITH_OPEN_ITEMS` (`26 PASS / 0 FAIL / 1 N/A / 1 NOT_RUN`); `NRC_04_PRODUCT_OWNER_UAT_PASS` (`29/29 PASS`); `HARDWARE_BIT_PERFECT_NOT_VERIFIED`.

---

## 1. File Ownership Matrix

| Owner | Scope & Files |
|---|---|
| **AGENT A — CODEX** | `native/crates/**` (Native DSP: 10-band Graphic + 8-band Parametric Biquad EQ, Preamp, ReplayGain, Volume/Mute, Fade, Pure Audio bypass, bounded spectrum/peak tap; plus Rust metadata benchmark/parser evaluation if justified), `src/main/native/**` (`audio-worker.ts`, `audio-service.ts`, `audio-protocol.ts`, `audio-ipc.ts`), `src/shared/types/nali-dsp.ts`, `tests/nrc08-*.test.ts`, `docs/native-core/NALI_NATIVE_DSP_CONTRACT.md`, `docs/native-core/NALI_BACKEND_CHECKPOINT.md`. |
| **AGENT B — ANTIGRAVITY** | Workstream orchestration (`codex exec` / `resume`), `src/main/database/**` (additive SQLite v10 query optimization, bounded pagination & search queries, projection DTOs — NO destructive schema changes), `src/main/services/library-service.ts` (query-backed pagination, incremental delta events, playback-scope preservation), `src/main/services/artwork-service.ts` (revisit automation), `src/renderer/src/stores/{library-store,player-store,ui-store}.ts`, `src/renderer/src/player/{audio-engine,native-audio-adapter}.ts`, `src/renderer/src/pages/{AudioLabPage,SettingsPage,LibraryPage}.tsx`, `src/preload/index.ts`, `src/shared/types/{ipc,library,nali-library}.ts`, `scripts/nrc09/**`, `qa/packaged/nrc09/`, `docs/native-core/NALI_OWNER_REVIEW.md`, `.ai-context/*`. |
| **PROTECTED (DO NOT REGRESS)** | `release/v1.0.0/*`, `qa/packaged/nrc04/*`, `qa/packaged/nrc07/*`, `src/main/database/migrations.ts` (SQLite v10), Focus Vinyl / Radial Lyrics / Editorial Gallery 7 cards, Android (`PAUSED`). |

---

## 2. Stage Tracker

| Stage | Description | Owner | Status |
|---|---|---|---|
| Stage 0 | Recovery, artifact hashes, IRO UAT, `IRO-FIX-01` Node regression, FFmpeg 9.1 | Antigravity | `IN_PROGRESS` |
| Stage 1 | Audit DSP & Library, freeze NALI baseline, publish DSP & Library contracts | Both | `READY` |
| Stage 2–3 | NRC-08 Native DSP, EQ, ReplayGain, Volume, Fade, Pure Audio & Audio Lab UI | Codex (Rust/IPC) + Antigravity (UI/Engine) | `READY` |
| Stage 4–5 | NRC-09 Query-based Library, Pagination, Incremental updates, Metadata parity & benchmarks | Both | `READY` |
| Stage 6–8 | Joint Integration, Before/After benchmark, Full Regression & `qa/packaged/nrc09/` | Both (Antigravity orchestrates) | `READY` |
| Stage 9 | Consolidated `NALI_OWNER_REVIEW.md` & AI Context Sync | Antigravity | `READY` |
