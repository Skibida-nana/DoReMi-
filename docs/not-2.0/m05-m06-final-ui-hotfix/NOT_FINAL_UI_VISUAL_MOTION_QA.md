# NỐT 2.0 — Visual & Motion QA Audit Log (Rounds 3A–3F)

All screenshot and motion burst audits were performed by isolated `research` subagents returning text-only findings (Rule 3 compliance).

## 1. Windows Visual & Motion QA (`docs/not-2.0/m05-m06-final-ui-hotfix/evidence/windows/`)
- **Round 3A (`8ff5e97b...`):** `25/26` screenshots & motion frames PASS (`01`, `02`, `04`–`10`, `01-f1..f4`, `04-f1..f4`, `06-f1..f4`, `08-f1..f4`). Only `03-minibar-library-dark-1280x720.png` initially landed on Now Playing.
- **Round 3B (`bf5a759b...`):** Re-captured `03-minibar-library-dark-1280x720.png` (`1296×759`) verified **PASS** on Library route (`Thư viện nhạc`) with 3-region MiniBar, static waveform, and zero clipping/overlap.
- **Untested Windows Resolutions / DPIs:** `2560×1440`, Ultrawide, and `125%–200%` display scaling are marked `NOT_RUN` (display environment `1920×1080` max @ `100%` scale).

## 2. Android Visual & Motion QA (`docs/not-2.0/m05-m06-final-ui-hotfix/evidence/android/`)
- **Round 3C (`bcaca6f2...`):** Verified **PASS** for `01-android-minibar-library-dark.png`, `01-android-minibar-f1..f4.png` (zero-flicker static waveform), `04-android-orbital-dark.png` (linear progress + orbital ring), `05-android-audio-lab-dark.png` (`Local Track · WAV → Bypass → AudioTrack (Device)`), `07` & `08` Album Detail (centered hero & `--not-bottom-inset` clearance), `09-android-landscape-focus-vinyl.png`.
- **Round 3D (`5223d671...`):** After fixing Light Mode status bars (`MainActivity.kt` + `App.tsx`) and `btn-mode-standard` selection, verified **PASS** for `02-android-now-playing-standard-dark.png`, `02-android-now-playing-f1..f4.png` (zero-flicker static waveform), and `06-android-audio-lab-light.png` (readable Light Mode Audio Lab + dark status bar icons).
- **Round 3F (`2946b986...`):** After fixing `z-[15]`, 2-fold bottom-arc mapping, and capturing on `Dynamic_24bit_96k` (`0:11 -> 0:14`), verified **PASS** for `03-android-focus-vinyl-dark.png` and `03-android-focus-vinyl-f1..f4.png` (visible animating radial spectrum bars + smooth curved progress arc + rotating vinyl platter).
