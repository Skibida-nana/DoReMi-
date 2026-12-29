# NỐT 2.0 — Windows UI/UX Remediation Final Report

**Product:** NỐT 2.0 (`2.0.0-m05.ecosystem`)  
**Branch:** `feature/not-2.0-m05-m06-integrated`  
**Base Commit SHA:** `1a05febe2dc0b1776acc5ee92c32c3910fe782cc` (working tree contains uncommitted remediation changes; no auto-commit performed per `AGENTS.md`)  
**Execution Authority:** Antigravity Only (Self-Review Rounds 0–4; zero Codex usage)

## 1. Packaged Artifacts (`qa/packaged/not-2.0-m05-m06-win-ui-remediation/`)
| Artifact | Size (bytes) | SHA-256 |
| :--- | :--- | :--- |
| `NOT-2.0.0-m05.ecosystem-win-ui-remediation-setup.exe` | `8,532,201` | `f86d4bdb46dc30c44e955ace9fb90a5e36bbbb11a6a2a34e5a3c5df83d1005b4` |
| `NOT-2.0.0-m05.ecosystem-win-ui-remediation-portable.exe` | `23,805,952` | `dd1c53c27787f87f2b4e6cb256a169b8d6c7f38621f885179750c9bb136d4144` |
| `NOT-2.0.0-m05.ecosystem-win-ui-remediation-portable.zip` | `8,726,022` | `9b6d3b98ceff051a495477240d908f3cebda4bd73db8426cab14f023b2e10793` |
| `unpacked\not-2-m05-m06-win-ui-remediation.exe` | `23,805,952` | `dd1c53c27787f87f2b4e6cb256a169b8d6c7f38621f885179750c9bb136d4144` |

## 2. Summary of Root Causes & Fixes
1. **`WIN-UI-01` (Lyrics):** Wired `parseLyricsAuto` in `tauri-lossless-api.ts` and added `<mm:ss.xx>` + metadata tag stripping in `lyrics-parser.ts`.
2. **`WIN-UI-02` (Mirrored Waveform Seekbar):** Fixed Windows `\\?\` canonical vs `strip_win_prefix` mismatch in `commands.rs::require_selection` + `m04.rs`, deduplicated concurrent requests in `HybridWaveformSeekBar.tsx`, gated hidden seekbars in `NowPlayingPage.tsx`, and added `cache/waveforms/` FNV-1a disk cache in `m03.rs`.
3. **`WIN-UI-03` (Realtime Audio Visualizer):** Upgraded `dsp.rs` to `WINDOW=1024` @ `30 Hz`; removed double-log warp & `1.44×` boost in `audio-telemetry.ts` in favor of direct band-index Catmull-Rom + `tanh` soft-knee.
4. **`WIN-UI-04` (Vinyl Artwork Parity):** Added `artworkVariant="vinyl-groove"` (`338/418` = `80.9%`), 2 outer LP grooves, and `-9.5°..-7.0°` outer-groove tonearm sweep.
5. **`WIN-UI-05` (Independent Mode Settings):** Split `NveListeningPreferences` into persisted `standard`, `focus`, `orbital` buckets with migration and `Escape` restore before mode exit.
6. **`WIN-UI-06..12` (Layout, Parallax, Themes):** Added `76px` revealed-sidebar clearance, `translate3d(±22px) scale(1.12)` artwork seek parallax, `82%..98%` lyric fade, and `top-14` error banner.

## 3. Known Limitations & Outstanding Items
- `focus.tonearmVisible` / `orbital.tonearmVisible` flags are persisted in `stage5.ts` but not yet wired to a UI toggle in `NowPlayingPage.tsx` (low priority).
- `2560×1440`, Ultrawide, `125%–200%` DPI scaling, and live Honor X9e Pro physical UAT remain `NOT_RUN` (Gate I: `OWNER UAT REQUIRED`).
