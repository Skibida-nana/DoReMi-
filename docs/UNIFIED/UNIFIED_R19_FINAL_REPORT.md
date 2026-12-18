# UNIFIED R19 — Final Engineering Report

- **Nhánh**: `feature/not-v1.2.0-unified`
- **Workspace**: `G:\NOT_WINDOWS_V1.2.0_UNIFIED`
- **Checkpoint bảo vệ trước R19**: `backups/r18-checkpoint.patch`, `backups/r18-untracked.txt`
- **Gói bàn giao UAT-R19**: `release/not-v1.2.0-unified-uat-r19/`
- **Trạng thái nghiệm thu tự động**: **PASS** (đã kiểm chứng trên Electron runtime, ảnh chụp trực quan 9/9 màn hình, Rust, Node, Electron với FFmpeg, và đóng gói Windows unpacked).
- **Trạng thái Product Owner Physical UAT**: `NOT_RUN` (chờ Product Owner kiểm thử vật lý).

## Tóm tắt kết quả theo mục tiêu R19
1. **R19-01 (Khôi phục tương tác điều khiển phát nhạc)**: Đã tìm ra nguyên nhân gốc (`doremi-overlay-host` thiếu `zIndex`, `Escape` rò rỉ làm thoát Focus/Orbital, `now-playing-standard-layout` thiếu `visibility: hidden`/`zIndex: 0`, `CustomSelect` listbox đóng popover cha, `toggleQueueFromButton`, `orbital-spectrum-toggle`) và xác minh cả 3 chế độ đều phản hồi & đổi state thực trên Electron.
2. **R19-02 (Static Track Waveform)**: Chuyển `HybridWaveformSeekBar`, `mini-player-bridge`, `mini-player-window`, `DesktopMiniPlayerApp` sang waveform tĩnh 72 thanh ổn định, loại bỏ polling `liveBands` 80ms và `setBackgroundThrottling` trên Mini Player trong khi giữ nguyên phổ động cho Now Playing / Focus / Orbital / Audio Lab.
3. **R19-03 & R19-04 (Now Playing Transport Bar & Surface Coherence)**: Thiết kế lại `now-playing-bottom-bar` theo Grid 3 vùng cân đối (`84px`), thống nhất `.lp-menu-surface` và `SegmentedControl` cho `PlaybackTransitionControl` / `PlaybackOptionsPopover`.
4. **R19-05 (Focus Vinyl Dense Spectrum)**: Tăng từ `160` lên `260` thanh (`136` power-saver), `lineWidth = 2.8`, `maxExtendPx = 84`, `spectrumEnvelopeRadius = discRadiusPx + 138`.
5. **R19-06 & R19-07**: Bảo toàn Orbital (Fluid Wave + dịch trái khi mở lời + trở về tâm khi đóng lời), verified Dark Mode, Light Mode, và Maximized (`qa/logs/r19-visual/01..09`).

## SHA-256 (`release/not-v1.2.0-unified-uat-r19/SHA256SUMS.txt`)
- `Launch-NOT-UNIFIED-UAT.cmd`: `1d3b6a824eb692eb1eb1ac30cf02c60db82afef8b95b0cca73627ddd3ef02ccc`
- `win-unpacked/NOT-UNIFIED-UAT.exe`: `8d6f66b526ec8fe75281106ffc42575f98d61582d3903998701704cfe0ec5eaf`
- `win-unpacked/resources/app.asar`: `18d7037698e40ea8e65614502e45a28b0d7d35dd5d3b89769727fa1d40204e75`
- `win-unpacked/resources/nrc04/addon.node`: `52aca764c1b68d287d653933fab6e1595f46354276a5c60304561c60eb5bdd5c`
