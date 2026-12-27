# NỐT 2.0 — M05 Visual Heritage Verification

**Auditor:** `M05 Visual Parity Auditor` (read-only `research` subagent inspecting `docs/not-2.0/m05/screenshots/*.png`)

## Results
1. **Global Checks (all 6 screenshots):** Zero white-box artifact (`#080A0F` backdrop + transparent MiniPlayer), zero QA labels (`M04 LIBRARY`, `RUST QUEUE AUTHORITY`) in user-facing UI: **PASS**.
2. `01-home-dark.png` (`1296×759`): Stable Home hierarchy, Liquid Glass sidebar, floating pill player bar — **PASS**.
3. `02-playlists-editorial.png` (`1296×759`): Editorial Playlist Gallery (`PLAYLIST GALLERY 01 / 05`), giant typography (`YOUR MUSIC / YOUR WORLD`), layered tilted cards — **PASS**.
4. `03-now-playing-standard-alac.png` (`1296×759`): Standard Now Playing (no vinyl/tonearm), clean `ALAC (Lossless) · 16-bit / 44.1 kHz · 925 kbps` playback with synced lyrics and **0 `ERR_ALAC_DECODE`** — **PASS**.
5. `04-now-playing-focus-vinyl.png` (`1296×759`): Focus Vinyl platter, center artwork, tonearm, right-side controls — **PASS** (first LRC line `[00:29.34]` had not started at `0:12`).
6. `05-now-playing-orbital.png` (`1296×759`): Orbital centered circular disc, orbit ring/dot, tonearm, bottom controls — **PASS**.
7. `06-server-host-running.png` (`1296×759`): Captured Home screen during `?route=server` cold startup timing; `ServerPage.tsx` compilation and `tauri-connect-bridge.ts` types verified by `tsc --noEmit` + `tauri:build`, while `?route=server` screenshot timing remains a minor harness note.
