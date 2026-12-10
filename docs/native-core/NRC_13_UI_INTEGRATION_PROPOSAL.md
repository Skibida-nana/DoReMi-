# NRC_13_UI_INTEGRATION_PROPOSAL.md — Minimal UI Integration Concepts (D13 Preserved)

**Workstream:** `NRC-13 — ACRA`
**Invariant:** Preserve Phase 7 `D13` (no new permanent Sidebar item, no replacement of `AudioLabPage`, no DAW/dashboard clutter, full Glass UI / Theme / Custom Background compatibility).

---

## 1. Converter Integration Options

| Option | Entry Point | Default Visible Info | Why Minimal / Risk |
| :--- | :--- | :--- | :--- |
| **A — Track Context Menu (Recommended if enabled)** | Right-click track(s) in `LibraryPage` → *"Chuyển đổi định dạng..."* | Format selector (`FLAC` / `WAV` / `ALAC`), Output folder, single progress bar + Cancel | Zero clutter on main screens; opens transient Glass modal (`lp-glass-panel`); uses `IroResourceCoordinator` Tier 3 |
| **B — Audio Lab Secondary Tool** | Collapsible *"Công cụ tệp"* drawer inside `AudioLabPage` | File picker + Target format + Cancel | Keeps Library clean, but mixes real-time DSP with offline batching |
| **C — Defer Production Converter (`D13`)** | Diagnostic CLI / Experimental PoC only | None in production UI | Zero UI risk; zero maintenance burden |

---

## 2. Analyzer Integration Options

| Option | Entry Point | Default Visible Info | Why Minimal / Risk |
| :--- | :--- | :--- | :--- |
| **A — Track Context Menu / Info Modal (Recommended if enabled)** | Track `...` → *"Phân tích tín hiệu..."* | Summary strip (Codec, Sample Rate, Bit Depth, Peak/True Peak, LUFS, Clipping count) + Waveform + collapsible Spectrum/Spectrogram | On-demand only (never auto-scans library); zero persistent dashboard |
| **B — Track Metadata Modal Tab** | Secondary tab inside existing `TrackMetadataModal` | Read-only signal metrics + *"Phân tích ngay"* button | Reuses existing modal; keeps metadata untouched |
| **C — Defer Production Analyzer (`D13`)** | Diagnostic CLI / Experimental PoC only | None in production UI | Zero UI risk |

---

## 3. Product Scope Recommendation (For Owner Decision)

- **Recommended Next Step:** Keep **Converter deferred (`D13`)** for normal playback users (or expose only behind an explicit opt-in Labs toggle), and consider **Analyzer Option A (On-Demand Track Signal Sheet)** only after physical UAT of NRC-12 ISDE + ADPO completes.
