# RFE-UAT-FIX5-R2 — Root Cause Report

- **Workstream:** NRC-14 — RFE-UAT-FIX5-R2 (`ALC-AVR-LIA`)
- **Executable Tested:** `qa/packaged/nrc14-tauri-uat-fix5-r2/NOT NRC-14 Tauri UAT FIX5 R2 Experimental.exe`
- **SHA-256:** `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`

## 1. Analyzer Close Failure (`ASA-R2-01..03`) — Reproduced & Confirmed

- **Reproduction on FIX5-R1 (`qa/logs/rfe-uat-fix5-r2/repro-close-failure.json`):**
  - Real CDP mouse click (`Input.dispatchMouseEvent`) on `[aria-label="Đóng trình phân tích phổ âm"]` failed to close the modal (`afterMouseClick: true`), and `Escape` also failed (`afterEscape: true`).
  - `getComputedStyle(modal).pointerEvents === "none"` and `getComputedStyle(closeBtn).pointerEvents === "none"`.
  - `document.elementFromPoint(1109, 124.5)` hit the underlying `AudioLabPage` `div.lp-glass-panel` instead of the Close `X` button.
- **Root Cause:**
  1. `OverlayPortal` (`OverlayLayer.tsx:67`) wraps portal children in `<div className="pointer-events-none fixed inset-0">`. `AudioSpectrumAnalyzerModal.tsx` omitted `pointer-events-auto` on its backdrop container, so the entire modal and Close `X` button inherited `pointer-events: none` (while synthetic DOM `.click()` in FIX5-R1 E2E bypassed CSS hit-testing).
  2. `AudioSpectrumAnalyzerModal.tsx` mounted `<OverlayPortal>` without `layer="modal"` (defaulting to `layer="popover"`, `z-index: 60` below `TrackMetadataModal`'s `layer="modal"` `z-index: 80`).
  3. `AudioSpectrumAnalyzerModal.tsx` lacked `Escape` key handling, focus trapping, and focus restoration.

## 2. Lyrics Pipeline Audit (`LIA-R2-01..08`)

- **Root Cause in FIX5-R1 (`lib.rs:358-401`):**
  1. `lyrics_get` only attempted `std::fs::read_to_string(&audio_path.with_extension("lrc"))`.
  2. Embedded Lyrics in FLAC (`LYRICS`/`UNSYNCEDLYRICS`/`SYNCEDLYRICS`), ALAC/M4A (`©lyr`), and WAV (`USLT`/`SYLT`) were never extracted.
  3. UTF-16 LE/BE and UTF-8 BOM `.lrc` files failed or retained `\uFEFF`; multi-timestamp lines (`[00:10.00][00:30.50]`) and `[offset:]` tags were not parsed; plain-text unsynchronized lyrics were dropped.

## 3. File Size Unit Correction

- `formatFileSize` (`src/renderer/src/utils/formatters.ts`) divided by `1024`/`1024*1024` (binary) but labeled `KB`/`MB`. Updated to `KiB`/`MiB`/`GiB` (`30.46 MiB (31,938,679 bytes)`), matching `AudioSpectrumAnalyzerModal`.
