# Checklist Nghiệm thu Vật lý Windows — Phase 6.6.7 UAT-FIX4

- **Ứng viên kiểm thử**: `release/v1.0.0-rc.9-phase66-uat-fix.4/`
- **Mã bản dựng (`build.buildId`)**: `phase66.7-uat-fix4-20261201`
- **Phiên bản ứng dụng**: `1.0.0-rc.9` (SQLite schema `v10`, giữ nguyên dữ liệu `%APPDATA%\Lossless Player`)
- **Tài liệu tham chiếu**: [Hướng dẫn Playback Diagnostics](../diagnostics/PLAYBACK_DIAGNOSTICS.md), [Báo cáo kỹ thuật FIX4](./PHASE_6.6.7_UAT_FIX4_REPORT.md), [SHA256SUMS.txt](../../release/v1.0.0-rc.9-phase66-uat-fix.4/SHA256SUMS.txt)

> **Mục tiêu trọng tâm của đợt UAT ngắn gọn này**: Xác nhận trực tiếp 3 hạng mục mở từ FIX3 (**Playback Diagnostics UI**, **Đĩa than trên Máy B**, **Tốc độ chuyển bài Remote**) và kiểm tra nhanh không phát sinh hồi quy trên 15/18 mục đã đạt ở FIX3.

---

## Bảng Kiểm tra Nhanh (5 Phần A–E)

| Mã | Hạng mục kiểm tra thực tế | Tiêu chí đạt (`PASS`) | Kết quả (`PASS` / `FAIL` / `NOT_RUN`) | Ghi chú / Tệp đính kèm |
|---|---|---|---|---|
| **A.1** | **Playback Diagnostics Local (không cần bật Host/Client)** | Vào **Cài đặt → Chẩn đoán phát nhạc** → **Bắt đầu ghi** → phát 1 bài Local + mở Focus Vinyl + Pause/Resume → quay lại **Dừng ghi** → **Xuất JSON**: tệp JSON có `session.sessionId != null` và `session.events.length > 0` (`build.buildId = "phase66.7-uat-fix4-20261201"`). | | |
| **A.2** | **Thu cặp tệp đối chiếu Máy A & Máy B** | Xuất thành công `Machine-A-Vinyl-FIX4.json` và `Machine-B-Vinyl-FIX4.json` theo quy trình dưới 1 phút trong [PLAYBACK_DIAGNOSTICS.md](../diagnostics/PLAYBACK_DIAGNOSTICS.md). | | |
| **B.1** | **Đĩa than quay trên Máy B — Local Playback** | Phát bài nhạc Local trên Máy B (tắt *Chế độ hiệu năng cao*, bật *Hiệu ứng quay đĩa than*): đĩa than quay mượt khi nhạc đang phát, dừng khi Pause và quay tiếp khi Resume. *(Nếu vẫn đứng, gửi kèm `Machine-B-Vinyl-FIX4.json` để khóa chính xác trường chặn trong `vinyl-sample`).* | | |
| **B.2** | **Đĩa than quay trên Máy B — LAN & Remote HTTPS** | Phát nhạc qua LAN và qua `Chỉ Remote` trên Máy B: đĩa than quay khi thời gian bài thực sự tiến, cần kim giữ trên rãnh khi chuyển/buffering ngắn và chỉ nhấc ra ngoài khi Pause/Stop/đổi đĩa. | | |
| **C.1** | **Tốc độ chuyển bài Remote HTTPS (10 lần chuyển bài)** | Chuyển 10 bài qua `Chỉ Remote` (gồm FLAC, ALAC 16-bit/24-bit, WAV; cả chọn từ danh sách đã duyệt và bấm `Next` ở gần cuối bài `<= 18s`): ghi nhận thời gian chuyển bài cảm nhận thực tế và đính kèm JSON trace nếu còn ca `> 2.5s`. | | |
| **D.1** | **Phát liên tục Remote HTTPS 10 phút** | Nghe liên tục ít nhất 10 phút qua `Chỉ Remote` (kèm thử Seek và Auto Continue từ Search): duy trì **`0` lần kẹt/dừng bất thường**, âm thanh nguyên vẹn. | | |
| **E.1** | **Bảo toàn giao diện Focus Vinyl đã nghiệm thu ở FIX3** | Bố cục vòng cung (`XOAY VÒNG`), thứ bậc chữ, gradient độ mờ, Lyrics nhiều dòng (`Em Vẫn Cần Anh`) không chồng chữ, không thanh cuộn dọc và không dịch lệch sang phải ở DPI thực tế của 2 máy. | | |
