# UNIFIED_R14_PHYSICAL_UAT.md — NỐT v1.2.0 UNIFIED-UAT-R14

## 1. Artifact
- **Executable**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r14\win-unpacked\NOT-UNIFIED-UAT.exe`
- **Launcher**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r14\Launch-NOT-UNIFIED-UAT.cmd`
- **Previous R13 Checksums (Verified)**:
  - `NOT-UNIFIED-UAT.exe` (R13): `fc8784b8c3c4cb443a5600ae6d2054050223b48db2364ee7036811d2d12ca4f6`
  - `app.asar` (R13): `234044134a9d0e98b01c2ae471750dccd5e61127ace25c7a2dc1ec05d14ed415`

## 2. Physical UAT-R14 Checklist for Product Owner
1. **Desktop Mini Player Waveform**: Play `Hoá Ra Là (feat. Wala) — Thắng` (or any dynamic local FLAC/WAV/M4A), open Desktop Mini Player / Minimize Mode -> confirm genuine varying waveform bars (quiet vs chorus), smooth playhead, live audio-reactive emphasis while playing, static silhouette when paused, and zero `CHILD_PROCESS_GONE` spam in diagnostics.
2. **Google Drive M4A / ALAC Playback**: Play `51 Black Myth WuKong - Celestial Symphony (Epic Ver` from Google Drive -> confirm ALAC/AAC M4A streams & seeks cleanly (and displays accurate codec instead of `M4A (Unknown)`), and verify Offline Download + Offline Playback + Removal (`Xóa bản tải xuống`).
3. **R13 Regression**: Confirm Source Hub, Local/Drive separation, Download Manager progress, and Storage Migration remain intact.
