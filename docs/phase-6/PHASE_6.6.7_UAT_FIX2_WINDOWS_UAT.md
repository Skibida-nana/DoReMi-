# Nghiệm thu Windows Phase 6.6.7 UAT-FIX2

Bản chẩn đoán có build ID `phase66.7-uat-fix2-diagnostic-20261201-r2`. Cài hoặc giải nén cùng ứng viên trên Host và Client. Kiểm tra hash tại hai máy và giữ phiên bản trước để đối chiếu. FIX2 đang chờ xác nhận trên hai máy Windows. [Setup EXE](../../release/v1.0.0-rc.9-phase66-uat-fix.2-r2/DoReMi-1.0.0-rc.9-x64-setup.exe), [Portable ZIP](../../release/v1.0.0-rc.9-phase66-uat-fix.2-r2/DoReMi-1.0.0-rc.9-x64-portable.zip), [SHA-256](../../release/v1.0.0-rc.9-phase66-uat-fix.2-r2/SHA256SUMS.txt).

## Ghi trace trên cả hai máy

1. Vào **DoReMi Connect → Chẩn đoán → Ghi chẩn đoán phát nhạc** trên Host và Client. Nếu đang có một phiên ghi cũ, kết thúc và xuất phiên đó trước khi bắt đầu phiên mới.
2. Thực hiện một nhóm thao tác bên dưới. Nếu nghe giật, chờ lâu hoặc thấy Vinyl/Lyrics sai, bấm **Đánh dấu lỗi** khi quay lại Chẩn đoán và ghi thêm thời điểm đã quan sát.
3. Bấm **Xuất JSON** ở cả hai máy. Nút này kết thúc phiên ghi và tải tệp xuống. Đặt tên tệp theo máy và nhóm, chẳng hạn `host-remote-a.json` và `client-remote-a.json`.
4. Kiểm tra `build.buildId` trong hai tệp và gửi kèm kết quả quan sát. Khi so sánh sự kiện giữa hai máy, dùng `correlationId` và thứ tự sự kiện. Các mốc UTC chỉ để đối chiếu xấp xỉ giữa hai đồng hồ.

Trace giữ tối đa 1.024 sự kiện media, trong tối đa 15 phút kể từ lúc bắt đầu. Có thể lặp lại phiên mới cho từng nhóm. Tệp xuất gồm trạng thái phát và số liệu stream. Tên bài, endpoint, địa chỉ riêng, đường dẫn, credential và audio được loại khỏi bản xuất.

| Nhóm | Thao tác | Ghi lại |
|---|---|---|
| A · Remote HTTPS | Dùng Remote Only từ hotspot. Nghe ≥5 phút với FLAC thường, Hi-Res FLAC, ALAC và WAV. Thử chuyển bài, tua, chờ qua một lần mạng gián đoạn ngắn. Làm lượt LAN với cùng bài để đối chiếu. | Codec/bit depth, transport, chờ bao lâu, số lần giật, mỗi lần dài bao lâu, vị trí sau khi phục hồi, trạng thái kết nối trước/sau. |
| B · Search | Kiểm tra Auto Next và Auto Continue đang bật. Tìm một bài duy nhất và để hết tự nhiên. Thử thêm sau Stop → Play, có bài xếp thủ công và khi tắt Auto Continue. Dùng cả Local và thư viện Host. | Đúng bài được chọn, có phát tiếp hay dừng, entry nào hiển thị trong Queue, giá trị Repeat/Auto Next/Auto Continue. |
| C · Vinyl trên Client | Mở Focus Vinyl trong khi nghe Remote HTTPS. Chờ qua một lần buffer, rồi thử Pause, Resume và Stop. Ghi trạng thái Hiệu năng cao, Vinyl Animation và Reduce Motion trong app/Windows. | Audio có nghe được, thời gian có tăng, đĩa quay hay đứng. Video ngắn có cả thời gian chạy sẽ giúp đối chiếu với trace. |
| D · Lyrics trong Focus Vinyl | Mở cùng bài trên Host và Client. Ưu tiên đoạn câu đang hát xuống nhiều dòng của `Em Vẫn Cần Anh`. Tua qua đoạn chuyển highlight, thu/phóng cửa sổ hoặc đổi scaling đang dùng. | Ảnh ngay lúc bị chồng chữ. Ghi Windows scaling, zoom, độ phân giải, theme và vị trí bài. So sánh phiên bản lời hiển thị nếu Host và Client khác nhau. |
| E · Hồi quy | Chạy Pause/Resume qua handover, thu hồi quyền trên thư viện thử, nghe Local sau disconnect và tắt Host. | Quyền truy cập, trạng thái power, dữ liệu thư viện và kết quả phát Local. |

Ghi `PASS`, `FAIL` hoặc `NOT RUN` theo từng nhóm và nhánh đã thử. Gửi cả hai trace khi lỗi lặp lại. Tránh dùng tên thiết bị, dữ liệu nhạc hoặc credential thật trong ảnh gửi đi.
