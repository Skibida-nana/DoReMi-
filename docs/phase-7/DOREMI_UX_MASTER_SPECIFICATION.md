# DOREMI UX MASTER SPECIFICATION

> **Bổ sung 02/12/2026 · Phase 7.2.** Giữ nguyên nội dung nghiên cứu v1.0-draft dưới đây. Với hành vi đích, [D01–D15](DOREMI_PRODUCT_DECISION_CONTRACT.md) thay phần đề xuất xung đột: §5 giữ manual queue, LIFO giữa thao tác, Previous 3s, scope Library/filter, restore paused và Sleep Timer trong Player; §6 một nguồn, bỏ All Sources khỏi phạm vi và phân biệt album edition; §7 personalization theo ngữ cảnh; §8 bảy nhóm; §11 hoãn Converter/Analyzer UI; §13 Backup/Restore app data; §16 giữ Phase 07/08/09 và 6.7/6.8 UNKNOWN. Search initial context, thứ tự batch, Repeat/Clear, timer settings, đánh giá codec/signing và phân bổ Wxx vẫn cần review. Baseline R2 trong draft là lịch sử. [Baseline R3 và cổng hiện hành](PHASE-7.2-CONSOLIDATION-REPORT.md) [Đối chiếu](DOREMI_UX_DECISION_TRACEABILITY.md)

**Phiên bản:** v1.0-draft · 02/12/2026  
**Trạng thái:** Đề xuất tiêu chuẩn sản phẩm; chưa kiểm toán repository sống, chưa nghiệm thu implementation.  
**Phạm vi:** Windows 10/11 x64 trước; hành vi dùng chung cho nền tảng tương lai.  
**Đối tượng:** Chủ dự án, Codex và các coding agent được phép làm việc với DoReMi.

> Less interface. More music. — Simple outside. Intelligent inside.

## 0. Cách sử dụng tài liệu

- Đọc AGENTS.md → .ai-context/CURRENT_STATE.md → .ai-context/NEXT_TASK.md trước; sau đó đọc mục liên quan trong tài liệu này. Đối chiếu roadmap, ADR, KNOWN_ISSUES và code khi cần. Không quét toàn repo theo mặc định.
- Các từ MUST / PHẢI là yêu cầu sản phẩm đề xuất để nghiệm thu sau khi chủ dự án duyệt; SHOULD / NÊN là hướng ưu tiên; MAY / CÓ THỂ là tùy chọn. Không suy ra một tính năng đã có chỉ vì xuất hiện trong tài liệu.
- Mã UX-SP/AM/YM/PX/RN/FB là 144 ứng viên từ sáu vòng nghiên cứu qua tài liệu. Phụ lục truy vết hợp nhất từng ID vào một yêu cầu chính, không phải 144 ticket triển khai.
- Hai trục trạng thái độc lập: (a) disposition KEEP/FIX/IMPROVE/ADD/DEFER sau audit; (b) evidence UNKNOWN/IMPLEMENTED/LAB_PASS/PHYSICAL_PASS/RELEASE_PASS/BLOCKED. Không ghi PASS nếu chưa có chứng cứ. ADD chỉ khi chứng minh thiếu và được duyệt. Một feature đã có không phải viết lại.
- Ưu tiên gốc P0 playback > P1 audio quality > P2 personalization/UI > P3 library > P4 sources/connect > P5 codec infra > P6 audio tools. Các mức Must/Should/Defer bên dưới chỉ là phạm vi release, không thay thế thứ tự ưu tiên gốc.
- Nếu có xung đột giữa tài liệu và source: source mô tả hành vi hiện tại; luật sản phẩm/bảo mật đã duyệt mô tả hành vi đích. Ghi discrepancy, không tự đổi luật hoặc roadmap. Tài liệu này không có quyền tự động mở phase mới.

## 1. Baseline và điều kiện vào Phase 7

Handoff 29/11/2026: Electron + React + TypeScript + SQLite; package `lossless-player`, appId `com.losslessplayer.desktop`, data `%APPDATA%\Lossless Player`; Windows 10/11 x64, CPU dòng U, RAM 8 GB, iGPU. Core, Library, Editorial/Focus Vinyl, Codec Engine, Connect LAN/Remote, Smart Connection, Power Management đã được ghi nhận; trạng thái mới nhất phải xác minh trong repository.

Trace 02/12/2026 ghi build `phase66.7-uat-fix4-r2-20261202`, app `1.0.0-rc.9`, revision `2ae46070c3f7bd89aaa6630ece1e543a6d0fcea2`. Trên máy trace: preference rotation true nhưng effective false; prefers-reduced-motion true; devicePixelRatio 1.25. Người dùng sau đó xác nhận đã bật được rotation do cài đặt máy. Không coi đó là lỗi rotor chắc chắn còn mở; kiểm tra lại trạng thái, không ép bỏ qua reduced motion. Lỗi chữ chồng dòng cần đánh giá riêng; tonearm đè lên lyrics là chủ ý được phép. Độ trễ chuyển bài được người dùng quan sát giảm từ 3–4s xuống khoảng 1s ở đợt trước, chưa phải benchmark đủ điều kiện. FIX2 đã từng ghi adaptive forward buffer / warmup chưa được kích hoạt đầy đủ; kiểm tra build mới nhất trước khi thay đổi.

**Gate G0:** xác định nhánh/HEAD, buildId, schema, danh sách blocker Phase 6 và UAT thật. Nếu chưa có xác nhận đóng Phase 6, chỉ audit/đề xuất Phase 7; không sửa production, không gắn stable tag. Giữ build cũ, không thay đổi đường dẫn dữ liệu. Không `git reset --hard`, `git clean` hoặc xóa dữ liệu làm việc của người dùng.

Handoff cũ ghi Phase 07 Advanced Listening Experience + UI Fix, Phase 08 Comprehensive Optimization, Phase 09 Final Release. 12 workstream W01–W12 trong tài liệu này là khung Phase 7 mới đề xuất (tương ứng 7.1–7.12 trong cuộc trao đổi), **không phải thay thế tự động roadmap chính thức**. Audit phải kiểm tra đủ các subphase Phase 6 còn lại (6.7/6.8 nếu có), Android Client và thứ tự release; chốt với chủ dự án trước khi sửa roadmap. Release cleanup có thể chuẩn bị trong W11 nhưng release gate cuối vẫn tuân theo roadmap được duyệt.

## 2. Product principles và Protected UI [UX-01, UX-02]

- Music First: phát nhạc ổn định, âm thanh trung thực; không hy sinh audio để thêm UI.
- Less but better: không dashboard; không thêm sidebar item khi action theo ngữ cảnh đủ tốt. Không biến Home thành nhiều hàng recommendation.
- Local First: không tài khoản, quảng cáo, telemetry hay cloud bắt buộc. Không tự mở truy cập mạng hoặc quyền mới.
- Progressive disclosure: mỗi chức năng có nơi quản lý chính; điểm truy cập phụ dùng cùng state. Ẩn chi tiết khi không liên quan, không giấu action bảo mật hoặc thao tác thường dùng.
- Protected: Editorial Home/Giant Typography; Playlist hiện tại + Editorial Gallery 7 thẻ + hiệu ứng chuyển thẻ; Editorial Album Gallery/Coverflow; Dual-Tone Now Playing; Focus Vinyl, artwork, tonearm, radial lyrics; Theme, Font, Profile. Tonearm có thể đè lên lyrics có chủ ý. Cấm chữ tự chồng dòng/cắt glyph, không cấm tonearm overlay.
- Chỉ sửa bug, accessibility, responsive, tài nguyên và hành vi; redesign vùng được bảo vệ cần quyết định riêng của chủ dự án. Ghi ảnh trước/sau ở cùng DPI, theme, dữ liệu; không thay thiết kế vì benchmark đối thủ.

## 3. Information architecture và Navigation [UX-03, UX-04, UX-05]

### 3.1 Nơi đặt chức năng

| Nhu cầu | Nơi chính | Nơi truy cập phụ |
|---|---|---|
| Bắt đầu nghe | Home/Playlist hiện tại | Mini Player nếu có phiên |
| Tìm nội dung | Search | Lọc trong danh sách hiện tại |
| Duyệt nhạc | Library | Album/Artist/Folder detail |
| Quản lý playlist | Playlist hiện tại | Menu bài hát |
| Điều khiển phiên | Player | Media keys, Queue |
| Thưởng thức | Now Playing | Mini Player mở trực tiếp |
| Tùy chỉnh âm thanh | Audio Lab | Settings/âm thanh dẫn tới |
| Chia sẻ và ghép nối | Connect | Library source picker dẫn tới |
| Lịch sử và thống kê | Statistics | Entry nhỏ trong Library/Search nếu cần |
| Cá nhân hóa | Profile/Settings hiện có | Không nhân bản state |
| Cấu hình dài hạn | Settings | Deep link từ đúng ngữ cảnh |
| File tools | Menu bài hát/công cụ | Settings codec quản lý dependency |
| Debug | Developer build | Không có entry ở Release |

Giữ cấu trúc route hiện tại nếu đáp ứng; không tự xóa Audio Lab, Statistics, Profile khỏi sidebar. Không mở For You mới mặc định. Các filter, dropdown, panel, context menu và secondary action phải có lý do sử dụng rõ ràng; không tăng tầng điều hướng vô ích.

### 3.2 Trạng thái độc lập

- Playback: source + current entry + media timeline + intent + queue + repeat/shuffle + DSP.
- Navigation: route, back/forward, detail ID, history.
- View: query, filter, sort, scroll/anchor, selected source, tab.
- Source browsing khác playback source, khác connection mode và transport, khác audio output. Chuyển tab, search scope, theme hoặc mở Settings không reset Audio Engine hay hủy audio request.
- Back khôi phục view state hợp lệ; nếu dữ liệu đã thay đổi, giữ anchor gần nhất có thể. Search request cũ không ghi đè query mới; cache key chứa source/permission/revision khi cần. Hủy task view không hủy task media.
- Không tự kéo người dùng về Now Playing khi phát bài từ danh sách; có entry mở Now Playing. Khi quay lại Focus Vinyl, rotor/lyrics tái đồng bộ từ runtime.

## 4. User journey map [UX-06, UX-07, UX-08]

| Journey | Luồng đích | Ngoại lệ |
|---|---|---|
| Cài mới | Chọn thêm thư mục hoặc ghép Host → bắt đầu nghe | Có thể bỏ qua thiết lập; không ép tài khoản/codec/Theme |
| Mở lại | Khôi phục bài, vị trí, queue và cấu hình → người dùng Play | Nguồn offline: giữ phiên, hiện trạng thái không khả dụng |
| Tìm bài | Search → chọn kết quả → Play | Không kết quả: gợi ý thử từ khóa khác; không giả nội dung |
| Album/Artist/Folder | Duyệt → chọn bài hoặc Play tập hợp | Bảo toàn thứ tự và ngữ cảnh nguồn |
| Playlist | Chọn playlist → Play | Không thay đổi gallery hoặc thứ tự gốc do shuffle |
| Thêm bài | Context menu → chọn playlist/queue | Toast, không chuyển trang ngoài ý muốn |
| Tùy chỉnh | Settings → nhóm → tùy chọn | Thay đổi an toàn áp dụng ngay; nguy hiểm xác nhận riêng |
| Kết nối | Connect → ghép/cấp quyền → chọn thư viện | Thiếu quyền/Remote sync hướng dẫn đúng bước |
| Mất mạng | Tự retry có giới hạn → resume nếu intent Play | Pause/Stop không tự phát; fail closed khi lỗi bảo mật |
| Bảo trì | Settings dữ liệu → backup/restore/relink | Không xóa file gốc, xác nhận phạm vi |
| Đóng app | Lưu phiên hợp lệ → dọn tài nguyên | Xử lý crash/partial write an toàn |

Quét thư viện incremental, hiển thị dần bài đã sẵn sàng nếu kiến trúc đảm bảo consistency; công việc nền có ngân sách. Empty state ngắn, một action chính nếu cần; giữ giao diện dùng được nếu một phân hệ lỗi. Onboarding không ép nhiều bước.

## 5. Playback Behavior Contract [UX-09..UX-14]

### 5.1 Mô hình hành vi (không áp đặt schema/code mới)

`Session = currentEntry + sourceIdentity + context + manualQueue + history + shuffleState + repeatState + playIntent + generation + playbackPosition`.

`TrackRef` phải phân biệt source/track/version theo định danh backend; queue entry có identity riêng để cùng một bài có thể được thêm chủ ý nhiều lần. Không coi tên bài giống nhau là file giống nhau. Không nhầm UI đang duyệt với nguồn phát.

### 5.2 Hành động và hiệu ứng

| Action | Hành vi đích |
|---|---|
| Play từ Search | Phát đúng một bài đã chọn, không tự chọn kết quả khác. Natural end dùng Auto Continue nếu được bật. |
| Play từ Album/Playlist/Artist/Folder/Library | Tạo context từ danh sách hiện tại, bắt đầu tại bài chọn; thứ tự theo ngữ cảnh. |
| Play Next | Chèn ngay đầu manual queue (LIFO qua nhiều thao tác riêng, giữ thứ tự nội bộ của batch). |
| Add to Queue | Nối cuối manual queue, trước phần context còn lại. |
| Play một bài/phiên mới | Đổi context theo ý định rõ ràng; chính sách xóa hay giữ manual queue khi thay phiên cần audit và duyệt, không silently thay hành vi cũ. |
| Remove queue entry | Xóa đúng entry, không xóa file/playlist. |
| Reorder queue | Tôn trọng thứ tự chủ động; không reorder bởi recommendation. |
| Shuffle | Xáo trộn phần context hợp lệ, không reset bài đang phát, không xáo manual queue mặc định. |
| Shuffle album/playlist | Tạo phiên theo ngữ cảnh đó và bật shuffle. |
| Smart Shuffle | Giảm lặp gần nhau, ưu tiên thuật toán hiện tại nếu phù hợp; không tự chèn nội dung ngoài context. |
| Repeat | Giữ OFF/ONE/ALL/ONCE/TWICE hiện có; audit nghĩa bộ đếm và reset trước khi đổi. |
| Radio / Nghe tương tự | Hành động chủ động tạo context khám phá; optional, không đồng nhất Auto Continue. |
| Pause | Giữ vị trí; cấm auto resume do network recovery. |
| Stop | Hủy ý định phát, invalidate async generation; giữ/xóa queue theo behavior hiện có đã duyệt. |
| Sleep Timer | Dừng theo policy đã chọn; không để auto next/reconnect đánh thức phiên. |
| Resume | Chỉ khi người dùng yêu cầu hoặc phục hồi phiên đang có intent Play trong runtime hợp lệ. |

**Quyết định còn mở:** giữ manual queue khi Play một context hoàn toàn mới, semantics Repeat All với manual queue, Repeat Once/Twice, Previous sau seek, Play Next nhiều lần. Bảng trên là default đề xuất; audit không được tự thay behavior đã được chủ dự án duyệt. Nếu cần đổi phải lập ADR và test rõ.

### 5.3 Quy tắc chọn bài kế tiếp

1. Chặn khi Stop/Sleep Timer đã kết thúc, phiên bị thay thế, quyền không hợp lệ hoặc không còn ý định phát. Không áp dụng kết quả async cũ.
2. Natural end xét Auto Next và repeat-one/finite repeat theo contract hiện có. Next thủ công là action riêng: không mặc định buộc repeat-one lặp lại. Khi Next trong trạng thái Pause, giữ ý định Pause nếu policy được duyệt.
3. Nếu được phép tiến: manual queue → context hợp lệ → repeat-context (Repeat All) → Auto Continue khi đã hết context và được bật → dừng. Repeat All không lặp lại manual entries đã tiêu thụ theo default đề xuất. Những semantics chưa được duyệt phải kiểm tra ở audit.
4. Không có ứng viên hợp lệ: retry/skip có giới hạn; không loop vô hạn, không tự đổi source hoặc thay phiên bản file.

### 5.4 Async safety và khôi phục

- Kết quả play/seek/metadata/recommendation/remote request chỉ commit nếu còn đúng session generation, request identity, source revision và playIntent. Stop, Sleep Timer, Play mới và quyền bị thu hồi vô hiệu hóa tác vụ cũ phù hợp.
- Handover LAN↔Remote cùng Host, cùng track/version: giữ position, queue, DSP, repeat, shuffle, history và intent. Không tính hai lượt nghe; không thay file theo tên. Retry có giới hạn, không vượt quyền.
- Session persistence có version/validation, atomic hoặc cơ chế an toàn tương đương; lưu trackRef, position, queue/context, settings thích hợp. Không lưu raw token trong session, không khôi phục request cũ. Sau cold start mặc định paused, không tự phát ngoài ý muốn. Tôn trọng preference đã lưu hợp lệ.
- Kiểm thử natural end/Next/Previous, Stop→Resume, Pause trong buffering, tắt Auto Continue khi resolver đang chạy, queue duplicate, repeat finite, empty library, missing files, rapid Next và seek. Dùng state table/test fixtures trước khi sửa engine.

## 6. Library, Search và metadata [UX-15..UX-18]

- Giữ Songs/Albums/Artists/Folders/Playlist theo hiện trạng; một trải nghiệm dùng chung giữa nguồn. Ưu tiên source picker chỉ khi có >1 nguồn khả dụng/đã lưu, không tạo hàng loạt route Local/Remote/Cloud. Có thể nghiên cứu All, không mặc định tải toàn Remote library hoặc trộn nguồn; permission isolation, source-specific IDs và pagination phải giữ nguyên.
- Search toàn cục khác lọc danh sách; ưu tiên exact title (gốc và chuẩn hóa), title+artist, partial title, artist/album/playlist; filename fallback. Chuẩn hóa Unicode, đ/d, dấu tiếng Việt, case, khoảng trắng, punctuation; không xóa ngữ nghĩa CJK. Search lyrics/quality tokens chỉ nếu có index phù hợp, không giả khả năng.
- View state: giữ query, filters, source, sort, anchor khi quay lại; debounce/cancel hoặc generation guard; latest result wins. Kết quả không có quyền hoặc đã stale không phát được.
- Metadata per-field: user override > embedded > fallback theo contract đã có; giữ Custom > external LRC > embedded đối với lyrics. Chỉnh metadata phản ánh nhất quán ở mọi view. Remote read-only không cho sửa file Host.
- Album Artist, Disc Number, Track Number, compilation, phiên bản live/remaster/deluxe; không tự gộp album/file theo tên. Artwork thumb/full cache dùng đúng revision.
- Thông tin bài hát: tên, nghệ sĩ, album, metadata, lyrics, định dạng, sample rate/bit depth nếu biết, nguồn và khả dụng. Không thêm panel debug. Batch editing optional; mixed values khác yêu cầu xóa.
- Xóa khỏi queue/playlist/library/nguồn khác xóa file. Mặc định giữ file vật lý; không bổ sung destructive file operation cho release. Restore/relink giữ identity khi xác minh được; rescan không xóa overrides. Không tự tạo bản sao remote trong SQLite cục bộ ngoài contract cache hiện tại.

## 7. Personalization không dashboard [UX-19..UX-21]

### 7.1 Phạm vi tối thiểu

Auto Continue ổn định là bắt buộc; cải thiện recommendation nhẹ là SHOULD nếu dữ liệu hiện tại đủ. Không xây thêm trang For You, không chèn đề xuất vào Editorial Gallery; các điểm truy cập khả dĩ: menu “Nghe nhạc tương tự”, Queue khi hết context, Search history nếu đã có, Library history nhỏ. Không bổ sung tất cả điểm truy cập cùng lúc.

### 7.2 Recommendation policy

- Chọn ứng viên theo source + quyền + trạng thái khả dụng; loại tệp hỏng, vừa phát, excluded; metadata artist/album/genre và history nếu được phép. Không mặc định cross-source. Với thư viện nhỏ dùng fallback có kiểm soát, không lặp vô hạn khi Repeat tắt.
- Không tự chèn vào manual queue; không chạy nền liên tục, không tải audio chỉ vì tính ứng viên. Truy vấn có giới hạn, cache theo generation/revision; kết quả stale bị bỏ.
- Không yêu cầu cấu hình trọng số. Trọng số minh họa trong nghiên cứu không phải tham số production. Đánh giá diversity, tỷ lệ lặp, latency và CPU trên fixture thực tế trước khi tinh chỉnh.
- Ghi lượt nghe dựa trên actual playback theo contract Statistics hiện có; không tính lúc chỉ queue/probe, không tăng count khi seek/reconnect, không đánh dấu skip khi lỗi mạng. Tách explicit skip khỏi system interruption. Không chia sẻ lịch sử Client cho Host ngoài quyền rõ ràng.
- Privacy: tắt ghi lịch sử mới khác xóa cũ; tắt personalization khác tắt Auto Continue. Nếu có chức năng quản lý history, giải thích phạm vi; không bổ sung toggle chưa có nhu cầu. Không gửi telemetry.
- Smart Playlist, lưu Queue thành playlist, saved filters, explicit radio, history session view, dislike/undo: optional sau audit, không tự mở scope. Sonic analysis, Guest DJ, radio builder phức tạp: DEFER.

## 8. Settings Architecture [UX-22..UX-24]

| Nhóm đề xuất | Nơi quản lý chính / nội dung |
|---|---|
| Giao diện | Theme, font, Now Playing preference, motion; Profile link khi liên quan |
| Phát nhạc | Auto Continue, restore, Fade, hành vi mặc định |
| Âm thanh | ReplayGain, chất lượng thực, link Audio Lab, codec nâng cao |
| Thư viện | Thư mục nguồn, scan, exclusions, missing files/relink |
| Kết nối | Link Connect; không tạo bản sao quản lý Host/permission |
| Dữ liệu & quyền riêng tư | Backup/restore, cache, history và quyền dữ liệu |
| Giới thiệu & trợ giúp | Version/build nhận diện, guide, licenses |

Bảy nhóm là đề xuất IA, không cố định UI. Audit từng setting: tên hiển thị, storage key, default, owner, scope (global/profile/source/device/session/host), điều kiện khả dụng, apply timing, reset policy, accessibility, test. Không tăng setting count vô ích. Một nguồn state; link phụ không nhân đôi preference.

- Default giữ thiết lập cũ: EQ/RG opt-in; Host/Remote off khi chưa bật; Auto Continue theo preference hiện có; không auto play cold start; Automatic nếu được cấu hình phù hợp. Không ghi đè người dùng khi upgrade.
- Safe immediate: theme/font/motion, đơn giản và đảo ngược. DSP thay đổi qua pipeline an toàn. Network exposure, revoke quyền, restore database, destructive reset cần xác nhận riêng và phản hồi trạng thái thực (pending/success/error). Không hiển thị thành công trước khi backend xác nhận.
- Dependent settings: tùy chọn chi tiết khi feature bật; nếu cần giải thích cách bật thì disabled có lý do hoặc link. Quản lý quyền, tắt Host và thu hồi Remote phải dễ tìm; không ẩn việc bảo mật.
- Reset theo nhóm nếu hỗ trợ, xác nhận phạm vi; không xóa playlist/history khi reset theme. Settings Search tùy audit, không chữa IA tệ bằng search. Buffer/socket/retry params, dev tooling không xuất hiện Release.

## 9. Interaction standards và Accessibility [UX-25..UX-27]

- Context menu thứ tự đề xuất: Phát ngay → Phát tiếp theo → Thêm vào hàng đợi → Thêm vào playlist → Đi đến album/nghệ sĩ → Nghe tương tự nếu có → Thông tin → thao tác nguồn đặc thù. Chỉ hiện action được hỗ trợ; nếu user có thể khắc phục thì giải thích disabled. Remote không mở đường dẫn vật lý Host.
- Toast nhẹ cho action thành công, undo nếu thật sự khôi phục được; lỗi tạm thời hiển thị tại vùng liên quan và retry bounded; lỗi cần người dùng can thiệp có next action; bảo mật/destructive action có xác nhận. Không toast spam do retry. Không đưa raw secret vào UI.
- Loading giữ bố cục; empty/error state không chặn Player; không fake progress. Cancel phải hủy đúng task. Drag/drop có keyboard alternative nếu hỗ trợ; xác nhận rõ khi ghi đè dữ liệu.
- Keyboard: audit existing shortcuts, conflict, input focus, media keys, Escape, back/forward. Space không toggle playback khi đang nhập/activate control. Đề xuất Ctrl+K global search, Ctrl+F context filter nếu không xung đột; chưa mặc định remap.
- DPI 100/125/150/200%, laptop 1366×768 và 1920×1080, HiDPI; font tiếng Việt/CJK, keyboard focus, tab order, accessible label, contrast, reduced motion. Rotor dùng trạng thái effective preference + media runtime; OS reduced motion phải được tôn trọng theo policy rõ, không ép quay. Nếu có tùy chọn ghi đè accessibility, phải là quyết định rõ của người dùng, không ngầm định.
- Lyrics: line grouping theo kích thước thực, timestamp/unsynced fallback, seek sync nếu có, không chồng dòng hoặc mất dấu. Cho phép tonearm overlay như chủ ý. Giữ 2 chế độ Now Playing; giảm render khi hidden, khôi phục trạng thái thật khi visible. Không đổi animation đặc trưng chỉ để đồng nhất timing.

## 10. Connect Experience [UX-28..UX-30]

### 10.1 Vai trò và luồng

- Ba nhiệm vụ: nghe thư viện khác (Client), chia sẻ thư viện (Host), quản lý kết nối/quyền. Một máy có thể nhiều vai trò nếu backend hỗ trợ. Local vẫn hoạt động khi Host/Client lỗi.
- Host: bật chủ động → kiểm tra điều kiện LAN → QR/mã one-time → cấp quyền → tùy chọn Remote HTTPS (consent rõ, chỉ Host cần Tailscale theo kiến trúc hiện có). Không tự cấp remote token hoặc bật Funnel.
- Client: ghép thiết bị → ghi nhớ Host đã xác minh → nghe LAN → nếu cần Remote, đồng bộ descriptor/token theo quy tắc đã có. Check readiness dựa vào xác minh runtime, không phải checkbox người dùng tự đánh. Có thể giảm thao tác sync chỉ khi vẫn bảo toàn security contract.
- Dùng source picker để duyệt thư viện; không đánh đồng source, transport và output. Duyệt Local không làm dừng remote playback. Không tự đổi nguồn khi hết queue hoặc khi host offline.
- Automatic ưu tiên LAN khi khả dụng/xác minh, LAN Only/Remote Only tôn trọng lựa chọn. Active transport hiển thị ngắn, không yêu cầu người dùng chọn IP/port. Chỉ báo Sẵn sàng từ xa không bảo đảm Host sẽ luôn thức/có mạng.
- Giữ TLS SPKI pinning, signed endpoint descriptor, public CA validation, quyền per-device, remote token riêng, DPAPI, revoke, gateway allowlist, path/file guards, fail-closed. Cache phải tuân theo security contract; không mở rộng quyền vì UX. Không đưa token/URL nhạy cảm vào log; không tự bypass TLS.

### 10.2 Trạng thái và xử lý lỗi

| Trạng thái thực | Thông báo | Hành động |
|---|---|---|
| Connecting/reconnecting | Đang kết nối lại | Retry có giới hạn |
| Verified LAN | Đã kết nối · mạng nội bộ | Mở thư viện |
| Verified Remote | Đã kết nối từ xa | Mở thư viện |
| No network | Không có kết nối mạng | Thử lại khi mạng có |
| Host unreachable | Không thể kết nối máy chủ | Kiểm tra Host/mạng; không đoán Host đã tắt |
| Remote info missing | Cần đồng bộ kết nối | Hướng dẫn LAN sync |
| Permission missing/revoked | Cần cấp quyền / quyền đã bị thu hồi | Dừng truy cập theo contract; quản lý quyền |
| Identity verification failure | Không thể xác minh máy chủ | Fail closed, ghép lại được ủy quyền |
| Stream interrupted | Đang tải nhạc / gián đoạn | Giữ position/intent; phục hồi có giới hạn |
| Port conflict | Không thể mở chia sẻ thư viện | Kiểm tra instance; không tự đổi endpoint |

Power policies giữ hiện trạng: theo hệ thống; giữ thức khi streaming; giữ thức khi Host bật. Giải thích ảnh hưởng điện/pin, màn hình có thể tắt. Host off không duy trì listener, discovery, power lock. Không tự bật Wake-on-LAN/public access. UI-BACKLOG-03 gauges: không mặc định đưa CPU/RAM/network dashboard vào Release; chỉ nghiên cứu trạng thái hữu ích hoặc developer diagnostics theo yêu cầu đã duyệt.

## 11. Audio Experience và Codec Engine [UX-31..UX-34]

- Phân biệt file nguồn → transport → decode → DSP → output; chỉ hiển thị thông số runtime xác minh được. Codec/bit depth/sample rate nguồn không chứng minh Bit-Perfect hoặc chất lượng bản thu. Unknown hợp lệ. Nhãn lossless/Hi-Res phải mô tả cấp nguồn; không cảnh báo MP3 như lỗi.
- Một điểm truy cập thông tin âm thanh nhỏ trong Player/Track Info nếu cần. Không buộc thêm toàn bộ Signal Path trước release nếu thông tin hiện tại đủ. Không thu thập sampler liên tục chỉ để render panel đóng.
- Audio Lab: giữ Graphic 10-band, Parametric EQ, presets, ReplayGain; audit DSP chain/order, bypass giữ preset, hai EQ tương tác thế nào, gain/headroom/clipping, thay đổi âm lượng an toàn. Không thêm cảnh báo clipping nếu không có dữ liệu đo. Tách Track/Album Gain, scanner/reader/playback/tag writer. Không mặc định quét toàn library. Không tự thay output hoặc volume 100% khi device change/resume.
- Fade hiện có không mặc định là true Crossfade hoặc Gapless. Kiểm toán semantics; không quảng bá chưa xác minh. WASAPI Exclusive/ASIO/native backend/convolution/multiroom là DEFER, không viết lại Audio Engine trong Phase 7.
- Codec registry phân biệt playback/decode, metadata read, encode, analyze, convert from/to. Thiếu optional encoder không chặn core playback. Kiểm toán GUI vs backend; không mặc định tất cả format đã hỗ trợ. Tool lazy-load, process bounded, trust validation, shell false theo quy tắc hiện tại.
- Nếu Converter có UI, chọn định dạng + destination + nâng cao tùy nhu cầu; không overwrite nguồn, không tự xóa file, xử lý cancel/partial output/disk full/process cleanup. Conversion DSP độc lập Playback DSP. Lossy→FLAC không phục hồi thông tin đã mất. Integrity check không chứng minh nguồn gốc lossless. Kiểm tra giấy phép từng binary, DLL, FFmpeg trước bundle.

## 12. Performance policy [UX-35..UX-36]

- Audio path ưu tiên. Current audio/seek/user play ưu tiên hơn prefetch, artwork, scan, recommendation, conversion. Không để task phụ tranh resource slot. Không tự mở adaptive forward buffer/warmup bị tắt ở checkpoint cũ; cần xác nhận trạng thái mới và gate riêng.
- Buffer, streaming cache và offline downloads là khái niệm khác; cache không đồng nghĩa file offline đầy đủ. Resource mode của Codec Engine không điều khiển subsystem khác ngầm định. Background sampler/render/worker chỉ hoạt động khi có nhu cầu và được dọn khi đóng.
- Virtualized list/queue, bounded query, incremental scan, artwork thumb/full cache, source-specific pagination. Không load toàn bộ DB/Remote library vào renderer. Test 100/1k/10k/50k tracks; 100k stress optional. Không dùng test data trên thư viện thật nếu có nguy cơ thay đổi.
- Benchmark baseline cùng máy, build, dữ liệu, source, codec, DPI, network, cold/warm state, thời gian đo. Ghi median/P95, n, CPU/RAM/GPU, first audio, transition gap, rebuffer count/duration, request count, DB writes. Không bịa target tuyệt đối trước baseline. Định hướng không regression so với baseline ổn định; nếu tradeoff có bằng chứng, chủ dự án duyệt. Laptop U/8 GB/iGPU là mục tiêu, không phải kết quả benchmark đã PASS.

## 13. Release policy [UX-37..UX-39]

Một codebase, nhiều build profile. Tên `development` / `release` là gợi ý, dùng cơ chế đóng gói hiện có nếu phù hợp. Developer/internal test có diagnostics, trace, benchmark, test flags; release loại entry, route, menu, debug IPC/handler/test hook hoặc chặn bằng build/runtime boundary đáng tin cậy; không chỉ CSS hide. Không expose DevTools mặc định nếu không cần. Không tắt core error handling để làm sạch UI.

Release vẫn giữ Audio Lab, Codec Manager hợp lệ, signal/source info, Connect status/permissions, power policy, backup/relink, guide, local bounded crash logs đã redacted. Không telemetry. Không secret hoặc raw remote tokens trong trace. Không thay userData path, appId/package identity hoặc migration tự phát; backup/restore mô tả đúng phạm vi (DB/config không phải backup toàn bộ nhạc; DPAPI secret không mặc nhiên portable). Giữ old installer và artifacts, không ghi đè release đã nghiệm thu.

Gate cuối: lint/build/test:electron bằng npm.cmd theo AGENTS và test suite hiện hành; kiểm thử đúng packaged candidate, không chỉ dev. Kiểm tra asar/packaging debug boundary, install mới + upgrade trên dữ liệu test + rollback plan, license notices và dependency trust. Automated PASS không thay physical UAT. Không tag stable hoặc phân phối trước chủ dự án duyệt; không tuyên bố 0 bugs tuyệt đối, chỉ 0 blocker/critical đã biết chưa xử lý.

## 14. Multi-platform contract [UX-40]

Windows là phạm vi triển khai trước; Google Drive là nguồn tương lai PC và nền tảng sau (không SoundCloud). Android single-APK cho phone/tablet/TV/Android head unit là định hướng, xác minh roadmap. Android Auto/Automotive khác head unit Android độc lập; thiết kế theo yêu cầu an toàn riêng. Không dùng lyrics/video/Audio Lab phức tạp khi lái. Cùng behavior contract cho queue/source/playIntent/privacy nhưng layout/engine có thể khác; không ép chia sẻ toàn bộ implementation. Offline downloads, sync phiên đa thiết bị, native audio backend, sonic analysis và multiroom đều DEFER nếu chưa được duyệt scope riêng.

## 15. UX acceptance — test suite đề xuất (chưa chạy)

Đo số thao tác từ màn hình liên quan, không tính thời gian tìm nội dung tùy ý; không hy sinh bảo mật để đạt click target. Mục tiêu: Play bài đã chọn, mở Now Playing/Queue/Lyrics từ điểm liên quan ≤1 thao tác; thêm playlist ≤3; chọn Host đã lưu ≤2 sau thiết lập hợp lệ. Các target là đề xuất cần baseline và audit.

| Test ID | Kịch bản | Kết quả cần có | Loại |
|---|---|---|---|
| A01 | Fresh install Local, empty state | Thêm nguồn, nghe được, không ép setup tùy chọn | Physical |
| A02 | Upgrade profile cũ | Giữ library, playlist, metadata, EQ, preferences, identity | Packaged |
| A03 | Play → Search → Album → Back | Không gián đoạn; giữ query/filter/anchor | Auto/UI |
| A04 | Search Việt có/không dấu, mixed metadata | Kết quả đúng, stale query không overwrite | Auto/UI |
| A05 | Play từ Search, Auto Continue on/off | Đúng bài, phát tiếp/dừng theo preference | Auto + physical |
| A06 | Play từ album giữa danh sách | Thứ tự context đúng | Auto |
| A07 | Manual queue batch, duplicate, reorder | Đúng entry, không mất context | Auto |
| A08 | Play Next rồi Add to Queue | Thứ tự đã duyệt, manual trước context | Auto |
| A09 | Repeat, shuffle, finite repeat, Previous | Theo contract, không reset ngoài ý muốn | Auto |
| A10 | Stop/next liên tục/seek khi resolver chạy | Không stale commit | Auto |
| A11 | Pause/Stop/Sleep Timer khi rebuffer | Không tự phát lại | Auto + physical |
| A12 | Đóng/mở app, nguồn offline | Khôi phục phiên hợp lệ, mặc định paused | Packaged |
| A13 | Local FLAC/ALAC/WAV/MP3 | Phát/seek/next ổn, format info trung thực | Physical |
| A14 | EQ/RG/preset/bypass | Không mất config, không âm lượng bất thường | Auto + physical |
| A15 | Metadata override/rescan/relink | Giữ file gốc, identity và dữ liệu | Auto |
| A16 | Remove from playlist/library | Không xóa file nhạc gốc | Auto |
| A17 | Library nhiều nguồn, duyệt khác nguồn phát | Không gián đoạn, đúng quyền, ID riêng | Auto + physical |
| A18 | Pair LAN, Remote setup + sync | Quyền đúng, hướng dẫn đúng, client không cần Tailscale | Physical 2 máy |
| A19 | Remote ngoài LAN qua 4G/5G | Stream original, seek/next/pause/resume | Physical 2 máy |
| A20 | LAN↔Remote và mất mạng | Giữ position, queue, intent, không tính trùng history | Physical 2 máy |
| A21 | Revoke / identity mismatch | Fail closed, không bypass TLS/secret leak | Auto + physical |
| A22 | Host Sleep/Resume/off | Power policy, cleanup, trạng thái đúng | Physical |
| A23 | Lyrics synced/unsynced, Vietnamese/CJK | Không chồng dòng/cắt dấu; overlay tonearm được phép | UI + physical |
| A24 | Vinyl Host/Client, reduced motion, hidden | Đúng effective preference và actual media state | UI + physical |
| A25 | Playlist Gallery, Coverflow, theme/font | So sánh trước/sau, protected design giữ nguyên | Visual |
| A26 | 1366×768, DPI 100–200%, keyboard | Không clipping điều khiển, focus/labels hợp lý | Physical |
| A27 | Tệp hỏng/mất, ổ rời, ảnh lớn, optional tool lỗi | Core tiếp tục, lỗi có next action | Auto + physical |
| A28 | Backup/restore + secret policy | Phạm vi rõ, không plaintext token, dữ liệu hợp lệ | Packaged |
| A29 | Library 1k/10k/50k, idle, minimized | Baseline median/P95, resource bounded | Benchmark |
| A30 | Remote chuyển bài và nghe dài, codec mix | Đo rebuffer/latency so với baseline thật | Benchmark + physical |
| A31 | Release artifact inspection | Không diagnostics route/menu/export/test API truy cập được; log an toàn | Packaged/security |
| A32 | Clean install/upgrade Release | Đúng buildId, licenses, chức năng core, old data preserved | Packaged |

Mỗi kết quả cần test ID, buildId/commit, môi trường, expected/actual, evidence (test log/ảnh/video/trace đã redacted), trạng thái PASS/FAIL/BLOCKED/N/A, owner và next action. Không dùng PASS của build cũ cho build mới khi chưa đánh giá regression. Physical checks do người dùng/thiết bị thật thực hiện nếu agent không có môi trường.

## 16. Roadmap workstream đề xuất và gate

| W | Tên (mapping dự kiến) | Deliverable / exit gate |
|---|---|---|
| W01 | Product Experience Audit (7.1) | Feature inventory, screen/action/setting catalog, baseline, known issues, verdict; không production edits |
| W02 | Competitive UX Research (7.2) | Review 144 ID, đánh dấu documented vs observed vs unverified, ưu tiên 40 journey test trước đó nếu có app; không bắt buộc chạy hết app đối thủ |
| W03 | Information Architecture (7.3) | IA decision record, protected UI baseline, source/output/role model, roadmap mapping |
| W04 | User Flow & Navigation (7.4) | Onboarding/empty state, search/library/back state, dữ liệu an toàn; test A01–A04/A15/A16 |
| W05 | Playback Intelligence (7.5) | Behavior contract đã duyệt, state/race tests, DSP/restore regression; A05–A14 |
| W06 | Discovery & Personalization (7.6) | Auto Continue và recommendation tối thiểu, không thêm dashboard, optional features deferred |
| W07 | Settings Experience (7.7) | Setting registry, ownership/scope/apply/default, IA được duyệt, migration tests |
| W08 | Unified Interaction (7.8) | Context actions, toast/undo/error, info; consistent UI and access |
| W09 | Connect Experience (7.9) | Source picker/role/status/permission/power, physical A17–A22 |
| W10 | Accessibility & UI Refinement (7.10) | DPI/lyrics/vinyl/keyboard, audio info, resource benchmark, protected UI screenshots |
| W11 | Release Cleanup (7.11) | Profile split, no dev surface, license/security review, artifact test |
| W12 | Final UAT & Release Readiness (7.12) | A01–A32 evidence, blockers closed or deferred approved; handoff to actual stable release phase |

W01/W02 trước W03; W03 chốt trước khi đổi UX lớn; W04/W05 ưu tiên theo P0; W06 không mở rộng khi W05 chưa ổn; W07/W08 dùng inventory; W09 không phá Phase 6; W10 benchmark/visual; W11/W12 dùng candidate thật. W12 không tự động thay Phase 08/09 cũ.

Legacy UI backlog mapping (không đóng chỉ dựa trên nghiên cứu): UI-BACKLOG-01 rotor → W10 (recheck FIX4-R2 reduced motion); -02 unified library → W03/W04/W09; -03 gauges → W09/W11 (review developer-only vs hữu ích); -04 Server UI → W09; -05 lyrics compatibility → W10 (giữ Custom > LRC > Embedded; fixture Love Option/DNA/Instrumental nếu có). Legacy target 7.2/7.3/7.4 vẫn ghi trong roadmap hiện tại cho tới khi được duyệt remap.

## 17. Quy trình Codex / bộ nhớ dự án

- Sau mỗi task: ghi checkpoint, scope, source files liên quan, ADR, test evidence, buildId, blocker, next task. Tận dụng `.ai-context/` đang tồn tại; không tạo 15 file trùng lặp. Đề xuất một canonical master `docs/phase-7/DOREMI_UX_MASTER_SPECIFICATION.md`, một traceability appendix cạnh nó, và `.ai-context/PHASE7_UX_INDEX.md` ngắn làm index nếu repo chưa có tương đương. Dùng đường dẫn thật sau audit.
- `CURRENT_STATE.md` chỉ phản ánh trạng thái kiểm chứng; `NEXT_TASK.md` chỉ một nhiệm vụ hợp lệ tiếp theo. Feature inventory có evidence và owner. Không ghi đè checkpoint Phase 6 khi chưa được phép. Không commit/push/migrate/installer/sleep PC ở audit này nếu chưa được yêu cầu và đủ điều kiện.
- Codex là agent mặc định; không cần Antigravity cho audit. Đọc targeted modules theo route/contract; không rewrite UI hoặc audio engine. Mỗi workstream có review gate; cập nhật docs/test khi xong.

## 18. Nguồn và giới hạn

Nguồn nội bộ: AI_HANDOFF.md (bản gửi 29/11/2026), Phase 6.6.7 UAT-FIX2 (01/12/2026), trace `doremi-playback-trace-20261202-020004.json` (FIX4-R2), báo cáo và trao đổi chủ dự án. Chưa truy cập working tree/installer sống trong lượt tổng hợp.

Nguồn nghiên cứu: các phần Spotify, Apple Music, YouTube Music, Plexamp, Roon, Foobar2000 đã trao đổi. Đường dẫn tham chiếu để agent kiểm chứng khi cần: https://support.spotify.com/ ; https://support.apple.com/guide/music-windows/welcome/windows ; https://support.google.com/youtubemusic/ ; https://plexamp.com/ ; https://support.plex.tv/ ; https://help.roonlabs.com/ ; https://www.foobar2000.org/ ; https://wiki.hydrogenaudio.org/ . Tài liệu nghiên cứu có cả desktop/mobile và phiên bản lịch sử, chưa chạy ứng dụng thật hoặc đo benchmark trong cuộc nghiên cứu. Không coi các ví dụ/trọng số/wireframe là số liệu thực nghiệm.

Phụ lục truy vết: `DOREMI_UX_TRACEABILITY.md` (144 ứng viên → 40 nhóm yêu cầu). Mỗi nhóm chứa disposition đề xuất ở mức sản phẩm, **không phải kết luận audit code**.
