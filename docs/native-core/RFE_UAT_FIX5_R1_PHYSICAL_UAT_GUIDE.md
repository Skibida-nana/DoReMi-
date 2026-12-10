# RFE-UAT-FIX5-R1 — Physical UAT Guide

- **Executable:** `qa\packaged\nrc14-tauri-uat-fix5-r1\NOT NRC-14 Tauri UAT FIX5 R1 Experimental.exe`
- **SHA-256:** `CFB8069744D9E656DF2CC6ABE842167958B9212476A62806C4887E1A77C62BD1`

## Checks for Product Owner Physical UAT

1. **Kết nối (NỐT Connect):** Mở tab `Kết nối` từ Sidebar → xác nhận không còn lỗi `displayName` / `maxActiveClients` hay React Error Boundary; hiển thị trạng thái Connect tắt trên bản PoC.
2. **Thống kê nghe nhạc:** Mở tab `Thống kê nghe nhạc` từ Sidebar → xác nhận không còn lỗi `length` hay React Error Boundary; hiển thị trạng thái thống kê trống hoặc dữ liệu hợp lệ.
3. **Toàn bộ Sidebar & Nút giao diện:** Lần lượt mở Hồ sơ, Trang chủ, Tìm kiếm, Thư viện, Playlist, Yêu thích, Audio Lab, Đang phát, Cài đặt → xác nhận 0 màn hình crash.
4. **Audio Lab → Phân tích phổ âm thanh (Entry Point C):** Vào `Audio Lab` → cuộn đến mục **Phân tích file âm thanh** → chọn một bài hát và bấm **Phân tích phổ âm thanh** → xác nhận modal mở, vẽ Spectrogram/Spectrum/Waveform.
5. **Library → Context Menu (Entry Point A):** Chuột phải / bấm `...` ở một bài hát trong `Thư viện nhạc` → chọn **Phân tích phổ âm thanh** → xác nhận modal mở.
6. **Track Details → Chi tiết & Phân tích (Entry Point B):** Mở **Chi tiết / Chỉnh sửa thông tin** của một bài hát → kiểm tra hiển thị **Dung lượng gốc (MiB + bytes)**, **Vị trí file gốc**, nút **Sao chép đường dẫn**, **Mở thư mục chứa file**, và bấm **Phân tích âm thanh**.
7. **Library Management:** Xóa thử một bài hát khỏi thư viện (và thử bài bị mất file gốc) → xác nhận xóa thành công, không hồi sinh khi khởi động lại app.
8. **Playback Regression (FIX4):** Phát lại FLAC & ALAC 24-bit, tua (`seek`), kiểm tra artwork và Focus Vinyl + Radial Lyrics hoạt động bình thường.
