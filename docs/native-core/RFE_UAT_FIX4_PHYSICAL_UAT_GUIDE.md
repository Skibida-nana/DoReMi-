# NRC-14 — RFE-UAT-FIX4 Physical UAT Guide (Dành cho Product Owner)

**Ứng dụng kiểm thử:** `qa\packaged\nrc14-tauri-uat-fix4\NOT NRC-14 Tauri UAT FIX4 Experimental.exe`  
**Thư mục dữ liệu cô lập:** `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix4\` (CSDL `fix4-library.db`)  
**Lệnh khởi chạy trực tiếp (PowerShell):**
```powershell
& "g:\Source code DoReMi\qa\packaged\nrc14-tauri-uat-fix4\NOT NRC-14 Tauri UAT FIX4 Experimental.exe"
```

---

## 17 kịch bản nghiệm thu vật lý trọng tâm

| STT | Kịch bản | Thao tác thực hiện | Kết quả mong đợi |
| :--- | :--- | :--- | :--- |
| 01 | **Khởi động FIX4** | Mở `NOT NRC-14 Tauri UAT FIX4 Experimental.exe` | Giao diện kính mờ FIX1 nguyên vẹn; nạp sẵn thư viện từ `fix3-library.db`/`fix2-library.db` (chỉ-đọc, không sửa DB cũ). |
| 02 | **Import FLAC & ALAC** | Bấm **Thêm nhạc** / **Thêm file nhạc lẻ** / **Thêm thư mục nhạc** | Hộp thoại Explorer mở bình thường, thêm được bài hát mới và giữ nguyên bản cũ. |
| 03 | **Phát bài `I Didn't Change My Number` (FLAC 24/44.1)** | Bấm phát bài FLAC 24-bit/44.1kHz từng báo `ERR_MEDIA_FORMAT_UNSUPPORTED` | Không còn lỗi `mediaError.code=4`; nhạc phát ra loa mượt mà. |
| 04 | **Phát bài `xương rồng (intro)` (ALAC/M4A)** | Bấm phát bài ALAC từng báo `ERR_FILE_MISSING` | Tự chuẩn bị PCM WAV lossless và phát ra loa mượt mà. |
| 05 | **Phát thêm FLAC 24-bit (48/96 kHz)** | Phát thêm bài FLAC 24-bit khác | Phát ổn định, thanh tiến trình chạy thực tế. |
| 06 | **Phát ALAC khác** | Phát 1 bài ALAC 16-bit/44.1kHz hoặc 24-bit/48kHz | Phát bình thường, không giật/cắt đầu cuối. |
| 07 | **Phát WAV** | Phát 1 bài `.wav` | Phát bình thường, đúng thời lượng. |
| 08 | **Hiển thị Artwork** | Kiểm tra ảnh bìa tại Thư viện, Home, Playback Bar, Now Playing, Focus Vinyl, Queue | Ảnh bìa nhúng hiển thị rõ nét (`http://lossless-media.localhost/artwork/...`), đổi đúng theo từng bài. |
| 09 | **Metadata chính xác** | Kiểm tra tiêu đề, nghệ sĩ, album, sample rate, bit depth | Hiển thị đúng tag gốc và Unicode tiếng Việt. |
| 10 | **Play / Pause / Seek** | Bấm Pause, Resume, kéo thanh tiến trình nhiều lần | Tạm dừng tức thì, tua mượt không lỗi Range 206. |
| 11 | **Chuyển bài Next / Previous liên tiếp** | Bấm Next/Prev liên tục giữa FLAC, ALAC, WAV | Không phát chồng âm thanh cũ, đổi artwork & tiêu đề đúng bài mới nhất. |
| 12 | **EQ & Playback Controls** | Thử Volume, Mute, Graphic/Parametric EQ trong WebAudio | Âm lượng và EQ phản hồi bình thường, không rè/crash. |
| 13 | **Focus Vinyl** | Bật chế độ Focus Vinyl khi đang phát | Đĩa xoay mượt với đúng artwork, kim đọc nằm đúng rãnh, tiến trình chạy đều. |
| 14 | **Radial Lyrics** | Phát bài có file `.lrc` sidecar cùng tên trong Focus Vinyl | Lời bài hát hiện đúng, highlight đúng câu theo thời gian phát. |
| 15 | **Minimize / Restore** | Thu nhỏ cửa sổ rồi mở lại khi đang phát | Nhạc không ngắt, giao diện phục hồi bình thường. |
| 16 | **Bền vững sau khởi động lại** | Đóng app hoàn toàn rồi mở lại | Thư viện, artwork cache và bài hát còn nguyên, phát lại ngay. |
| 17 | **Đóng ứng dụng bình thường** | Bấm nút `X` đóng cửa sổ, kiểm tra Task Manager | Không còn tiến trình `NOT NRC-14 Tauri UAT FIX4 Experimental.exe` hay WebView2 mồ côi. |
