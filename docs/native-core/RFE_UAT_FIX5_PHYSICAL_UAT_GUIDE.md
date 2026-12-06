# NRC-14 — RFE-UAT-FIX5 Physical UAT Guide (Dành cho Product Owner)

**Ứng dụng kiểm thử:** `qa\packaged\nrc14-tauri-uat-fix5\NOT NRC-14 Tauri UAT FIX5 Experimental.exe`  
**Thư mục dữ liệu cô lập:** `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix5\` (CSDL `fix5-library.db`)  
**Lệnh khởi chạy trực tiếp (PowerShell):**
```powershell
& "g:\Source code DoReMi\qa\packaged\nrc14-tauri-uat-fix5\NOT NRC-14 Tauri UAT FIX5 Experimental.exe"
```

---

## Danh sách kịch bản nghiệm thu vật lý trọng tâm

| STT | Nhóm | Kịch bản | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| 01 | **LM** | Xóa 1 bài hát khỏi Thư viện (file gốc vẫn tồn tại) | Bài biến mất ngay lập tức khỏi danh sách, file nhạc gốc trên ổ đĩa còn nguyên. |
| 02 | **LM** | Chọn nhiều bài và xóa hàng loạt | Toàn bộ bài đã chọn bị xóa khỏi SQLite & hàng đợi, không lỗi `undefined`. |
| 03 | **LM** | Xóa bài có file gốc đã bị xóa/di chuyển trên máy + Quét lại (Rescan) | Bài mất file gốc vẫn xóa được dứt điểm khỏi Thư viện; Rescan không làm bài đã xóa sống lại. |
| 04 | **LM** | Khởi động lại ứng dụng sau khi xóa bài | Bài đã xóa không xuất hiện lại sau khi mở lại app. |
| 05 | **TDI** | Mở **Chỉnh sửa thông tin bài hát** trên bài FLAC & ALAC | Hiển thị đầy đủ **Dung lượng gốc** (MiB + số byte chính xác) và **Vị trí file gốc** đầy đủ (không phải URL cache). |
| 06 | **TDI** | Bấm **Sao chép đường dẫn** và **Mở thư mục chứa file** | Sao chép đúng đường dẫn Windows vào clipboard; Explorer mở đúng thư mục và chọn đúng file. |
| 07 | **TDI** | Mở chi tiết bài bị mất file gốc | Hiển thị rõ trạng thái **Thiếu file gốc** và vô hiệu hóa nút Mở thư mục an toàn. |
| 08 | **ASA** | Bấm **Phân tích âm thanh** (trong Chi tiết bài hát) hoặc **Phân tích phổ âm** (menu `...`) | Mở trình phân tích trên Glass UI, chạy nền không đơ UI, hiển thị tiến trình thực. |
| 09 | **ASA** | Kiểm tra **Spectrogram**, **Frequency Spectrum**, **Waveform** trên FLAC, ALAC, WAV | Cả 3 tab vẽ biểu đồ thực từ file gốc, trục tần số 0..Nyquist kHz & thời gian chính xác, có hover đọc Hz/giây. |
| 10 | **ASA** | Thử Zoom/Pan, đổi kênh (`Combined`/`Left`/`Right`), đổi `FFT` (1024..8192), Log/Linear Hz | Biểu đồ cập nhật đúng theo cấu hình, mở lại bài đã phân tích đọc từ cache tức thì. |
| 11 | **ASA** | Phân tích phổ âm trong lúc đang phát nhạc + bấm **Hủy** giữa chừng | Nhạc đang phát không bị giật/ngắt; hủy phân tích dừng sạch không crash. |
| 12 | **FIX4** | Phát lại FLAC 24/44.1, ALAC, WAV, Artwork, Focus Vinyl, Radial Lyrics, EQ, Minimize/Restore, Đóng app | Toàn bộ hành trình FIX4 hoạt động ổn định, không có tiến trình mồ côi khi đóng. |
