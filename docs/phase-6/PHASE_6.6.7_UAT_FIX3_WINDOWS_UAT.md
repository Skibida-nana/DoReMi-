# Nghiệm thu Windows Phase 6.6.7 UAT-FIX3

Dùng cùng build `phase66.7-uat-fix3-20261201` trên Host và Client. Đối chiếu gói tải bằng SHA-256. Giữ ứng viên FIX2-R2 để so sánh cùng nguồn, thao tác, thiết bị và mạng. [Setup](../../release/v1.0.0-rc.9-phase66-uat-fix.3/DoReMi-1.0.0-rc.9-x64-setup.exe), [Portable ZIP](../../release/v1.0.0-rc.9-phase66-uat-fix.3/DoReMi-1.0.0-rc.9-x64-portable.zip), [SHA-256](../../release/v1.0.0-rc.9-phase66-uat-fix.3/SHA256SUMS.txt).

## Ghi trace trên hai máy

1. Vào **DoReMi Connect → Chẩn đoán → Ghi chẩn đoán phát nhạc** trên Host và Client. Bắt đầu một phiên mới cho mỗi nhóm.
2. Khi lỗi xảy ra, ghi giờ và vị trí bài rồi bấm **Đánh dấu lỗi**. Với lỗi hình ảnh, chụp hoặc quay đoạn có thanh thời gian, trạng thái nút Phát và Vinyl.
3. Bấm **Xuất JSON** trên cả hai máy, kiểm tra `build.buildId`, gửi cùng kết quả. Dùng `correlationId` để ghép request giữa hai máy. UTC chỉ hỗ trợ đối chiếu gần đúng.

Trace renderer ghi tối đa 1.024 sự kiện trong 15 phút. Tệp xuất chứa số liệu media và stream đã lọc. Tránh để tên thiết bị, đường dẫn hoặc thông tin truy cập xuất hiện trong ảnh và video gửi đi.

| Nhóm | Thử trên hai máy | Ghi kết quả |
|---|---|---|
| A · Remote HTTPS | Dùng Remote Only qua hotspot. Nghe ít nhất 5 phút với FLAC, Hi-Res FLAC, ALAC và WAV. Thử Next/Previous, chọn bài khác, tua và một lần gián đoạn mạng ngắn. Đối chiếu cùng bài qua LAN. | Codec/bit depth, số lần và độ dài stall, thời gian chuyển bài, vị trí sau recovery, transport. |
| B · Search | Phát một kết quả và để hết tự nhiên. Thử nhiều kết quả, Stop → Play, hàng đợi thủ công, Repeat One/All, Auto Next tắt, Auto Continue tắt và không còn bài hợp lệ. Thử Local, LAN và Remote. | Bài đang chọn, bài kế hoặc lý do dừng, thiết lập playback. |
| C · Vinyl | Mở Focus Vinyl khi nghe Remote HTTPS với Hiệu năng cao tắt. Thử Pause, Resume, Stop, Seek, buffering và Reduce Motion. | Audio/thời gian còn tiến, rotor có quay, trạng thái nút Phát và vị trí cần kim. |
| D · Vòng cung | So sánh bố cục với Reference A. Thử Windows scaling 100%, 125% và 150%, đổi kích thước cửa sổ. | Độ cong giữa các nhóm, thứ bậc cỡ chữ, fade, vị trí cụm điều khiển. |
| E · Lyrics nhiều dòng | So sánh Host/Client ở đoạn xuống nhiều dòng của `Em Vẫn Cần Anh`. Kiểm tra trước timestamp đầu, sau seek/đổi bài và trên font/theme thường dùng. Đối chiếu `Love Option`, `DNA` và bản instrumental nếu có. | Ảnh tại vị trí lỗi, nguồn lời, Windows scaling/zoom, dòng có chồng, bị cắt, lệch thời điểm hoặc chạm cần kim. |
| F · Hồi quy | Dùng profile thử mở lại dữ liệu từ bản trước, thử ngắt/thu hồi quyền trên Host thử và nghe Local sau khi tắt Host. | Thư viện, trạng thái quyền, phát Local và power policy. |

Ghi `PASS`, `FAIL` hoặc `NOT RUN` cho từng ca. Báo cáo lab và checksum có trong [báo cáo FIX3](./PHASE_6.6.7_UAT_FIX3_REPORT.md).
