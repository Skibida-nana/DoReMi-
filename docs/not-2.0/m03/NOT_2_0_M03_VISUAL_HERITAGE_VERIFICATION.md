# NỐT 2.0 — M03 Visual Heritage Verification (`NOT_2_0_M03_VISUAL_HERITAGE_VERIFICATION.md`)

- **Checkpoint:** `M03-R09`
- **Design Contract:** [`NOT_2_0_DESIGN_HERITAGE_LOCK.md`](../NOT_2_0_DESIGN_HERITAGE_LOCK.md)
- **Evidence:** [`visual-heritage-metrics.json`](evidence/visual-heritage-metrics.json) & 13 real WebView2 screenshots in [`screenshots/`](screenshots/)
- **Host DPI:** `96 DPI` (`100%` scaling); viewports tested: `1024×680` (min), `1280×720` (HD), `1920×1080` (FHD), and Fullscreen.

## 1. Visual Regression Audit Results (**13/13 PASS**)

During the first capture pass, the independent Visual Heritage Auditor flagged two **Sev0** positioning defects where `FocusMinimalLyrics` and `OrbitalMinimalLyrics` lacked their fixed right-chord / right-region parent containers in `tauri-m03/src/App.tsx`. Both containers (`focus-group-lyrics` at `focusRadial.groupCLyrics` and `orbital-lyrics-panel` at `orbitalRegion`) were restored to match `NowPlayingPage.tsx`, rebuilt, and re-verified **13/13 PASS**.

| # | Screenshot | Surface / Viewport | Geometry & Heritage Check | Verdict |
|---|---|---|---|---|
| 01 | [01-home-editorial-dark-1280x720.png](screenshots/01-home-editorial-dark-1280x720.png) | Editorial Home Dark (`1280×720`) | `nốt.` wordmark, `YOUR MUSIC / YOUR WORLD`, `7` staggered portrait cards, floating 78px pill MiniPlayer | **PASS** |
| 02 | [02-home-editorial-light-1280x720.png](screenshots/02-home-editorial-light-1280x720.png) | Editorial Home Light (`1280×720`) | Clean Light Mode contrast, 7 staggered cards, zero overlap | **PASS** |
| 03 | [03-now-playing-standard-dark-1280x720.png](screenshots/03-now-playing-standard-dark-1280x720.png) | Standard Now Playing Dark (`1280×720`) | 3-zone layout, persistent `VinylTurntable`, `HybridWaveformSeekBar`, floating MiniPlayer hidden | **PASS** |
| 04 | [04-now-playing-standard-light-1280x720.png](screenshots/04-now-playing-standard-light-1280x720.png) | Standard Now Playing Light (`1280×720`) | Pearl-silver audiophile pressing, 3-zone layout, crisp light contrast | **PASS** |
| 05 | [05-focus-vinyl-dark-1280x720.png](screenshots/05-focus-vinyl-dark-1280x720.png) | Focus Vinyl Dark (`1280×720`) | `disc/vh = 1.479`, `visibleLabel = 0.659`, `vinylMountCount = 1`, top-entering tonearm, 260-bar arc spectrum, 3-group right-chord + curved Vietnamese lyrics | **PASS** |
| 06 | [06-focus-vinyl-1920x1080.png](screenshots/06-focus-vinyl-1920x1080.png) | Focus Vinyl Dark (`1920×1080`) | `disc/vh = 1.500`, `visibleLabel = 0.658`, zero clipping or overlap | **PASS** |
| 07 | [07-focus-vinyl-1024x680.png](screenshots/07-focus-vinyl-1024x680.png) | Focus Vinyl Dark (`1024×680` min) | `disc/vh = 1.213`, `visibleLabel = 0.657`, all 3 right-chord groups fit cleanly | **PASS** |
| 08 | [08-orbital-closed-1280x720.png](screenshots/08-orbital-closed-1280x720.png) | Orbital Closed (`1280×720`) | Centered circular disc + 360° symmetric spectrum ring + horizontal wave | **PASS** |
| 09 | [09-orbital-lyrics-open-1280x720.png](screenshots/09-orbital-lyrics-open-1280x720.png) | Orbital Lyrics Open (`1280×720`) | Left-shifted disc (`0.30 vw`) + `OrbitalMinimalLyrics` in right safe region, zero footer/disc collision | **PASS** |
| 10 | [10-audio-lab-qa-1280x720.png](screenshots/10-audio-lab-qa-1280x720.png) | Audio Lab & QA (`1280×720`) | WASAPI, DSP/EQ A/B, ACRA, Isolation Guard, Domain Boundaries, floating MiniPlayer | **PASS** |
| 11 | [11-mini-player-standard.png](screenshots/11-mini-player-standard.png) | `NỐT Mini` Standard (`364×136`) | Frameless glass secondary window with `n.` monogram, `HybridWaveformSeekBar`, controls | **PASS** |
| 12 | [12-mini-player-compact.png](screenshots/12-mini-player-compact.png) | `NỐT Mini` Compact (`260×60`) | Frameless compact bar with `n.` monogram, track info, controls, progress | **PASS** |
| 13 | [13-focus-vinyl-fullscreen.png](screenshots/13-focus-vinyl-fullscreen.png) | Focus Vinyl Fullscreen (`1920×1080`) | `disc/vh = 1.500`, `visibleLabel = 0.658`, full immersion | **PASS** |

- **Non-blocking Sev3 Notes for M06:** (1) In `09`, `orbital-horizontal` wave passes faintly behind lower muted lyric lines; (2) In `05`/`07`, translucent M03 nav pill slightly crosses upper tonearm shaft.
- **DPI Note:** Host OS DPI is `100%` (`96 DPI`); `125%` and `150%` OS scaling are covered via viewport-equivalent geometry (`1280×720` / `1024×680`), with physical 125%/150% OS DPI toggle noted for physical UAT.
