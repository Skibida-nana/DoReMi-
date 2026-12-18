# UNIFIED_R13_PHYSICAL_UAT.md — NỐT v1.2.0 UNIFIED-UAT-R13

## 1. Artifact
- **Executable**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r13\win-unpacked\NOT-UNIFIED-UAT.exe`
- **Launcher**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED\release\not-v1.2.0-unified-uat-r13\Launch-NOT-UNIFIED-UAT.cmd`
- **Checksums**:
  - `NOT-UNIFIED-UAT.exe`: `fc8784b8c3c4cb443a5600ae6d2054050223b48db2364ee7036811d2d12ca4f6`
  - `app.asar`: `234044134a9d0e98b01c2ae471750dccd5e61127ace25c7a2dc1ec05d14ed415`
  - `Launch-NOT-UNIFIED-UAT.cmd`: `1d3b6a824eb692eb1eb1ac30cf02c60db82afef8b95b0cca73627ddd3ef02ccc`

## 2. Physical UAT Checklist for Product Owner
1. **Library Source Hub & Separation**: Open Library -> confirm default is `Máy tính này` (no Google Drive tracks mixed in), `Google Drive` is visible in the Source Hub, and clicking `Google Drive` opens its dedicated library.
2. **Real Google Drive Playback**: Play a Google Drive FLAC/ALAC -> confirm it streams, advances time, seeks cleanly, displays artwork & lyrics, and has no false unavailable error.
3. **Download Manager & 2 Modes**: Click Download on a Drive track -> choose `Tải để nghe offline` or `Tải file nhạc gốc` (with folder picker) -> confirm real-time progress bar, speed, and byte count in `Quản lý tải xuống`.
4. **Offline Playback & Removal**: Disable network, play the offline-downloaded Drive track, restart app, play again, then click `Xóa bản tải xuống` -> confirm offline copy is removed while Drive track remains.
5. **Storage Migration**: In Settings -> `Lưu trữ và tải xuống`, migrate offline storage to another folder/drive -> confirm offline track still plays.
6. **Desktop Mini Player Waveform**: Open Minimize Mode / Desktop Mini Player -> confirm genuine varying waveform bars + live playhead emphasis + theme sync.
