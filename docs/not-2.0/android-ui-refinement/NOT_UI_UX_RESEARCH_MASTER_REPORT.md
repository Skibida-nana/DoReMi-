# NỐT — UI/UX Research Master Report (`NOT_UI_UX_RESEARCH_MASTER_REPORT.md`)

- **Project:** NỐT / DoReMi (Android Phone + Android Landscape Secondary)
- **Product Owner:** Hoàng Giang
- **Execution Team:** Antigravity IDE (Primary Research & Design) + OpenAI Codex CLI `0.172.0` (Independent Engineering & Quality Review)
- **Date:** 2026-12-29

---

## 1. Executive Summary

This sprint conducted a systematic UI/UX research, root-cause engineering audit, design-token standardization, and performance optimization pass on **NỐT Android** (`G:\NOT-Android-Phone`, branch `feature/not-android-ui-ux-refinement`) without adding unrequested features or modifying Windows Stable (`release/v1.2.0/`).

All 7 Owner-reported issues (`AND-UI-01..06`, `AND-PERF-01`) were traced to verified source-code root causes, cross-examined by Codex CLI across 3 independent read-only rounds (Round 0 audit, Round 1 diff review, Round 2 verification), fixed across clean atomic commits, and verified on `NOT_Phone_QA` (Android 15, API 35) + 43 automated TypeScript tests + Android JUnit tests.

---

## 2. Research Objectives & Questions

1. **RQ1 (Portrait Hierarchy):** Why does Now Playing Portrait exhibit a ~176dp vertical chasm between album art and metadata on 20:9 / 19.5:9 phones (Honor X9e Pro `1280×2788`), and what proportions preserve generous artwork without clipping compact `360×640dp` screens?
2. **RQ2 (Waveform & Seeking):** How do SoundCloud Mobile/TV and Poweramp deliver high-density, two-tier mirrored static waveforms and tactile artwork seek feedback without overwhelming Media3 or LAN Host endpoints?
3. **RQ3 (Focus Vinyl Geometry):** Why did the Focus Vinyl audio ring detach from the visible outer turntable rim and clip before the viewport edges?
4. **RQ4 (Scroll-to-Top):** Why did `LibraryBackToTopButton` only appear at the end of a long list despite `shouldShowBackToTop` computing a mid-list threshold?
5. **RQ5 (Artwork Pipeline):** What causes slow artwork loading and `68.42%` scroll jank when browsing Library, and how do Poweramp/Plexamp achieve near-instant warm scroll?
6. **RQ6 (MiniPlayer & Consistency):** How can Android MiniPlayer meet Material Design 3 `>=48dp` touch targets and clean Landscape framing without obscuring Home/Library CTAs?

---

## 3. Methodology & Epistemic Discipline

- **5W2H + Heuristic Evaluation + Cognitive Walkthrough + Comparative UX Analysis + Quantitative Geometry/Performance Profiling.**
- **Evaluation Criteria:** Discoverability, Learnability, Efficiency, Consistency, Accessibility (WCAG 2.2 AA & MD3 48dp), Visual Balance, Interaction Feedback, Error Prevention, Performance (`gfxinfo`, `meminfo`, P50/P95 latency), Responsiveness.
- **Data Limitations:**
  - `adb devices -l` showed 0 physical Honor X9e Pro devices; Honor X9e Pro logical viewport (`400×871dp @ 3.2×`, derived from verified `1280×2788` 19.5:9 ~451 ppi specs) was simulated via WebView CDP `Emulation.setDeviceMetricsOverride`.
  - `firecrawl` CLI required an API key on this proxy/VPN; live web research used built-in `search_web` with verifiable URLs.
  - `python` was absent on PATH; `ui-ux-pro-max` CSV datasets were queried via Node.js.

---

## 4. Source Registry & Epistemic Classification

| Source | Type | Key Verified / Inferred Findings |
|---|---|---|
| `G:\NOT-Android-Phone` source code & `NOT_Phone_QA` CDP/ADB telemetry | **Verified observation** | Proven root causes for `AND-UI-01..06`, `AND-PERF-01`, plus 3 Codex-discovered hidden risks (`latestWaveformTrackId` race, `copyTo` write race, `executeWithFailover` mutation). |
| SoundCloud Mobile / TV UX analyses (`medium.com`, `freecodecamp.org`, `soundcloud.com`) | **Verified observation** | Two-tier mirrored waveform (`upper primary + lower darker reflection`), scrubbing preview decoupled from seek commit, two-pane TV landscape layout. |
| Poweramp & Plexamp documentation/reports (`reddit.com`, `plex.tv`, `symfonium.app`) | **Verified observation** | Dedicated thumbnail tiering, folder-scoped scanning, static loudness waveform seekbars, UltraBlur ambient framing. |
| ZYX Music Player (`github.com`) | **Verified observation** | Portrait spinning vinyl platter with curved outer rim time bar and artwork-tinted ambient backdrop. |
| Material Design 3 & WCAG 2.2 SC 2.5.7 (`accessibility.build`, `wallyax.com`) | **Verified observation** | `48×48dp` minimum touch targets, edge-to-edge `WindowInsets` clearance, single-pointer tap-to-seek alternative to dragging. |
| Honor X9e Pro specifications (`nanoreview.net`, `fonearena.com`) | **Verified observation** | `6.8"` AMOLED, `1280×2788` (19.5:9), ~451 ppi (`~400×871dp @ 3.2×`). |
| User-reported defects in prompt (`AND-UI-01..06`, `AND-PERF-01`) | **User-reported issue** | All 7 issues reproduced in baseline `before/` screenshots & `baseline-metrics.json`. |

---

## 5. 5W2H Synthesis & Traceability

- **WHAT / WHERE / WHEN:** Excess portrait gap (`176dp` on `400×871dp`), coarse 72–92 bar waveform, passive artwork on seek, clipped inner-rim Focus Vinyl ring, bottom-trapped Scroll-to-Top (`btnTop: 2463px`), uncached/full-res Library artwork (`199.47 MB PSS`, `68.42%` jank), undersized MiniPlayer targets (`36dp` prev/next) & landscape width collision.
- **WHY / WHO:** Affects all Android Phone users (especially tall 19.5:9/20:9 displays like Honor X9e Pro and large local/LAN libraries) during primary listening & browsing flows.
- **HOW & HOW MUCH:** Resolved via 6 clean commits (`5c53e21..6eae74f` + final normalization) in `G:\NOT-Android-Phone` with zero Windows Stable impact and `43/43` TS + Gradle unit test pass.
