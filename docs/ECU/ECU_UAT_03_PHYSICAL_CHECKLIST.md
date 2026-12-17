# ECU UAT-03 — Physical Acceptance Checklist (NỐT Recap: ECU-08 through ECU-11)

> **Trạng thái hiện tại:** Toàn bộ các hạng mục dưới đây là `[NOT_RUN]`, chờ Chủ dự án kiểm tra thực tế trên `G:\NOT_WINDOWS_V1.2.0_ECU\qa\packaged\ecu11-uat03\win-unpacked\NOT-ECU-QA.exe`.

## A — Khởi động & Bảo toàn Dữ liệu
- [NOT_RUN] A01 — Mở `NOT-ECU-QA.exe` thành công, không lỗi JS khi khởi động.
- [NOT_RUN] A02 — Ứng dụng Windows Stable (`v1.1.0`) và `%APPDATA%\Lossless Player` giữ nguyên độc lập.
- [NOT_RUN] A03 — Lịch sử nghe, playlist và cài đặt hiện có trong `%APPDATA%\NOT-ECU-QA` được giữ nguyên.

## B — Độ chính xác Thống kê (ECU-08)
- [NOT_RUN] B01 — Tổng thời lượng nghe và số lượt nghe hợp lệ (qualified plays) khớp với lịch sử đã phát.
- [NOT_RUN] B02 — Top Tracks, Top Artists, Top Albums, Top Genres hiển thị đúng thứ tự.
- [NOT_RUN] B03 — Chuỗi ngày nghe liên tiếp (streak) và phân bổ giờ nghe khớp thực tế.
- [NOT_RUN] B04 — Phạm vi dữ liệu (ngày đầu–cuối) và ghi chú thiếu metadata/mood hiển thị trung thực.

## C — Các Kỳ Recap (ECU-09)
- [NOT_RUN] C01 — Chuyển đổi mượt giữa Recap Tháng, Quý, Năm (kể cả Từ đầu năm), Tùy chỉnh ngày và Toàn thời gian.
- [NOT_RUN] C02 — Khi chưa có dữ liệu ở một kỳ, hiển thị trạng thái trống trung thực và nút Xem thử dữ liệu mẫu (không ghi DB).

## D — Trải nghiệm NỐT Recap (ECU-10)
- [NOT_RUN] D01 — Mở tab `NỐT Recap` trong trang Thống kê hoạt động bình thường.
- [NOT_RUN] D02 — Thẻ Cover, Thẻ số liệu lớn, Top Tracks, Top Artists, Top Albums, Top Genres, Audiophile Recap và Summary hiển thị đúng tỷ lệ 9:16, chữ tiếng Việt rõ nét, không mất dấu.
- [NOT_RUN] D03 — Điều hướng Story bằng nút Trước/Tiếp, thanh tiến độ và phím mũi tên Trái/Phải hoạt động tốt khi thay đổi kích thước cửa sổ.
- [NOT_RUN] D04 — Nhạc đang phát không bị ngắt khi mở hoặc chuyển thẻ Recap.

## E — Audiophile Recap
- [NOT_RUN] E01 — Tách bạch đúng Lossless / Lossy / Chưa rõ, Hi-Res (>48kHz hoặc >16-bit), Nguồn phát (Local/LAN/Remote) và trạng thái Bit-Perfect xác minh.

## F — Smart Playlists (ECU-11)
- [NOT_RUN] F01 — Tạo thành công playlist từ Recap (`Top Bài Hát`, `Top 100`, `High-Fidelity`, `Your Soundtrack`) và phát nhạc bình thường.
- [NOT_RUN] F02 — Playlist do người dùng tự tạo trước đó không bị ghi đè.

## G — Kho lưu trữ (Archive)
- [NOT_RUN] G01 — Lưu bản chụp Recap vào Kho lưu trữ, mở lại bản lưu cũ sau khi khởi động lại ứng dụng, và xóa bản lưu có bước xác nhận.

## H — Xuất tệp (Export)
- [NOT_RUN] H01 — Xuất ảnh PNG ở cả 3 tỷ lệ `9:16 (1080×1920)`, `1:1 (1080×1080)`, `16:9 (1920×1080)` đúng kích thước, đúng ảnh bìa và chữ tiếng Việt.
- [NOT_RUN] H02 — Xuất tệp JSON và CSV mở được bằng UTF-8 tiếng Việt; hủy hộp thoại Save không báo lỗi.

## I — Quyền riêng tư
- [NOT_RUN] I01 — Bật Private Listening không ghi thêm sự kiện vào Recap; không rò rỉ đường dẫn nhạy cảm trong tệp xuất mặc định.

## J — Chức năng Được bảo vệ
- [NOT_RUN] J01 — Phát nhạc Local/LAN/Remote HTTPS, Native Rust, WASAPI Shared/Exclusive, EQ, Queue, Shuffle, Repeat, Focus Vinyl và Editorial Gallery vẫn hoạt động ổn định.
