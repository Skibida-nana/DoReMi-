# NỐT 2.0 M02 — Design Concept Comparison & Recommendation (M02-U06)

- **Interactive Prototypes Evaluated:**
  - Visual Hub: [`qa/design/not-2.0-m02-concepts/index.html`](../../../qa/design/not-2.0-m02-concepts/index.html)
  - Concept A (Editorial Listening Room): [`qa/design/not-2.0-m02-concepts/concept-a/index.html`](../../../qa/design/not-2.0-m02-concepts/concept-a/index.html)
  - Concept B (Analog Listening Experience): [`qa/design/not-2.0-m02-concepts/concept-b/index.html`](../../../qa/design/not-2.0-m02-concepts/concept-b/index.html)
  - Concept C (Personal Music Studio): [`qa/design/not-2.0-m02-concepts/concept-c/index.html`](../../../qa/design/not-2.0-m02-concepts/concept-c/index.html)
- **Status:** **Awaiting Product Owner Selection (G02 Design Gate).** Antigravity does NOT unilaterally commit a production UI concept.

## 1. Weighted Evaluation Scorecard (Evidence-Backed)

| Criterion | Weight | Concept A (Editorial) | Concept B (Analog) | Concept C (Studio) | Justification & Observed Evidence |
|---|---:|---:|---:|---:|---|
| **Usability & Task Completion** | 25% | **8.8** | 8.1 | **9.2** | C wins on 1-click Local/Host switching, always-visible desktop Queue/Signal Path, and compact 2-row Android Library. A is intuitive and serene across all 8 tasks. B's top horizontal bar gets crowded once Audio Lab / Settings / Search are added. |
| **Distinctive NỐT Identity** | 20% | **9.3** | 9.0 | 7.9 | A elevates NỐT's existing `nốt.` warm-stone editorial brand + 7-card Gallery into a cohesive, unmistakable Listening Room. B shines in Focus Vinyl/Orbital. C feels cleaner than generic players but leans closer to a technical desktop utility on Home. |
| **Listening Experience** | 20% | 8.8 | **9.4** | 8.3 | B makes starting and entering Focus Vinyl / Orbital feel like an intentional hi-fi ritual. A gives album artwork generous gallery dignity. C keeps Focus/Orbital intact but foregrounds library management over immersion. |
| **Windows / Android Adaptive Fit** | 15% | **8.7** | 8.0 | **8.7** | Both A and C translate cleanly from labeled desktop rail → 4-tab Android portrait bar / 64px landscape rail without occlusion. B's desktop 2-pane crate + top nav requires steeper structural divergence on narrow portrait screens. |
| **Performance & Maintainability** | 10% | 8.6 | 8.0 | **8.7** | A and C share lightweight DOM + CSS token primitives with zero heavy animations; C's virtualized table scales best to 20k+ tracks. B's extra sleeve-peek disc animations require careful lite/reduced-motion gating. |
| **Protected Feature Preservation** | 10% | **8.6** | 7.9 | 8.5 | A naturally centers the protected 7-card Editorial Gallery + Giant Typography on Home without crowding; B demotes the 7-card Gallery below the Spinning Stage. All 3 preserve 100% of Standard / Focus Vinyl FIX3 / Orbital / Hybrid Waveform. |
| **Weighted Total** | **100%** | **8.85** | **8.40** | **8.55** | **Concept A leads overall (`8.85`), with targeted strengths in Concept B (`9.4` Listening) and Concept C (`9.2` Usability).** |

## 2. Identical 8-Task Walkthrough Across All Three Prototypes

| Task | Concept A (Editorial) | Concept B (Analog) | Concept C (Studio) | Confusion Points & Trade-offs |
|---|---|---|---|---|
| **1. Find & play a song** | `2` steps (`Thư viện` → Search → click). Clear hierarchy. | `2–3` steps (`Kệ đĩa` → Search → click track). Crate column takes horizontal width. | **`1–2`** steps (inline `Ctrl+K` / left source filter → click). Fastest for large collections. | B splits attention between crate column and track list when searching by song title. |
| **2. Open an album** | `1` click from Home Featured Spread or `2` from Library. Magazine spread looks iconic. | `1` click from Crate list. Great tactile album feel. | `1` click from Home Recent Albums or Library. Clean but utilitarian. | A gives album covers highest emotional impact without sacrificing track visibility. |
| **3. Add to queue / view queue** | `1` click `Hàng đợi` opens right slide-over drawer cleanly. | `1` click `Hàng đợi` drawer. | **`0` clicks** on Desktop (always-visible right Queue Inspector); `1` tap sheet on Android. | C wins on desktop power-queue triage; optional collapsible Inspector avoids cluttering calm listeners. |
| **4. Switch playback mode** | `1` click (`Focus`/`Orbital` on MiniPlayer or `1/2/3` keycaps). | **`1` click** straight from Home hero & top bar. | `1` click from left rail `Chế độ phát` (`1/2/3`). | B makes Focus Vinyl most discoverable on Home; A & C keep it 1 click away without pushing Gallery down. |
| **5. View lyrics** | `1` click in Standard/Orbital; always curved on Focus Vinyl. | Same — FIX3 arc preserved with high-contrast Light/Dark canvas. | Same — plus Signal Path badge stays out of lyrics' way. | All 3 fix P0 Android Light Mode contrast & purple fallback blob. |
| **6. Connect Windows Host** | `1` click `Kết nối` → single clean card + `Nâng cao` collapse. | `1` click `Liên kết LAN` → crisp status & invite code. | `1` click `Kết nối LAN` → clearest Host/Client status + instant `Thu hồi`. | All 3 eliminate raw IPC errors and redundant Connect buttons. |
| **7. Resume last listened** | **`1` click** on top-right quiet `Nghe tiếp` pill OR MiniPlayer. | **`1` click** directly on Home Hero Play button. | **`1` click** on MiniPlayer or top Recent card. | Zero landscape CTA occlusion on Android across all 3. |
| **8. Adjust common setting (EQ / Theme)** | `1` click `EQ` in Now Playing (A/B popover) / top theme switch. | Same. | Same + Signal Path visibility shows `DSP Bypass` state immediately. | Moving QA/Dev toggles under `Nâng cao` cleans Settings across all 3. |

## 3. Antigravity Recommendation (Cohesive Synthesis — Not Patchwork)

**Primary Recommendation:** Adopt **Concept A — Editorial Listening Room (`8.85/10`)** as NỐT 2.0's unified architectural and visual backbone, enhanced with **two disciplined borrowings** that fit A's calm material language:
1. **From Concept B (`Analog Listening Experience`):** Adopt B's heightened contrast & tactile ceremony inside **Focus Vinyl & Orbital** (crisp Light Mode top scrims, neutral fallback vinyl sleeve with zero blurred purple halo, and Android curved rim ergonomics).
2. **From Concept C (`Personal Music Studio`):** Adopt C's **compact 1-row Local/Host source bar** (2-row Android Library cap), **optional collapsible Right Queue / Signal-Path drawer on Desktop**, and **quiet keyboard keycaps (`1/2/3`, `Ctrl+K`)**.

**Why This Synthesis Is Cohesive:** Editorial Zone (`Home`, `Playlists`, `Album`) breathes with Concept A's gallery poise; Functional Zone (`Library`, `Connect`, `Settings`) achieves Concept C's zero-bloat efficiency; Immersive Zone (`Focus Vinyl`, `Orbital`) delivers Concept B's tactile sanctuary — all governed by ONE token ramp (`Warm Editorial` `#161513` / `#F7F4EE` + Warm Stone `#A69B87`), ONE 4px spacing scale, and ONE Shape Lock (`6/10/14/20/9999px`).

**Decision Required from Product Owner at G02:**
- Choose **Concept A**, **Concept B**, **Concept C**, or **Recommended Synthesis (A + targeted B/C)** — and approve or adjust `IA-DEC-01..03` (default Warm Stone accent, collapsible desktop labeled rail, Android 4th nav tab) before M06 UI implementation begins.
