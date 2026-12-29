# NỐT 2.0 — M05–M06 Physical UAT Checklist (Honor X9e Pro + Windows PC)

> Trạng thái tự động trên máy ảo & Windows PC đã **TECHNICAL PASS**. Các hạng mục dưới đây cần Product Owner xác minh trên **Honor X9e Pro** và mạng Wi-Fi/Router thực tế để đóng Gate cuối cùng.

| ID | Hạng mục kiểm thử vật lý | Cách kiểm tra | Kết quả kỳ vọng | Trạng thái |
|---|---|---|---|---|
| PUAT-01 | R01 — Không reconnect lặp sau ngắt chủ động | Kết nối Host → nhấn **Ngắt kết nối** → quay lại NỐT Connect → kết nối lại → phát nhạc → chuyển tab/màn hình | Không tự reconnect sau khi ngắt; kết nối lại chỉ 1 lần, không nhấp nháy trạng thái | `PHYSICAL_PENDING` |
| PUAT-02 | R02 & R05 — Windows Static Waveform & Live Spectrum | Phát FLAC/ALAC trên Windows (Local & Standard/Focus/Orbital + Floating Player + NỐT Mini) | Waveform tĩnh có biên độ rõ, không phẳng; phổ âm động nhảy theo nhạc | `PHYSICAL_PENDING` |
| PUAT-03 | R03 & R09 — Android Focus Vinyl (Lyrics + Phổ âm + Kích thước đĩa) | Mở Focus Vinyl → bật/tắt Lyrics nhiều lần khi nhạc đang chạy | Kích thước & vị trí đĩa giữ nguyên; phổ âm ôm đều mép dưới vòng đĩa, không biến mất khi mở Lyrics | `PHYSICAL_PENDING` |
| PUAT-04 | R10 — Orbital 360° | Mở Orbital trên Windows & Android với đoạn nhạc nhỏ/lớn/lặng | Vòng 360° phản ứng rõ theo nhạc (không cao đều như vòng tròn phẳng) | `PHYSICAL_PENDING` |
| PUAT-05 | R06 & R07 — Android Home & MiniPlayer | Mở Home (mới vào app) & phát nhạc thu nhỏ xuống MiniPlayer | Thấy ngay nhạc/Mix ở màn hình đầu; MiniPlayer dùng Static Waveform, không còn dải cột tròn động ở đáy | `PHYSICAL_PENDING` |
| PUAT-06 | R08 — Standard Now Playing Portrait & Landscape | Xoay dọc và ngang trên Honor X9e Pro | Portrait gọn gàng không khoảng trống chết; Landscape chia 2 cột, không mất nút | `PHYSICAL_PENDING` |
| PUAT-07 | R11 — Dynamic Album Theme (Ảnh bìa trắng đen) | Phát bài có ảnh bìa xám/trắng đen (Local & Host) | Theme chuyển sang xám/trung tính, không bị ám xanh dương; đổi bài màu không nháy xanh/tím | `PHYSICAL_PENDING` |
| PUAT-08 | `NET-12` / 2h Soak / 30× Lock-Unlock | Nghe liên tục 2 giờ, khóa/mở màn hình 30 lần, reconnect sau 24 giờ thực tế | Không rớt stream bất thường, không ANR, không tạo thiết bị trùng trên Host | `NOT_RUN` (`PHYSICAL_PENDING`) |
