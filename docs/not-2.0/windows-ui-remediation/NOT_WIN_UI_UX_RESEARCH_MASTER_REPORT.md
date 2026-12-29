# NỐT 2.0 — Windows UI/UX Research Master Report

**Project:** NỐT 2.0 (`2.0.0-m05.ecosystem`, branch `feature/not-2.0-m05-m06-integrated`)  
**Execution Authority:** Antigravity Only (Internal Self-Review Rounds 0–4; zero Codex usage)  
**Target Platform:** Windows 11 Desktop (Tauri 2 + React 18 + Rust Native Core)

---

## 1. Executive Summary
Prior Windows–Android integration focused on Host V2 APIs (`not-connect`), leaving `src/renderer/` and `tauri-m04/src/` unaddressed for desktop playback UX. This sprint audited the full Windows playback pipeline end-to-end—from Rust FFT/PCM telemetry and waveform peak extraction to Tauri IPC, React state persistence, SVG/Canvas geometry, and packaged visual/motion output—resolving `WIN-UI-01` through `WIN-UI-12`.

## 2. Research Objectives & Questions
1. **RQ1:** Why did Windows lyrics render raw `[ti:]`, `[ar:]`, `[by:]`, `[mm:ss.xx]`, and `<mm:ss.xx>` Enhanced LRC tags?
2. **RQ2:** Why did the static waveform seekbar fall back to a flat line in packaged Windows builds, and how should a two-tier mirrored SoundCloud-style seekbar adapt to desktop widths?
3. **RQ3:** Why did the realtime audio visualizer saturate on the left 75% in Now Playing, form a uniform comb in Focus Vinyl, and stair-step/saturate in Orbital?
4. **RQ4:** How can Focus Vinyl and Orbital match Android's ~81% enlarged vinyl artwork parity without violating `NOT_2_0_DESIGN_HERITAGE_LOCK.md` or causing tonearm rim overlap?
5. **RQ5:** How should Now Playing, Focus Vinyl, and Orbital display settings be isolated so toggling one mode never mutates another?

## 3. Methodology & Evidence Classification (5W2H)
- **What / Why:** Broken playback polish (raw LRC tags, flat seekbar, saturated spectrum, small vinyl artwork, cross-mode settings leakage, sidebar overlap) degraded NỐT's minimal, visual-first identity.
- **Who / Where / When:** Windows desktop listeners across Now Playing, Focus Vinyl, and Orbital in Dark/Light, Fullscreen (`1920x1080`), and `1280x720` windowed states.
- **How / How Much:** Applied 10 installed UI/UX, motion, accessibility, and performance skills; ran Round 0–4 independent subagent audits; verified in packaged `not-2-m05-m06-win-ui-remediation.exe`.
- **Epistemic Tagging:** All code/IPC defects are **Verified Observations**; competitor web references are **Verified Sources**; user preference nuances beyond tested fixtures remain **Design Hypotheses** pending Gate I Owner Physical UAT.

## 4. Competitor Selection & Source Registry
Primary desktop/large-screen references studied via `search_web` and UX pattern analysis:
1. **SoundCloud (Web / TV / Mobile):** Two-tier mirrored static waveform (upper primary + shorter/dimmer reflection), hover/scrub preview tooltip, horizontal artwork scrub response.
2. **Poweramp / foobar2000 / AIMP / MusicBee:** High-resolution logarithmic FFT bar spacing, peak-hold/soft-knee headroom without rectangular ceiling saturation.
3. **Spotify / Apple Music / YouTube Music:** Desktop Now Playing two-zone editorial spacing, Light/Dark contrast tokens, clean lyrics typography without raw tag leakage.
4. **ZYX / ZYXX / Plexamp / Roon / NiQMelo:** Large-ratio vinyl/artwork presentation (~80–84% disc fill), subtle LP grooves, strict separation of static track contour vs. realtime spectrum.

## 5. Key Findings -> Decisions -> Evidence Traceability
| Research Finding | Verified Root Cause | Design Decision | Verification Evidence |
| :--- | :--- | :--- | :--- |
| Raw LRC/Enhanced LRC tags visible (`WIN-UI-01`) | `tauri-lossless-api.ts` returned raw lines without `parseLyricsAuto`; parser lacked `<mm:ss.xx>` stripping | Parse custom & embedded lyrics via `parseLyricsAuto`, strip `<mm:ss.xx>` & `[ti:]/[ar:]/[by:]` | `tests/windows-ui-remediation.test.ts` + `screenshots/after/01..12` |
| Flat seekbar in packaged Windows (`WIN-UI-02`) | `require_selection` checked `\\?\` canonical path against `strip_win_prefix` path in `selected_audio_paths` + concurrent seekbars cancelled each other | Normalize `\\?\` matching in `commands.rs`/`m04.rs`, add FNV-1a disk cache in `m03.rs`, deduplicate in `HybridWaveformSeekBar.tsx` | Round 3D Visual QA PASS (`01..12`) |
| Saturated/blocky spectrum (`WIN-UI-03`) | `dsp.rs` 256-pt FFT + `audio-telemetry.ts` double-log warp & `1.44×` boost | Upgrade `dsp.rs` to 1024-pt @ 30 Hz; direct band-index Catmull-Rom + `tanh` soft-knee | `motion/after/*-f1..f3.png` + TS/Cargo tests |
| Small vinyl artwork & tonearm overlap (`WIN-UI-04`) | Classic `146/418` (`34.9%`) label; initial `351` radius intersected tonearm shaft at `r~305` | `VINYL_GROOVE_LABEL_RADIUS = 338` (`80.9%`), 2 outer grooves, tonearm `-9.5°..-7.0°` | Round 3D Visual QA PASS (`03..06`, `10`) |
| Cross-mode settings leakage (`WIN-UI-05`) | Flat `nvePreferences.spectrumVisible`/`controlsVisible` shared by all 3 modes | Independent `standard`, `focus`, `orbital` preference buckets + migration + context menus | `screenshots/after/07..09` + TS unit tests |
