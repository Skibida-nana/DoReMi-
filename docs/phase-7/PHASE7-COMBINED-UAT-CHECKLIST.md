# DoReMi — Checklist Nghiệm Thu Tích Hợp Phase 7 (Combined Phase 7 UAT)

**Ứng viên kiểm thử**: `phase7-integrated-uat-rc1` (`1.0.0-rc.9`, SQLite `v10`, `appId: com.losslessplayer.desktop`, `%APPDATA%\Lossless Player`)  
**Thư mục ứng viên**: `release/v1.0.0-rc.9-phase7-integrated-uat-rc1/`  
**Trạng thái hiện tại**: `PENDING` (chờ chủ dự án nghiệm thu thực tế trên 2 máy Windows) · **Windows Stable Gate**: `BLOCKED`

> **Lưu ý an toàn trước khi thử nghiệm:**
> - Sao lưu thủ công `%APPDATA%\Lossless Player` ra một thư mục riêng trước khi cài/nâng cấp nếu thử trên máy chính. (Tính năng Backup/Restore sản phẩm thuộc Phase 09; W11-B0 hiện mới xác minh trên fixture).
> - Không sửa hoặc xóa thư mục ứng viên nền đã nghiệm thu `release/v1.0.0-rc.9-phase66-uat-fix.4-r3/`.
> - Để kiểm tra mã SHA-256 ứng viên trước khi chạy:
>   `Get-FileHash release/v1.0.0-rc.9-phase7-integrated-uat-rc1/*.exe, release/v1.0.0-rc.9-phase7-integrated-uat-rc1/*.zip -Algorithm SHA256`

---

## Trình tự thực hiện khuyến nghị trên 2 máy (Máy A: Host · Máy B: Client)

1. Đối chiếu danh tính build (`1.0.0-rc.9`) và SHA-256 của ứng viên `phase7-integrated-uat-rc1`.
2. Kiểm tra bảo toàn dữ liệu nâng cấp từ `FIX4-R3` (playlists, Favorites, lịch sử nghe, metadata overrides, font/theme/Profile).
3. Kiểm tra toàn bộ tính năng cục bộ (Thư viện, Tìm kiếm, Smart Collections, Playback/Queue, Session Restore, Sleep Timer, Settings 7 nhóm, tương tác/IME/Undo).
4. Bật Host trên Máy A, ghép nối QR/mã mời với Máy B qua LAN.
5. Kiểm tra phát nhạc LAN trên Máy B, chuyển nguồn Local ↔ Host trong Thư viện, kiểm tra gauges tài nguyên (`UI-BACKLOG-03`) & giao diện tối giản (`UI-BACKLOG-04`).
6. Bật Remote HTTPS trên Máy A (có xác nhận phơi bày công khai), đồng bộ endpoint sang Máy B, chuyển Máy B sang Hotspot 4G/5G (tắt Tailscale trên Máy B) và phát FLAC/ALAC từ xa.
7. Kiểm tra handover LAN ↔ Remote khi đang phát & khi đang tạm dừng.
8. Kiểm tra thu hồi quyền thiết bị từ Máy A, tắt Host & dọn sạch Funnel.

---

## Bảng kiểm nghiệm thu theo nhóm (A–I)

| Test ID | Nhóm & Tính năng | Máy | Điều kiện trước | Thao tác người dùng | Kết quả kỳ vọng | Thực tế | Trạng thái | Ghi chú / Lỗi |
|---|---|---|---|---|---|---|---|---|
| `UAT-A01` | Cài mới & Nâng cấp từ FIX4-R3 | A/B | Đã sao lưu `%APPDATA%\Lossless Player` | Cài/chạy `DoReMi-1.0.0-rc.9-x64-setup.exe` hoặc bản portable | Mở app thành công, giữ nguyên `library.db` v10, playlists, Favorites, font/theme/Profile | — | `PENDING` | — |
| `UAT-B01` | Thư viện hợp nhất & Chọn nguồn (D01) | B | Đã ghép nối Host A | Mở Thư viện, chuyển giữa `Máy tính này` và Host A | Chỉ hiển thị 1 nguồn mỗi lần; không chép catalog Host vào Local SQLite; Local vẫn chạy khi Host tắt | — | `PENDING` | — |
| `UAT-B02` | Tìm kiếm tiếng Việt & Unicode | A/B | Thư viện có bài tiếng Việt/CJK | Gõ tìm kiếm không dấu (`duong dai`, `den`), kiểm tra Global Search vs lọc Thư viện | Khớp `đ`/`d` & dấu thanh chính xác; Global Search phát 1 bài được chọn và giữ Manual Queue | — | `PENDING` | — |
| `UAT-B03` | Album grouping, Folder & Đa chọn | A | Có album Deluxe/Remastered/2CD và nhiều thư mục | Xem Album Detail, lọc Folder, chọn nhiều (`Ctrl`/`Shift`/`Ctrl+A`) và thêm hàng đợi | Tách edition đúng theo bằng chứng, không mất Track ID; thao tác batch báo đúng số thành công/bỏ qua | — | `PENDING` | — |
| `UAT-C01` | Queue, LIFO Play Next & Clear Upcoming | A | Đang phát Album A | Chọn `Phát tiếp theo` X rồi Y; `Thêm vào hàng đợi` Z; thử `Xóa hàng đợi sắp phát` khi bật Repeat All | Thứ tự `Y, X, ..., Z`; Clear giữ bài đang phát & history, không dựng lại bài đã xóa | — | `PENDING` | — |
| `UAT-C02` | Next/Previous (`>3s`) & giữ Pause | A | Đang tạm dừng tại `2.5s` và `4.0s` | Bấm `Previous` ở `2.5s`, ở `4.0s`, và bấm `Next` khi đang `Pause` | `<=3s` lùi bài trước trong history; `>3s` tua về `0:00`; giữ nguyên trạng thái `Paused` | — | `PENDING` | — |
| `UAT-C03` | Auto Continue tôn trọng filter | A | Lọc Thư viện chỉ `FLAC` | Phát hết bài cuối trong danh sách lọc | Chỉ nối tiếp bài `FLAC` hợp lệ cùng nguồn; dừng an toàn nếu hết ứng viên | — | `PENDING` | — |
| `UAT-D01` | Durable Session Restore | A/B | Đang nghe ở giữa bài + có Manual Queue | Đóng app rồi mở lại | Khôi phục đúng bài, vị trí, Manual Queue, Repeat/Shuffle ở trạng thái **`Paused`** (không tự phát) | — | `PENDING` | — |
| `UAT-D02` | Sleep Timer & Windows Sleep/Resume | A | Đang phát nhạc | Đặt `15p` / `Cuối bài`; đưa Windows vào Sleep vượt hạn rồi đánh thức | `Cuối bài` dừng sau bài hiện tại (thắng Repeat); quá hạn khi Sleep dừng ngay khi wake | — | `PENDING` | — |
| `UAT-E01` | Discovery, Smart Collections & Mix | A | Có lịch sử nghe thực tế | Chọn `Nghe gần đây`, `Mới thêm`, `Nghe nhiều`, `Nghe lại`; bấm `Nhạc tương tự`, `Mix nghệ sĩ` | Hiển thị đúng danh sách động, không tạo Playlist lưu; phát mượt và giữ Manual Queue | — | `PENDING` | — |
| `UAT-E02` | 7 nhóm Settings & Quyền riêng tư | A | Đang phát nhạc nền | Duyệt 7 nhóm Settings; tắt `Cá nhân hóa gợi ý từ lịch sử nghe`; mở link Profile/Audio Lab/Connect | Nhạc không bị ngắt; tắt cá nhân hóa giữ nguyên lịch sử và chuyển gợi ý sang thuần metadata | — | `PENDING` | — |
| `UAT-F01` | Phím tắt, IME tiếng Việt & Safe Undo | A | Đang gõ trong ô Tìm kiếm (Telex/VNI) | Gõ dấu cách khi đang gõ chữ; nhấn `Space` ngoài ô nhập; xóa 1 bài khỏi Queue và bấm `Hoàn tác` | Không bị nhảy Play/Pause khi gõ tiếng Việt; Toast `Hoàn tác` khôi phục đúng bài vừa xóa | — | `PENDING` | — |
| `UAT-F02` | Responsive & DPI Windows thật | A/B | Đặt Windows DPI `100%`, `125%`, `150%` | Mở Settings, Connect, Library, Focus Vinyl ở `1366×768` và `1024×600` | Không cắt chữ, không che nút, vòng Focus Vinyl giữ nguyên hình học | — | `PENDING` | — |
| `UAT-G01` | Connect LAN & Remote HTTPS (4G/5G) | A+B | Host A bật, Client B ghép nối | Phát LAN; bật Remote HTTPS có xác nhận; chuyển B sang Hotspot 4G/5G (tắt Tailscale) | Phát FLAC/ALAC mượt qua Remote HTTPS; hiển thị rõ `Automatic` vs transport thực tế (`LAN`/`Remote`) | — | `PENDING` | — |
| `UAT-G02` | Connect Handover, Gauges & Thu hồi | A+B | B đang nghe từ A | Chuyển LAN ↔ Hotspot; xem CPU/RAM/Upload trên A; thu hồi quyền B từ A; tắt Host A | Handover giữ vị trí & intent (Pause vẫn Pause); thu hồi chặn tức thì; tắt Host dọn Funnel | — | `PENDING` | — |
| `UAT-H01` | Bảo toàn Protected UI, Vinyl & Lyrics | A+B | Bài có LRC đa dòng & tiếng Việt/CJK | Mở Home Editorial 7 thẻ, Playlist, Now Playing Dual-Tone, Focus Vinyl | Giao diện Editorial/Playlist/Focus Vinyl giữ nguyên bản sắc; đĩa xoay đúng, lời không chồng dòng | — | `PENDING` | — |
| `UAT-I01` | Tài nguyên laptop & Nghe dài | A/B | Laptop dòng U / 8 GB RAM | Nghe liên tục 30–60 phút, chuyển tab/nguồn nhiều lần | Không giật lag, không rò rỉ RAM/handle bất thường | — | `PENDING` | — |

---

## Mẫu báo cáo lỗi nếu phát sinh khi UAT

- **Test ID**: (ví dụ `UAT-G01`)
- **Máy & Môi trường**: (Windows build, DPI %, mạng LAN/4G)
- **Thao tác tái hiện**:
- **Kết quả thực tế vs Kỳ vọng**:
- **Log đính kèm**: Xuất JSON từ `Cài đặt → Giới thiệu & trợ giúp → Chẩn đoán phát nhạc (Dev)`.
