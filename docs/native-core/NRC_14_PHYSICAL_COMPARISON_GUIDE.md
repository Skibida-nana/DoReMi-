# NRC-14 RFE — Physical Electron vs Tauri Comparison Guide (18 Checks)

- **Electron Reference:** `qa/packaged/nrc12/win-unpacked/NOT NRC-12 ISDE Experimental.exe` (`--nrc12-isde`)
- **Tauri Experimental PoC:** `qa/packaged/nrc14-tauri/NOT NRC-14 Tauri Experimental.exe` (isolated profile `com.losslessplayer.nrc14.tauri`)

> [!NOTE]
> Tauri PoC covers local Native Audio/DSP/WASAPI, SQLite v10 fixture queries, and shared NỐT UI. Connect, Codec Engine/ACRA, and `music-metadata` scanner are `UNSUPPORTED` in the PoC (`N/A` below — never mark unsupported features as PASS).

| # | Check | Electron Ref | Tauri PoC | Notes / Observation |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Cold Startup to Interactive** | `[ ]` | `[ ]` | Launch both with clean isolated profiles |
| 2 | **Home & Editorial Identity** | `[ ]` | `[ ]` | Verify `nốt.` wordmark, typography, and layout parity |
| 3 | **Glass UI (Crystal / Frosted / Ambient / Solid)** | `[ ]` | `[ ]` | Toggle all 4 presets + blur/opacity sliders |
| 4 | **Custom Background & Accent** | `[ ]` | `[ ]` | Check backdrop compositing & contrast |
| 5 | **Playlist Gallery (7 Cards)** | `[ ]` | `[ ]` | Check layout, scroll, and animations |
| 6 | **Focus Vinyl + Tonearm + Radial Lyrics** | `[ ]` | `[ ]` | Verify arc geometry, rotation smoothness, and lyric sync |
| 7 | **Local FLAC / WAV / ALAC Playback** | `[ ]` | `[ ]` | Play local test fixtures via Native Rust WASAPI |
| 8 | **Seek & Track Switching** | `[ ]` | `[ ]` | Verify crisp seek and rapid Next/Prev without glitch |
| 9 | **Native DSP (10-band / 8-band EQ & Pure Audio)** | `[ ]` | `[ ]` | Toggle EQ & check zero click/pop |
| 10 | **Audio Lab & Settings IA** | `[ ]` | `[ ]` | Verify 7 Settings groups & zero React #185 |
| 11 | **SQLite v10 Bounded Library Query & Search** | `[ ]` | `[ ]` | Page scroll & Vietnamese search |
| 12 | **Minimize / Restore & Background Playback** | `[ ]` | `[ ]` | Minimize window while playing; audio must continue |
| 13 | **Mini Player (`NỐT Mini`)** | `[ ]` | `N/A (Partial)` | Multi-window transparent Mini Player omitted in Tauri PoC |
| 14 | **Connect (LAN / Remote / Pairing)** | `[ ]` | `N/A (Unsupported)` | Recorded as CRITICAL migration gap |
| 15 | **CPU & Private Bytes (Idle + Playback)** | `[ ]` | `[ ]` | Run `scripts/nrc14/benchmark-rfe.ps1` |
| 16 | **WebView2 & Child Process Accounting** | `[ ]` | `[ ]` | Check Task Manager / benchmark JSON |
| 17 | **Clean Quit (Zero Orphan Processes)** | `[ ]` | `[ ]` | Close both apps and verify no lingering processes |
| 18 | **Owner Runtime Preference** | `[ ] Electron` | `[ ] Hybrid` | `[ ] Tauri Migration (NRC-14M)` |
