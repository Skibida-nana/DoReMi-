# Bản đồ hành trình sử dụng DoReMi

Mũi tên biểu thị điểm vào hoặc chuyển màn hình đọc từ mã nguồn. Toàn bộ hàng có số tương tác **chưa đo**. Startup smoke và UAT có phạm vi ghi riêng trong [ma trận Release](DOREMI_RELEASE_READINESS_MATRIX.md). Dùng [danh mục tính năng](DOREMI_FEATURE_INVENTORY.md) để tra owner, route và test theo mã Fxx.

## Lần đầu

| Bắt đầu và mục đích | Luồng thực tế, thay đổi state và xử lý lỗi | Đích đề xuất |
|---|---|---|
| J01 Profile mới, mở app Offline | Electron tạo/đọc userData, DB migrations, integrity, preload, mount App → Home. Lỗi renderer vào boundary/recovery và bounded log. F01/F30. | Vào Home ổn định, mở local không cần Connect hoặc codec. |
| J02 Catalog rỗng, tìm cách nghe | Home/Sidebar → Library → Songs empty/toolbar. Snapshot local cho thấy chưa có track; lỗi quét qua progress/banner. F02/F03. | Empty nói rõ bước nhập nhạc, phân biệt no results hoặc nguồn offline. |
| J03 Nhập một thư mục | Library → chọn folder gốc qua dialog → scan/metadata → refresh list. Hủy hoặc tệp không đọc được phản ánh qua scan result. F03. | Tóm tắt đã thêm/bỏ qua/lỗi rõ và giữ cửa sổ nghe phản hồi. |
| J04 Phát local lần đầu | Library row → Engine verify availability → stream → PlaybackBar/Now Playing nếu mở. Banner khi file không sẵn sàng. F02/F11/F12/F30. | Phát đúng ref, đúng ngữ cảnh và giải thích lỗi với lối relink. |
| J05 Tạo playlist đầu tiên | Library Create Playlist → nhập tên → validate/trùng → SQLite và đến danh sách/detail tùy điểm vào; picker có lối tạo/thêm. F05/F07. | Người dùng biết playlist nào đã nhận bài và có thể giữ nguyên trải nghiệm Editorial. |
| J06 Bật Host | Server Overview → cấu hình/toggle → Shared → chọn root; quyền host local và status runtime. Port conflict hoặc start fail hiển thị trạng thái. F23. | Chỉ báo Host/bộ sưu tập sẵn sàng, trạng thái default off. |
| J07 Ghép Client | Host Devices tạo mã hoặc QR → Server Connect Client nhập/giải mã → verify fingerprint → Host approve/auto-approve once theo chọn → nhớ Host và vào thư viện. Lỗi hết hạn hoặc từ chối hiển thị trong màn hình Connect. F23–F25. | Hướng dẫn bước tiếp theo theo hai máy, giữ xác nhận danh tính và approve. |
| J08 Remote HTTPS lần đầu | Host Overview → kiểm provider và consent public exposure → verify endpoint → quyền Remote per device. Client đồng bộ descriptor qua LAN → chọn mode nếu cần; fail-closed khi provider/permission/endpoint lỗi. F24. | Trạng thái Host và Client rõ theo checklist quản trị, không rút gọn xác minh. |

## Nghe hàng ngày

| Bắt đầu và mục đích | Luồng thực tế, thay đổi state và xử lý lỗi | Đích đề xuất |
|---|---|---|
| J09 Mở lại app | Start → Home/hydrate preferences. Presentation trong session có thể phục hồi khi renderer reload. F01/F19/F31. | Giữ chọn người dùng và load trạng thái rõ, không autoplay. |
| J10 Tiếp tục bài nghe dở | Pause → Play trong phiên dùng media còn giữ. Qua restart chưa có đường restore current/queue/position đầy đủ. F12/F31. | Nếu duyệt, mở paused tại đúng source/ref, có fallback giải thích. |
| J11 Tìm và phát bài | Header/Sidebar → Global Search → Local result → context Search; Remote dùng Server search/submit. Empty và pending theo route, stale fetch bị store chặn. F06/F25. | Tìm đúng scope, giữ typed/applied query và playback context an toàn. |
| J12 Phát album | Library/Home/Search → cover/detail → Play/Shuffle/track → context canonical. Album key thiếu/track lỗi có fallback UI. F09. | Đúng edition và disc/track order, Back phục hồi anchor. |
| J13 Phát playlist | Home/Library → PlaylistDetail → Play/Shuffle hoặc bài. Available subset vào queue; item thiếu hiển thị theo record. F07/F13. | Giữ playlist lưu, current snapshot và manual queue theo chính sách đã duyệt. |
| J14 Phát từ Library | Songs hoặc tab duyệt → filter/sort → chọn bài hoặc thao tác phát phạm vi. Queue theo tập được chọn. F02/F13. | Phạm vi hướng dẫn được và không đổi khi người dùng tiếp tục duyệt. |
| J15 Thêm Queue | Library/Search/Playlist/Connect action → Play Next hoặc Add → Queue panel. Chuẩn quyền trước playback; row appends/prepends theo controller. F05/F13/F25. | Hành vi nhất quán, lựa chọn tiếp theo hiển thị được. |
| J16 Thêm Playlist | Action bài hoặc selection Library → PlaylistPicker → chọn playlist → SQLite; lỗi validate/trùng theo store. F05/F07. | Feedback chỉ rõ số bài và bản không được thêm. Capabilities quyết định remote action. |
| J17 Mở Lyrics | Playback → Now Playing Lyrics hoặc Focus → resolve lyric theo ID và clock. Thiếu lyrics thì có trạng thái riêng. F11/F15. | Giữ priority custom/external/embedded, sync sau seek và chuyển bài. |
| J18 Vào/ra Focus Vinyl | Now Playing → chọn Focus/Standard hoặc Back. Story state, motion policy và arc; playback chạy cùng engine. F11/F14. | Giữ layout, keyboard, restore browse, DPI và reduced motion. |
| J19 Đổi tùy chọn phát | Player menu hoặc Settings Playback → Fade/queue/DSP/ReplayGain → UiStore/Q/P, phản ánh ở surface khác. F12/F17/F20. | Phân rõ hiệu lực phiên và mặc định, kiểm đồng bộ hai chiều. |
| J20 Chuyển nguồn | Library cho Local; Server Connect chọn Host nhớ hoặc pair rồi browse Remote; mode khác transport. Kết nối lỗi qua status và reconnect. F02/F24/F25. | Source selector khi thích hợp, đổi browsing source không làm gián đoạn current track. |

## Quản lý

| Bắt đầu và mục đích | Luồng thực tế, thay đổi state và xử lý lỗi | Đích đề xuất |
|---|---|---|
| J21 Nhập thêm folders | Library toolbar → dialog chọn thư mục → normalize root/upsert/refresh. Duplicate path idempotent, lỗi từng file. F03. | Duy trì playlist/refs và hiện tóm tắt theo nguồn. |
| J22 Rescan | Library Sources/toolbar → rescan all/root → progress/cancel → availability/revision/snapshot. F03/F04. | Refresh, rescan và rebuild có tên/ảnh hưởng rõ ràng. |
| J23 Chỉnh metadata | Track action → metadata modal → validate → DB override/snapshot, có restore original và confirm discard. F16. | Không ghi file gốc; cập nhật group/sort/search và giữ ID. |
| J24 Relink file thiếu | Row/Missing panel → chọn file hoặc scan ứng viên → Apply → giữ track ID; báo path conflict/không tương thích. F04. | Hiển thị khác biệt bản thu và bảo toàn playlist/lyrics/history. |
| J25 Quản lý nội dung playlist | Home/Library → detail → reorder, add/remove, rename/delete → entry DB; confirm khi xóa. F07. | Có keyboard reorder, đồng bộ count và thông báo ảnh hưởng phiên đang phát nếu có. |
| J26 Đổi artwork | Track Metadata/Playlist cover action → chọn ảnh → validate và lưu override; remove quay về ưu tiên kế tiếp. F07/F16. | Cache invalidate theo entity và không sửa nguồn. |
| J27 Quản lý preset âm thanh | Audio Lab → slot/preset quản lý → save/rename/duplicate/delete → DSP live và prefs; validate tên/giá trị. F17. | Trạng thái Applied/Bypassed nhất quán với Quick EQ, giữ preset qua upgrade. |
| J28 Quản lý quyền Connect | Server Devices/Shared → cấp quyền/revoke/gỡ root → SQLite/DPAPI và cache/stream; Client có thể cần sync. F23–F25. | Giải thích ảnh hưởng, deny nhanh và giữ Local khả dụng. |
| J29 Sao lưu | Settings → Data & Backup thấy mô tả. Khi có pending DB migration, startup có auto migration backup. Helper snapshot chưa nối UI. F27. | Xuất bản sao đã kiểm tra với phạm vi rõ ràng và kết quả có thể tìm lại. |
| J30 Khôi phục | Không có điểm vào phục hồi UI. `restoreDatabaseBackupSafely` có kiểm integrity và rollback helper. F27. | Demo restore profile sạch/upgrade, chế độ offline và hỗ trợ lỗi file hỏng. |
| J31 Nâng cấp | Chạy NSIS/portable theo gói → app giữ legacy userData → pre-migration backup/SQLite, hydrate profile. RC smoke không cover mọi dữ liệu. F19/F27/F30. | Kiểm installer + portable trên profile fixture đầy đủ, có rollback. |

## Lỗi và phục hồi

| Bắt đầu và mục đích | Luồng thực tế, thay đổi state và xử lý lỗi | Đích đề xuất |
|---|---|---|
| J32 Tệp thiếu | Play → verify → availability cập nhật → banner/skip theo queue policy; relink từ row/Missing. F04/F12/F30. | Phân biệt file thiếu và ổ offline. Giữ ID, không tự thay master. |
| J33 Định dạng không hỗ trợ | Import file/folder → kiểm extension/container/parsing; lỗi media khi không decode, banner và bounded skip. F03/F12/F21. | Báo lỗi rõ và không yêu cầu codec pack cho playback hỗ trợ. |
| J34 Metadata hỏng | Scan parser có fallback cho dữ liệu thiếu và phản ánh lỗi tệp; override sửa theo track. FLAC sanitize/ALAC resolver theo pipeline tương ứng. F03/F16. | Giữ file, mark đúng mức độ và artifact kiểm tra theo codec. |
| J35 Host unavailable | Server/Library remote request hoặc phát → SmartConnection thử đường đủ điều kiện/backoff → lỗi/disconnect. F24/F25/F30. | Thông báo nguồn offline, giữ scope local và chỉ retry theo intent. |
| J36 Client mất mạng | Track đang phát → network hint/failure → đổi transport hoặc recover sau xác minh; generation chặn việc stale. F24/F30. | Giữ Pause/Stop, đánh dấu reclaim và resume đúng position. |
| J37 Remote auth fail | Token hết hiệu lực hoặc permission bị thu hồi → Host deny → Client status; reconnect cần quyền hợp lệ. F23/F24. | Thông báo quyền riêng với lỗi mạng. Không dùng metadata/media cache sau revoke. |
| J38 Endpoint verify fail | Host verification hoặc Client descriptor/TLS fail → không READY/kết nối; dọn route sở hữu theo lifecycle. F24. | Gợi ý verify/sync lại với đúng Host và consent. |
| J39 Sleep/Resume Windows | Main power monitor → Host/Client reconcile; wake kiểm lại endpoint/generation và power blocker. F24/F26. | Thử hai máy, không autoplay sau Pause và không giữ blocker sau thoát. |
| J40 Đổi thiết bị phát âm thanh | Tuyến HTML audio/Web Audio dùng output mặc định. Không tìm thấy selector `setSinkId` hoặc handler `devicechange` của sản phẩm. F12/F17. | UAT loa/tai nghe/USB/Bluetooth và xử lý mất thiết bị; đánh giá media keys riêng. |
| J41 DB hỏng/không mở được | SQLite init/integrity warning hoặc startup exception → diagnostics/resilience. Restore helper có test, luồng phục hồi UI còn thiếu. F27/F30. | Chỉ dẫn an toàn, tránh silent destructive reset và giữ bản gốc để phục hồi. |
| J42 Shutdown gián đoạn | `before-quit` chặn Connect mới, drain, dọn Host/Client rồi close DB. Kill/crash phụ thuộc WAL/reopen và log giới hạn. F26/F30. | Test graceful và kill fixture, rollback, stale route/resource cleanup và giữ commit cuối. |

[Main lifecycle](../../src/main/index.ts) [LibraryService](../../src/main/services/library-service.ts) [SmartConnectionManager](../../src/main/services/connect/smart-connection-manager.ts) [IPC](../../src/main/ipc/register-ipc.ts) [User Guide](../USER_GUIDE.md)
