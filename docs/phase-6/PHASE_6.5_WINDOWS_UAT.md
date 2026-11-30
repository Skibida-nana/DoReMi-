# HƯỚNG DẪN NGHIỆM THU THỰC TẾ TRÊN WINDOWS (PHASE 6.5 UAT — `v1.0.0-rc.9`)

## Nghiệm thu ứng viên RC9 UAT-fix.3

`USER_CONFIRMED_PHYSICAL_UAT_PASS`. Chủ dự án xác nhận “UAT đạt, tiếp tục” cho bản `.3`. Không có số lượng theo từng mục trong xác nhận. Checklist dưới đây được giữ để tái kiểm tra. Đối chiếu [SHA256SUMS](../../release/v1.0.0-rc.9-uat-fix.3/SHA256SUMS.txt) trước khi chạy lại trên hai máy Windows.

1. Host bật Funnel đúng cổng và Client qua hotspot chơi FLAC, tua và tiếp tục phát. Đối chiếu UI với thực tế khi trạng thái Funnel không đọc được.
2. Nếu có phiên Foreground Serve thử riêng, xác nhận cổng khác không chặn DoReMi. Cùng cổng phải báo xung đột. Chỉ làm trên cấu hình thử đã được chủ máy xác nhận.
3. Hủy hoặc đóng Host trong lúc kích hoạt, xác nhận Gateway đóng. Khi CLI chưa xác minh được kết quả, bản ghi giữ lại để đối soát lần sau. Với route thử được xác minh, kiểm tra dọn đúng mount.
4. Rà Sleep/Resume, tắt Host và thoát ứng dụng. Dùng hồ sơ thử nếu chạy xoay định danh hoặc token, sau đó mở lại để kiểm tra DB và kết nối ổn định.

Ghi riêng timestamp, hash, nền Windows và kết quả. Phân bố 16/16 của bản gốc ở các phần sau là evidence lịch sử.

Tài liệu này giúp bạn kiểm tra thực tế các nâng cấp về **Tiết kiệm tài nguyên, Quản lý nguồn điện chống ngủ máy Host và Độ ổn định chạy dài** của bản **`DoReMi v1.0.0-rc.9`** trước khi bước sang đợt rà soát hợp nhất Phase 6.3 + 6.4 + 6.5.

Quy ước đánh dấu kết quả: **`PASS`** (Đạt) · **`FAIL`** (Lỗi) · **`SKIP`** (Bỏ qua có chủ đích) · **`NOT RUN`** (Chưa chạy).

---

## PHẦN 1 — DANH SÁCH ƯU TIÊN KIỂM TRA NHANH (12 BƯỚC QUAN TRỌNG NHẤT — KHUYÊN DÙNG TRƯỚC)

Nếu bạn muốn kiểm tra nhanh trong khoảng **15–20 phút**, hãy thực hiện 12 mục cốt lõi sau:

| Mã | Nội dung kiểm tra nhanh | Cách thực hiện ngắn gọn | Kết quả mong đợi | Trạng thái |
|---|---|---|---|---|
| **Q-01** | Mở bản `rc.9` giữ nguyên toàn bộ dữ liệu cũ | Cài/mở `DoReMi v1.0.0-rc.9` trên máy đang có sẵn thư viện từ `rc.8` | Thư viện cục bộ, Playlist, EQ, thiết bị đã ghép nối và Host đã lưu còn nguyên vẹn 100% | `[ ]` |
| **Q-02** | Nghe nhạc cục bộ khi tắt Server | Để Host ở trạng thái **Tắt**, phát thử 1 bài FLAC và 1 bài ALAC cục bộ | Nhạc phát ngay lập tức, tua mượt, Task Manager ghi nhận CPU rất thấp, không có kết nối mạng ngoài | `[ ]` |
| **Q-03** | Kiểm tra mặc định **"Theo hệ thống"** | Mở trang **Server**, xem mục **Chế độ nguồn điện máy Host** | Mặc định chọn **"Theo hệ thống"**, huy hiệu ghi rõ *Cho phép Windows ngủ tự nhiên* | `[ ]` |
| **Q-04** | Kiểm tra `powercfg /requests` khi chọn **"Giữ thức khi bật Host"** | Mở **Command Prompt (Run as Administrator)**, bật Host, chọn **"Giữ thức khi bật Host"**, gõ `powercfg /requests` | Dưới mục `[SYSTEM]` hoặc `[EXECUTION]` xuất hiện tiến trình `DoReMi.exe`, còn mục `[DISPLAY]` **không** bị giữ sáng | `[ ]` |
| **Q-05** | Kiểm tra nhả khóa chống ngủ ngay khi **Tắt Host** | Nhấn **Tắt Host**, chạy lại `powercfg /requests` trong cửa sổ Admin CMD | `DoReMi.exe` biến mất hoàn toàn khỏi `powercfg /requests` | `[ ]` |
| **Q-06** | Chế độ **"Giữ thức khi đang phát từ xa"** | Bật Host + chọn **"Giữ thức khi đang phát từ xa"**; dùng máy Client phát 1 bài nhạc qua LAN hoặc Remote | Trong lúc đang phát, huy hiệu hiện **Đang giữ máy thức** (và hiện trong `powercfg /requests`); sau khi bấm Dừng trên Client khoảng **45 giây**, khóa giữ thức tự nhả | `[ ]` |
| **Q-07** | Màn hình vẫn tự tắt bình thường | Đặt thời gian tắt màn hình Windows ngắn (ví dụ 1–2 phút) trong lúc đang giữ máy thức | Màn hình tắt tối bình thường để tiết kiệm điện, nhưng nhạc trên máy Client vẫn phát liên tục không đứt | `[ ]` |
| **Q-08** | Tạm dừng bài hát từ xa trên **45 giây** rồi nghe tiếp | Trên máy Client đang nghe FLAC/ALAC từ xa, bấm **Pause**, đợi khoảng 45–60 giây rồi bấm **Play** | Nhạc phát tiếp ngay tại đúng vị trí đang dừng mà không báo lỗi mất kết nối | `[ ]` |
| **Q-09** | Tua nhanh và chuyển bài liên tục từ xa | Trên máy Client, kéo thanh tua 10–15 lần liên tiếp và bấm Next qua nhiều định dạng (FLAC, ALAC, WAV, AAC) | Phản hồi nhanh, RAM của `DoReMi.exe` trong Task Manager giữ ổn định không tăng vọt | `[ ]` |
| **Q-10** | Bàn giao tự động `Wi-Fi nhà ↔ Hotspot 4G/5G` (kết hợp Phase 6.4) | Để Client ở chế độ **Tự động**, đang phát nhạc trên Wi-Fi nhà thì đổi sang Hotspot điện thoại rồi đổi ngược lại | Tự chuyển sang **Remote HTTPS** và tự quay lại **LAN Direct** mà không văng nhạc hay tự phát khi đang Pause | `[ ]` |
| **Q-11** | Cho máy Host **Sleep** rồi đánh thức (**Resume**) | Khi Host đang bật, nhấn **Sleep** trên Windows, đợi 10 giây rồi đánh thức máy dậy | Ứng dụng không treo; kết nối LAN hoạt động lại; nếu tuyến Funnel bị ngắt thì báo rõ trạng thái thay vì tự mở lại ngầm | `[ ]` |
| **Q-12** | Thu nhỏ cửa sổ DoReMi xuống thanh Taskbar | Thu nhỏ cửa sổ DoReMi trên cả máy Host và Client trong khi vẫn nghe nhạc | Nhạc phát ổn định, mức chiếm dụng CPU giảm thấp hơn khi mở giao diện | `[ ]` |

---

## PHẦN 2 — BỘ CHECKLIST ĐẦY ĐỦ 72 HẠNG MỤC NGHIỆM THU (NHÓM A – G)

### Nhóm A — Bảo toàn Phát nhạc Cục bộ & Dữ liệu Người dùng (10 mục)
- [ ] **A-01**: Phát tệp FLAC `16-bit/44.1kHz` cục bộ bình thường khi Host tắt (`PASS` / `FAIL` / `SKIP` / `NOT RUN`).
- [ ] **A-02**: Phát tệp Hi-Res FLAC `24-bit/96kHz+` cục bộ không giật tiếng, giữ nguyên thông số gốc.
- [ ] **A-03**: Phát tệp ALAC (`.m4a`, ví dụ *Có Thể (102112 Version)*) cục bộ qua bộ giải mã WASM mượt mà.
- [ ] **A-04**: Phát các định dạng WAV, MP3, AAC, OGG, Opus cục bộ và tua `HTTP 206` chính xác.
- [ ] **A-05**: Toàn bộ thư viện SQLite, Playlist, Yêu thích, Lịch sử nghe và Thống kê từ `rc.8` được giữ nguyên.
- [ ] **A-06**: Audio Lab (Preamp, 10-band Graphic EQ, 8-band Parametric EQ, ReplayGain) hoạt động bình thường.
- [ ] **A-07**: Giao diện Trang chủ (Editorial Gallery 7 thẻ + Giant Typography), MiniPlayer, Now Playing, Theme và Font cá nhân hóa giữ nguyên bản sắc.
- [ ] **A-08**: Lời bài hát cục bộ giữ đúng thứ tự ưu tiên `Custom > External LRC > Embedded`.
- [ ] **A-09**: Khi không bật Server và không kết nối Host nào, ứng dụng không mở cổng lắng nghe mạng và không phát sinh lưu lượng nền.
- [ ] **A-10**: Đóng và mở lại ứng dụng nhiều lần không làm hỏng cơ sở dữ liệu `library.db`.

### Nhóm B — Hiệu quả Tài nguyên Máy chủ & Máy khách (12 mục)
- [ ] **B-01**: Khi `Host OFF`, RAM và CPU của tiến trình `DoReMi.exe` ở mức nền tối thiểu (`~0%` CPU khi nghỉ).
- [ ] **B-02**: Khi bật `Host STANDBY` (chưa có Client nghe nhạc), CPU nghỉ gần `0%`, không tự quét dựng toàn bộ danh sách thư viện cho tới khi có Client mở xem.
- [ ] **B-03**: Khi 1 Client phát FLAC qua **LAN Direct**, kết nối TLS được tái sử dụng mượt mà giữa các đoạn Range (không giật hay tăng CPU).
- [ ] **B-04**: Khi 1 Client phát FLAC qua **Remote HTTPS (Tailscale Funnel)**, luồng phát ổn định không phải bắt tay TLS lại liên tục khi tua.
- [ ] **B-05**: Khi 1 Client phát ALAC từ xa, bộ nhớ của Client ổn định và tự giảm xuống sau khi chuyển sang bài FLAC/MP3 khác.
- [ ] **B-06**: Khi 3 thiết bị Client cùng phát nhạc đồng thời (`maxActiveClients = 3`), máy Host vẫn phản hồi mượt và phát nhạc cục bộ không bị khựng.
- [ ] **B-07**: Cuộn nhanh danh sách bài hát có nhiều ảnh bìa trong Thư viện Remote không gây lỗi `429` làm ngắt tiếng bài nhạc đang phát.
- [ ] **B-08**: Xem lời bài hát từ xa liên tiếp và khi chuyển mạng không phải tải lặp lại không cần thiết; nếu sửa lời bài hát trên Host và làm mới thì nhận nội dung mới.
- [ ] **B-09**: Sửa hoặc thay tệp FLAC trên Host khi Client kiểm tra lại tính nhất quán không dùng nhầm kế hoạch header cũ.
- [ ] **B-10**: Thu nhỏ cửa sổ DoReMi (Minimize) tạm dừng các bộ cập nhật giao diện không cần thiết mà không ảnh hưởng phát nhạc.
- [ ] **B-11**: Bấm **Ngắt kết nối** trên Client đóng sạch các kết nối mạng đang giữ tới Host.
- [ ] **B-12**: Bấm **Tắt Host** giải phóng ngay cổng LAN, cổng loopback Remote Gateway, tuyến Funnel do DoReMi tạo và các bộ đệm RAM của Server.

### Nhóm C — Chính sách Nguồn điện Windows & Chống ngủ Máy chủ (14 mục)
- [ ] **C-01**: Lần đầu mở trang Server, chính sách nguồn điện mặc định là **Theo hệ thống (`follow-system`)**.
- [ ] **C-02**: Chọn đổi chính sách nguồn điện sang **Giữ thức khi đang phát từ xa** hoặc **Giữ thức khi bật Host**, đóng hoàn toàn DoReMi rồi mở lại -> lựa chọn đã lưu vẫn được giữ nguyên.
- [ ] **C-03**: Ở chế độ **Theo hệ thống**, bật Host và phát nhạc từ xa -> chạy `powercfg /requests` (Admin CMD) xác nhận `DoReMi.exe` **không** chặn Windows Sleep.
- [ ] **C-04**: Ở chế độ **Giữ thức khi đang phát từ xa**, bật Host nhưng **chưa phát nhạc** -> `powercfg /requests` xác nhận chưa giữ thức máy.
- [ ] **C-05**: Ở chế độ **Giữ thức khi đang phát từ xa**, chỉ mở xem danh sách bài hát / ảnh bìa từ xa mà không bấm Play -> vẫn không giữ thức máy vô thời hạn.
- [ ] **C-06**: Ở chế độ **Giữ thức khi đang phát từ xa**, bắt đầu phát nhạc từ Client được cấp quyền -> huy hiệu trên Host báo **Đang giữ máy thức** và `powercfg /requests` hiện `DoReMi.exe`.
- [ ] **C-07**: Khi chuyển sang bài kế tiếp trong Hàng đợi (khoảng nghỉ ngắn vài giây giữa 2 bài), thời gian đệm `45 giây` giữ trạng thái thức liền mạch không bị nhấp nháy tắt/bật.
- [ ] **C-08**: Bấm Dừng / Tạm dừng trên Client và đợi quá `45 giây` không có luồng âm thanh -> khóa giữ thức tự động được nhả sạch trong `powercfg /requests`.
- [ ] **C-09**: Đang giữ thức ở chế độ **Giữ thức khi đang phát từ xa** mà Host bấm **Thu hồi quyền** thiết bị đó -> khóa giữ thức nhả **ngay lập tức** (không chờ hết 45 giây).
- [ ] **C-10**: Chọn chế độ **Giữ thức khi bật Host** khi Host đang bật (kể cả chưa có ai nghe) -> `powercfg /requests` hiện `DoReMi.exe` giữ thức hệ thống.
- [ ] **C-11**: Đang ở **Giữ thức khi bật Host** mà nhấn **Tắt Host** -> `powercfg /requests` xác nhận khóa giữ thức được nhả ngay lập tức.
- [ ] **C-12**: Trong mọi chế độ giữ thức của DoReMi, mục `[DISPLAY]` trong `powercfg /requests` luôn trống để màn hình máy tính vẫn tắt tự nhiên theo cài đặt Windows.
- [ ] **C-13**: Trên laptop dùng pin (rút sạc AC) khi đang có khóa giữ thức hoạt động, giao diện trang Server hiển thị dòng lưu ý rõ ràng rằng máy đang chạy bằng pin.
- [ ] **C-14**: Thoát hẳn ứng dụng DoReMi (`Quit`) trong lúc đang giữ thức -> không bao giờ để sót yêu cầu giữ thức mồ côi trong Windows.

### Nhóm D — Hệ thống Ngủ (`Suspend`), Thức dậy (`Resume`) & Thay đổi Mạng (10 mục)
- [ ] **D-01**: Máy Host đang bật LAN Direct -> cho Windows **Sleep** rồi đánh thức dậy -> cổng HTTPS LAN vẫn truy cập lại được từ Client mà không cần khởi động lại ứng dụng.
- [ ] **D-02**: Máy Host đang bật Remote Access qua Tailscale Funnel -> cho Windows **Sleep** rồi đánh thức dậy khi Tailscale vẫn kết nối tốt -> trạng thái được kiểm tra lại chính xác.
- [ ] **D-03**: Máy Host đang bật Remote Access -> tắt Tailscale (hoặc rút mạng) trong lúc máy ngủ rồi đánh thức dậy -> Host chuyển Remote Access sang cảnh báo lỗi an toàn (**Fail-Closed**), đóng cổng Gateway cục bộ và **không** tự ý mở lại tuyến công cộng ngầm.
- [ ] **D-04**: Máy Host đang ở trạng thái **Tắt (`STOPPED`)** -> sau khi Windows Sleep và thức dậy, Host vẫn giữ nguyên trạng thái **Tắt**.
- [ ] **D-05**: Máy Client đang kết nối tới Host -> cho máy Client **Sleep** rồi đánh thức dậy -> `SmartConnectionManager` tự kiểm tra lại kết nối sạch sẽ mà không bị treo ở socket cũ.
- [ ] **D-06**: Máy Client đang ở trạng thái **Tạm dừng (Pause)** trước khi máy ngủ -> khi thức dậy và khôi phục kết nối, nhạc vẫn đứng ở trạng thái **Pause**, tuyệt đối không tự phát tiếng bất ngờ.
- [ ] **D-07**: Đổi Wi-Fi trên máy Client từ mạng nhà sang Hotspot điện thoại -> chế độ **Tự động** chuyển sang **Remote HTTPS** an toàn.
- [ ] **D-08**: Đổi Wi-Fi trên máy Client từ Hotspot quay về mạng nhà -> chế độ **Tự động** nâng cấp êm (`Make-Before-Break`) về **LAN Direct**.
- [ ] **D-09**: Router cấp lại địa chỉ IP LAN mới cho máy Host -> Client tự tìm lại qua mDNS và xác minh đúng vân tay mật mã SPKI SHA-256 trước khi kết nối.
- [ ] **D-10**: Tắt hoàn toàn Wi-Fi trên Client quá 6 nhịp thử lại -> Client dừng ở trạng thái chờ mạng (`0` vòng lặp quét ngốn CPU) và tự nối lại ngay khi bật Wi-Fi.

### Nhóm E — Bảo mật, Phân tách Quyền & Chống Lạm dụng (10 mục)
- [ ] **E-01**: Ghép nối thiết bị mới qua mã QR / JSON ngoại tuyến dùng 1 lần trong LAN hoạt động chính xác.
- [ ] **E-02**: Thử gửi yêu cầu ghép nối hoặc quản trị qua địa chỉ công cộng Tailscale Funnel -> bị từ chối cứng (`403 PUBLIC_ROUTE_FORBIDDEN`).
- [ ] **E-03**: Dùng Token LAN gọi vào đường dẫn Remote HTTPS (hoặc ngược lại) -> bị từ chối xác thực (`401`).
- [ ] **E-04**: Thiết bị chưa được bật công tắc **Cho phép truy cập từ xa (`remoteAccessEnabled`)** không thể kết nối qua Internet.
- [ ] **E-05**: Tắt công tắc quyền truy cập từ xa của 1 thiết bị đang nghe qua Remote HTTPS -> luồng Remote bị ngắt ngay lập tức nhưng kết nối LAN nội bộ của thiết bị đó vẫn hợp lệ.
- [ ] **E-06**: Khi kết nối đồng thời/lần lượt với 2 máy Host khác nhau, socket và token trong `ScopedHttpsAgentPool` được cách ly hoàn toàn, không bao giờ gửi nhầm token của Host A sang Host B.
- [ ] **E-07**: Các yêu cầu HTTP không có token từ Internet không thể kích hoạt chế độ giữ thức máy Host (`keep-awake-streaming`).
- [ ] **E-08**: Thử truy cập tệp nằm ngoài thư mục đã chia sẻ (hoặc qua symlink trỏ ra ngoài) -> bị chặn hoàn toàn bởi `SharedFilesystemGuard`.
- [ ] **E-09**: Gói thông tin Remote Endpoint hết hạn (`REMOTE_ENDPOINT_EXPIRED`) bị từ chối kết nối cho tới khi đồng bộ lại an toàn qua mạng LAN.
- [ ] **E-10**: Mục Nhật ký bảo mật & Sao chép báo cáo chẩn đoán không bao giờ để lộ Bearer Token, mã mời gốc hay đường dẫn thư mục cá nhân nhạy cảm.

### Nhóm F — Độ ổn định Chạy dài & Dọn dẹp Vòng đời (8 mục)
- [ ] **F-01**: Bật Host ở trạng thái chờ (`STANDBY`) liên tục trên 30–120 phút -> bộ nhớ RAM giữ phẳng, ứng dụng phản hồi tức thì khi có Client kết nối vào.
- [ ] **F-02**: Phát danh sách nhạc dài hỗn hợp (FLAC + Hi-Res + ALAC + WAV + AAC) liên tục trên 1–2 giờ từ Client -> không đứt quãng, không tăng RAM tích lũy.
- [ ] **F-03**: Thực hiện tua nhanh liên tiếp 20–30 lần trên một bài nhạc dài -> không để sót luồng treo hay khóa tệp nhạc trên đĩa cứng máy Host (vẫn đổi tên/kiểm tra tệp sau khi dừng phát bình thường).
- [ ] **F-04**: Bật và tắt Host kết hợp bật/tắt Remote Access lặp lại 5–10 lần liên tiếp -> không báo lỗi trùng cổng, không để sót tuyến Tailscale Funnel mồ côi (`tailscale funnel status` sạch sẽ khi tắt).
- [ ] **F-05**: Tạm dừng bài nhạc từ xa trên 1–2 phút rồi bấm phát tiếp -> không bị đứt luồng do timeout nhầm.
- [ ] **F-06**: Đóng đột ngột cửa sổ DoReMi trên máy Client khi đang phát nhạc -> máy Host tự động giải phóng phiên truyền và đóng file handle sạch sẽ.
- [ ] **F-07**: Chạy công cụ kiểm thử ngâm tự động 2 giờ khi cần (`node scripts/run-electron-ts.mjs scripts/soak-phase65.ts --minutes 120`) -> `errorCount = 0`.
- [ ] **F-08**: Chạy công cụ kiểm thử ngâm qua đêm 8 giờ khi cần (`node scripts/run-electron-ts.mjs scripts/soak-phase65.ts --minutes 480`) -> `errorCount = 0`.

### Nhóm G — Đối chiếu Ranh giới Phạm vi & Các Hạng mục Hoãn sang Phase 7 (8 mục)
- [ ] **G-01**: Xác nhận bản đóng gói cài đặt (`setup.exe`), bản chạy ngay (`portable.exe`) và bản giải nén (`portable.zip`) trong `release/v1.0.0-rc.9/` khớp mã băm `SHA256SUMS.txt`.
- [ ] **G-02**: Xác nhận không có tiến trình dịch vụ ngầm lạ nào tự khởi động cùng Windows khi người dùng không mở DoReMi.
- [ ] **G-03**: Xác nhận tài liệu hướng dẫn tích hợp trong ứng dụng (**Cài đặt → Hướng dẫn sử dụng**) hiển thị đầy đủ nội dung mới về Quản lý nguồn điện & Tài nguyên ở Chương 13 và Chương 15.
- [ ] **G-04**: Xác nhận `UI-BACKLOG-01` (hiệu ứng quay đĩa than khi phát Remote Playback) vẫn giữ nguyên chưa tự ý sửa sớm ngoài phạm vi Phase 6.5 (dành cho Phase 7.3).
- [ ] **G-05**: Xác nhận `UI-BACKLOG-02` (gộp Thư viện chính All / Local / Remote Sources) chưa tự ý sửa sớm (dành cho Phase 7.2).
- [ ] **G-06**: Xác nhận `UI-BACKLOG-03` (đồng hồ đo tài nguyên Host trực quan trên giao diện) chỉ mới có API nền, chưa vẽ đồng hồ UI (dành cho Phase 7.4).
- [ ] **G-07**: Xác nhận `UI-BACKLOG-04` (thiết kế lại trang Server tối giản kèm mục Nâng cao) chưa tự ý làm lại toàn trang (dành cho Phase 7.4).
- [ ] **G-08**: Xác nhận `UI-BACKLOG-05` (điều tra chuyên sâu đồng bộ lời bài hát *Love Option* vs *DNA*) giữ nguyên trong sổ theo dõi Phase 7.3 để rà soát có kiểm soát.

---

## PHẦN 3 — CHECKLIST RE-UAT VẬT LÝ SAU KHI SỬA LỖI PHASE 6.5 (`release/v1.0.0-rc.9-uat-fix/`)

Sử dụng bộ cài mới tại `release/v1.0.0-rc.9-uat-fix/` trên cả **Máy A (Host)** và **Máy B (Client)**, đảm bảo đóng hoàn toàn mọi phiên `DoReMi.exe` hoặc `npm run dev` cũ trước khi mở (`OBS-UAT-002`).

### 3.1. Máy A — Host & Tailscale Funnel (`v1.104.7`)
- [ ] **UAT-A01**: Mở `DoReMi` trên Máy A (không chạy song song bản dev), bật **Host Server** -> lắng nghe thành công trên cổng LAN `48620`.
- [ ] **UAT-A02**: Bật **Remote HTTPS (Tailscale Funnel)** trực tiếp bằng nút trên giao diện trang **Server** (tích xác nhận phơi bày công cộng) -> trạng thái chuyển qua `VERIFYING_ENDPOINT` sang **`READY`** (`readinessStage = application_endpoint_verified`) và **duy trì ổn định > 60 giây**, không tự tắt sau 1–2 giây (`BUG-UAT-001`, `BUG-UAT-007`).
- [ ] **UAT-A03**: Chạy `tailscale funnel status` trên Máy A -> xác nhận tuyến `/doremi-connect proxy http://127.0.0.1:<GatewayPort>` đang bật `Funnel on`.
- [ ] **UAT-A04**: Chạy `curl.exe -i "https://<ten-may>.<tailnet>.ts.net/doremi-connect/api/v1/capabilities"` -> trả về **`HTTP/1.1 200 OK`** kèm JSON của `DoReMi` khớp `hostId` và `hostFingerprintSha256` (`BUG-UAT-006`).
- [ ] **UAT-A05**: Bấm chủ động nút **Tắt Remote HTTPS** -> trạng thái về `DISABLED`, mục Chẩn đoán ghi `remoteLastShutdownReason: user_action`, `tailscale funnel status` sạch tuyến `/doremi-connect`; bật lại lần nữa -> lên `READY` bình thường.

### 3.2. Máy B — Client (Cùng mạng LAN & Khác mạng qua Hotspot 4G/5G)
- [ ] **UAT-B01**: Trong cùng mạng LAN, tạo mã ghép nối trên Máy A -> dán chuỗi JSON Pairing Payload (kể cả tên tiếng Việt có dấu) và/hoặc quét ảnh QR trên Máy B -> xem trước thành công **không còn lỗi `ReferenceError: Buffer is not defined`** (`BUG-UAT-003`) và hoàn tất ghép nối.
- [ ] **UAT-B02**: Trên Máy A bật quyền **Cho phép truy cập từ xa** cho thiết bị Máy B -> trên Máy B bấm **Đồng bộ cấu hình Remote qua LAN** -> nhận `RemoteEndpointDescriptorV1` mà không cần ghép nối lại hay xoay chứng chỉ (`UAT-005`).
- [ ] **UAT-B03**: Chuyển Máy B sang mạng ngoài hoàn toàn (**Hotspot 4G/5G điện thoại**, không bật Tailscale trên Máy B), chọn chế độ **Chỉ Remote (`Remote Only`)** -> kết nối thành công (`CONNECTED_REMOTE`), duyệt Thư viện, xem Ảnh bìa, xem Lời bài hát, phát và tua (`HTTP 206`) mượt mà các tệp `FLAC`, `ALAC`, `WAV`, `AAC`.
- [ ] **UAT-B04**: Đổi Máy B sang chế độ **Tự động (`Automatic`)**, đang phát nhạc trên Hotspot 4G/5G thì kết nối lại Wi-Fi nhà (và ngược lại) -> tự động bàn giao giữa `Remote HTTPS` ↔ `LAN Direct` không đứt nhạc, giữ nguyên trạng thái Play/Pause.

### 3.3. Kiểm tra Bảo mật & Tài nguyên Thực tế
- [ ] **UAT-S01**: Từ mạng ngoài, thử gọi `curl.exe -i "https://<ten-may>.<tailnet>.ts.net/doremi-connect/api/v1/enrollment/submit"` hoặc đường dẫn có `..` / `%2e%2e` -> bị chặn cứng (`403 PUBLIC_ROUTE_FORBIDDEN` / `400 INVALID_REQUEST_URL`).
- [ ] **UAT-S02**: Trên Máy A mở Admin CMD chạy `powercfg /requests` kiểm tra 3 chế độ nguồn điện (`Theo hệ thống`, `Giữ thức khi đang phát từ xa`, `Giữ thức khi bật Host`) và thử **Sleep → Resume** vật lý.

---

## PHẦN 4 — BIÊN BẢN NGHIỆM THU VẬT LÝ CHÍNH THỨC (`2026-11-30`)

### 4.1. Tóm tắt Lịch sử Đợt 1 (Trước bản vá `RC9 UAT-fix` — Bảo toàn Lịch sử)
Trong đợt kiểm thử vật lý đầu tiên trên bản `v1.0.0-rc.9` gốc, người dùng đã phát hiện và cung cấp log thực tế cho 4 lỗi chặn/quan trọng (`BUG-UAT-006` Funnel `404` do cắt prefix `/doremi-connect`, `BUG-UAT-007` báo `READY` giả, `BUG-UAT-003` `Buffer is not defined` khi dán Pairing Payload, `BUG-UAT-001` Remote HTTPS tắt sau 1–2s khi bật từ UI) cùng 3 quan sát môi trường/thiết kế (`OBS-UAT-002` trùng cổng `48620` khi mở song song 2 bản, `OBS-UAT-004` chặn chứng chỉ Host thay đổi đúng thiết kế, `UAT-005` đồng bộ Remote phụ thuộc trạng thái `READY`).

### 4.2. Kết quả Nghiệm thu Đợt 2 trên Bản `RC9 UAT-fix` (`USER_CONFIRMED_PHYSICAL_UAT`)
- **Build**: `RC9 UAT-fix` (`release/v1.0.0-rc.9-uat-fix/`)
- **Evidence Source**: `USER_CONFIRMED_PHYSICAL_UAT` (do chính người dùng kiểm thử và xác nhận)
- **Physical Environment**: Hai máy tính Windows vật lý (`TWO_PHYSICAL_WINDOWS_MACHINES`)
- **External Internet**: Xác nhận qua **Hotspot di động 4G/5G** (`CONFIRMED`)
- **Client Tailscale Requirement**: **Không yêu cầu** — máy B tắt hoàn toàn Tailscale (`CONFIRMED`)
- **Tổng kết Checklist Cốt lõi**: **`16 / 16 PASS`** (kế thừa kết nối & duyệt thư viện LAN của Phase 6.1)

| Nhóm Phase | Hạng mục người dùng đã xác nhận thực tế | Kết quả |
|---|---|---|
| **Phase 6.2 — Secure Pairing (`2/2 PASS`)** | 1. Dán mã ghép nối (Pairing Payload) không còn lỗi `Buffer` | `PASS` |
| | 2. Quét mã QR và ghép nối thiết bị thành công | `PASS` |
| **Phase 6.3 — Remote HTTPS (`7/7 PASS`)** | 3. Bật Remote HTTPS trực tiếp bằng giao diện UI | `PASS` |
| | 4. Duy trì trạng thái `READY` ổn định trên 60 giây | `PASS` |
| | 5. Đồng bộ cấu hình Remote trên máy B thành công | `PASS` |
| | 6. Kết nối thành công ở chế độ **Chỉ Remote (`Remote Only`)** | `PASS` |
| | 7. Máy B sử dụng **Hotspot 4G/5G** và **tắt Tailscale** | `PASS` |
| | 8. Phát nhạc lossless **FLAC** từ xa qua Internet thật | `PASS` |
| | 9. Tua bài, chuyển bài, tạm dừng và tiếp tục phát mượt mà | `PASS` |
| **Phase 6.4 — Smart Connection (`4/4 PASS`)** | 10. Chế độ **Tự động (`Automatic`)** ưu tiên kết nối LAN | `PASS` |
| | 11. Tự động chuyển từ `LAN → Remote` khi đổi sang mạng ngoài | `PASS` |
| | 12. Tự động chuyển từ `Remote → LAN` khi quay lại mạng nội bộ | `PASS` |
| | 13. Giữ nguyên trạng thái **Pause**, không tự phát nhạc ngoài ý muốn | `PASS` |
| **Phase 6.5 — Power & Resource (`3/3 PASS`)** | 14. Giữ thức máy Host khi đang phát nhạc từ xa | `PASS` |
| | 15. Hoạt động ổn định qua chu kỳ **Sleep → Resume** | `PASS` |
| | 16. Tắt Host và xác nhận tuyến Tailscale Funnel được dọn dẹp sạch | `PASS` |

### 4.3. Phạm vi Mở rộng Chưa Xác nhận Riêng (`NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE`)
Các hạng mục kiểm tra thủ công chuyên sâu dưới đây chưa được người dùng xác nhận riêng trong đợt checklist 16 mục (không đánh dấu `FAIL`, đã có bộ kiểm thử tự động `237/237 PASS` bao phủ logic tương ứng):
- Ma trận kiểm thử bảo mật âm tính thủ công đầy đủ và thử gửi raw malformed path trực tiếp qua Internet thật.
- Kiểm tra chi tiết đầu ra lệnh `powercfg /requests` trong cửa sổ Administrator và bấm giờ chính xác thời điểm nhả Power Blocker.
- Chạy ngâm phát nhạc liên tục nhiều giờ qua đường truyền Internet bên ngoài.
- Kiểm tra thực địa qua mạng 4G/5G đối với toàn bộ các codec khác ngoài FLAC (ALAC, WAV, AAC, OGG, Opus).
- Các kịch bản thay đổi cấu trúc mạng đặc biệt ngoài luồng Wi-Fi ↔ Hotspot 4G/5G tiêu chuẩn.
