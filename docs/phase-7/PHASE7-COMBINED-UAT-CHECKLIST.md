# NỐT — Checklist Nghiệm Thu Tích Hợp Phase 7 (Combined Phase 7 UAT)

**Ứng viên kiểm thử**: `phase7-integrated-uat-rc4` (`1.0.0-rc.9`, tên hiển thị **NỐT**, khôi phục nhận diện đĩa than tím cổ điển, Music Discovery Home + Playlist Gallery tách tuyến, SQLite `v10`, `appId: com.losslessplayer.desktop`, `%APPDATA%\Lossless Player`)
**Thư mục ứng viên**: `release/v1.0.0-rc.9-phase7-integrated-uat-rc4/`
**Bằng chứng nền RC3**: Quick Product UAT trên `phase7-integrated-uat-rc3` đạt **29/29 PRODUCT_OWNER_PASS** (không cần lặp lại các mục đã đạt trừ khi kiểm tra tích hợp).
**Trạng thái hiện tại**: `PENDING` (chờ chủ dự án nghiệm thu thực tế trên 2 máy Windows) · **Windows Stable Gate**: `BLOCKED`

> **Lưu ý an toàn trước khi thử nghiệm:**
> - Sao lưu thủ công `%APPDATA%\Lossless Player` ra một thư mục riêng trước khi cài/nâng cấp nếu thử trên máy chính. (Tính năng Backup/Restore sản phẩm thuộc Phase 09; W11-B0 hiện mới xác minh trên fixture).
> - Không sửa hoặc xóa thư mục ứng viên nền đã nghiệm thu `release/v1.0.0-rc.9-phase66-uat-fix.4-r3/`, `release/v1.0.0-rc.9-phase7-integrated-uat-rc1/` hoặc `release/v1.0.0-rc.9-phase7-integrated-uat-rc2/`.
> - Để kiểm tra mã SHA-256 ứng viên trước khi chạy:
>   `Get-FileHash release/v1.0.0-rc.9-phase7-integrated-uat-rc3/*.exe, release/v1.0.0-rc.9-phase7-integrated-uat-rc3/*.zip -Algorithm SHA256`

---

## Trình tự thực hiện khuyến nghị trên 2 máy (Máy A: Host · Máy B: Client)

1. Đối chiếu danh tính build (`1.0.0-rc.9`) và SHA-256 của ứng viên `phase7-integrated-uat-rc2`.
2. Sao lưu an toàn `%APPDATA%\Lossless Player` và kiểm tra nâng cấp từ DoReMi (`FIX4-R3` / `RC1`) sang **NỐT** (giữ nguyên `library.db` v10, playlists, Favorites, history, overrides, lyrics, font/theme/Profile, thiết bị ghép nối).
3. Kiểm tra nhận diện **NỐT** (`nốt.`, biểu tượng chữ **Ố** + đĩa than trên Desktop, Start Menu, Taskbar, System Tray, Cửa sổ, Giới thiệu).
4. Kiểm tra toàn bộ tính năng cục bộ (Thư viện tinh gọn, Tìm kiếm, Smart Collections, Playback/Queue, Session Restore, Sleep Timer, Settings 7 nhóm, tương tác/IME/Undo).
5. Kiểm tra **NỐT Mini** (Chế độ Chuẩn & Siêu gọn, ghim trên cùng, kéo/hít cạnh, đa màn hình/DPI, mở lại cửa sổ chính, ẩn/thoát, phát liên tục không gián đoạn).
6. Bật Host trên Máy A, ghép nối QR/mã mời với Máy B qua LAN (bao gồm tương thích chéo DoReMi ↔ NỐT nếu có).
7. Kiểm tra phát nhạc LAN trên Máy B, chuyển nguồn Local ↔ Host trong Thư viện, kiểm tra **Đồng hồ tài nguyên Analog** (CPU Main, RAM RSS, Upload LAN/Remote, Thiết bị) & giao diện tối giản NỐT Connect.
8. Bật Remote HTTPS trên Máy A (có xác nhận phơi bày công khai), đồng bộ endpoint sang Máy B, chuyển Máy B sang Hotspot 4G/5G (tắt Tailscale trên Máy B) và phát FLAC/ALAC từ xa + dùng **NỐT Mini** khi phát Remote.
9. Kiểm tra handover LAN ↔ Remote khi đang phát, khi đang tạm dừng và khi mở **NỐT Mini**.
10. Kiểm tra bảo toàn 3 màn hình chữ ký (Editorial Playlist Gallery, Dual-Tone Now Playing, Immersive Focus Vinyl), thu hồi quyền thiết bị từ Máy A, tắt Host & dọn sạch Funnel, và nghe ổn định dài hạn.

---

## Bảng kiểm nghiệm thu theo nhóm (A–I)

| Test ID | Nhóm & Tính năng | Máy | Điều kiện trước | Thao tác người dùng | Kết quả kỳ vọng | Thực tế | Trạng thái | Ghi chú / Lỗi |
|---|---|---|---|---|---|---|---|---|
| `UAT-A01` | Cài mới & Nâng cấp từ DoReMi sang NỐT | A/B | Đã sao lưu `%APPDATA%\Lossless Player` | Cài/chạy `NOT-1.0.0-rc.9-x64-setup.exe` hoặc bản portable | Mở app thành công dưới tên **NỐT**, giữ nguyên `library.db` v10, playlists, Favorites, font/theme/Profile, không tạo thư mục dữ liệu trùng lặp | — | `PENDING` | — |
| `UAT-A02` | Nhận diện thương hiệu NỐT trên Windows | A/B | Đã cài `NOT-1.0.0-rc.9-x64-setup.exe` | Kiểm tra tiêu đề cửa sổ, wordmark `nốt.`, biểu tượng chữ **Ố** + đĩa than trên Desktop, Start Menu, Taskbar, System Tray, Trình cài đặt | Dấu tiếng Việt chính xác, biểu tượng sắc nét ở mọi kích thước, tương thích Light/Dark mode | — | `PENDING` | — |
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
| `UAT-J01` | NỐT Mini — Chuẩn & Siêu gọn (Desktop) | A/B | Đang phát nhạc Local/LAN/Remote | Bấm nút mở NỐT Mini trên thanh phát nhạc; thử chế độ Chuẩn & Siêu gọn, ghim trên cùng, kéo/hít cạnh, tua/âm lượng, mở lại cửa sổ chính, ẩn & thoát từ Tray | Đổi chế độ không ngắt nhạc, không tạo AudioEngine thứ 2; tên bài tiếng Việt dài rõ ràng; ẩn không dừng nhạc; thoát sạch tiến trình | — | `PENDING` | — |
| `UAT-J02` | NỐT Mini — Tự động thu nhỏ, Đa màn hình & DPI | A/B | Bật/tắt tùy chọn `Tự hiện NỐT Mini khi thu nhỏ` trong Cài đặt → Giao diện | Thu nhỏ cửa sổ chính khi tắt và khi bật tùy chọn; thử ở nhiều DPI / ngắt màn hình phụ | Khi tắt: thu nhỏ Windows bình thường; khi bật: hiện NỐT Mini không cướp focus; luôn nằm trong vùng nhìn thấy của màn hình | — | `PENDING` | — |
| `UAT-K01` | Đồng hồ tài nguyên Analog (NỐT Host) | A | NỐT Connect ở trạng thái STOPPED, STANDBY và ACTIVE | Quan sát 4 đồng hồ bán nguyệt (CPU Main, RAM RSS, Upload LAN/Remote, Thiết bị & Stream) | Hiển thị kim & cung tiến trình mượt, đúng phạm vi đo, phân biệt LAN vs Remote, không đo khi ẩn tab | — | `PENDING` | — |
| `UAT-L01` | Khôi phục nhận diện thương hiệu đĩa than tím cổ điển (RC2-12) | A/B | Cài đặt/chạy ứng viên RC3 | Kiểm tra biểu tượng Desktop, Taskbar, System Tray, đầu trang và mục Giới thiệu | Khôi phục icon đĩa than tím cổ điển, giữ nguyên tên hiển thị `NỐT` và dữ liệu người dùng `%APPDATA%\Lossless Player` | — | `PENDING` | — |
| `UAT-L02` | Điều khiển cửa sổ Windows gốc & bỏ toolbar góc trên phải (RC2-14) | A/B | Mở cửa sổ chính | Kiểm tra thanh tiêu đề Windows gốc (Thu nhỏ, Phóng to, Đóng, Windows Snap, Alt+Tab, Alt+F4) và xác nhận không còn toolbar/nút cửa sổ giả ở góc trên bên phải | Không có 2 hàng nút điều khiển; Tìm kiếm, Hàng đợi, Cài đặt vẫn truy cập thuận tiện | — | `PENDING` | — |
| `UAT-L03` | Editorial Playlist Gallery không có 2 thanh dọc (RC2-11) | A/B | Mở Trang chủ | Quan sát vùng bên phải chữ `YOUR MUSIC / YOUR WORLD` và mũi tên chuyển trang ở cả Dark/Light mode và khi resize | Không có 2 thanh dọc xám; chuyển carousel mượt bằng chuột, bàn phím và nút Chọn nhanh | — | `PENDING` | — |
| `UAT-L04` | Mini Player trong suốt, Dynamic Palette & Siêu gọn bền bỉ (RC2-01/08/09/10) | A/B | Đang phát nhiều bài có màu bìa khác nhau | Mở NỐT Mini ở Chuẩn và Siêu gọn trên nền Desktop sáng/tối; chuyển sang app khác và để chạy >10 phút | Không có nền đen chữ nhật ngoài góc bo; nền kính mờ trong suốt dễ đọc; màu nút Play/thanh tiến trình đổi theo Now Playing; Siêu gọn không tự biến mất | — | `PENDING` | — |
| `UAT-L05` | Cải tổ UX toàn ứng dụng (RC2-03/04/05/06/13) | A/B | Thư viện có nhạc, đang dùng hàng ngày | Thử điều hướng Sidebar theo nhóm ý định, nút Quay lại/Tiến tới, Library toolbar thích ứng, Tìm kiếm khám phá nhanh và Connect theo trạng thái | Thao tác mượt, ít nút thừa, hành trình nghe nhạc và kết nối tự nhiên hơn | — | `PENDING` | — |
| `UAT-M01` | Music Discovery Home & Chọn nhanh (RC4) | A/B | Thư viện có nhạc & lịch sử nghe | Mở Trang chủ, kiểm tra Tiếp tục nghe, Featured Mix, Chọn nhanh (Quick Picks), nhấn phát 1 bài | Hiển thị gợi ý hợp lý, không trùng lặp quá mức, phát đúng bài và giữ nguyên Manual Queue | — | `PENDING` | — |
| `UAT-M02` | Daily Mix & Mix Detail (RC4) | A/B | Thư viện có nhiều nghệ sĩ/thể loại | Mở thẻ Daily Mix / Rediscover Mix / Artist Mix, nhấn Phát Mix, Trộn bài, hoặc Lưu thành Playlist | Mix Detail hiển thị đúng danh sách, Trộn bài chọn ngẫu nhiên, không tự ghi vào Playlist nếu chưa bấm Lưu | — | `PENDING` | — |
| `UAT-M03` | Album & Nghệ sĩ gợi ý, Rediscover & Smart Collections (RC4) | A | Có album nhiều phiên bản, bài cũ >14 ngày, bài mới thêm | Bấm Album gợi ý, Nghệ sĩ gợi ý, Nghe lại giai điệu cũ, Mới thêm vào | Mở đúng edition Album Detail / Artist Detail; không gán nhãn nhầm bài chưa nghe thành nghe lại | — | `PENDING` | — |
| `UAT-M04` | Cold-Start, Thư viện trống & Tắt cá nhân hóa (RC4) | A | Thử profile trống / ít nhạc / tắt `Cá nhân hóa gợi ý từ lịch sử nghe` | Kiểm tra Trang chủ ở 0 bài, ít bài, và sau khi tắt cá nhân hóa rồi bấm Back từ Mix Detail | Hiện nút thêm thư mục/Connect khi trống; nhãn trung thực khi Cold-Start; tắt cá nhân hóa loại bỏ hoàn toàn ảnh hưởng lịch sử | — | `PENDING` | — |
| `UAT-M05` | Tách tuyến Playlist Gallery & Điều hướng (RC4) | A/B | Có playlist cá nhân | Mở mục `Playlist` trên Sidebar, thử Editorial Playlist Gallery 7 thẻ, tạo/sửa playlist, nhấn Back/Forward | Bảo toàn 100% Editorial Playlist Gallery trên `/playlists`; Back về Trang chủ khôi phục đúng vị trí cuộn | — | `PENDING` | — |
| `UAT-M06` | Discovery theo nguồn Connect (Local vs Host) & Thu hồi quyền (RC4) | A+B | Đã ghép nối Host A | Chuyển nguồn trên Home sang Host A, phát Quick Pick/Mix từ Host, thử khi Host offline hoặc thu hồi quyền | Gợi ý chỉ lấy từ Host được chọn (không trộn Local), kiểm quyền trước khi phát; Local vẫn dùng bình thường khi Host offline | — | `PENDING` | — |
| `UAT-M07` | Session Restore & NỐT Mini khi phát Mix (RC4) | A/B | Đang phát Daily Mix | Đóng app rồi mở lại; thử NỐT Mini Chuẩn & Siêu gọn khi đang phát Mix | Khôi phục đúng ngữ cảnh Mix ở trạng thái `Paused`; NỐT Mini đồng bộ đúng palette và điều khiển | — | `PENDING` | — |

---

## Mẫu báo cáo lỗi nếu phát sinh khi UAT

- **Test ID**: (ví dụ `UAT-G01`)
- **Máy & Môi trường**: (Windows build, DPI %, mạng LAN/4G)
- **Thao tác tái hiện**:
- **Kết quả thực tế vs Kỳ vọng**:
- **Log đính kèm**: Xuất JSON từ `Cài đặt → Giới thiệu & trợ giúp → Chẩn đoán phát nhạc (Dev)`.
