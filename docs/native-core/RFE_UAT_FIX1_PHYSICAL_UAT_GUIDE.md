# NRC-14 RFE-UAT-FIX1 — Physical Owner Retest Guide (12 Checks)

- **Tauri FIX1 Artifact:** [`qa/packaged/nrc14-tauri-uat-fix1/NOT NRC-14 Tauri UAT FIX1 Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc14-tauri-uat-fix1/NOT%20NRC-14%20Tauri%20UAT%20FIX1%20Experimental.exe) (`SHA-256: 1526F42D5BF73A9CA1A3766B1059654FE41EF07E36E338A75AEC3E34A31B963E`)
- **Electron Reference:** [`qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe`](file:///g:/Source%20code%20DoReMi/qa/packaged/nrc12/win-unpacked/NOT%20NRC-12%20ISDE%20Experimental.exe) (`--nrc12-isde`)

> [!NOTE]
> Tauri FIX1 uses an isolated profile (`%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix1`) and plays local audio via **Existing Engine (WebView2 WebAudio + `lossless-media://` Range)**. Connect, `NỐT Mini`, and Native WASAPI (`not-windows`) remain `UNSUPPORTED_IN_POC` (`N/A` — do not mark as PASS).

| # | Check (Maps to Original UAT) | How to Verify | Expected Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Launch (`RFE-UAT-01`)** | Double-click `NOT NRC-14 Tauri UAT FIX1 Experimental.exe` | Opens cleanly in isolated profile | `[ ]` |
| 2 | **Home & App Shell (`RFE-UAT-02`)** | Inspect Sidebar, TopHeader, Editorial title, spacing | Full NỐT layout restored (matches Electron spacing/typography) | `[ ]` |
| 3 | **Library & Import (`RFE-UAT-03`)** | Open Library, search/scroll 1,000 fixture tracks; click Import Files to add `.flac`/`.wav`/`.mp3` | Tabs/toolbar aligned cleanly; real local file imports into DB | `[ ]` |
| 4 | **4 Glass Modes (`RFE-UAT-04`)** | Settings → Giao diện → switch Crystal / Frosted / Ambient / Solid | Distinct glass compositing & blur in each mode | `[ ]` |
| 5 | **Theme, Blur, Opacity (`RFE-UAT-05`)** | Toggle Light/Dark, adjust Blur/Opacity/Overlay sliders | Updates immediately without layout breakage | `[ ]` |
| 6 | **Local Audible Playback (`RFE-UAT-06`)** | Play seeded `Fixture Tone (440 Hz)` or imported `.flac`/`.wav` | Real audible sound via `lossless-media://` + WebAudio | `[ ]` |
| 7 | **Seek, Next/Prev, EQ (`RFE-UAT-06`)** | Seek mid-track, switch tracks, toggle Audio Lab EQ | Smooth seek/switch & EQ effect without crash | `[ ]` |
| 8 | **Focus Vinyl & Radial Lyrics (`RFE-UAT-07`)** | Open Now Playing → Focus Vinyl | Disc rotates smoothly, tonearm tracks progress, Radial Lyrics sync | `[ ]` |
| 9 | **Minimize & Restore (`RFE-UAT-08`)** | Minimize while playing, wait 5s, restore | Playback continues; UI & Focus Vinyl restore cleanly | `[ ]` |
| 10 | **Responsiveness (`RFE-UAT-09`)** | Navigate Home → Library → Now Playing → Settings | Smooth transitions, zero React #185 | `[ ]` |
| 11 | **Clean Quit (`RFE-UAT-10`)** | Close window via `X` | `NOT NRC-14 Tauri UAT FIX1 Experimental.exe` & its `com.losslessplayer.nrc14.tauri.fix1` WebView2 processes exit cleanly | `[ ]` |
| 12 | **Final Runtime Decision** | Compare vs Electron `NOT NRC-12 ISDE Experimental.exe` | Choose Option A (Electron), Option B (Hybrid), or Option C (`NRC-14M`) | `[ ]` |
