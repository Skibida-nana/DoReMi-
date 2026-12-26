# NỐT 2.0 — DESIGN DECISION LEDGER (`NOT_2_0_DESIGN_DECISION_LEDGER.md`)

- **Maintained From:** `M02` → `M03-D00` → `M10`
- **Purpose:** Canonical audit trail of all Product Owner design rulings, Information Architecture proposals, and heritage lock boundaries so no agent silently assumes approval or overwrites protected NỐT identity.

---

## 1. Official Product Owner Rulings

| Decision ID | Date | Subject | Official Status | Binding Summary & Constraints |
|---|---|---|---|---|
| **DD-001** | 2026-12-27 (`M03-D00`) | **M02 Technical Architecture (`G02` Track A)** | **`APPROVED`** | Proceed immediately with **M03** (Tauri 2 Desktop Shell + Direct Pure-Rust Audio Engine `not-audio` / `not-core` / `not-windows-audio`, zero Electron/Node/N-API runtime). |
| **DD-002** | 2026-12-27 (`M03-D00`) | **Full UI Replacement by Concept A, B, or C** | **`REJECTED`** | Neither Concept A, Concept B, nor Concept C is approved as a wholesale replacement for the existing NỐT UI. Prototypes in `qa/design/not-2.0-m02-concepts/` are retained strictly as **`RESEARCH_REFERENCES_ONLY`**. |
| **DD-003** | 2026-12-27 (`M03-D00`) | **NỐT Design Evolution Mandate** | **`APPROVED`** | Official direction is **`NỐT DESIGN EVOLUTION — Kế thừa bản sắc, cải tổ trải nghiệm`**: evolve directly from NỐT's accumulated visual & functional identity, fixing real UX/contrast/chrome defects without simplifying or discarding signature experiences. |
| **DD-004** | 2026-12-27 (`M03-D00`) | **Design Heritage Lock (`NOT_2_0_DESIGN_HERITAGE_LOCK.md`)** | **`LOCKED` (Mandatory)** | Focus Vinyl (curved-arc lyrics, 260-bar spectrum, oversized left-cropped disc, Windows tonearm), Orbital (360° ring, left-shift lyrics), Editorial 7-Card Playlist Gallery + Giant Typography, `nốt.` / `n.`, Adaptive Glass/Themes, `HybridWaveformSeekBar`, Floating MiniPlayer / `NỐT Mini` / Android Live Waveform, and Quick EQ A/B are **LOCKED** against unauthorized structural changes. |
| **DD-005** | 2026-12-27 (`M03-D00`) | **Platform Defect Separation (Windows vs Android)** | **`APPROVED` (Mandatory)** | Differentiate accepted Windows Stable `v1.2.0` / R19 designs from failing Android layouts (`M02-U01` P0 Light Mode Now Playing, 6-row Library bloat, Landscape MiniPlayer CTA overlap, Orbital purple fallback blob). Broken Android states must be fixed in M06, **never** frozen as protected heritage. |
| **DD-006** | 2026-12-27 (`M03-D00`) | **Role of `Unslop` & `TasteSkill`** | **`APPROVED_WITH_GUARDRAILS`** | `Unslop` cleans clutter, duplication, overflow, spacing, and contrast; `TasteSkill` elevates composition, hierarchy, typography, color/material, and purposeful motion. Neither skill may override `NOT_2_0_DESIGN_HERITAGE_LOCK.md`. |
| **DD-007** | 2026-12-27 (`M03-D00`) | **Persistent Global Panels (Queue / Signal Path / Host)** | **`RESTRICTED`** | Do **not** convert Signal Path, Queue Inspector, or Host Status into permanent fixed global panels across the entire app; keep them contextual/on-demand unless explicitly justified and approved. |

---

## 2. Pending Decisions (Explicitly NOT Auto-Approved in M03)

| Proposal ID | Origin | Proposal Summary | Current Status | Rule During M03–M05 |
|---|---|---|---|---|
| **`IA-DEC-01`** | `NOT_2_0_M02_INFORMATION_ARCHITECTURE.md` | Navigation structure / top-level destination consolidation | **`PENDING_OWNER_REVIEW` (Not Auto-Approved)** | Do **not** treat as approved; preserve existing NỐT navigation & routes in M03 shared renderer integration. |
| **`IA-DEC-02`** | `NOT_2_0_M02_INFORMATION_ARCHITECTURE.md` | Search vs Library inline filter consolidation | **`PENDING_OWNER_REVIEW` (Not Auto-Approved)** | Keep existing Search & Library contracts intact until M06 item-level review. |
| **`IA-DEC-03`** | `NOT_2_0_M02_INFORMATION_ARCHITECTURE.md` | Profile / Personalization / Settings grouping | **`PENDING_OWNER_REVIEW` (Not Auto-Approved)** | Keep existing personalization & settings structure intact until M06 item-level review. |
| **`UPD-DEC-01` (`ADR-007`)** | `ADR-007_PACKAGING_AND_UPDATER.md` | M09 Updater strategy: Option U-A (Signed full ~8–12 MiB Tauri NSIS) vs Option U-B (Custom signed Rust binary delta patcher) | **`PENDING_BEFORE_M09`** | Independent of M03; M03 packages standalone reference exe + NSIS setup in isolated QA folder. |
| **`RIGHTS-DEC-01` (`STG0-09`)** | Wave 1 / M01 | Disposition of `public/assets/aistudio/` unreviewed assets | **`PENDING_BEFORE_M09`** | Do not bundle unreviewed assets in NỐT 2.0 Tauri packages; do not delete source files without Owner approval. |
