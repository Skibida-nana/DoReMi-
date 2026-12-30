# NOT_M06_M07_OWNER_UAT — Checklist Nghiệm Thu Tổng Hợp (Windows + Android)

> [!NOTE]
> Toàn bộ các mục dưới đây đang ở trạng thái `NOT_RUN` chờ Product Owner kiểm tra thực tế trên Windows và điện thoại **Honor X9e Pro**.

## A. Android Experience (Honor X9e Pro)
- [NOT_RUN] Lyrics sạch Enhanced LRC, không còn `<03:13.136>` hay `v1:`
- [NOT_RUN] Lyrics không đè lên tên bài/ca sĩ/controls trong Focus Vinyl & Orbital
- [NOT_RUN] Active lyric tự căn giữa khi phát, seek, đổi bài
- [NOT_RUN] Bấm Lyrics / Up Next liên tục không đơ cảm ứng
- [NOT_RUN] Bấm Lyrics / Up Next không làm thời gian phát giật lùi
- [NOT_RUN] Vuốt ngang chuyển 3 chế độ mượt, không nháy đen
- [NOT_RUN] Vuốt xuống thoát Now Playing về đúng màn hình trước, không nháy đen, không reload lại trang
- [NOT_RUN] Audio Lab mobile-first dễ chạm (>=48dp), không chồng chữ
- [NOT_RUN] Adaptive Theme theo màu artwork thật (bìa đen trắng giữ trung tính, không ám xanh lá)

## B. Windows Experience
- [NOT_RUN] Chuyển Standard ↔ Focus Vinyl ↔ Orbital không nháy visualizer
- [NOT_RUN] Adaptive Theme đúng màu artwork thật (bìa đen trắng giữ trung tính)
- [NOT_RUN] MiniBar v1.2.0 Restore giữ nguyên 100%
- [NOT_RUN] Phát nhạc FLAC/ALAC, Lyrics, Host Connect hoạt động bình thường

## C. M07 Moments MVP (Bật cờ tại Cài đặt → Chẩn đoán → Thử nghiệm M07)
- [NOT_RUN] Lưu Moment ở vị trí đang phát, đặt tên, nhảy tới đúng timestamp
- [NOT_RUN] Sửa tên / Xóa Moment, đóng mở lại app vẫn còn (và Moment đã xóa không hồi sinh)
- [NOT_RUN] Tắt cờ M07 -> ẩn giao diện nhưng không mất dữ liệu cũ

## D. M07 Adaptive Library MVP (Bật cờ tại Cài đặt → Chẩn đoán → Thử nghiệm M07)
- [NOT_RUN] Nhận diện bản trùng SHA-256 (`Local + Host`), ưu tiên phát Local
- [NOT_RUN] Không gộp nhầm 2 bản khác master dù trùng tên/nghệ sĩ
- [NOT_RUN] Host offline / thu hồi quyền -> fail-closed an toàn, giữ nguyên playlist & queue
