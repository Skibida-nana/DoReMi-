# NOT_WINDOWS_VISUALIZER_CONTINUITY_REPORT (UX-11)

- **Chủ sở hữu triển khai:** Codex (`gpt-6.2-astra`) trong Stage 1A.
- **Nguyên nhân gốc:** Trong `NowPlayingPage.tsx` trên Windows, 4 `<NveSpectrumCanvas>` mount/unmount theo mode (`Standard`, `Focus Vinyl`, `Orbital`). Mỗi lần unmount hủy `BoundedAudioTelemetrySession` và đặt lại `smoothedRef`/`fluidSmoothedRef` về 0 gây nháy 1–3 frame khi chuyển chế độ.
- **Khắc phục:**
  - `src/renderer/src/utils/audio-telemetry.ts`: Bổ sung `ContinuousSpectrumStateStore` với ref-counted subscription giữ telemetry sống 150ms sau khi canvas cuối unmount, lưu giữ cả `smoothedBands` và `fluidSmoothedBands`. Chỉ reset khi dừng nhạc, im lặng kéo dài, hoặc đổi bài thật.
  - `src/renderer/src/components/NveSpectrumCanvas.tsx`: Nạp lại ngay trạng thái smoothing khi mount và vẽ đồng bộ frame đầu tiên trước paint; giữ nguyên 100% thông số hiệu chuẩn Sound Wave & Sound Fluid của `v1.2.0 Restore`.
- **Kiểm thử:** `tests/windows-visualizer-continuity-ux11.test.ts` PASS.
