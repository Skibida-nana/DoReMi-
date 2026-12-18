# UNIFIED R19 — Static Track Waveform Architecture (R19-02)

## 1. Quyết định sản phẩm
Theo quyết định của Product Owner, các thanh seek nhỏ gọn (**Floating Player** trong app chính và **Desktop NỐT Mini**) chuyển từ waveform động theo live energy sang **Static Track Waveform** ổn định:
- Hiển thị hình dạng biên độ thực của bài hát (`72` thanh đã phân tích).
- Giữ nguyên hình dạng khi đang phát, tạm dừng, chuyển bài hoặc Pure Audio.
- Cập nhật ranh giới màu đã phát / chưa phát theo tiến trình phát nhạc, hỗ trợ click, kéo và bàn phím để tua.

## 2. Thay đổi kiến trúc đã triển khai
1. **`src/renderer/src/components/HybridWaveformSeekBar.tsx`**:
   - Loại bỏ `BoundedAudioTelemetrySession`, vòng lặp `requestAnimationFrame` và mảng `smoothed`.
   - Chỉ vẽ lại canvas khi `[barCount, effectiveRatio, hoverInfo, accentColor, displayBars, hasTrack, isLight]` thay đổi.
   - Bảo toàn `lastValidBarsRef` theo khóa bài hát để tránh chớp về thanh phẳng khi nhận snapshot chỉ cập nhật tiến trình.
2. **`src/renderer/src/player/mini-player-bridge.ts`**:
   - Loại bỏ `telemetryInterval` 80ms và việc gọi `computeLiveTelemetry` / `liveBands` FFT cho Mini Player.
   - Phát `liveEnergy: 0, liveBands: null` ổn định trong snapshot.
3. **`src/main/windows/mini-player-window.ts`**:
   - Loại bỏ toggle `setBackgroundThrottling(false/true)` vì Mini Player không còn chạy vòng lặp FFT 60fps.
4. **`src/renderer/src/components/DesktopMiniPlayerApp.tsx`**:
   - Gỡ bỏ `externalLiveEnergy` và `externalLiveBands` khỏi `<HybridWaveformSeekBar>`.
5. **Bảo toàn Visualizer khác (R19-06)**:
   - Không vô hiệu hóa telemetry cho `Now Playing`, `Focus Vinyl`, `Orbital` và `Audio Lab`.

## 3. Xác minh thực tế trên Electron (`r19-verify-all.cjs`)
- `staticWaveform.mini`: `barsLen1: 72`, `barsLen2: 72`, `sameGeometry: true`, `posAdvanced: true`, `liveEnergy1: 0`, `liveEnergy2: 0`.
- Ảnh trực quan `qa/logs/r19-visual/01-floating-player-static-waveform.png` và `02-desktop-mini-static-waveform.png` xác nhận waveform 72 thanh rõ nét, đồng nhất giữa Floating Player và Desktop Mini.
