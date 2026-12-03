# NỐT — Nghiệm thu tích hợp Windows Phase 7

Ứng viên nội bộ `not-final-rc-20261203` · phiên bản `1.0.0-rc.9` · kết quả Product Owner **`PRODUCT_OWNER_UAT_PASS` (40 PASS / 0 FAIL / 0 NOT_RUN)** → tiếp nối đóng gói `v1.0.0` (`release/v1.0.0/`, `PRIVATE_UNSIGNED_V1_0_0_READY · PUBLIC_SIGNING_PENDING`). So lại mã bản dựng trong **Cài đặt → Giới thiệu**. [Báo cáo kỹ thuật](NOT_FINAL_TECHNICAL_AUDIT.md) · [Báo cáo Audio Fidelity](../audio/NOT_AUDIO_FIDELITY_REPORT.md) · [Đặc tả A01–A32](DOREMI_UX_MASTER_SPECIFICATION.md#15-ux-acceptance--test-suite-đề-xuất-chưa-chạy).

## Chuẩn bị

- **Máy A (Host)** và **Máy B (Client)** chạy Windows. Ghi OS build, độ phân giải, DPI, cấu hình nguồn và phiên bản. Ưu tiên laptop U-series, RAM 8 GB, iGPU cho A26, A29 và A30. Chuẩn bị LAN và hotspot 4G/5G riêng cho B.
- Đóng NỐT rồi sao lưu cả thư mục `%APPDATA%\Lossless Player` sang đích mới nếu nâng cấp. Dùng profile Windows trống hoặc máy thử để kiểm tra cài mới, gỡ và rollback. Dùng bộ tệp nhạc sao chép cho kiểm thử mất tệp và override.
- Đối chiếu SHA-256 với `SHA256SUMS.txt` trong thư mục ứng viên. Chạy `NOT-1.0.0-rc.9-x64-setup.exe` trên tài khoản thử hoặc giải nén ZIP portable vào thư mục riêng. Tên dữ liệu cũ giữ nguyên khi chạy portable. Ứng viên nội bộ không ký, chỉ dùng tệp nhận trực tiếp cùng mã băm xác minh từ dự án.
- Chỉ bật HTTPS công cộng trên Host thử khi có quyền. Thu hồi quyền ghép nối và tắt Funnel sau bài thử. Khi gửi bằng chứng chỉ dùng fixture, ảnh đã che thông tin riêng và log đã lọc địa chỉ/token.

## Các bài nghiệm thu

`AUTO` nghĩa là đối chiếu log kỹ thuật và thử lại khi thấy vấn đề trên máy vật lý. `MANUAL` nghĩa là cần chủ dự án thực hiện. Dùng cột cuối để ghi `PASS` hoặc `FAIL`, thiết bị và ghi chú. Kết quả tự động được ghi trong báo cáo kỹ thuật.

| ID | Chuẩn bị và thao tác | Kết quả mong đợi | Bằng chứng | Kết quả / ghi chú |
|---|---|---|---|---|
| A01 | MANUAL · A profile trống, cài, mở Home, nhập thư mục WAV và phát | Home giúp thêm nguồn, app phát offline ngay | Ảnh Home trống và đang phát | PENDING |
| A02 | MANUAL · A profile sao lưu từ RC5, nâng cấp NSIS | Giữ ID bản thu, playlist, Favorite, metadata/lyrics, EQ, lịch sử và sở thích | Đối chiếu trước/sau bằng fixture | PENDING |
| A03 | AUTO · Đang phát, Search → Album → Back | Phát liên tục, query/filter/vị trí được khôi phục | Log điều hướng và playback | — |
| A04 | AUTO · Tìm tiếng Việt có và không dấu, gõ nhanh, metadata pha trộn | Kết quả đúng, lần tìm cũ không lấn lần mới | Log Search | — |
| A05 | MANUAL · A và B, Search phát một bài, bật/tắt Auto Continue | Đúng bản thu, hết bài xử lý theo tùy chọn. Lặp một lần khi đang phát nguồn Host | Bài bắt đầu và bài sau khi kết thúc | PENDING |
| A06 | AUTO · Phát bản thu giữa album có nhiều đĩa | Giữ context và thứ tự album | Log context | — |
| A07 | AUTO · Queue theo lô, chèn bản trùng, đổi thứ tự | Đúng Queue Entry và context | Log queue | — |
| A08 | AUTO · Play Next rồi Add to Queue | Đúng thứ tự đã duyệt, manual trước context | Log queue | — |
| A09 | AUTO · OFF/ONE/ALL/ONCE/TWICE, shuffle, Previous | Đếm lượt lặp và giữ ngữ cảnh theo hợp đồng | Log playback | — |
| A10 | AUTO · Stop/Next/seek nhanh khi nguồn đang resolve | Kết quả cũ không ghi đè track mới | Log race/lifecycle | — |
| A11 | MANUAL · A/B Pause/Stop/Sleep Timer trong lúc buffer | Không tự phát sau khi buffer xong, sleep timer dừng đúng | Log timestamp và trạng thái | PENDING |
| A12 | MANUAL · A/B, đóng/mở với bài dài và nguồn Host offline | Phục hồi phiên hợp lệ ở trạng thái Pause, giữ vị trí và queue còn quyền | Trạng thái trước/sau | PENDING |
| A13 | MANUAL · A WAV/FLAC/ALAC/MP3, play/pause/seek/next; mở NỐT Mini, đổi Chuẩn/Siêu gọn, đóng Mini | Thông tin format đúng, hai cửa sổ cùng phiên, đóng Mini giữ playback | Ghi codec, seek và phiên Mini | PENDING |
| A14 | MANUAL · A bật/tắt EQ, ReplayGain và preset trong Audio Lab | Giữ cấu hình sau restart, âm lượng chuyển ổn định | Tên preset và nguồn phát | PENDING |
| A15 | AUTO · Override metadata, rescan, relink trên fixture | Giữ file gốc, ID cùng dữ liệu liên quan | Log SQLite và media | — |
| A16 | AUTO · Gỡ bản thu khỏi playlist/library trên fixture | Giữ nguyên file nhạc | Log và hash fixture | — |
| A17 | MANUAL · B đổi Library/Search Local ↔ Host trong lúc phát | Nguồn duyệt phù hợp quyền, nguồn đang phát và queue giữ đúng | Nguồn duyệt/phát và vị trí | PENDING |
| A18 | MANUAL · A bật Host, B ghép bằng QR/mã trên LAN, thiết lập Remote | Đúng quyền và trạng thái, B dùng được Remote khi Tailscale trên B tắt | Các trạng thái ghép nối đã lọc | PENDING |
| A19 | MANUAL · B trên 4G/5G chọn Remote Only, sau đó LAN Only khi về LAN | Phát original, seek/next/pause/resume ổn theo transport | Codec và transport, timestamp | PENDING |
| A20 | MANUAL · Automatic, rời/về LAN cả lúc đang phát và Pause, thử mất mạng | Ưu tiên LAN khi sẵn sàng, đúng bản thu, queue và intent, history không bị đếm lại | Vị trí trước/sau và trạng thái Pause | PENDING |
| A21 | MANUAL · Host thu hồi quyền B đang phát | B dừng truy cập, Local khả dụng, không tự ghép lại | Snapshot đã loại thông tin ghép nối | PENDING |
| A22 | MANUAL · Sleep/Resume A rồi B, tắt Host sau phiên Remote | Đúng power policy và trạng thái; kiểm cleanup Funnel của ứng dụng | Ghi trạng thái Host/Client/Funnel trước và sau | PENDING |
| A23 | MANUAL · A/B fixture lời đồng bộ, không đồng bộ, tiếng Việt/CJK và nhiều dòng; seek | Đúng timestamp, phân biệt dòng active, giữ vòng cung; tonearm có thể phủ lời theo thiết kế | Video đoạn lyrics nhiều dòng/seek | PENDING |
| A24 | MANUAL · A/B Local/LAN/Remote, chạy/đứng Vinyl, giảm chuyển động, ẩn cửa sổ | Vinyl quay khi cho phép, dừng theo Pause/giảm chuyển động, resume đúng | Video và trạng thái motion Windows | PENDING |
| A25 | MANUAL · Playlist Gallery 7 thẻ và YOUR MUSIC YOUR WORLD, Album Coverflow, Dual-Tone, Focus Vinyl; thử font và theme | Giữ composition và tương tác đã duyệt | Ảnh cùng viewport, font, track, mode | PENDING |
| A26 | MANUAL · 960×600 CSS nếu khả dụng, 1366×768/1920×1080, DPI 100/125/150/200%, resize/maximize/restore, Tab và Shift+Tab | Settings/Library action cuối bấm và focus được; dropdown mở, chọn, Escape không điều khiển playback | Độ phân giải vật lý, DPI và viewport CSS; video Tab | PENDING |
| A27 | MANUAL · Dùng fixture hỏng/mất, ngắt ổ thử, kiểm ảnh lớn, thiếu Codec Pack | Local còn hoạt động, phục hồi có hướng dẫn | Ảnh lỗi và bài phát được sau đó | PENDING |
| A28 | AUTO · Sao lưu và khôi phục isolated fixture, kiểm file và credential | Giữ DB/assets theo scope, không lưu token plaintext | Log W11-B0; cổng Backup/Restore sản phẩm nằm ở Stable | — |
| A29 | MANUAL · Library fixture 1k/10k/50k, cuộn/tìm, idle/minimize; đổi Crystal/Frosted/Ambient/Solid và blur 40 | Đo median/P95 và tài nguyên; phát nhạc luôn ưu tiên | CPU/RAM, thời gian, máy, fixture, preset | PENDING |
| A30 | MANUAL · B nghe Remote tối thiểu 10 phút, codec mix, 20 lần chuyển và một số seek | Ghi độ trễ và số lần buffer, so trong điều kiện tương đương | Median/P95, số lần và thời lượng rebuffer | PENDING |
| A31 | AUTO · Đọc manifest, ASAR và preload; kiểm UI developer và giấy phép | Tách debug theo flavor, gói không chứa test, Codec Pack độc quyền hay secret | Kiểm kê artifact và disposition UX-37 | — |
| A32 | MANUAL · Cài mới/nâng cấp/kiểm rollback với profile thử; thử ZIP hoặc portable EXE độc lập | Đúng mã build, shortcut/Taskbar/Tray nhận diện `n.`, license kèm gói, dữ liệu giữ nguyên | SHA-256, build ID, ảnh shell, kết quả rollback | PENDING |

Kết hợp A25–A26 với Hồ sơ và Cài đặt. Thử ảnh nền sáng, tối, nhiều màu và nhiều chi tiết ở Light/Dark, accent/font tùy chỉnh, từng preset và ba thanh trượt ở hai đầu dải. Khởi động lại để kiểm tra giá trị, thử reset. Mở thêm Playlist Detail, Album/Artist Detail, Thống kê, context menu và trạng thái trống trong cùng lượt điều hướng. Ghi màn hình, cấu hình và thao tác tái hiện nếu có lỗi.

Quick UAT RC3 đã có 29/29 theo báo cáo lịch sử. Combined Phase 7, Phase 6.7/6.8 và Windows Stable vẫn dùng cổng riêng.
