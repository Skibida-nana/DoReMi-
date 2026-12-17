# ECU UAT-FINAL — Checklist Kiểm thử Vật lý Hợp nhất (NỐT v1.2.0)

> **Tệp thực thi kiểm thử:** `G:\NOT_WINDOWS_V1.2.0_ECU\qa\packaged\ecu19-final-uat\win-unpacked\NOT-ECU-QA.exe`
> **Lưu ý:** Toàn bộ các mục dưới đây đang ở trạng thái `[NOT_RUN]`. Hướng dẫn thiết lập Google Cloud xem tại [ECU_GOOGLE_DRIVE_OWNER_SETUP_VI.md](file:///G:/NOT_WINDOWS_V1.2.0_ECU/docs/ECU/ECU_GOOGLE_DRIVE_OWNER_SETUP_VI.md).

## A — Khởi động, Thương hiệu & Cô lập
- [NOT_RUN] A01 — Mở `NOT-ECU-QA.exe` thành công, không lỗi JS, hiển thị đúng tên/biểu tượng NỐT và giữ nguyên Stable (`%APPDATA%\Lossless Player`) độc lập với `%APPDATA%\NOT-ECU-QA`.

## B — Thư viện Cục bộ
- [NOT_RUN] B01 — Nhập nhạc, tìm kiếm tiếng Việt không dấu, xem Album/Nghệ sĩ, Yêu thích và liên kết lại tệp thiếu hoạt động bình thường.

## C — Âm thanh Chất lượng cao
- [NOT_RUN] C01 — Phát FLAC 16/44.1, 24/96, 24/192 (nếu DAC hỗ trợ), ALAC, WAV qua Native Rust / WASAPI Shared / WASAPI Exclusive, Graphic & Parametric EQ, chuyển thiết bị và tua (seek) ổn định.

## D — LAN & Remote HTTPS
- [NOT_RUN] D01 — Kết nối Host/Client, tạo mã QR, phát nhạc qua mạng và khôi phục khi rớt mạng tạm thời hoạt động đúng (cần 2 thiết bị).

## E — Xác thực Google Drive (Cần tài khoản Google thực)
- [NOT_RUN] E01 — Vào **Cài đặt → Thư viện → Google Drive**, nhập tệp OAuth Client JSON, bấm **Kết nối Google Drive**, hoàn tất cấp quyền trên trình duyệt và thấy trạng thái `connected`.
- [NOT_RUN] E02 — Khởi động lại ứng dụng giữ nguyên phiên đăng nhập; bấm **Ngắt kết nối** thu hồi token sạch sẽ.

## F — Thư viện Google Drive (Cần tài khoản Google thực)
- [NOT_RUN] F01 — Thêm Folder ID nhạc, bấm **Quét thư mục**, kiểm tra lập chỉ mục thư mục lồng nhau, metadata và xử lý tệp đổi tên/xóa.

## G — Phát nhạc Google Drive (Cần tài khoản Google thực)
- [NOT_RUN] G01 — Phát trực tiếp FLAC/ALAC/WAV từ Google Drive không cần tải tay; tua (seek), chuyển bài nhanh, tạm dừng/phát tiếp và khôi phục khi mạng chập chờn hoạt động ổn định.

## H — Cache & Nhạc Offline
- [NOT_RUN] H01 — Tải Offline bài hát Google Drive, tắt mạng để kiểm tra phát lại bản Offline; kiểm tra bộ đếm dung lượng Cache tạm / Offline và nút **Xóa cache tạm** không xóa mất bài đã ghim Offline.

## I — Trải nghiệm Hợp nhất
- [NOT_RUN] I01 — Chọn nguồn `Tất cả nguồn` và `Google Drive` trong Thư viện/Tìm kiếm; trộn bài Local + Cloud vào Queue, Play Next, Playlist, Shuffle, Repeat, Mini Player và Session Restore.

## J — Lịch sử nghe & Quyền riêng tư
- [NOT_RUN] J01 — Kiểm tra lịch sử nghe ghi nhận đúng nguồn `local`, `lan`, `remote-https`, `gdrive`, trừ đúng thời gian pause/seek; bật Private Listening không ghi thêm sự kiện.

## K — NỐT Recap
- [NOT_RUN] K01 — Mở **Thống kê → NỐT Recap**, kiểm tra các kỳ (Tháng/Quý/Năm/Tùy chỉnh/All-time), Audiophile Recap hiển thị tỷ lệ nguồn `gdrive`, tạo Smart Playlist, lưu Archive và xuất PNG (`9:16`, `1:1`, `16:9`), JSON, CSV.

## L — An toàn Dữ liệu
- [NOT_RUN] L01 — Xác nhận toàn bộ cài đặt, playlist, yêu thích, lịch sử nghe v11 và Recap archives cũ vẫn nguyên vẹn sau nâng cấp SQLite v12.

## M — Hiệu năng & Độ ổn định
- [NOT_RUN] M01 — Phát nhạc liên tục trong khi quét thư mục Cloud, tạo Recap và xuất ảnh PNG không bị giật/rớt âm thanh.

## N — Bảo vệ Giao diện Chức năng
- [NOT_RUN] N01 — Focus Vinyl (đĩa than, tonearm, radial lyrics `ADR-057`), Editorial 7-card Gallery, Theme/Accent và Motion settings vẫn giữ nguyên đúng thiết kế.
