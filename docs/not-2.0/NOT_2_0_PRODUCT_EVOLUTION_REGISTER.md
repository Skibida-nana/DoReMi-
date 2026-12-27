# NỐT 2.0 — Product Evolution Register

**Governing Principle:** **PRESERVE WHAT WORKS — IMPROVE WHAT DOESN'T — ADD WHAT MATTERS.**

| ID | Feature / Proposal | Class | Problem / Target Users | Evidence / Baseline | Strategic Fit & Target Gate |
|---|---|---|---|---|---|
| `PE-01` | Core App Shell, Sidebar, `TopHeader`, Floating `MiniPlayer` | **KEEP** | Proven desktop navigation & low-friction playback | Windows Stable v1.2.0 (`daf0901`) | Core identity — Locked in `DESIGN_HERITAGE_LOCK.md` (`M04-R20`) |
| `PE-02` | Focus Vinyl (radial lyrics, tonearm, 260-bar spectrum) & Orbital (360° ring) | **KEEP** | Signature visualizers differentiating NỐT | Windows Stable v1.2.0 (`F14`, `F15`) | Signature USP — Locked (`M04-R20`) |
| `PE-03` | Editorial 7-Card Playlist Gallery (`YOUR MUSIC / YOUR WORLD`) | **KEEP** | Art-first playlist showcase | Windows Stable v1.2.0 (`F01`) | Brand centerpiece — Locked (`M04-R20`) |
| `PE-04` | Pure-Rust Audio Engine (`not-audio`, `not-windows-audio`, 7 codecs, WASAPI) + `not-storage` (`rusqlite`, `QueueAuthority`) | **KEEP** | Native performance without Electron/Node overhead (`445 ms` cold start, `6.58 MiB` installer) | `M03` + `M04` | Architectural backbone (`M03`/`M04`) |
| `PE-05` | Android Light Mode contrast, Orbital banner overlap, Desktop/Android Library chrome clutter | **FIX** | Existing P0 UI/contrast defects | `NOT_2_0_ISSUE_LEDGER.md` (`M02-UI-P0`) | UX polish without altering locked geometry (`M06`) |
| `PE-06` | NỐT Connect (LAN HTTPS Host <-> Android Client, QR/SPKI pairing) | **IMPROVE** | Seamless local-network lossless streaming | `M01-R11`, `M02-R06` | Pure-Rust Host migration (`M05`) |
| `PE-07` | Adaptive Artwork & Theme Contrast Engine | **IMPROVE** | Prevent fallback purple/white flashes across track swaps | `M04-R20` visual audit | Subtle theme smoothness (`M06`) |
| `PE-08` | Source Filtering (`Local` / `Host`) & Quick Search (`Ctrl+F`) | **CONSOLIDATE** | Unify local & Host browsing without extra header rows | `M02` IA research | Clean unified Library (`M05`/`M06`) |
| `PE-09` | **Moments** (MVP timestamped listening notes/clips) | **VALIDATE / BUILD** | High-value personal music journaling | Market Research / USP Discovery | Deferred MVP validation (`M07`) |
| `PE-10` | **Adaptive Library** (Exact-copy & edition grouping built on M04 `identity.rs`) | **BUILD** | Deduplicate identical lossless files without merging distinct masters | `M04-R04` (`ADR-009`) | Safe edition-aware library (`M07`) |
| `PE-11` | Concept A/B/C full UI replacement | **REJECT** | Would destroy NỐT v1.2.0 identity & UX familiarity | PO Decision `M03-D00` & `M04-R20` | Permanently rejected (`RESEARCH_REFERENCES_ONLY`) |
| `PE-12` | WAN Relay, Google Drive Cloud, Year Recap | **DEFER** | High maintenance / outside local-first lossless scope | `NOT_2_0_ADR_000_SCOPE.md` | Frozen until post-V2 review (`M09+`) |
