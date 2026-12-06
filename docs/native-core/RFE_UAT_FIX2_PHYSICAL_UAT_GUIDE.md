# NRC-14 — RFE-UAT-FIX2 Physical UAT Guide (Dành cho Product Owner)

**Ứng dụng kiểm thử:** `qa\packaged\nrc14-tauri-uat-fix2\NOT NRC-14 Tauri UAT FIX2 Experimental.exe`  
**Thư mục dữ liệu cô lập:** `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix2\` (CSDL `fix2-library.db`)

---

## Danh sách 12 kịch bản kiểm thử vật lý

| STT | Kịch bản | Thao tác thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| 01 | **Khởi động & Giao diện FIX1** | Mở `NOT NRC-14 Tauri UAT FIX2 Experimental.exe` | Giao diện đầy đủ nền kính mờ, typography, layout y nguyên bản FIX1; không vỡ CSS. |
| 02 | **Mở hộp thoại từ Home** | Tại trang Home, bấm nút **Thêm nhạc** | Cửa sổ chọn thư mục Windows mở ra ngay, gắn modal đúng cửa sổ ứng dụng. |
| 03 | **Hủy hộp thoại an toàn** | Bấm **Cancel / Hủy** trong hộp thoại chọn file hoặc thư mục | Không báo lỗi đỏ, không treo UI, giữ nguyên danh sách hiện tại. |
| 04 | **Thêm file nhạc lẻ** | Vào **Thư viện → Thêm file nhạc lẻ**, chọn 2–3 file WAV/FLAC/ALAC | Hộp thoại cho chọn nhiều file; danh sách track hiện đủ tiêu đề, thời lượng, sample rate, bit depth. |
| 05 | **Thêm thư mục nhạc** | Vào **Thư viện → Thêm thư mục nhạc**, chọn 1 thư mục có thư mục con & tên tiếng Việt có dấu | Quét đệ quy tối đa 8 tầng, thêm đúng số bài hợp lệ, giữ nguyên dấu tiếng Việt. |
| 06 | **Từ chối file hỏng** | Thử chọn 1 file `.flac` hoặc `.wav` bị hỏng/đổi đuôi từ file text | Ứng dụng không crash; track hỏng không bị thêm vào danh sách phát. |
| 07 | **Chống trùng lặp** | Import lại đúng file hoặc thư mục vừa thêm | Không tạo bản sao trùng lặp trong Thư viện. |
| 08 | **Phát nhạc WAV/FLAC thực tế** | Bấm phát 1 bài WAV và 1 bài FLAC vừa thêm | Có tiếng phát ra loa, thanh tiến trình chạy, metadata hiển thị đúng. |
| 09 | **Tua (Seek) & Chuyển bài** | Kéo thanh tiến trình giữa bài, bấm Next / Previous | Nhạc tua tới đúng vị trí không lỗi Range 206, chuyển bài mượt. |
| 10 | **Focus Vinyl & Lyrics `.lrc`** | Phát bài có file `.lrc` cùng tên cùng thư mục, mở Now Playing / Focus Vinyl | Đĩa xoay mượt, lời bài hát đồng bộ theo thời gian phát. |
| 11 | **Bền vững sau khởi động lại** | Đóng hoàn toàn ứng dụng rồi mở lại `NOT NRC-14 Tauri UAT FIX2 Experimental.exe` | Toàn bộ bài hát và thư mục đã thêm vẫn còn nguyên trong Thư viện và phát lại được ngay. |
| 12 | **Đóng sạch tiến trình** | Bấm nút `X` đóng ứng dụng, kiểm tra Task Manager | Không còn tiến trình `NOT NRC-14 Tauri UAT FIX2 Experimental.exe` hay WebView2 mồ côi chạy ngầm. |
