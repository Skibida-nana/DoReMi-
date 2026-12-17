# ECU_UAT_01_PHYSICAL_CHECKLIST.md — Checklist Physical UAT Hợp Nhất (ECU-02 + ECU-02-FIX1 + ECU-03 + ECU-04)

- **Bản dựng kiểm tra:** `G:\NOT_WINDOWS_V1.2.0_ECU\qa\packaged\ecu04-uat01\win-unpacked\NOT-ECU-QA.exe`
- **SHA-256:** `C5E75A6AF4680CE2B12D8BC5969397D457B95B7A844A52DFC98453309EB10228`
- **Thư mục dữ liệu QA cô lập:** `%APPDATA%\NOT-ECU-QA`
- **Cách kiểm tra Lịch sử nghe:** Mở `NOT-ECU-QA.exe` → **Cài đặt → Dữ liệu & quyền riêng tư → Chẩn đoán Lịch sử nghe (ECU-02 QA)** → bấm **Làm mới**.
- **Cách kiểm tra Chuyển động:** Vào **Hồ sơ (Cá nhân hóa) → Chuyển động (NỐT Motion)** → chọn lần lượt `Tự động` / `Đầy đủ` / `Cân bằng` / `Nhẹ` / `Giảm chuyển động`.

## A — Khởi động bản đóng gói & Cô lập
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Mở `NOT-ECU-QA.exe` trực tiếp: không lỗi JS, không thiếu module (`dijkstrajs`), hiện cửa sổ chính bình thường.
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Đúng nhận diện NỐT; bản Stable `v1.1.0` vẫn mở & dùng bình thường với dữ liệu riêng `%APPDATA%\Lossless Player`.
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Khởi động lại `NOT-ECU-QA.exe` vẫn giữ lịch sử & cài đặt QA riêng tại `%APPDATA%\NOT-ECU-QA`.

## B — Lịch sử nghe (Listening History)
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Phát nhạc Local > 30s → Pause → Resume → Tua tới/lui → Chuyển bài → kiểm tra Chẩn đoán: đúng thời lượng thực (không tính Pause/Seek), `Qualified`, `Final`.
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Phát lặp lại (`Repeat One`) tạo sự kiện riêng không ghi đè mất lượt trước; khởi động lại app vẫn còn lịch sử.

## C — Âm thanh High-Fidelity
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Phát FLAC 16/44.1, 24/96, 24/192 (nếu DAC hỗ trợ), ALAC, WAV, WASAPI Shared/Exclusive, EQ, đổi thiết bị phát; thông tin chất lượng nguồn & đầu ra hiển thị trung thực.

## D — LAN & Remote HTTPS
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Phát qua LAN & Remote HTTPS, tạo mã QR bình thường, đúng `sourceType` (`lan`/`remote-https`), ngắt mạng tạm thời không cộng thời gian buffering, không nhân đôi sự kiện.

## E — Nghe riêng tư (Private Listening)
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Bật **Nghe riêng tư (Private Listening)** → phát > 30s → bấm **Làm mới** ở Chẩn đoán: không ghi thêm sự kiện; tắt đi → ghi nhận lại bình thường; khởi động lại vẫn giữ trạng thái.

## F — Motion Foundation (ECU-03)
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Thử cả 5 chế độ (`Auto`, `Full`, `Balanced`, `Lite`, `Reduced`), thu nhỏ/khôi phục cửa sổ, đổi Theme Dark/Light, Accent, nền tùy chỉnh, Glass UI; khởi động lại vẫn nhớ chế độ Motion.

## G — Micro-interactions (ECU-04)
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Kiểm tra phản hồi nhấn/hover/focus trên nút chính, icon button, Play/Pause, Next/Prev, Shuffle/Repeat, Yêu thích, Toggle, Slider âm lượng/tua, Card Album/Artist, ô Tìm kiếm, thao tác Queue khi bấm nhanh liên tục.

## H — Giao diện & Tính năng được Bảo vệ
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Focus Vinyl (đĩa than, cần kim, lời vòng cung, ảnh bìa), Editorial Gallery 7 thẻ, Mini Player, tiếng Việt Unicode nguyên vẹn 100%.

## I — Hiệu năng & Độ ổn định
- [ ] (`PASS` / `FAIL` / `NOT_RUN`) Không trễ thao tác, không khựng/kẹt animation, không gián đoạn âm thanh khi thao tác UI, đóng app khi đang phát nhạc rồi mở lại vẫn lưu đoạn nghe cuối.
