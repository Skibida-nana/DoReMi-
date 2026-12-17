# ECU UAT-02 — Physical Acceptance Checklist (Cumulative ECU-02 through ECU-07)

> **Trạng thái hiện tại:** Toàn bộ các hạng mục kiểm thử vật lý dưới đây là `[NOT_RUN]` và chờ Chủ dự án kiểm tra thực tế trên bản dựng đóng gói độc lập `G:\NOT_WINDOWS_V1.2.0_ECU\qa\packaged\ecu07-uat02\win-unpacked\NOT-ECU-QA.exe`.

## Nhóm A — Khởi động, Cô lập & Bản dựng Đóng gói
- [NOT_RUN] A01 — Mở `NOT-ECU-QA.exe` thành công không lỗi `MODULE_NOT_FOUND` hay crash Main Process.
- [NOT_RUN] A02 — Dữ liệu QA cô lập tại `%APPDATA%\NOT-ECU-QA`; ứng dụng Stable (`v1.1.0`) và `%APPDATA%\Lossless Player` hoàn toàn nguyên vẹn.
- [NOT_RUN] A03 — Mở song song không xung đột single-instance với Stable.

## Nhóm B — Điều hướng & Chuyển cảnh (ECU-05)
- [NOT_RUN] B01 — Chuyển trang (`Home`, `Library`, `Playlists`, `Search`, `Profile`, `Settings`, `Server`, `Statistics`) mượt, không giật, không chớp nền trắng/đen.
- [NOT_RUN] B02 — Bấm chuyển trang liên tục nhanh có thể ngắt ngang tức thì, không kẹt trang hay phát sinh màn hình trùng lặp.
- [NOT_RUN] B03 — Nhạc đang phát, hàng đợi và đồng bộ lyrics không bị reset khi chuyển trang.
- [NOT_RUN] B04 — Sidebar ẩn/hiện mượt ở Now Playing / Focus Vinyl, điều hướng bàn phím (`Alt+M`, Tab) hoạt động bình thường.
- [NOT_RUN] B05 — `CustomSelect` (ngôn ngữ, nguồn thư viện, sắp xếp, thiết bị phát) và menu ngữ cảnh bài hát mở/đóng mượt, `Escape` và click ngoài đóng sạch không để lại lớp chặn chuột.
- [NOT_RUN] B06 — Hộp thoại (`PlaylistPickerModal`, `TrackMetadataModal`, `LibrarySourcesAndMissingModal`, `AudioSpectrumAnalyzerModal`) mở/đóng mượt, giữ đúng layer và focus.
- [NOT_RUN] B07 — Ngăn kéo `QueueDrawer` trượt vào/ra mượt; đóng nhanh không để lại màn mờ chặn thao tác.
- [NOT_RUN] B08 — Đổi Theme Sáng/Tối, màu nhấn (Accent) và ảnh nền tùy chỉnh (Custom Background) chuyển mượt; ảnh nền mới nạp xong mới chuyển cảnh, lỗi ảnh giữ lại nền cũ.
- [NOT_RUN] B09 — Toast thông báo xuất hiện gọn, không che khuất điều khiển chính và tự biến mất sạch.

## Nhóm C — Trải nghiệm Trình phát (ECU-06)
- [NOT_RUN] C01 — Chuyển bài (Next/Previous) có crossfade ảnh bìa mượt ở Mini Player và bảng thông tin Now Playing; bấm Next liên tục lấy ảnh bài cuối cùng (latest-wins).
- [NOT_RUN] C02 — Tên bài hát & nghệ sĩ chuyển mượt khi đổi bài, không giật bố cục (layout shift) giữa tên ngắn và tên dài.
- [NOT_RUN] C03 — Focus Vinyl giữ nguyên 100% bố cục đĩa than, cần gạt (tonearm), tốc độ xoay `1.8s` và vòng cung lyrics gốc (`ADR-057`).
- [NOT_RUN] C04 — Nhấn vào dòng lyrics để tua (seek) và tự động cuộn mượt ở chế độ Standard Now Playing.
- [NOT_RUN] C05 — Mini Player xuất hiện/ẩn mượt khi ra vào màn hình Now Playing.

## Nhóm D — Adaptive Motion Engine & Khả năng tiếp cận (ECU-07)
- [NOT_RUN] D01 — Trong `Profile -> Chuyển động (NỐT Motion)`, chuyển đổi 5 chế độ (`Auto`, `Full`, `Balanced`, `Lite`, `Reduced`) có hiệu lực tức thì và hiển thị đúng huy hiệu `Đang áp dụng: ...`.
- [NOT_RUN] D02 — Chế độ `Reduced` tắt toàn bộ hiệu ứng dịch chuyển/phóng to, chuyển trang & mở menu tức thì (`0ms`).
- [NOT_RUN] D03 — Khi thu nhỏ / ẩn cửa sổ (`minimized` / `hidden`), CPU/GPU giảm xuống mức nền; khi mở lại cửa sổ, đĩa than và giao diện đồng bộ sạch không giật.

## Nhóm E — Hồi quy Lịch sử nghe & Âm thanh (ECU-02)
- [NOT_RUN] E01 — Phát nhạc Local / LAN / Remote HTTPS ghi nhận đúng `listening_events` vào SQLite v11 (`NOT-ECU-QA`), trừ đúng thời gian tạm dừng và tua (seek).
- [NOT_RUN] E02 — Bật `Private Listening` không ghi thêm lịch sử mới; tắt đi tiếp tục ghi bình thường.
- [NOT_RUN] E03 — Phát FLAC 16/24-bit, ALAC, WAV qua WASAPI Shared / Exclusive ổn định, không rớt frame âm thanh khi chuyển cảnh hoặc mở hộp thoại.
