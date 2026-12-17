# ECU_02_PHYSICAL_UAT.md — Checklist Physical UAT cho Product Owner

## Cách kiểm tra Lịch sử nghe QA nhanh (Không cần mở SQLite thủ công)
1. Mở ứng dụng **NỐT ECU QA** (`qa\packaged\ecu02-qa\win-unpacked\NOT-ECU-QA.exe`).
2. Vào **Cài đặt → Dữ liệu & quyền riêng tư → Chẩn đoán Lịch sử nghe (ECU-02 QA)** → bấm **Làm mới**.
3. Kiểm tra tổng số sự kiện, chế độ `Private Listening`, và từng dòng sự kiện (tên bài, nguồn `local`/`lan`/`remote-https`, engine `webaudio`/`native`, thời lượng thực, `Qualified`/`Partial`, `Final`/`Open`, `Bit-Perfect: Unverified`).

## A. Cài đặt & Cô lập dữ liệu
- [ ] Chạy `NOT-ECU-QA.exe` không ghi đè bản Stable (`NỐT v1.1.0`).
- [ ] Thư mục dữ liệu QA nằm riêng tại `%APPDATA%\NOT-ECU-QA` (không chạm `%APPDATA%\Lossless Player`).
- [ ] Mở lại Stable v1.1.0 xác nhận thư viện & cài đặt cũ nguyên vẹn.
- [ ] Khởi động lại `NOT-ECU-QA.exe` xác nhận giữ nguyên lịch sử QA riêng.

## B. Lịch sử nghe Local
- [ ] Phát 1 bài > 30 giây → Pause → Resume → Tua tới/lui → Chuyển bài.
- [ ] Xác nhận trong Chẩn đoán: thời lượng thực không cộng thời gian Pause/Seek, trạng thái `Qualified` & `Final`.
- [ ] Khởi động lại app → xác nhận sự kiện vẫn còn.

## C. Native Audio (nếu bật `--nrc04-native-audio` / `--nrc15a`)
- [ ] Phát FLAC 16/44.1, 24/96, 24/192 (nếu DAC hỗ trợ), thử WASAPI Shared / Exclusive / đổi thiết bị.
- [ ] Xác nhận không sinh bản ghi trùng lặp và trạng thái `Bit-Perfect` báo trung thực (`Unverified` khi chưa có xác thực phần cứng).

## D. LAN & Remote HTTPS
- [ ] Nghe 1 bài qua LAN và 1 bài qua Remote HTTPS.
- [ ] Xác nhận đúng `sourceType` (`lan` / `remote-https`), ngắt mạng tạm thời không cộng thời gian buffering, không nhân đôi sự kiện.

## E. Nghe riêng tư (Private Listening)
- [ ] Bật **Nghe riêng tư (Private Listening)** trong **Cài đặt → Dữ liệu & quyền riêng tư**.
- [ ] Phát nhạc > 30 giây → bấm **Làm mới** ở Chẩn đoán → xác nhận không có sự kiện mới nào được ghi.
- [ ] Tắt **Nghe riêng tư** → phát bài mới → xác nhận ghi nhận hoạt động trở lại bình thường.

## F. Bảo toàn UI & Tính năng
- [ ] Kiểm tra Focus Vinyl, Radial Lyrics, Editorial Gallery 7 thẻ, Mini Player, Queue, Shuffle, Repeat, Theme, Background, tiếng Việt Unicode, icon ứng dụng.

## G. Đóng ứng dụng & Phiên khôi phục
- [ ] Đóng app ngay sau khi phát nhạc một đoạn ngắn → mở lại → kiểm tra dữ liệu vẫn còn và phiên khôi phục ở trạng thái Paused không tự tăng thời lượng nghe.
