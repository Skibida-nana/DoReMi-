# RFE-UAT-FIX5-R2 — Physical UAT Guide (Focused Retest)

- **Executable:** `qa\packaged\nrc14-tauri-uat-fix5-r2\NOT NRC-14 Tauri UAT FIX5 R2 Experimental.exe`
- **SHA-256:** `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`
- **Launch Command (PowerShell):**
  ```powershell
  & "qa\packaged\nrc14-tauri-uat-fix5-r2\NOT NRC-14 Tauri UAT FIX5 R2 Experimental.exe"
  ```

## Focused Retest Checklist (18 Scenarios)

1. Mở Analyzer từ **Audio Lab** → chờ phân tích xong → bấm nút **X** → xác nhận đóng ngay và màn hình Audio Lab thao tác bình thường.
2. Mở lại Analyzer (hit cache) → nhấn phím **Escape** → xác nhận đóng ngay.
3. Mở Analyzer từ **Chi tiết bài hát (Track Details)** → bấm **X** → xác nhận quay lại đúng hộp thoại Chi tiết bài hát.
4. Mở Analyzer từ **Menu `...` trong Thư viện** → bấm **Hủy** khi đang phân tích / bấm **X** → xác nhận không kẹt overlay.
5. Kiểm tra **thang màu dB** bên phải Spectrogram và thử đổi **Sàn dB** (`-120` / `-100` / `-80` / `-60 dB`).
6. Kiểm tra **trục thời gian** (`0:00` .. tổng thời lượng) và **trục tần số** (`Hz` / `kHz` đúng Nyquist), hover chuột xem thông số, thử Zoom in/out & Reset.
7. Kiểm tra đơn vị dung lượng trong **Chi tiết bài hát** hiển thị thống nhất **MiB** kèm exact bytes (`30.46 MiB (31,938,679 bytes)`).
8. Phát bài FLAC có **lời nhúng (plain text)** → kiểm tra hiển thị đủ chữ, đúng dấu tiếng Việt ở Standard Lyrics và dòng trạng thái Lyrics trong Track Details.
9. Phát bài FLAC có **lời nhúng LRC đồng bộ** → kiểm tra đồng bộ Standard Lyrics và **Focus Vinyl (Radial Lyrics)**.
10. Phát bài ALAC/M4A có **lời nhúng (`©lyr`)** → kiểm tra đọc đúng từ file `.m4a` gốc.
11. Phát bài nhạc có **file `.lrc` cùng thư mục** (UTF-8 / UTF-8 BOM / UTF-16) → kiểm tra đồng bộ chuẩn xác.
12. Mở bài nhạc cũ đã import từ FIX4/FIX5 → kiểm tra tự khôi phục lời nhúng mà không cần xóa thư viện.
13. Sửa hoặc thêm mới file `.lrc` bên ngoài → mở lại lời bài hát / Rescan → xác nhận cập nhật ngay.
14. Tua (`seek`) tới đoạn sau và chuyển bài nhanh (`Next`/`Prev`) → xác nhận lời đồng bộ đúng thời điểm, không dính lời bài trước.
15. Mở Analyzer trong lúc đang phát nhạc → đóng Analyzer → xác nhận nhạc & Radial Lyrics vẫn chạy liên tục.
16. Kiểm tra 2 tab từng lỗi trước đây (`Kết nối`, `Thống kê nghe nhạc`) và toàn bộ 11 mục Sidebar → 0 crash.
17. Thử xóa một bài hát khỏi Thư viện → khởi động lại app → xác nhận bài đã xóa không hồi sinh.
18. Đóng ứng dụng → xác nhận không còn tiến trình dư.
