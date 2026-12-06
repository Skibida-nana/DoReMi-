# NRC-04 · Hướng dẫn Physical UAT (Windows Native Audio & Bit-perfect)

Tài liệu này chỉ liệt kê các phép thử **bắt buộc trên phần cứng vật lý** (loa tích hợp, tai nghe dây, USB DAC, Bluetooth, thao tác rút/cắm thiết bị và chạy ngâm dài) mà môi trường lab tự động không thể thay thế. Các bài kiểm tra logic, PCM SHA-256 parity, crash isolation, queue và UI layout đã được tự động hóa riêng.

> **Nguyên tắc trung thực:** Không xác nhận `HARDWARE_BIT_PERFECT_VERIFIED` chỉ dựa vào việc DAC hiển thị đúng sample rate hay WASAPI Exclusive đang bật. Chỉ đánh dấu `HARDWARE_OUTPUT_VERIFIED` khi có bằng chứng đo đầu ra số vật lý (S/PDIF / digital loopback capture / hardware bit-perfect test) khớp 100%; nếu chưa có thiết bị đo số, giữ trạng thái **`Exclusive — Format Matched`** (`HARDWARE_OUTPUT_NOT_VERIFIED`).

---

## 1. Điều kiện chuẩn bị
- Bản build thử nghiệm NRC-04 (`qa/packaged/nrc04/`, mặc định Native Audio **TẮT**).
- Danh sách file test tối thiểu:
  - FLAC `16-bit / 44.1 kHz`
  - FLAC `24-bit / 96 kHz`
  - FLAC `24-bit / 192 kHz`
  - ALAC `.m4a` `16-bit / 44.1 kHz` & `24-bit / 96 kHz`
  - WAV `16-bit / 44.1 kHz` & `24-bit / 96 kHz`
  - Một file định dạng không thuộc P0 (ví dụ MP3 / AAC / Opus) để xác nhận fallback sang Existing Engine.

---

## 2. Ma trận UAT phần cứng

| ID | Kịch bản | Thiết bị | Kỳ vọng | Trạng thái |
|---|---|---|---|---|
| `UAT-N01` | Kích hoạt Experimental Native Audio (Shared Mode) | Loa / Tai nghe mặc định | Phát nhạc mượt, không giật/nổ tiếng, Progress/Focus Vinyl/Radial Lyrics/Mini Player đồng bộ đúng. | `PENDING_PHYSICAL_UAT` |
| `UAT-N02` | Chuyển đổi Engine (`Existing ↔ Native`) khi đang phát & đang Pause | Loa mặc định | Đang phát: giữ bài và vị trí, không phát 2 luồng chồng nhau. Đang Pause: **không** tự phát nhạc sau khi đổi engine. | `PENDING_PHYSICAL_UAT` |
| `UAT-N03` | Đổi Default Output Device trên Windows khi đang phát (Shared Mode) | Loa ↔ Tai nghe dây | Tự phục hồi / chuyển endpoint an toàn, không crash, không kẹt UI. | `PENDING_PHYSICAL_UAT` |
| `UAT-N04` | Rút nóng USB DAC giữa bài (`Hotplug Unplug`) | USB DAC | Phát hiện `AUDCLNT_E_DEVICE_INVALIDATED`, dừng hoặc fallback sạch theo chính sách, thông báo rõ lý do, không treo app. | `PENDING_PHYSICAL_UAT` |
| `UAT-N05` | Cắm lại USB DAC & chọn lại thiết bị | USB DAC | Danh sách thiết bị trong Cài đặt → Âm thanh cập nhật đúng, phát lại bình thường. | `PENDING_PHYSICAL_UAT` |
| `UAT-N06` | WASAPI Exclusive Mode + Pure Audio trên USB DAC | USB DAC | Khớp exact format (`44.1` / `96` / `192 kHz`), DAC hiển thị đúng sample rate chuyển theo bài; Signal Path báo **`Exclusive — Format Matched`** (hoặc `HARDWARE_OUTPUT_NOT_VERIFIED` nếu chưa đo số). | `PENDING_PHYSICAL_UAT` |
| `UAT-N07` | Thiết bị đang bị ứng dụng khác chiếm Exclusive (`Device Busy`) | USB DAC / Loa | Trả về trạng thái lỗi rõ ràng hoặc fallback sang Shared Mode theo cấu hình; không gắn nhãn Exclusive/Bit-perfect giả. | `PENDING_PHYSICAL_UAT` |
| `UAT-N08` | Chuyển bài khác sample rate liên tiếp (`44.1 → 96 → 192 → 44.1 kHz`) ở Exclusive Mode | USB DAC | Tái thương lượng format sạch giữa các bài, không rớt tiếng đầu bài, không nổ pop/click. | `PENDING_PHYSICAL_UAT` |
| `UAT-N09` | Bluetooth Audio (A2DP) | Tai nghe Bluetooth | Shared Mode phát ổn định; nếu thử Exclusive/Pure Audio không tương thích thì fallback trung thực và **không** báo Bit-perfect. | `PENDING_PHYSICAL_UAT` |
| `UAT-N10` | Xung đột Pure Audio với EQ / ReplayGain / Fade | Loa / USB DAC | Hệ thống cảnh báo rõ xung đột và không giữ nhãn Pure Audio / Bit-perfect khi có xử lý tín hiệu phần mềm. | `PENDING_PHYSICAL_UAT` |
| `UAT-N11` | Focus Vinyl + Radial Lyrics + Mini Player khi phát Native | Màn hình chính | Đĩa than quay mượt, cần kim đúng trạng thái, Lyrics đa dòng không chồng chéo, Seek từ vòng cung Vinyl / PlaybackBar chính xác. | `PENDING_PHYSICAL_UAT` |
| `UAT-N12` | Minimize / Background / Sleep → Resume | Laptop Windows 8 GB | Phát nền/thu nhỏ không đứt quãng; sau Sleep → Resume không tự phát nếu đang Pause, không tăng RAM bất thường. | `PENDING_PHYSICAL_UAT` |
| `UAT-N13` | Long Playback Soak (≥ 60 phút Hi-Res) | Laptop Windows 8 GB / Desktop | `0` underrun nghiêm trọng, `0` leak tiến trình, RAM ổn định, tắt app dọn sạch Utility Process. | `PENDING_PHYSICAL_UAT` |
