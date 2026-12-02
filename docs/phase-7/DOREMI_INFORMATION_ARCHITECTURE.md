# Kiến trúc thông tin DoReMi

> **Triển khai 7.3.** Back của Album, Artist, Playlist trả về route, tab và tham chiếu đã lưu trong UiStore. Library và Search chọn nguồn độc lập với playback. Local giữ các tab và shortcut. Connect trực tiếp mở Library của Host. Scroll/focus sống theo nguồn/view. [Tiến độ](DOREMI_PHASE7_PROGRESS.md)

> **02/12/2026 · D01/D09/D10/D12/D13.** Một Library chọn một nguồn, bảy nhóm Settings với Profile/Audio Lab giữ nguyên, personalization tại Library theo ngữ cảnh, Sleep Timer trong Player, hoãn UI Converter/Analyzer nâng cao. Giữ các route hiện có và không mở dashboard. [W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md)

## Điểm vào hiện hành

`App` render route nội bộ trong store. Sidebar có Home, Library, Search, Favorites (tab Library), Statistics, Audio Lab, DoReMi Connect, Now Playing, Settings; header có Home/Search/Settings và avatar tới Profile. Album/Artist/Playlist detail mở theo ngữ cảnh. Queue drawer và thông báo thuộc shell. Now Playing có Lyrics/Queue/Info và Focus; không thêm route riêng. [App](../../src/renderer/src/app/App.tsx) [Sidebar](../../src/renderer/src/components/Sidebar.tsx) [TopHeader](../../src/renderer/src/components/TopHeader.tsx) [UiStore](../../src/renderer/src/stores/ui-store.ts)

| Nhóm tương tác | Hiện tại | Đề xuất |
|---|---|---|
| 1. Destination | Home, Library, Search, Statistics, Audio Lab, Connect, Settings và Profile; các detail | Giữ Home/Library/Search làm lối nghe và giữ Playlist độc lập. Favorites tiếp tục là shortcut có lý do. Đánh giá trùng header/sidebar theo khả năng tìm thấy và workspace thực tế. |
| 2. Preference lâu dài | Profile appearance, Settings Playback, Audio Lab, Server | Dùng bảy nhóm đã đề xuất trong [Settings](DOREMI_SETTINGS_INVENTORY.md), mỗi setting một giá trị. Duy trì deep link và giữ Profile được bảo vệ. |
| 3. Điều khiển phiên | PlaybackBar, Mini, Now Playing, Queue. Một số nút lặp ở Settings | Nút thường dùng theo người nghe. Quyết định session control hay default với từng toggle. |
| 4. Contextual action | Row menus, PlaylistPicker, TrackInfo, album/artist tiles | Cùng ngữ nghĩa và validation theo source. Hiển thị hành động trước khi điều hướng quản trị. |
| 5. Audio tool | Audio Lab EQ/DSP; About probe codec; converter/analyzer backend | Giữ Audio Lab cho điều chỉnh tín hiệu. Đưa tool theo tác vụ và quyền khi có tích hợp được phê duyệt. |
| 6. File management | Import file/folder, Explorer, metadata/cover/lyrics, relink | Đặt tại Library hoặc Track Info. Giảm xác nhận cho action hoàn tác được, giữ xác nhận cho xóa catalog, restore và publish/exposure. |
| 7. Connection administration | Server Overview/Shared/Devices/Connect/Resources/Diagnostics | Quản lý Host/Client tại Connect. Đề xuất đưa source browsing vào Library sau khi có capability. |
| 8. Maintenance | Library Sources/Missing, Rescan, Settings Backup info | Lối quản lý rõ nghĩa Refresh/Rescan/Rebuild. Backup/restore ở Data & Privacy. |
| 9. Internal | Browser flags, buffer, socket and request budget, provider state | Giữ tham số nội bộ. Có thể dịch lỗi có thao tác khắc phục sang UI support. |
| 10. Development | Trace export, probe GPU/WAAPI, diagnostics/sampler, test flags | Developer build có điểm vào. Release giữ lỗi có thể xử lý, build ID, logging giới hạn và offline help. |

Library và Connect đang là hai điểm duyệt. Settings Library chủ yếu hiện đường dẫn DB và đếm, trong khi thao tác nguồn nằm ở Library modal. About có probe codec và liên kết Guide, Settings cũng có Guide. Queue xuất hiện ở shell và Now Playing cùng dùng controller. Duplicates có ích nếu cùng nguồn dữ liệu và phục vụ context. Đề xuất giữ shortcut thao tác nhanh, thống nhất label `Thư viện` cho nơi duyệt, `Nguồn nhạc` cho bộ chọn, `DoReMi Connect` cho quản trị. Dùng Back có anchor/focus theo nguồn và route. Kiểm tra ngôn ngữ `Remote`, `Máy chủ`, `Active transport`, `Connection mode` với người dùng trước khi đổi label. [Library modal](../../src/renderer/src/components/LibrarySourcesAndMissingModal.tsx) [SettingsPage](../../src/renderer/src/pages/SettingsPage.tsx) [ServerPage](../../src/renderer/src/pages/ServerPage.tsx)

## Tương tác xuyên màn hình

| Bề mặt | Hiện trạng cần đối chiếu | Tiêu chí chung đề xuất |
|---|---|---|
| Nút, icon, tooltip, hover, focus, disabled | Nút icon và tooltip/aria labels xuất hiện theo component, `ToggleSwitch` dùng chung cho một số settings. | Icon-only có accessible name, focus keyboard rõ, disabled giải thích khi cần; test 100%/125%/150% và reduced motion. |
| Menu bài hát | Library, Search, PlaylistDetail, Queue và Connect có adapter khác nhau. | Thứ tự Play → Play Next → Add to Queue → Add to Playlist → Related → Album → Artist → Track Info → tool theo source → remove. Chỉ hiện action được phép; thêm separator khi có nhóm thao tác. |
| Feedback | `StatusBanner`, `PlaybackErrorBanner`, toast và empty/loading theo page. | Giữ playback ổn định trong loading; empty phân biệt chưa import, thiếu quyền, query không có kết quả và offline; thành công có feedback vừa đủ. |
| Dialog, dismissal, xác nhận | `OverlayLayer` và editor/picker dùng xử lý Esc riêng; metadata editor có confirm discard; Library confirm remove. | Focus trap/return, click outside theo loại dialog, Enter có focus rõ. Dùng Undo cho hành động hồi phục được nếu giữ refs và state. Giữ confirm cho hành vi destructive hoặc exposure. |
| Drag/drop, selection | Playlist/Queue reorder, Library selection theo row và modifier. | Có alternative keyboard, báo item/count đang thao tác, không làm bẩn playlist khi reorder queue. |
| Shortcut và Back | Sidebar, gallery, Library và Now Playing có listeners riêng. Route trước và detail key ở UiStore. | Bảo vệ input/textarea/contenteditable, modifier và repeat key, tránh cùng sự kiện điều khiển hai surface. Chốt shortcut sau test menu/dialog và input IME. |

[OverlayLayer](../../src/renderer/src/components/OverlayLayer.tsx) [TrackMetadataModal](../../src/renderer/src/components/TrackMetadataModal.tsx) [Queue](../../src/renderer/src/components/PlaybackQueuePanel.tsx) [LibraryPage](../../src/renderer/src/pages/LibraryPage.tsx)

## Bài học nghiên cứu và trạng thái traceability

Sáu nhóm yêu cầu từ brief được dùng như đầu vào thiết kế. Tìm tên `DOREMI_UX_MASTER_SPECIFICATION.md` và `DOREMI_UX_TRACEABILITY.md` trong workspace ngoài artifact/backups/dependencies và đối chiếu file Git. Hai tài liệu vắng ở thời điểm audit Phase 7.1 và đã được cung cấp ở Phase 7.2. Bảng gốc hiện đã được đối chiếu 144 ID/40 nhóm. [Đối chiếu Phase 7.2](DOREMI_UX_DECISION_TRACEABILITY.md) `LIB-01`…`LIB-11` trong [Library](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md) giữ traceability riêng đến findings và checklist. Khi nhận spec, lập addendum gắn ID gốc và backfill bằng chứng.

| Tham chiếu do brief nêu | Yêu cầu riêng cho DoReMi cần xác minh |
|---|---|
| Spotify | Lối vào và menu nhất quán, queue rõ nghĩa, keyboard tôn trọng input. W03/W05/W08. |
| Apple Music | Album/Artist và Mini Player, trình bày music-first, session restore paused theo D07. W03/W04/W05/W07. |
| YouTube Music | Tách search intent, nghe liên tục, history và khuyến nghị có giới hạn. W04/W05/W06. |
| Plexamp | Duyệt nguồn như thư viện, quản trị Host ở chỗ riêng và xử lý reconnect. W04/W09. |
| Roon | Minh bạch tín hiệu theo tầng, DSP và output giải thích được. W07/W10. |
| Foobar2000 | Core độc lập với codec/converter, catalog lớn và bảo vệ file. W04/W10/W11. |

Chi tiết hành vi theo phiên bản ứng dụng tham chiếu và yêu cầu traceable đến research ID thuộc W02, trạng thái research pending. Các đề xuất giữ triết lý *Less interface. More music.* và *Simple outside. Intelligent inside.* với Windows offline-first, không bắt buộc cloud/account, không quảng cáo hoặc telemetry tự động. [Nguyên tắc DoReMi](../../DOREMI_CORE_PRINCIPLES.md)

## W03 · Ownership và đường quay lại

Giữ router/UiStore cho route/detail/back stack và LibraryStore/ConnectStore cho dữ liệu/request. View state keyed theo source và view kind, anchor là entity/track ID và offset. Back phục hồi scroll rồi focus row sau layout nếu virtualize; dùng anchor gần nhất hoặc heading khi ref mất. Browse không đổi queue/position. Sort/tab theo view có thể durable; query/filter contextual theo phiên; Global Search query riêng; selection transient và clear khi scope đổi. Revoke bất hoạt view bị ảnh hưởng và Local tiếp tục dùng được.

Home và Playlist giữ trình bày; Favorites shortcut mở Library state, Statistics giữ history, Connect quản trị Host/pair, Now Playing và Mini Player cùng engine. Album/Artist/Folder/Playlist detail giữ back anchor. Settings deep link mở group, Profile và Audio Lab vẫn có owner riêng, shared context actions kiểm quyền tại owner thực thi. Không thêm route/dashboard cho timer, personalization hoặc backup. [Settings](DOREMI_SETTINGS_INVENTORY.md)
