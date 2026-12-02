# Checklist UAT vật lý Windows — FIX4-R3

> **Cập nhật 02/12/2026 · W03.** Chủ dự án xác nhận FIX4-R3 đạt UAT vật lý (`1.0.0-rc.9`, `phase66.7-uat-fix4-r3-20261202`). Các trạng thái chờ trong nội dung lịch sử là trước xác nhận. Nguồn là xác nhận tổng thể của chủ dự án; chưa cung cấp chi tiết từng ca hoặc số đo. [Hồ sơ nghiệm thu](PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)

Mở ứng viên `release/v1.0.0-rc.9-phase66-uat-fix.4-r3/` và kiểm tra **Cài đặt → Giới thiệu** có `buildId: phase66.7-uat-fix4-r3-20261202`. Giữ mức scale Windows đang dùng trên mỗi máy và ghi lại độ phân giải cùng mức scale. Chạy A–D trên Máy B, rồi kiểm tra nhanh E trên Máy A. [SHA256SUMS.txt](../../release/v1.0.0-rc.9-phase66-uat-fix.4-r3/SHA256SUMS.txt), [báo cáo FIX4-R3](./PHASE_6.6.7_UAT_FIX4_R3_REPORT.md).

| Test | Thao tác | Tiêu chí `PASS` | Kết quả |
|---|---|---|---|
| **A · Ai Ngoài Anh** | Mở Focus Vinyl. Nghe qua `00:29` và `00:49`, sau đó tua về trước từng mốc để xem lại chuyển tiếp. | Các nhóm Lyrics đang phát và lân cận không chồng lên nhau tại cả hai mốc hoặc trong lúc chuyển tiếp. | |
| **B · Em Vẫn Cần Anh** | Nghe qua đoạn nhiều dòng. Cuộn để duyệt Lyrics rồi bấm nút quay về dòng đang phát. | Nhóm nhiều dòng có đủ chiều cao, không chồng nhóm kế cận. Nhóm đang rời màn hình không che nút quay về. Focus Vinyl giữ vòng cung, thứ bậc chữ và gradient độ mờ. | |
| **C · Resize / Maximize / Seek** | Kéo mép cửa sổ để thu hẹp, phóng to tối đa rồi khôi phục kích thước cửa sổ. Tua tới và lui trong đoạn nhiều dòng khi đang phát, thử cả khi đang duyệt Lyrics. | Lyrics cập nhật đúng vị trí phát và giữ vòng cung khi đổi kích thước hoặc tua. Các nhóm không chồng nhau và không tràn qua đáy vùng Lyrics. | |
| **D · Tính năng được bảo vệ** | Kiểm tra nhanh phát Local, LAN và Remote HTTPS, gồm Play/Pause/Resume, chuyển bài và Auto Continue từ Search. Quan sát đĩa than, cần kim và đồng bộ Lyrics. Mở Chẩn đoán phát nhạc. | Phát và chuyển bài hoạt động bình thường. Lyrics bám vị trí phát, đĩa than và cần kim phản hồi theo trạng thái phát, Chẩn đoán phát nhạc mở được. Cần kim có thể chồng lên Lyrics theo thiết kế. | |
| **E · Máy A** | Mở cùng build, xem nhanh **Ai Ngoài Anh** tại `00:29` và `00:49` cùng một đoạn nhiều dòng của **Em Vẫn Cần Anh**. | Focus Vinyl giữ vòng cung, thứ bậc chữ và gradient đã duyệt. Các nhóm Lyrics không chồng nhau. | |

Điền `PASS`, `FAIL` hoặc `NOT_RUN` cho từng test. Với ca `FAIL`, ghi máy, bài/mốc thời gian, kích thước cửa sổ và mức scale Windows. Đính kèm ảnh hoặc video nếu lỗi xảy ra trong lúc chuyển tiếp.
