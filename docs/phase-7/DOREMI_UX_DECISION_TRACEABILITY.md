# Truy vết quyết định và yêu cầu UX Phase 7.2

> **Cập nhật W03:** FIX4-R3 đã `PRODUCT_OWNER_UAT_PASS` ở cấp build. Trạng thái chờ trong ma trận là baseline lịch sử Phase 7.2. Giữ 144/40 và AC hiện có. [Checkpoint](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)

## Mức bằng chứng

144 ID gốc vẫn thuộc duy nhất một trong 40 nhóm trong [bảng gốc](DOREMI_UX_TRACEABILITY.md). Bảng dưới nối nhóm với inventory Fxx, journey Jxx, finding có thật và AC mục tiêu. Cột hiện trạng trong bảng D là bằng chứng **audit/source**; kết quả lab và physical chỉ có giá trị ở phạm vi build trong [audit](PHASE-7.1-AUDIT-REPORT.md#cổng-phase-6). Hành vi ứng dụng tham chiếu chưa được kiểm chứng độc lập. AC là tiêu chí nghiệm thu, chưa chạy lại trong Phase 7.2. A01–A32 trong Master là nhãn kịch bản nghiên cứu và khác ledger A–E FIX4-R3. Dấu — là không có finding/quyết định/LIB trực tiếp theo cột.

Tham khảo [inventory](DOREMI_FEATURE_INVENTORY.md), [journey](DOREMI_USER_JOURNEY_MAP.md), [findings](DOREMI_UX_FINDINGS_REGISTER.md), [LIB-01…LIB-11](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md), [AC01…AC13](DOREMI_UX_ACCEPTANCE_CHECKLIST.md) và [workstream](DOREMI_PHASE7_IMPLEMENTATION_PLAN.md).

## 40 nhóm UX

| UX | Hiện trạng đã audit | Finding liên quan | AC | Quyết định liên quan | Owner workstream | Hướng review |
|---|---|---|---|---|---|---|
| UX-01 | F01 F12 F22 | `UX-AUDIT-PERF-002` | AC01 AC08 AC11 | — | W01/W10 | Giữ playback local độc lập; kiểm hồi quy ở bản phát hành. |
| UX-02 | F01 F07 F11 F14 F19 | `UX-AUDIT-UI-002` | AC10 | D09 D10 | W03/W10 | Giữ Playlist, Editorial, Profile và Focus Vinyl; R3 DPI chờ UAT. |
| UX-03 | F02 F20 F25 | `UX-AUDIT-NAV-001` `UX-AUDIT-SET-001` | AC03 AC11 | D01 D09 D10 | W03/W07 | Review điểm vào hiện hữu và contextual links. |
| UX-04 | F02 F06 | `UX-AUDIT-LIB-002` `UX-AUDIT-NAV-001` | AC03 AC04 | D01 | W03/W04 | Duyệt policy Back và bộ nhớ source/view. |
| UX-05 | F12 F24 F25 | `UX-AUDIT-LIB-001` `UX-AUDIT-CONNECT-001` | AC02 AC08 AC09 | D01 | W03/W09 | Tách browse, playback, connection mode, transport và output. |
| UX-06 | J01 J03 J06 | — | AC01 AC09 | — | W04/W09 | Dùng hành trình đã audit; kiểm UX onboarding bằng profile tạm. |
| UX-07 | F03 J03 J22 | `UX-AUDIT-LIB-004` `UX-AUDIT-PERF-001` | AC06 AC07 | — | W04 | Giữ incremental scan và watcher; đo tác động lên player. |
| UX-08 | J02 J11 J35 | `UX-AUDIT-UI-001` | AC01 AC04 | — | W04/W08 | Review empty state theo ngữ cảnh local, query và nguồn lỗi. |
| UX-09 | F13 J11 J14 | `UX-AUDIT-PLAY-001` | AC05 AC08 | D02 D05 D06 | W04/W05 | Capture phạm vi theo intent; review Search initial context. |
| UX-10 | F13 J15 | `UX-AUDIT-PLAY-001` | AC05 AC08 | D02 D03 | W05 | Kiểm explicit queue qua mọi điểm Play và batch. |
| UX-11 | F13 J13 | `UX-AUDIT-PLAY-001` | AC08 AC10 | D02 | W05 | Giữ thứ tự playlist lưu; review Shuffle với manual entries. |
| UX-12 | F12 F13 F31 | `UX-AUDIT-PLAY-001` | AC08 | D04 D06 D12 | W05 | Review finite Repeat, Clear và timer; test natural-end. |
| UX-13 | F31 J09 J10 | `UX-AUDIT-PLAY-002` | AC08 AC12 | D07 | W05 | Đặc tả restore paused và bounds. |
| UX-14 | F24 F30 J36 | `UX-AUDIT-PLAY-001` `UX-AUDIT-PERF-002` | AC08 AC09 | D02 D06 D07 D12 | W05/W09 | Kiểm generation và các race Pause/Stop/revoke. |
| UX-15 | F02 F25 | `UX-AUDIT-LIB-001` `UX-AUDIT-LIB-002` | AC02 AC03 | D01 | W04/W09 | Một nguồn duyệt; test Local khi Host offline. |
| UX-16 | F06 F25 | `UX-AUDIT-SEARCH-001` `UX-AUDIT-LIB-002` | AC04 | D01 D05 D06 | W04/W05 | Chuẩn hóa tiếng Việt và page scope; history/ranking còn review. |
| UX-17 | F02 F09 F10 F16 | `UX-AUDIT-LIB-003` `UX-AUDIT-LIB-004` | AC02 AC03 AC06 | D05 D08 | W04 | Fixture edition, compilation, disc order, folder và path reuse. |
| UX-18 | F04 F05 F16 | `UX-AUDIT-LIB-004` `UX-AUDIT-LIB-005` | AC05 AC06 | D08 D11 D13 | W04/W08 | Giữ editor, original file và refs; batch mở rộng còn optional. |
| UX-19 | F06 F13 F18 | `UX-AUDIT-LIB-006` `UX-AUDIT-PLAY-001` | AC07 AC08 | D06 D10 | W05/W06 | Giữ nguồn/filter; discovery contextual. |
| UX-20 | F18 J42 | `UX-AUDIT-LIB-006` `UX-AUDIT-PLAY-002` | AC07 AC08 AC12 | D07 D10 D11 | W05/W06 | Dùng history hiện có; kiểm restore không tăng lượt nghe. |
| UX-21 | F18 F31 | `UX-AUDIT-LIB-006` | AC07 AC08 | D07 D10 | W06 | Saved queue/filters và radio là đề xuất riêng; restore thuộc D07. |
| UX-22 | F19 F20 F17 | `UX-AUDIT-SET-001` | AC11 | D09 | W07 | Bảy nhóm, một owner mỗi setting. |
| UX-23 | F12 F17 F20 F24 | `UX-AUDIT-SET-001` `UX-AUDIT-CONNECT-001` | AC09 AC11 | D09 | W07/W09 | Review session/default và hiển thị theo role/capability. |
| UX-24 | F17 F19 F20 | `UX-AUDIT-SET-001` | AC11 | D09 | W07 | Giữ default/reset; Settings Search chỉ nghiên cứu nếu cần. |
| UX-25 | F05 F07 F13 | `UX-AUDIT-UI-001` | AC05 AC08 | — | W08 | Đồng bộ action theo quyền và focus. |
| UX-26 | F30 J32 J35 | `UX-AUDIT-UI-001` `UX-AUDIT-CONNECT-001` | AC06 AC09 | — | W08/W09 | Kiểm thông báo, undo an toàn nếu có và phục hồi. |
| UX-27 | F11 F14 F15 J18 | `UX-AUDIT-UI-002` `UX-AUDIT-UI-001` | AC08 AC10 | D12 | W08/W10 | Thử keyboard, DPI thật và reduced motion. |
| UX-28 | F23 F24 J06 J07 J08 | `UX-AUDIT-CONNECT-001` `UX-AUDIT-RELEASE-001` | AC09 | D01 D14 | W09 | Đối chiếu setup và quyền bằng UAT đúng build. |
| UX-29 | F24 J36 J38 | `UX-AUDIT-CONNECT-001` `UX-AUDIT-PERF-002` | AC09 | D01 | W09 | Kiểm transport selection, verified endpoint và intent. |
| UX-30 | F26 J39 | `UX-AUDIT-PERF-002` `UX-AUDIT-RELEASE-001` | AC09 | D14 | W09 | Giữ power policy; Sleep/Resume vật lý còn mở. |
| UX-31 | F16 F17 F28 | `UX-AUDIT-AUDIO-001` | AC11 | — | W07/W10 | Giữ source/DSP/output info trung thực. |
| UX-32 | F17 J27 | `UX-AUDIT-AUDIO-001` `UX-AUDIT-SET-001` | AC11 | D09 | W07 | Giữ Graphic/Parametric EQ, A/B, headroom và presets. |
| UX-33 | F12 F17 J40 | `UX-AUDIT-AUDIO-001` | AC08 AC11 | — | W05/W10 | Giữ Fade; hành vi thiết bị thật chưa xác nhận, native backend deferred. |
| UX-34 | F21 F22 | `UX-AUDIT-AUDIO-001` `UX-AUDIT-RELEASE-004` | AC11 AC13 | D13 | W11 | Giữ backend lazy/cô lập và trust policy; hoãn UI nâng cao. |
| UX-35 | F26 F29 J42 | `UX-AUDIT-PERF-002` | AC07 AC09 AC13 | — | W09/W10/W11 | Giữ budget/cache/warmup; đo cleanup và boundary. |
| UX-36 | F02 F03 | `UX-AUDIT-PERF-001` | AC07 | D01 D05 | W04/W10 | Đo IPC/heap/artwork riêng trước khi chọn cursor. |
| UX-37 | F21 F28 F29 | `UX-AUDIT-RELEASE-003` `UX-AUDIT-RELEASE-004` | AC13 | D13 D15 | W11 | Review artifact, signing, licenses và Developer boundary. |
| UX-38 | F04 F27 J29 J30 J31 | `UX-AUDIT-RELEASE-002` `UX-AUDIT-LIB-004` | AC01 AC06 AC12 | D11 | W04/W11 | Sao lưu có hồi phục trước migration rủi ro; thử trên profile tạm. |
| UX-39 | F27 F30 J31 | `UX-AUDIT-RELEASE-001` `UX-AUDIT-RELEASE-002` `UX-AUDIT-RELEASE-004` | AC01 AC12 AC13 | D11 D14 D15 | W11/W12 | Giữ UAT, installer/upgrade/rollback theo phase chính thức. |
| UX-40 | F24 và roadmap tương lai | — | AC02 AC09 (Windows) | D14 D15 | Planning | Giữ scope tương lai; implementation và UAT ngoài Windows chưa xác minh. |

UX-06, UX-40 dựa vào journey/inventory hoặc phạm vi roadmap, chưa có finding riêng. UX-07 và UX-08 có finding gián tiếp; độ mượt trong lần đầu import và mức hữu ích của empty state vẫn cần fixture. D12 thêm điểm vào nhỏ trong Player, chỉ có liên hệ theo chủ đề. D14/D15 là quyết định governance mới, không gán thêm research ID.

## 15 quyết định đã duyệt

| Quyết định | UX | LIB | Finding | AC | Hiện trạng · source owner đã xác định | Thay đổi đích · owner, phụ thuộc và điểm cần review |
|---|---|---|---|---|---|---|
| D01 · APPROVED | UX-03 UX-04 UX-05 UX-15 UX-16 UX-28 UX-29 UX-36 | LIB-01 LIB-02 LIB-03 LIB-05 | `UX-AUDIT-LIB-001` `UX-AUDIT-SEARCH-001` | AC02 AC03 AC04 AC09 | LibraryPage và ServerPage riêng; ConnectStore phân trang Host. | Một Library với đúng một Local/Host đã cấp quyền. W04/W09 chốt capabilities và revoke; Global Search scope chi tiết còn review. |
| D02 · APPROVED | UX-09 UX-10 UX-11 UX-14 | LIB-07 | `UX-AUDIT-PLAY-001` | AC05 AC08 | PlaybackQueueController.startContext giữ explicit entries riêng cho Search. | Giữ mọi manual entry hợp lệ và thứ tự khi Play context mới. W05 chốt vị trí tương đối với phần context và xử lý entry mất quyền. |
| D03 · APPROVED | UX-10 | LIB-07 LIB-09 | `UX-AUDIT-PLAY-001` | AC05 AC08 | PlaybackQueueController.playNext chèn đầu từng entry; addToQueue nối cuối. | Kiểm thử LIFO giữa thao tác; thứ tự nội bộ batch là refinement cần review. W05 trước W08. |
| D04 · APPROVED | UX-12 | LIB-07 | `UX-AUDIT-PLAY-001` | AC08 | AudioEngine.previous dùng ngưỡng lớn hơn 3 giây và history. | Giữ ngưỡng, test 2,99/3,00/3,01 giây. W05 review sau seek, lúc Pause và khi thiếu history. |
| D05 · APPROVED | UX-09 UX-16 UX-17 UX-36 | LIB-05 LIB-07 | `UX-AUDIT-PLAY-001` `UX-AUDIT-PERF-001` | AC04 AC05 AC08 | LibraryPage dùng kết quả đã lọc; LibraryFoldersTab.playFolder lấy cả phạm vi canonical. | Capture scope/order đang hiển thị vào phiên. W04/W05 review explicit Play Folder và cursor. |
| D06 · APPROVED | UX-09 UX-12 UX-14 UX-16 UX-19 | LIB-05 LIB-07 LIB-10 | `UX-AUDIT-PLAY-001` `UX-AUDIT-LIB-006` | AC04 AC07 AC08 | AudioEngine và ConnectStore hỗ trợ resolver cùng nguồn; chưa có invariant giữ mọi filter. | Giữ nguồn và filter, stop nếu cạn. W05 trước W06; còn Search scope, repeat/exhaustion. |
| D07 · APPROVED | UX-13 UX-14 UX-20 UX-21 | LIB-03 LIB-07 | `UX-AUDIT-PLAY-002` | AC08 AC12 | UiStore và presentation-lifecycle giữ preferences/presentation; chưa có durable restore đầy đủ. | Khôi phục ref/vị trí/queue ở Pause. W05 cùng W11 review bounds, cadence, missing/revoked và migration nếu có. |
| D08 · APPROVED | UX-17 UX-18 | LIB-01 LIB-04 LIB-06 LIB-08 | `UX-AUDIT-LIB-003` `UX-AUDIT-LIB-004` | AC02 AC03 AC06 | UiStore.ensureDerivedLibraryCaches nhóm album; HostService tạo catalog riêng. | Phân biệt edition bằng bằng chứng metadata. W04 review evidence hierarchy/unknown; backup trước migration rủi ro. |
| D09 · APPROVED | UX-02 UX-03 UX-22 UX-23 UX-24 UX-32 | LIB-08 | `UX-AUDIT-SET-001` | AC10 AC11 | SettingsPage, ProfilePage, AudioLabPage và UiStore/ProfileService đang giữ bề mặt và preferences. | Bảy nhóm, giữ Profile/Audio Lab và keys/defaults; W07 review session/default và deep links. |
| D10 · APPROVED | UX-02 UX-03 UX-19 UX-20 UX-21 | LIB-10 LIB-11 | `UX-AUDIT-LIB-006` | AC07 AC10 | StatisticsService và Library có history/metadata; editorial là luồng riêng. | Personalization theo ngữ cảnh, không dashboard. W06 sau W05 và W04; tính năng cụ thể còn xét. |
| D11 · APPROVED | UX-18 UX-20 UX-38 UX-39 | LIB-01 LIB-06 LIB-08 | `UX-AUDIT-RELEASE-002` `UX-AUDIT-LIB-004` | AC01 AC06 AC12 | SettingsPage có mô tả; connection.ts sao lưu trước migration; integrity.ts có helper WAL-safe/restore. | Backup app data, mặc định bỏ file nhạc. W11 chốt manifest, assets và DPAPI; P0 Stable và trước migration dữ liệu bị ảnh hưởng. |
| D12 · APPROVED | UX-12 UX-14 UX-27 (liên quan) | LIB-07 | `UX-AUDIT-PLAY-001` (liên quan; chưa có finding UI riêng) | AC08 | SleepTimerController/test và hook blocker của AudioEngine; audit chưa thấy UI sản phẩm. | UI nhỏ trong Player. W05/W08 review preset, wall clock, restart và hành vi khi Pause. |
| D13 · APPROVED | UX-18 UX-34 UX-37 | — | `UX-AUDIT-AUDIO-001` `UX-AUDIT-RELEASE-004` | AC11 AC13 | CodecManager probe lazy; AudioAnalyzerService và AudioProcessingService có backend/test. | Hoãn UI nâng cao. W11 giữ isolation và review phân phối; UI tương lai cần scope riêng. |
| D14 · APPROVED | UX-28 UX-30 UX-39 UX-40 (liên quan) | — | `UX-AUDIT-RELEASE-001` | AC09 AC10 | Roadmap và ledger vẫn chờ FIX4-R3; 6.7/6.8 chưa có scope xác nhận. | Chủ dự án xác lập scope riêng hoặc disposition cho Windows gate. Quyết định governance, chưa có research ID trực tiếp. |
| D15 · APPROVED | UX-37 UX-39 UX-40 (liên quan) | — | `UX-AUDIT-RELEASE-001` `UX-AUDIT-RELEASE-002` `UX-AUDIT-RELEASE-004` | AC12 AC13 | ROADMAP.md giữ 07/08/09 và backlog lịch sử. | Chủ dự án review đề xuất phân bổ W01–W12. Quyết định governance, chưa có research ID trực tiếp. |

Các section bị tác động và các phương án kỹ thuật được tập trung ở [hợp đồng quyết định](DOREMI_PRODUCT_DECISION_CONTRACT.md), [Library](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md), [Playback](DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md), [IA](DOREMI_INFORMATION_ARCHITECTURE.md), [Settings](DOREMI_SETTINGS_INVENTORY.md), [Release](DOREMI_RELEASE_READINESS_MATRIX.md) và [brief W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md). Owner ở bảng là workstream phụ trách thiết kế, chủ dự án duyệt refinements.
