# Windows UAT — Phase 6.6 Intelligent Playback Buffering

**Kết quả ứng viên này `ISSUES_FOUND`.** Dùng [hướng dẫn Phase 6.6.7](./PHASE_6.6.7_WINDOWS_UAT.md) để thử lại trên bản vá. Checklist bên dưới thuộc ứng viên gốc.

Kịch bản gốc dùng hai máy Windows, một Host và một Client, với fixture nhạc thử. Tắt Tailscale trên Client và dùng hotspot 4G/5G để kiểm tra Remote HTTPS. Giữ LAN riêng để thử chuyển hai chiều. Đối chiếu tên thư mục ứng viên và SHA-256 trước khi thử. Ghi version, artifact, nền Windows và kết quả của từng dòng. Giữ thư viện và Tailscale routes thật của người dùng ngoài phạm vi thử.

Ứng viên `1.0.0-rc.9` nằm ở thư mục `release/v1.0.0-rc.9-phase66/`. Chọn setup hoặc portable từ đúng thư mục. So sánh hash của file đã chọn trên hai máy, sau đó kiểm thử theo nhóm bên dưới. [SHA256SUMS.txt](../../release/v1.0.0-rc.9-phase66/SHA256SUMS.txt), [báo cáo Phase 6.6](./PHASE_6.6_REPORT.md).

## A. Hồi quy nền

Chạy đủ 16 mục core trong [Windows UAT Phase 6.5](./PHASE_6.5_WINDOWS_UAT.md) trên ứng viên Phase 6.6. Ghi riêng kết quả mới. RC9 UAT-fix.3 đã được người dùng xác nhận tổng thể, báo cáo Phase 6.6 vẫn cần được ghi nhận riêng.

## B. Phát nhạc và điều khiển

| Thao tác | Kỳ vọng | Kết quả |
|---|---|---|
| Phát FLAC, Hi-Res FLAC, ALAC và WAV dài trên LAN rồi Remote | Phát tới đúng bài, thông số nguồn đúng, không đổi chất lượng | NOT RUN |
| Tua nhanh nhiều lần, tua trong và ngoài vùng đã nghe | Xử lý yêu cầu mới nhất, không phát nhầm dữ liệu hoặc tự đổi bài | NOT RUN |
| Chuyển Next, Previous và Pause/Resume | Queue, volume, DSP, repeat/shuffle và vị trí hoạt động như cũ | NOT RUN |
| Stop rồi mở lại đúng bài | Vị trí theo chính sách hiện có, không giữ yêu cầu speculative | NOT RUN |

## C. Mạng

| Thao tác | Kỳ vọng | Kết quả |
|---|---|---|
| Remote qua hotspot với Client tắt Tailscale, dao động hoặc ngắt mạng ngắn | Phát tiếp khi đường truyền hồi phục theo cơ chế hiện có. Không tự hạ chất lượng hay vượt auth | NOT RUN |
| Chuyển LAN → Remote → LAN khi đang phát | Giữ bài, vị trí và ý định. Automatic ưu tiên LAN hợp lệ | NOT RUN |
| Lặp lại trong trạng thái Pause | Không tự Resume hoặc tự đổi bài | NOT RUN |
| Mất Host dài hơn thời gian recovery | Lỗi rõ, retry có giới hạn, không dùng managed cache như nguồn offline | NOT RUN |

## D. Nguồn điện và tài nguyên

| Thao tác | Kỳ vọng | Kết quả |
|---|---|---|
| Chọn keep-awake-streaming, phát rồi Pause hơn 60 giây | Host nhả yêu cầu giữ thức theo policy khi không còn hoạt động hợp lệ | NOT RUN |
| Disconnect và chuyển sang bài local | Local vẫn phát khi Remote mất, pending work và managed bytes về 0 trong chẩn đoán nếu có hỗ trợ thu thập | NOT RUN |
| Tắt Host, Sleep/Resume, thoát và mở lại ứng dụng | Route thử được đối soát và dọn đúng ownership. Thư viện/profile/ghép nối đúng sau mở lại | NOT RUN |

## E. Quyền và revision

| Thao tác | Kỳ vọng | Kết quả |
|---|---|---|
| Đổi nội dung và mtime của một fixture được chia sẻ rồi đọc lại cùng range | Client không dùng managed bytes từ revision trước | NOT RUN |
| Thu hồi quyền của thiết bị thử và đọc lại hoặc tua tới vùng đã nghe | Từ lần yêu cầu Host bị từ chối, Client hủy managed cache. Native media đã đệm theo lifecycle hiện có | NOT RUN |
| Kiểm tra trang Server và chẩn đoán khi Pause, Stop và Disconnect | Hiển thị nguồn/thiết bị chính xác, không có mở cổng công khai bất ngờ. Diagnostics của buffer chỉ đọc | NOT RUN |

Ghi `PASS`, `FAIL` hoặc `NOT RUN` cho từng mục. Với lỗi, ghi local/LAN/Remote, format, trạng thái trước thao tác, timestamp và artifact hash. Loại token, pairing payload, địa chỉ riêng và dữ liệu thư viện khỏi log chia sẻ.
