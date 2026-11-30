# Nghiệm thu Windows Phase 6.6.7

**Trạng thái `PENDING`.** Dùng cùng một ứng viên RC9 trên hai máy Windows. Đối chiếu SHA-256 trước khi cài hoặc giải nén. Chạy với tập nhạc thử có FLAC 16/44.1, Hi-Res FLAC, ALAC 16 bit, ALAC 24 bit có `moov` cuối tệp, WAV và vài bài có LRC. Giữ bản Phase 6.6 cũ để đối chiếu cùng bài và mạng. [Ứng viên và SHA-256](../../release/v1.0.0-rc.9-phase66-uat-fix/SHA256SUMS.txt).

| Nhóm | Cách thử | Ghi nhận |
|---|---|---|
| A. Chuyển bài | Chọn bài Local. Thử Next, Previous, chọn bài bất kỳ và chuyển tự nhiên trên LAN rồi Remote HTTPS từ hotspot 4G/5G. So sánh lần đầu với khi đã nghe cùng bài. | Codec và bit depth, transport, thao tác, thời gian từ bấm đến lúc nghe được. Ghi riêng trường hợp 3–4 giây nếu còn. |
| B. Phát liên tục | Nghe FLAC trong 5–10 phút qua Remote. Sau đó thử Hi-Res FLAC, ALAC 16/24 và WAV. Phân biệt mạng ổn định, jitter và mất kết nối ngắn. | Số lần giật, tổng thời gian chờ, lần lâu nhất, bài có tự tiếp tục hay phải thao tác. Ghi tốc độ Host kèm đơn vị và thời điểm. |
| C. Search | Chọn một kết quả duy nhất lúc có và lúc hết hàng đợi thủ công. Để bài kết thúc trên Local, LAN và Remote. Thử Auto Continue tắt, Auto Next tắt và Repeat One. | Phát đúng bài, ưu tiên hàng đợi đã xếp, gợi ý cùng nguồn khi cài đặt cho phép. Kiểm tra Queue và việc dừng khi hết ứng viên hợp lệ. |
| D. Vinyl và Lyrics | Mở Focus Vinyl trên Client. Quan sát lúc Play, Pause, Resume, Stop và chuyển bài. Dùng LRC Việt/CJK, đoạn dài, lời tĩnh và bài không có lời. Tua qua timestamp đầu tiên. | Quay và dừng đúng trạng thái. Dòng đồng bộ kích hoạt theo vị trí Client. Ghi màn hình, kích cỡ cửa sổ và ảnh nếu chữ tràn, bị cắt, chồng hoặc sai căn lề. |
| E. Tài nguyên và quyền | Pause trên 60 giây, chuyển Local, handover hai chiều, thu hồi quyền trên Host, tắt Host và kiểm tra Funnel. Thử Sleep/Resume ở một lượt riêng. | Trạng thái kết nối, phiên stream, RAM cache trong Chẩn đoán, kết quả thu hồi quyền và tính toàn vẹn thư viện. |

Ghi mỗi kết quả cùng mã nhóm, tên ứng viên, transport, định dạng, thao tác và quan sát thực tế. Với `Love Option`, `DNA` và bản instrumental, ghi riêng nguồn lời hiển thị trong app và timestamp đầu tiên nếu có. Ghi `NOT VERIFIED` cho chỉ số hoặc tình huống thiếu bằng chứng. [Kết quả lab](./PHASE_6.6.7_REPORT.md).
