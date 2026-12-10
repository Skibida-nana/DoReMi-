# NRC-14 — RFE-UAT-FIX3 Physical UAT Guide (Dành cho Product Owner)

**Ứng dụng kiểm thử:** `qa\packaged\nrc14-tauri-uat-fix3\NOT NRC-14 Tauri UAT FIX3 Experimental.exe`  
**Thư mục dữ liệu cô lập:** `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix3\` (CSDL `fix3-library.db`)  
**Lệnh khởi chạy trực tiếp:**
```powershell
& "g:\Source code DoReMi\qa\packaged\nrc14-tauri-uat-fix3\NOT NRC-14 Tauri UAT FIX3 Experimental.exe"
```

---

## 15 kịch bản nghiệm thu vật lý trọng tâm

| STT | Kịch bản | Thao tác thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| 01 | **Khởi động & Khôi phục dữ liệu FIX2** | Mở `NOT NRC-14 Tauri UAT FIX3 Experimental.exe` | Giao diện kính mờ FIX1 nguyên vẹn; các bài đã import từ FIX2 tự động được nạp sang FIX3 (read-only) kèm metadata & artwork mà không xóa `fix2-library.db`. |
| 02 | **Mở hộp thoại Thêm nhạc** | Bấm **Thêm nhạc** (Home) hoặc **Thêm file nhạc lẻ / Thêm thư mục nhạc** (Thư viện) | Hộp thoại Windows Explorer mở ngay, cho phép chọn file/thư mục hoặc bấm Cancel an toàn. |
| 03 | **Nhận diện file đang tồn tại (Hết `ERR_FILE_MISSING`)** | Chọn bài hát từng báo lỗi `ERR_FILE_MISSING` (ví dụ `G:\Nhạc\Danrangto\xương rồng (intro).m4a`) và bấm Phát | Không còn báo `ERR_FILE_MISSING` tại `stage=file-verify`; bài hát chuyển sang chuẩn bị nguồn và phát được. |
| 04 | **Đường dẫn tiếng Việt có dấu & ký tự đặc biệt** | Import & phát thư mục có dấu tiếng Việt, khoảng trắng, dấu ngoặc đơn `(...)` | Import, `verifyTrack`, artwork và phát nhạc đều hoạt động bình thường. |
| 05 | **Phát FLAC thực tế** | Phát 1 bài `.flac` (16-bit/44.1kHz hoặc 24-bit/96kHz) | Có âm thanh ra loa, thanh tiến trình chạy thực tế, không giật/lỗi giải mã. |
| 06 | **Phát ALAC/M4A thực tế** | Phát 1 bài ALAC `.m4a` | Hệ thống tự chuẩn bị PCM WAV lossless không làm mất bit depth/sample rate và phát ra loa bình thường. |
| 07 | **Phát WAV thực tế** | Phát 1 bài `.wav` | Phát ra loa bình thường, thông số kỹ thuật hiển thị chính xác. |
| 08 | **Hiển thị Artwork nhúng** | Kiểm tra ảnh bìa tại Thư viện, Home, Playback Bar, Now Playing, Focus Vinyl, Queue | Ảnh bìa nhúng của FLAC/ALAC hiển thị đúng (không còn trống), đổi đúng theo từng bài khi chuyển bài. |
| 09 | **Metadata đầy đủ** | Mở chi tiết/hàng bài hát của FLAC & ALAC vừa import | Tiêu đề, Nghệ sĩ, Album, Thời lượng, Sample Rate, Bit Depth khớp tag gốc (chỉ fallback tên file khi tag trống). |
| 10 | **Chuyển bài Next / Previous & Tua (Seek)** | Bấm Next/Prev liên tục giữa WAV, FLAC, ALAC; kéo thanh tiến trình | Âm thanh, artwork và tiêu đề chuyển đúng bài đang chọn, tua mượt không lỗi Range 206. |
| 11 | **Focus Vinyl & Radial Lyrics** | Phát bài có file `.lrc` sidecar cùng tên, bật chế độ Focus Vinyl | Đĩa than xoay mượt với đúng artwork, kim đọc nằm đúng rãnh, lời bài hát đồng bộ chính xác theo thời gian phát. |
| 12 | **Phát hiện file bị xóa thật** | Tạm di chuyển/đổi tên 1 file đã import rồi bấm phát | Báo `ERR_FILE_MISSING` chính xác cho file thực sự mất (không giả vờ `true` cho mọi file). |
| 13 | **Bền vững sau khởi động lại** | Đóng ứng dụng rồi mở lại `NOT NRC-14 Tauri UAT FIX3 Experimental.exe` | Thư viện, metadata, artwork đã cache và bài hát vẫn nguyên vẹn, phát lại ngay không cần import lại. |
| 14 | **Thu nhỏ / Phục hồi & Đóng sạch tiến trình** | Minimize/Restore cửa sổ khi đang phát, sau đó bấm `X` đóng app và kiểm tra Task Manager | Không treo, không còn tiến trình `NOT NRC-14 Tauri UAT FIX3 Experimental.exe` hay WebView2 mồ côi. |
| 15 | **Bảo toàn file nhạc gốc** | Kiểm tra ngày sửa đổi / kích thước file nhạc gốc trên ổ đĩa | File nhạc gốc không bị ghi đè hay chỉnh sửa tag. |
