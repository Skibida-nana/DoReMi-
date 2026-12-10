# RFE-UAT-FIX5-R2 — Packaged UI E2E Report

- **Script:** `scripts/nrc14/e2e-fix5-r2-ui.mjs`
- **Target Executable:** `qa/packaged/nrc14-tauri-uat-fix5-r2/NOT NRC-14 Tauri UAT FIX5 R2 Experimental.exe` (`SHA-256: 31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`)
- **Evidence Log:** `qa/logs/rfe-uat-fix5-r2/fix5-r2-ui-e2e.json` & `qa/logs/rfe-uat-fix5-r2/screenshots/`

## Observed Results

- **11/11 Sidebar Routes:** All routes rendered with `crashed: false`, `exceptionsCount: 0`, `consoleErrors: []`.
- **Analyzer Close & Lifecycle (Real CDP Input):**
  - `closedByX: true` (real mouse click via `Input.dispatchMouseEvent`)
  - `reopened: true`
  - `closedByEscape: true` (real `Escape` via `Input.dispatchKeyEvent`)
  - `after20CyclesClosed: true` (20 repeated open/close cycles)
  - `returnedToTrackDetails: true` (Entry Point B returns cleanly to `TrackMetadataModal`)
- **Visualization:** `nonBg: 20000`, `hasDbSelect: true`, `hasProvenance: true`, `hasFullScale: true`, color legend and `m:ss` / `Hz-kHz` axes verified in `analyzer-fix5-r2-spectrogram-legend.png`.
- **Track Details:** `sizeText: "30.46 MiB (31,938,679 bytes)"`, full path, Lyrics summary, Analyzer button.
- **Lyrics Matrix & UI:** All 4 synthetic fixtures (`04-wav-sidecar`, `Synthetic ALAC Embedded`, `Synthetic FLAC Plain`, `Synthetic FLAC Timed`) resolved accurately; `.lrc` edit/remove refresh verified (`modifiedHasUpdatedText: true`, `removedFormat: "none"`); `NowPlaying` rendered `Câu mở đầu FLAC` and `Câu thứ hai sau 4 giây` (`playTriggered: true`).
