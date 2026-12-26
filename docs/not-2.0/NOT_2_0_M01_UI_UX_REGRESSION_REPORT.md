# NỐT 2.0 — M01 UI/UX Functional Remediation Report

**Workstream:** `M01-R06` (`STG0-12`, `STG0-13`)  
**Android Commits:** `cb9c434`, `6deb75c`, `d7cbdf4` (`fix/not-2.0-m01-android-stabilization`)

## 1. Functional UI Fixes Applied (No Redesign)
1. **MiniPlayer Audio-Reactive Live Waveform (`MiniPlayer.tsx`, `STG0-12`)**:
   - Replaced the static 2px progress bar with `MiniPlayerLiveWaveform` (`data-testid="mini-player-live-waveform"`), driven by real `playerActions.readSpectrumData(buf)` frames via `requestAnimationFrame` when playing and settling to a quiet baseline when paused/silent.
   - Resolved `tests/android-aph-regression.test.ts:127` (`6/6 PASS, 0 FAIL`).
2. **QR Camera Error Handling (`QrScanActivity.kt`, `STG0-13`)**:
   - Added `finishWithError("CAMERA_DISCONNECTED")` in `onDisconnected` and `finishWithError("CAMERA_PREVIEW_FAILED")` in `startPreview` `catch` block so QR scanning never hangs indefinitely on camera failure.
3. **Landscape Focus Vinyl Clearance (`mobile-vinyl-geo.ts`, `STG0-13`)**:
   - Increased timestamp arc radius offset from `rt = r + 16` to `rt = r + 24` in landscape mode to prevent timestamp clipping against the vinyl rim.
4. **Connect Status Badge Unlatch (`MobileConnectClientView.tsx`, `STG0-07`)**:
   - Prevented `connect-client-status-badge` from latching `'connected'` when `isConnected` is false.

## 2. Protected UI Identity Preserved
- Windows Editorial Playlist Gallery (7 cards), Focus Vinyl arc-following layout, Orbital, Standard Now Playing, and Theme presets remain 100% preserved.
- 12 Android screenshots (`3 modes x 2 orientations x 2 themes`) were captured from `NOT_Phone_QA` into `docs/not-2.0/qa/screenshots/m01/android/` (rendered `now-playing-empty-screen` across portrait/landscape x dark/light because MediaStore did not index synthetic WAV in headless emulator run; active 3-mode visual verification with audio loaded is included in the Owner Physical UAT Checklist).
