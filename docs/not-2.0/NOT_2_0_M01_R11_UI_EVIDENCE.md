# NỐT 2.0 — M01-R11 Actual Android Playback UI Evidence

**Workstream:** `R11-D`  
**APK Tested:** `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (`637f740`, `com.losslessplayer.android.debug`)  
**Screenshots Directory:** `docs/not-2.0/qa/r11/screenshots/android/`

## 1. Fixture Indexing & Active Playback Confirmation
- Pushed 3 synthetic 15-second tagged audio files (`01_r11_synthetic_tone.wav`, `02_r11_synthetic_flac.flac`, `03_r11_synthetic_alac.m4a`) to `/sdcard/Music/` on `NOT_Phone_QA` (`-gpu host`), triggered MediaStore scan, and verified `rescanLibrary()` indexed `12` tracks in `NotLibraryDatabase`.
- Started active playback on **`R11 Synthetic FLAC`**.
- Verified MiniPlayer DOM before opening Now Playing: `mini-player-live-waveform` present (`true`).
- Verified Now Playing DOM: `now-playing-empty-screen` = **`false`**; mode buttons `btn-mode-standard`, `btn-mode-focus`, `btn-mode-orbital` all **`true`**.

## 2. All 12 Genuine Active-Playback Screenshots (`3 modes × 2 orientations × 2 themes`)
| # | File | Mode | Orientation | Theme | Size (Bytes) | `empty` | `modeDom` |
|---:|---|---|---|---|---:|---|---|
| 01 | `01-standard-portrait-dark.png` | Standard | Portrait | Dark | `876,741` | `false` | `true` (`now-playing-hero-artwork`) |
| 02 | `02-focus-portrait-dark.png` | Focus Vinyl | Portrait | Dark | `1,543,420` | `false` | `true` (`mobile-focus-disc-anchor`) |
| 03 | `03-orbital-portrait-dark.png` | Orbital | Portrait | Dark | `1,547,889` | `false` | `true` (`now-playing-orbital-showcase`) |
| 04 | `04-standard-portrait-light.png` | Standard | Portrait | Light | `858,990` | `false` | `true` |
| 05 | `05-focus-portrait-light.png` | Focus Vinyl | Portrait | Light | `1,716,383` | `false` | `true` |
| 06 | `06-orbital-portrait-light.png` | Orbital | Portrait | Light | `1,626,805` | `false` | `true` |
| 07 | `07-standard-landscape-dark.png` | Standard | Landscape | Dark | `995,587` | `false` | `true` |
| 08 | `08-focus-landscape-dark.png` | Focus Vinyl | Landscape | Dark | `1,626,415` | `false` | `true` |
| 09 | `09-orbital-landscape-dark.png` | Orbital | Landscape | Dark | `1,305,639` | `false` | `true` |
| 10 | `10-standard-landscape-light.png` | Standard | Landscape | Light | `1,129,085` | `false` | `true` |
| 11 | `11-focus-landscape-light.png` | Focus Vinyl | Landscape | Light | `1,735,497` | `false` | `true` |
| 12 | `12-orbital-landscape-light.png` | Orbital | Landscape | Light | `1,482,019` | `false` | `true` |
| 13 | `13-miniplayer-portrait.png` | MiniPlayer | Portrait | Dark | — | — | `mini-player-live-waveform = true` |
