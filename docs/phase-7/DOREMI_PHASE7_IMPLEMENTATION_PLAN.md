# Phương án triển khai Phase 7

> **Thứ tự chính thức đã chốt.** Phase 7.3 đến 7.10 theo [tiến độ](DOREMI_PHASE7_PROGRESS.md), sau đó Combined Phase 7 UAT. Bảng W01–W12 bên dưới là truy vết thiết kế. W11-B0, W05-F01 và W09-F01 là thành phần 7.3 được cấp quyền, W04 là 7.4. Phase 08/09 giữ yêu cầu phát hành. Windows Stable `BLOCKED`.

> **02/12/2026 · Phân bổ đề xuất theo D15.** Các hậu tố 7.x ở bảng cũ là nhãn đối chiếu lịch sử. [Roadmap chính thức](../../.ai-context/ROADMAP.md) giữ nguyên. [Brief W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md)

| Workstream | Phase chính thức đề xuất nhận việc | Điều kiện |
|---|---|---|
| W01, W02, W03 | 07 · Advanced Listening Experience | Audit, consolidation và review tài liệu; UAT vẫn ưu tiên. |
| W05, W09 | 07 | Hợp đồng Playback và source/permission đi trước tích hợp W04. |
| W04, W06, W07, W08 | 07 | W04 sau foundations; W06 sau context ổn định; W07/W08 dùng state/owner hiện có. |
| W10 | 07 cho accessibility/visual; 08 · Comprehensive Optimization cho đo và tối ưu hệ thống | Theo bảo vệ UI, fixture máy đích và baseline. |
| W11 | 07 cho thiết kế bảo toàn dữ liệu; 08 cho verification/migration safety; 09 · Final Release cho cleanup cuối | Backup/Restore phải được xác minh trước migration bị ảnh hưởng, kể cả nếu migration đến sớm hơn. |
| W12 | 08 cho benchmark/stability evidence; 09 cho packaged UAT/release gate | Đóng blockers có bằng chứng và được chủ dự án cho phép. |

Giữ Google Drive và Android phone/tablet/TV/car tương lai; Android Auto nghiên cứu riêng. Cổng production **BLOCKED**.

Đề xuất cho Windows Stable Readiness. Mã Wxx giữ nguyên danh sách brief để trace. Số phase tương ứng là phương án cần duyệt. **Cổng production đang BLOCKED** cho đến khi chủ dự án đóng điều kiện trong [báo cáo audit](PHASE-7.1-AUDIT-REPORT.md#cổng-phase-6).

## Đối chiếu roadmap chính thức

| Roadmap hiện có | Đề xuất đối chiếu | Quyết định cần chủ dự án |
|---|---|---|
| 7.1 chưa khôi phục đặc tả | W01 audit theo yêu cầu mới, khép tài liệu | Ghi nhận phạm vi audit hiện tại. |
| 7.2 Source-aware Main Library, `UI-BACKLOG-02` | W04 thống nhất Library cùng kiến trúc W03 và capability W09; W02 là nghiên cứu theo đề xuất mới | Giữ ID backlog. D01 chốt một nguồn, bỏ All Sources khỏi phạm vi; đổi wording chính thức cần review roadmap riêng. |
| 7.3 Vinyl/Lyrics `UI-BACKLOG-01/05/06` | R3 đã PRODUCT_OWNER_UAT_PASS. W10 phủ hồi quy; `01` resolved qua OS, `05` theo dõi file thật, `06` nằm trong baseline được nghiệm thu | Duyệt phạm vi W10 và mốc chuyển Phase 6. |
| 7.4 Host Gauges/Minimalist Server `UI-BACKLOG-03/04` | W09 tổ chức Connect, W10 đo tài nguyên; W04 là Library trong đề xuất mới | Duyệt mức chi tiết metrics, polling và bề mặt quản trị. |
| 6.6 Intelligent Playback Buffering và Task 1 | Giữ cổng nghiệm thu R3 và guard hiện hành | Chốt UAT, nguồn phiên bản và điều kiện transition/rebuffer. |
| 6.7/6.8 chưa chốt tên/phạm vi | Giữ `UNCONFIRMED`, dị biệt `6.6.7` là mục của 6.6 | Xác nhận phạm vi chính thức hoặc quyết định tách khỏi Windows gate. |
| Task 2 Recommendation / Task 3 Backlog | Task 2 → W06 sau contract. Task 3 → phân W04/W09/W10; quy định Hybrid Single-Writer chỉ trong ngoại lệ đã phê duyệt | Xác nhận mục nào đưa vào release, ai sở hữu và mốc kích hoạt. |
| 08 Optimization / 09 Final Release | W10 và W11/W12 chạm mục tiêu tương ứng. Giữ Phase 08/09 chính thức và đặt mỗi yêu cầu ở một owner | Xác nhận W12 là readiness/RC gate trong Phase 7 hay sẽ đổi mốc release. |

[Roadmap hiện hành](../../.ai-context/ROADMAP.md) [Backlog](../../.ai-context/KNOWN_ISSUES.md) [Task 1 coordination](../../.ai-context/TASK_1_COORDINATION.md)

## Workstreams, tiêu chí vào/ra và test

| Workstream đề xuất | Ưu tiên · Điều kiện vào | Bàn giao và điều kiện ra |
|---|---|---|
| W01 / 7.1 Audit | P0 · Ủy quyền audit/documentation | 12 tài liệu, findings, baseline, gate, diff và index. |
| W02 / 7.2 Competitive UX | P2 · W01, spec gốc nếu có | Xác minh reference theo phiên bản, gắn ID với quyết định và trace còn thiếu; dùng phiên mục tiêu để kiểm demand. |
| W03 / 7.3 Information Architecture | P1 · W01, W02 theo dữ liệu có được | Sơ đồ navigation, nhóm Settings, đường quay lại, thử tác vụ và nhận duyệt với protected registry. |
| W04 / 7.4 Library/Search/User Flow | P1 · gate + W03; 04.2 cần W09 capability, 04.7 cần W05 contract | Query/identity/context và Browse state, test ACL, fixture Unicode/edition/lifecycle, benchmark 100–50k, pilot source. |
| W05 / 7.5 Playback Intelligence | P0/P1 · gate + duyệt semantic | Chốt manual queue, repeat/intent/restore, Search/Auto Continue và context API; test ranh giới, race, media failure. |
| W06 / 7.6 Discovery/Personalization | P3 · W04/W05 + quyết định Task 2 | Thử discovery nhẹ và có provenance. Test offline, source/ref và giữ stable editorial. |
| W07 / 7.7 Settings | P2 · gate + W03, W05 defaults, W11 data/diagnostics scope | Bảy nhóm D09, state migration và kiểm mọi entry point sau restart. |
| W08 / 7.8 Interaction | P2 · W03, W04 capability, W05 semantics | Action order, focus, keyboard/IME, selection, overlays/reorder, status, test qua Local/Connect. |
| W09 / 7.9 Connect | P1 · gate, W03 + W04 source contract | Phân browse/admin, verify/revoke/handover/power bảo toàn. UAT hai máy thật và Home/Local vẫn dùng offline. |
| W10 / 7.10 Accessibility/Performance/UI | P1 · gate, W04 benchmark, W08/W09 | Đo U-series 8 GB iGPU, DPI/Jank/keyboard, resource cleanup và visual acceptance. |
| W11 / 7.11 Release Cleanup | P0/P1 · gate, chốt kênh/mô hình backup sớm | Dual build, artifact tests, backup/restore/upgrade, license/signing. Sắp critical data trước destructive Library work. |
| W12 / 7.12 Final UAT/Readiness | P0 · mọi mục release-scope hoàn tất | Bản ký hoặc kênh được duyệt, clean install/upgrade/restore và UAT board theo đúng hash/build. Chủ dự án duyệt release. |

### W04 · Các hạng mục và thứ tự kỹ thuật

| Mã | Phạm vi | Phụ thuộc và nghiệm thu |
|---|---|---|
| 04.1 | Library architecture | Audit LIB-01 và schema/projection/adapter review. Phê duyệt stable refs và quyền. |
| 04.2 | Unified Local/Remote | 04.1 + W09 ACL + 04.7. Pilot selector một nguồn theo D01, giữ ACL và revision. |
| 04.3 | Navigation/state memory | 04.1 + W03. Quay lại đúng tab, query, anchor, view và source có quyền. |
| 04.4 | Album/Artist/Genre/Folder | 04.6. Fixture compilation, edition, disc, folder và unknown metadata. |
| 04.5 | Search/filter/sort | 04.1/04.4/04.6. Parity normalization, sort stable, cancel/stale và page boundaries. |
| 04.6 | Track identity/metadata | 04.1. Giữ ID cũ, override và refs, tách nguồn/format/edition. |
| 04.7 | Library playback context | W05 + 04.1. Queue cùng source/order, page bounded và ACL khi đọc. |
| 04.8 | File lifecycle/maintenance | 04.6 + W11 backup cho đường destructive. Unplug, rescan và explicit relink. |
| 04.9 | Multi-selection/actions | 04.2/04.3 + W08/W05. Hidden selection, keyboard và quyền theo scope. |
| 04.10 | Large Library/performance/UAT | Harness thiết lập từ đầu; theo 04.2–04.9. Lặp 100–50k trên máy đích, 100k stress tùy chọn. |

Sau cổng Phase 6, tuyến ưu tiên là W03 và chốt contract W05/W09/W11, sau đó W04 theo các phụ thuộc trên. W07/W08/W10 nhận contract để hoàn thiện. W06 có thể dời theo phát hiện UAT. W11 hoàn tất artifact/data và W12 nghiệm thu. W01 hoàn tất, W02 đã đối chiếu tài liệu, W03 thiết kế hoàn tất, chờ duyệt các refinement và scope triển khai; FIX4-R3 đã nghiệm thu. [Checklist](DOREMI_UX_ACCEPTANCE_CHECKLIST.md)

## Phạm vi tương lai

Giữ nguồn Google Drive ở phase chuyên biệt. Giữ Android phone, tablet, Android TV/Google TV, màn hình ô tô chạy Android và nghiên cứu Android Auto/Android Automotive OS theo khả năng thiết bị. Giữ mô hình tùy chọn, offline-first, lossless-first và chưa phân phase chính thức. SoundCloud đã bị loại khỏi phạm vi. [Roadmap](../../.ai-context/ROADMAP.md)

## W03 · Các lát triển khai và điều kiện vào

Mọi lát phụ thuộc **G0**: chủ dự án xác lập scope 6.7/6.8 hoặc duyệt disposition tách khỏi Windows gate, duyệt refinement cần cho lát và ủy quyền riêng. FIX4-R3 đã đáp ứng phần physical acceptance. **B0** là Backup Safety đã thử phục hồi trước thay đổi dữ liệu bị ảnh hưởng. Mỗi row có scope, owner, D liên quan, exit/test và rollback. Không mở đồng thời tất cả.

| Task ID | Scope / owner / quyết định | Phụ thuộc / migration | Exit và physical UAT / rollback |
|---|---|---|---|
| W11-B0 | Backup Safety primitive trên fixture, Main/DB integrity/Profile/Artwork · D11 | G0 + ADR E; giữ v10; fixture isolated | AC12 crash/rollback/ref integrity; round-trip packaged isolated; giữ recovery point, bỏ staging khi fail. |
| W05-F01 | Queue transition, explicit Play/manual, LIFO, Previous/Repeat regression · QueueController + AudioEngine · D02–D06 | G0 + review Search/Clear/batch semantics cho phần đi vào; không schema | AC05/08 bằng fixture; player protected; Local/LAN/Remote trên bản thay đổi trước rollout; có thể khôi phục queue path trước lát. |
| W05-F02 | Snapshot paused + timer (hai thay đổi review riêng) · main, queue, engine, SleepTimerController · D07/D12 | W05-F01 + ADR C; B0 trước thay dữ liệu rủi ro; sidecar cho snapshot | AC08 crash/bounds/zero autoplay và timer expiry; hai máy wake/handover; disable restore sidecar/timer UI an toàn, version cũ không ghi đè. |
| W09-F01 | SourceRef, capabilities và access/revision boundary · ConnectStore/HostService/LibraryStore · D01/D06 | G0 + A; trước W04; không schema | AC02/09 revoke/expiry/Local offline; LAN/HTTPS hai máy; rollback adapter, giữ direct paths và chính sách auth. |
| W04-L01 | Single-source Library, contextual filt/sort, capture order, derived editions · LibraryPage/Store/Repositories · D01/D05/D06/D08 | W05-F01 + W09-F01 + ADR B; B0 nếu thay schema/refs | AC03–07 view/state fixtures, 1k–50k, edition và path; thử Local/Host và DPI, playlist/UI giữ nguyên; fallback projection/old read path. |
| W06-D01 | Contextual Library discovery pilot · Library/StatisticsService · D06/D10 | W04-L01 và W05-F01; giữ history schema | AC07/10 offline, source scope và opt-in theo thiết kế được duyệt; kiểm không đổi Editorial/Playlist, bỏ entry contextual nếu lỗi. |
| W07-S01 | Bảy nhóm Settings, shared owner/links · SettingsPage, UiStore, ProfileService · D09/D11/D13 | ADR D + W05-F02 khi có session controls, W11 cho data action; B0 nếu migrate keys | AC11 đổi hai chiều/restart/defaults, Profile/Audio Lab preserved; manual Windows/DPI, rollback navigation group. |
| W08-I01 | Shared contextual actions, keyboard/focus, batch affordance · LibraryPage/Queue/Player · D03/D05/D12 | W04-L01 + W05 foundations; giữ schema | AC05/08/10 IME, focus, reorder và keyboard/DPI; rollback action presentation, giữ owner. |
| W09-C01 | Connect integration, điều hướng nhỏ và trạng thái quyền · ServerPage/ConnectStore · D01 | W09-F01 + W04-L01; không đổi vault/protocol | AC09 physical LAN↔HTTPS, Hotspot, sync, wake/revoke; rollback UI integration, giữ security/host workflow. |
| W10-U01 | UI refinement/a11y/Lyrics regression · existing routes/protected registry | W07/W08/W09 theo bề mặt; không schema | AC10 visual baseline + DPI thật; giữ Gallery, Vinyl arc & layering; revert thay đổi UI riêng. |
| P08-O01 | Phase 08 Comprehensive Optimization · DB/IPC/store/player/artwork | W04-L01 và số đo baseline, B0 nếu migration; không đổi buffer mặc định | AC07 U-series, p50/p95/memory và mạng thật; one change at a time, fallback query/cache. |
| P09-R01 | Phase 09 Final Release · W11 user flow/cleanup + W12 packaging/UAT | Phase 08 gates, B0 và D11 hoàn chỉnh, signing/installer scope đã duyệt | AC01/09/10/12/13 packaged install/upgrade/rollback và final physical; giữ published R3, archive manifest và signed artifact policy. |

**Lát production đầu tiên đề xuất:** W11-B0 trên profile fixture sau G0. W05-F01 là lát playback đầu tiên sau khi semantics trong scope được duyệt. Không có ủy quyền triển khai từ tài liệu này. [Brief và ADR](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md)
