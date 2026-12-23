# NOT_IUR_FINAL_PERFORMANCE_REPORT.md — Báo cáo Hiệu năng & Tài nguyên (IUR-R02)

## 1. Startup & Updater Scheduling
- `UpdateService.scheduleAutoCheck()` trì hoãn lần kiểm tra đầu tiên **15 giây** sau `mainWindow` (`setTimeout(..., 15_000)` + `.unref()`), lặp lại mỗi **6 giờ**, và im lặng hoàn toàn khi offline (`net.isOnline() === false`).
- **Packaged Smoke Latency:**
  - `qa/packaged/iur-r01-uat/bootstrap-a/win-unpacked/NOT.exe` (`1.2.0-dev.1`, có IUR): **`1,222 ms`** (`exit 0`).
  - `release/v1.1.0-not-uxr-fix1-stable-candidate/win-unpacked/NOT.exe` (`1.1.0`, chưa có IUR): **`1,575 ms`** (`exit 0`).
  - *Lưu ý trung thực:* Packaged smoke chỉ đo thời gian mở cửa sổ tối thiểu để thoát trong harness; Cold/Warm interactive UI startup và Playback CPU/RAM trong lúc tải cập nhật thực tế được xác minh tiếp tại Physical UAT trên máy Product Owner.

## 2. Background Download & Audio Priority
- **IPC Progress Throttling:** Giới hạn phát sự kiện `UPDATE_STATE_CHANGED` tối đa **4 Hz (250 ms)** để tránh làm nghẽn Renderer/Focus Vinyl/Orbital khi đang tải.
- **Audio Engine Protection:** Updater chạy trên tiến trình Main / Electron `net`, không chạm tới Audio DSP, WASAPI, hay Rust Native Core; không tự khởi động lại khi đang phát nhạc (`isAudioPlaying`).
- **Cache Retention:** `pruneUpdaterCache()` giữ lại `installer.exe` + `current.blockmap` (cần cho Delta Update lần kế tiếp) và dọn file tạm `temp-*` / `*.tmp` quá 7 ngày; `UpdateRecoveryService` giữ tối đa **1** bản sao bộ cài nền trước đó (`update-recovery/`).
