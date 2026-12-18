# UNIFIED R19 — Physical UAT Checklist (Product Owner)

- **Ứng viên UAT**: `release/not-v1.2.0-unified-uat-r19/`
- **Trạng thái Product Owner Physical UAT**: `NOT_RUN` (chờ Product Owner kiểm thử vật lý thực tế).
- **Trình khởi chạy**: `release/not-v1.2.0-unified-uat-r19/Launch-NOT-UNIFIED-UAT.cmd` (đã cách ly `--user-data-dir="%~dp0uat-user-data"`).

## Các hạng mục kiểm thử vật lý đề xuất
1. **R19-01 (Khôi phục tương tác trên cả 3 chế độ)**:
   - Mở `Now Playing`, `Focus Vinyl`, `Orbital`: bấm `Playback Options` (chọn Repeat One/All, AutoNext, Sleep Timer), `Quick EQ` (bật/tắt DSP, đổi Preset), `Playback Queue` (mở/cuộn/đóng), `Spectrum Toggle`, và nhấn `Escape` khi đang mở popover (xác nhận chỉ đóng popover, không thoát nhầm chế độ Focus/Orbital).
2. **R19-02 (Static Track Waveform)**:
   - Phát nhạc trên Floating Player (main app) và Desktop NỐT Mini: waveform giữ hình dạng thực 72 thanh ổn định, màu đã phát/chưa phát cập nhật mượt, click/kéo tua chính xác, không nhấp nháy hay giật khi tạm dừng/đổi bài/Pure Audio.
3. **R19-03 & R19-04 (Now Playing Transport Bar)**:
   - Kiểm tra bố cục 3 vùng (trái: artwork + tên bài + nghệ sĩ + Yêu thích; giữa: cụm transport căn tâm + thanh tua + thời gian; phải: EQ, Fade, Spectrum, Queue, Volume, Fullscreen) ở Dark Mode, Light Mode, và cửa sổ Maximized.
4. **R19-05 & R19-06 (Focus Vinyl Spectrum & Orbital)**:
   - Kiểm tra dải phổ ngoài Focus Vinyl dày hơn, rõ nhịp điệu, tách bạch khỏi vòng tiến trình và chữ/nút điều khiển.
   - Kiểm tra Orbital mở/đóng lời bài hát: cụm đĩa + Fluid Wave dịch trái mượt và trở về tâm khi đóng lời.
