# Hợp đồng trải nghiệm Thư viện DoReMi

> **Triển khai 7.4.** `LibraryPage` và `SearchPage` dùng cùng Source ID và picker. `RemoteLibraryBrowser` tải từng trang 100 mục qua bridge theo Host/generation. Đổi nguồn/query, rời route hoặc revoke làm kết quả cũ mất hiệu lực. Local giữ snapshot/virtualization. Query/filter/selection/anchor theo phiên, sort/hướng/view mode bền vững. Global Search phát một ref. Library chụp thứ tự hiển thị. Edition dẫn xuất từ tag và thư mục có bằng chứng, giữ Track IDs và schema v10. [Tiến độ](DOREMI_PHASE7_PROGRESS.md)

> **02/12/2026 · Hành vi đích đã duyệt.** D01 áp dụng LIB-01–03/05, D05/D06 áp dụng LIB-05/07, D08 áp dụng LIB-04/06/08, D10 áp dụng LIB-10 và D11 ràng buộc an toàn LIB-08. Giữ phần hiện trạng từ audit. Captured order/filter theo view tại Play; đổi view không thay phiên. Tách edition bằng bằng chứng metadata, giữ ID và refs hiện có. [Quyết định](DOREMI_PRODUCT_DECISION_CONTRACT.md) [W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md)

Phạm vi hiện trạng được kiểm tra trên working tree FIX4-R3. Các quy tắc mang nhãn **Đề xuất** dùng để duyệt W04 và W05. Playlist độc lập và giữ nguyên nghiệm thu thị giác hiện có. Các ID `LIB-01`…`LIB-11` là yêu cầu đề xuất của audit, gắn với finding và checklist trong thư mục này.

## LIB-01 · Mô hình dữ liệu hiện hành

| Đối tượng | Hiện trạng và giới hạn |
|---|---|
| Bản thu Local | `tracks.id` ổn định khi upsert theo `normalized_path` hoặc relink hợp lệ. DB giữ đường dẫn, size/mtime, codec/container, trạng thái, tag, `added_at`, `metadata_version`. Hai tệp ở hai đường dẫn vẫn có ID độc lập. [migrations](../../src/main/database/migrations.ts) [track-repository](../../src/main/database/track-repository.ts) |
| Album | `ensureDerivedLibraryCaches` nhóm theo hash 32-bit của title + album artist hoặc artist đã NFC và lower-case. Album thiếu tag được gắn nhãn thay thế. Cùng cặp có thể gom edition, và album thiếu tag có thể gom quá rộng. Không có bảng thực thể album. [ui-store](../../src/renderer/src/stores/ui-store.ts) |
| Artist/genre | Artist là chuỗi lấy từ `artist`, phần tử đầu `artists` hoặc `albumartist`. Genre lưu chuỗi ghép bằng dấu phẩy. Album artist, composer, lyricist có cột riêng; alias, credit nhiều vai trò và thể loại đa trị chưa là thực thể. Cây Folder sinh từ path và root được quản lý. [metadata-service](../../src/main/services/metadata-service.ts) [LibraryFoldersTab](../../src/renderer/src/components/LibraryFoldersTab.tsx) |
| Dữ liệu gắn bản thu | `track_metadata_overrides` overlay vào projection, không ghi tag file nguồn. Artwork ưu tiên Custom → Embedded → Folder → Default; lyrics Custom → LRC ngoài → Embedded. Playlist entries và favorites tham chiếu track ID; lịch sử có ID và dữ kiện bản thu để báo cáo. Xóa record phải xét quan hệ FK và vòng đời tài nguyên trước. [artwork](../../src/main/services/artwork-service.ts) [lyrics](../../src/main/services/lyrics-service.ts) [migrations](../../src/main/database/migrations.ts) |
| Connect | Host lọc theo share, ACL và filesystem guard; DTO read-only, bản thu ở Client dùng `remote::<hostId>::<trackId>`. Host tự lập album/artist view và facet trên tập đã chia sẻ; IPC dành riêng cho DTO/pagination. `sourceRevision` khóa các byte/metadata đã kiểm để tránh dùng bản cũ. [Host](../../src/main/services/connect/host-service.ts) [Client](../../src/main/services/connect/connect-client.ts) [types](../../src/shared/types/connect.ts) |

Nguồn chân lý local nằm ở main/SQLite. Renderer có snapshot gốc và `PrototypeTrack`/album index dẫn xuất. Host có snapshot/projection và cách group, sort, search riêng. Các bản sao này cần hợp đồng ngữ nghĩa dùng chung trước khi cân nhắc dùng chung triển khai. Chốt chính sách `source + identity + revision` trước migration cấu trúc.

## LIB-02 · Library thống nhất và cách ly quyền

Đề xuất bốn trục độc lập gồm nguồn, loại nội dung, trạng thái duyệt và ngữ cảnh phát. Nguồn `Local` cung cấp Songs, Albums, Artists và Folders hiện hữu, Favorites/Playlists theo sở hữu local. Nguồn `Connect(hostId)` dùng Songs/Albums/Artists theo khả năng Host. Genres, remote Folders và thao tác ghi cần được xét riêng. Google Drive thuộc phase tương lai. Giữ nguồn cuối hợp lệ khi quay lại và hiển thị selector khi có ít nhất hai nguồn có ý nghĩa. Khi Host mất kết nối hoặc bị revoke, hủy yêu cầu và loại dữ liệu kết quả của Host khỏi view sử dụng, giữ đường vào Local. Queue giữ source của từng entry và xác thực lại quyền trước khi đọc.

D01 chốt một Library và một Local/Host được chọn tại một thời điểm. All Sources và tìm tổng hợp liên nguồn nằm ngoài phạm vi. Dữ liệu Host không được copy vào SQLite Local. Giữ isolation theo quyền, source/revision và ref, không tự thay bản thu. Browse, playback, connection mode, transport và output device độc lập. [UI-BACKLOG-02](../../.ai-context/KNOWN_ISSUES.md) [D01](DOREMI_PRODUCT_DECISION_CONTRACT.md#2-approved-decisions-and-acceptance-boundaries)

## LIB-03 · Bộ nhớ trạng thái

| State | Hiện tại | Đề xuất |
|---|---|---|
| Tab, nguồn, view | `UiStore.libraryTab` mặc định Songs; local/remote route riêng; `ConnectStore` giữ remote tab theo session | Mỗi nguồn nhớ content view. Lưu nguồn ưu tiên nếu vẫn khả dụng, dùng Local khi thiếu quyền/nguồn. |
| Sort và hướng, filter, query | Local `LibraryPage` giữ query, sort và status; Folders có sort riêng; Global Search giữ `UiStore.searchQuery`; remote query/applied query trong store | Lưu sort/hướng/view mode theo nguồn + view. Query, filter và ngữ cảnh drill-down sống trong session; quyết định durable filters sau UAT. |
| Scroll, selection, Back | Window slice dùng container đang mount; selection component-local; detail lưu ID/tên và route trước; remote có cache riêng | Dùng stable anchor ID + offset cho từng view trong session. Selection cột theo view/source, dọn khi invalidation, không lưu qua restart. Back phục hồi focus/scroll/Album/Artist hoặc Folder, có fallback khi anchor mất. |

Kiểm thử quay lại sau drill-down, điều hướng bằng Sidebar, đổi Host, revoke và restart. Thay đổi navigation chỉ cập nhật browse state. [LibraryPage](../../src/renderer/src/pages/LibraryPage.tsx) [UiStore](../../src/renderer/src/stores/ui-store.ts) [ConnectStore](../../src/renderer/src/stores/connect-store-core.ts)

## LIB-04 · Album, Artist, Genre, Folder

Local ưu tiên Album Artist khi có, nên compilation có tag phù hợp có thể nhóm đúng. Khi thiếu Album Artist và từng bài khác artist, fallback có thể tách compilation. Host dùng nhóm/tìm riêng. Local detail dùng sắp thứ tự canonical và Host có hồi quy thứ tự disc/track. Nhãn thiếu track number phải tận dụng fallback từ tên/tags và natural sort, thêm stable ID làm tie-break khi cần. Hiện chưa có edition/discography/artist-alias ID độc lập. [AlbumDetail](../../src/renderer/src/pages/AlbumDetailPage.tsx) [ArtistDetail](../../src/renderer/src/pages/ArtistDetailPage.tsx) [test sort](../../tests/phase611-fixes-and-playback.test.ts)

Đề xuất dùng identity nguồn + tín hiệu release đáng tin (album artist, edition tag hoặc thư mục khi phù hợp), giữ title hiển thị và mô hình credit khác query normalization. `Unknown Album` cần trình bày nhất quán, không quyết định merge. Edition Original/Deluxe/Remastered, compilation, nhiều Artist/Featured và alias cần fixture có kỳ vọng trước khi đổi schema. Local/Host dùng chung quy tắc sắp thứ tự đã chốt. Folder giữ ý nghĩa cây đường dẫn Local và chỉ mở ở Remote nếu Host cấp capability rõ ràng.

## LIB-05 · Search, filter và sort

| Hiện trạng | Hàm ý và định hướng |
|---|---|
| Global Search lọc tracks/albums/artists/playlists local. Contextual filter ở Library lọc catalog đã tải, tùy tab. Local dùng cache normalize giới hạn, NFC/NFD, bỏ dấu Việt, `đ` và lower-case; chủ yếu substring. | Tách mục đích và state. Đề xuất exact → prefix → partial, tie-break ổn định, chọn quy tắc trim/collapse khoảng trắng và fixture tiếng Việt. Giữ metadata Unicode gốc khi hiển thị. [SearchPage](../../src/renderer/src/pages/SearchPage.tsx) [normalizer](../../src/renderer/src/utils/vietnamese-search.ts) |
| Host query lower-case substring theo route và cắt trang. `ConnectStore.loadRemoteLibrary` dùng trạng thái loaded Host/request, 100 track/page, album/artist batch đầu 100. UI có tìm kiếm/clear và chống kết quả về sai thứ tự. | Phân biệt chặn commit stale với hủy HTTP thực sự. Ràng buộc request/query key theo Host, revision, phạm vi và generation; đóng tab hoặc đổi filter hủy công việc cũ nếu adapter hỗ trợ. Offset trên catalog thay đổi cần snapshot/revision hoặc cursor ổn định. [ConnectStore](../../src/renderer/src/stores/connect-store-core.ts) [test](../../tests/phase613-remote-search-state.test.ts) |
| SQLite có index theo status, artist, album, album artist, availability và ngày thêm. `findAll` đọc projection để filter trên renderer, chưa có FTS cho luồng này. Host giữ view cache và invalidate theo catalog. | Chỉ thêm index/worker sau đo query plan, IPC cost và latency. Test ghi overrides, rescan, share/revoke và thay đổi source revision. Không dùng index dữ liệu ngoài ACL. [TrackRepository](../../src/main/database/track-repository.ts) [HostService](../../src/main/services/connect/host-service.ts) |

Đề xuất đặt artist/album/genre/year, ngày thêm/last played, format, availability, bit depth và sample rate trong filter theo ngữ cảnh. Field thiếu dữ liệu có giá trị Unknown. Source dùng selector. Phạm vi last played và Hi-Res dựa vào dữ liệu thật từng nguồn. Dùng sort ổn định cho title/artist/album/date/track number, ghi hướng per view và tránh thay đổi active queue.

## LIB-06 · Bản thu và trùng lặp

Scan cùng normalized path cập nhật record cũ. Rename/move thường thành đường dẫn mới, trừ khi relink liên kết lại ID hiện có; `scanRelinkFolder` trình ứng viên, `applyRelink` yêu cầu chọn. Các file khác format/master/source giữ ref riêng. Drive offline chuyển availability chứ không xóa theo scan; reconnect/rescan cần tái xác minh file. Rủi ro còn lại là một đường dẫn được dùng bởi file khác và ứng viên relink có metadata tương tự. Đề xuất chỉ trình ứng viên theo độ tin cậy, luôn giữ nguồn gốc và ID playlist/lyrics/history khi relink có xác nhận. [LibraryService](../../src/main/services/library-service.ts) [relink test](../../tests/phase3-library-playlist-relink.test.ts)

## LIB-07 · Ngữ cảnh phát

| Điểm vào | Ngữ cảnh trên baseline |
|---|---|
| Songs/filtered/sorted/Favorites | Click bài tạo `trackIds` từ tập khả dụng đã filter/sort; đồng bộ thứ tự view. Thay filter chỉ cập nhật view, lần Play sau mới tạo context. |
| Album/Artist/Folder | Album có danh sách canonical; Artist lấy tập local theo tên. `LibraryFoldersTab.playFolder` dùng toàn bộ bài khả dụng trong phạm vi trực tiếp/đệ quy và sắp disc/track canonical. Khi click bài trong kết quả lọc hoặc đã đổi sort, hàm vẫn dùng tập và thứ tự canonical đó rồi bắt đầu tại track ID đã chọn. |
| Genre/Recently Added/History | Genre và Recently Added chưa có view phát chuyên biệt; sort gần đây trong Songs có thể tạo context. Statistics lưu lịch sử phục vụ báo cáo; chưa có hợp đồng phát lại thống nhất từ lịch sử. |
| Global Search | Phát từ tập kết quả Local; ưu tiên manual entries hiện tại và có continuation cùng nguồn sau khi hết theo điều kiện. |
| Remote Library | Playback tiếp nhận loaded DTO/Host, ngữ cảnh page/query/album/artist và cùng Host. Khi Search hết có thể đọc trang được phép; chưa có queue thống nhất liên Host. |

`PlaybackQueueController.startContext` sao chép ID và tạo entry cho toàn tập. Đề xuất query + order/revision snapshot có bounded read, cửa sổ upcoming và anchor bằng ref. Snapshot có ngữ nghĩa ổn định kể cả user đổi filter, source bị ngắt hoặc page refill. Vạch rõ contextual filter, Global Search, manual queue, Auto Continue và phiên Similar Music chủ động. W05 quyết định semantics trước W04 nối adapter. [LibraryPage](../../src/renderer/src/pages/LibraryPage.tsx) [queue](../../src/renderer/src/player/playback-queue.ts) [Playback contract](DOREMI_PLAYBACK_BEHAVIOR_CONTRACT.md)

## LIB-08 · Vòng đời tệp

- **Refresh** đọc lại snapshot và invalidate projection cần thiết. **Rescan** khám phá root được quản lý, cập nhật metadata theo stat/version và đánh dấu missing/access_error/source_unavailable. Watcher gộp sự kiện, giữ `auto_watch`; manual rescan/root rescan và cancel đi qua IPC. **Rebuild** là đề xuất vận hành riêng với backup, tiến trình và phục hồi. Nút Clear Library hiện xóa record catalog và khác Rebuild. [LibraryService](../../src/main/services/library-service.ts) [IPC](../../src/main/ipc/register-ipc.ts)
- Folder import/file import có loại trừ và duplicate-by-path; manual import có thể gỡ exclusion tương ứng. Metadata invalidation bảo toàn override. Artwork được cache, cập nhật/prune theo vòng đời media; test fixture stale art, LRC, rename và phân biệt track missing với cả root offline. Chặn xóa file gốc. Explicit remove cho biết ảnh hưởng playlist, favorite, queue và lịch sử trước khi thực thi. [Artwork](../../src/main/services/artwork-service.ts) [LibraryStore](../../src/renderer/src/stores/library-store.ts)
- Remote revalidate revision và access ở đường đọc cache. Không tự dùng file từ nguồn khác khi offline. Kiểm thử mount lại drive, báo quyền truy cập, relink theo xác nhận, lần scan lỗi giữa chừng và phục hồi tham chiếu sau restart. [ConnectClient](../../src/main/services/connect/connect-client.ts)

## LIB-09 · Chọn và quản lý hàng loạt

Local có Ctrl/Shift click, Ctrl+A cho tập lọc trong chế độ chọn, Escape, thêm queue/playlist/favorite và xóa. Selection ẩn được đếm riêng; batch cần thể hiện phạm vi rõ trước action. Metadata editor xử lý theo track; backend conversion batch có test nhưng chưa có batch conversion từ selection Library. Remote actions giới hạn theo DTO và quyền stream. Chọn theo ref và scope, test modifier với ô nhập, page/window slice, chuyển source và trạng thái không còn quyền. Dùng selection UI theo ngữ cảnh. [LibraryPage](../../src/renderer/src/pages/LibraryPage.tsx) [metadata editor](../../src/renderer/src/components/TrackMetadataModal.tsx) [conversion test](../../tests/codec-conversion.test.ts)

## LIB-10 · Tập nhạc từ dữ liệu hiện có

Recently Played/Frequently Played dùng sessions, Recently Added dùng `added_at`; Forgotten/Unplayed cần định nghĩa cửa sổ và mẫu số theo nguồn. Artist/Genre Mix dựa trên tag đã chuẩn hóa và availability; Hi-Res dựa trên bit depth/sample rate có dữ liệu. Similar/Smart Playlist cần tiêu chí giải thích được, opt-in và đánh giá CPU/RAM. Giữ discovery ở ngữ cảnh phù hợp, không thay playlist thủ công hoặc làm phát nền mặc định. W06 và Task 2 cần phê duyệt. [StatisticsService](../../src/main/services/statistics-service.ts) [TrackRepository](../../src/main/database/track-repository.ts)

## LIB-11 · Hiệu năng và ma trận xác minh

`node scripts/run-benchmark-phase51.mjs`, Windows x64, Electron 45.4.1, i5-14600K, RAM 31.65 GB, DB/file fixture tạm. Một lần chạy thuật toán và DB, số đo tính theo ms trừ hai cột bộ nhớ. Không suy ra FPS, độ trễ từ bàn phím đến paint, mạng thật hay p95 laptop từ harness này.

| Bản thu | `findAll` | Snapshot | Search tiếng Việt | Sort | Heap delta MB | RSS MB |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 0.54 | 0.60 | 0.42 | 0.24 | 0.51 | 99.74 |
| 1.000 | 3.15 | 4.90 | 2.34 | 1.96 | 0.48 | 106.93 |
| 5.000 | 15.01 | 22.43 | 11.85 | 9.47 | 13.39 | 135.07 |
| 10.000 | 29.70 | 50.06 | 12.64 | 18.72 | 16.21 | 174.37 |
| 50.000 | 215.36 | 292.98 | 147.25 | 99.38 | 147.18 | 367.78 |

Rescan fixture 1.000 tệp đo `1.144,17 ms` ở lượt cập nhật và `35,17 ms` ở lượt ổn định (1.000 bỏ qua). Cold/warm DB `15,89/2,00 ms`. Queue 5.000 entry đo Shuffle On `24,29 ms`. Windowed DOM giảm render list; fetch IPC vẫn lấy đủ snapshot, filter/sort toàn tập, derived map giữ bộ nhớ, và album cards có chi phí artwork. IPC serialization và cache bitmap cần đo riêng. Remote paginate sau khi Host lọc cache view; FLAC metadata probes có ngân sách. [Harness](../../scripts/benchmark-phase51.ts) [LibraryPage](../../src/renderer/src/pages/LibraryPage.tsx) [HostService](../../src/main/services/connect/host-service.ts)

Đề xuất fixture 100 và 1.000 kiểm cold/warm, query Unicode, đổi filter, initial scan; 10.000 thêm deep scroll, covers, return anchor, chuyển source khi quét; 50.000 thêm DB query plan, IPC size, p50/p95 paint/search, GC/RSS/heap, queue/refill và audio chạy nền; 100.000 stress tùy chọn. Trên laptop đích, đề xuất đặt p95 nhập filter → commit ≤ 150 ms cho 10k và ≤ 250 ms cho 50k để thảo luận sau baseline lặp lại. Release chỉ dùng ngưỡng đã duyệt. Đo Local và LAN/Funnel khác nhau, Host quota/revoke, CPU/GPU, artwork và heap sau rời route. Dùng thư mục và DB fixture tạm. [Checklist](DOREMI_UX_ACCEPTANCE_CHECKLIST.md)

## W03 · Hợp đồng nguồn, quyền và identity

Giữ LibraryStore.refreshSnapshot/TrackRepository cho Local và ConnectStore.loadRemoteLibrary/HostService cho Host. Contract chung chỉ một source mỗi query, kind, canonical filter, sort có tie-break, revision, page/cursor. SourceRef là Local hoặc Host đã ghép; TrackRef giữ UUID Local hoặc remote::<hostId>::<trackId>. Identity khác revision; entry ID thuộc queue. Capabilities là giao giữa backend và quyền hiện tại theo view/action. Renderer trình bày theo capability; main/Host tái xác thực mỗi request, fail closed khi revoke. Local offline vẫn usable. Browse, playback source, connection mode, transport và output độc lập.

Cursor chỉ dùng cùng source, query, order và revision/quyền. Đổi query/source tăng generation và hủy nếu có abort, stale completion luôn bị bỏ. Cache key theo source/quyền/revision, clear khi revoke và tái kiểm khi reconnect; không nhân bản remote catalog vào SQLite. Local fold tiếng Việt, Host lower-case/paginated. Test NFC/NFD, đ/d, case, space và tag thiếu. Không áp filter riêng lên một page như toàn tập. Playback tiếp tục bằng descriptor capture từ view; revision drift làm continuation stale, giữ ref đã xác minh và không mở rộng filter. Vị trí xử lý query và lựa chọn cursor phụ thuộc số đo.

## W03 · Album Identity và compatibility

Ưu tiên trusted release ID, sau đó edition tag với Album Artist/Title và compilation evidence. Folder/source boundary là tín hiệu hỗ trợ; disc/track giữ order, năm và missing metadata gợi xung đột. Giữ track artist của compilation và một group cho các disc cùng edition. Với ID mâu thuẫn hoặc bản chưa rõ, giữ nhóm bảo thủ/đánh dấu ambiguous. Codec/bit depth/sample rate không đủ phân biệt edition. Không suy ra ID chưa được loader cung cấp.

Khuyến nghị derived grouping, giữ UUID, playlist/favorites/history, overrides, lyrics/artwork. Back/deep link hồi phục theo stable ref hoặc fallback khi group key thay đổi. Nếu cần persisted edition/index sau đo, lập mapping shadow versioned, so v10 counts/FK và fixture collision, dual-read/fallback trước cutover. Điều kiện là Backup Safety và restore rehearsal. Rollback về read path cũ hoặc recovery point. [Backup](DOREMI_BACKUP_RESTORE_CONTRACT.md)

## W03 · Chi phí và tối ưu

Fixture 50k Phase 7.1 đo snapshot 292,98 ms, search 147,25 ms, heap delta 147,18 MB trên desktop. Chưa tách timing IPC hoặc máy U-series. Instrument SQLite prepare/query/index, DTO count/bytes và serialization, renderer projection/derived index, artwork decode/cache, cancellation và playback context build. Phase 07 giữ virtualization, giảm query/IPC trùng, bounded cache/window; chỉ thêm pagination khi số đo đòi hỏi. Phase 08 đo cold/warm p50/p95, memory peak trên 1k/10k/50k, Local/Host và máy U-series 8 GB/iGPU. Giữ LibraryStore hiện có. [Store](../../src/renderer/src/stores/library-store.ts) [TrackRepository](../../src/main/database/track-repository.ts) [ConnectStore](../../src/renderer/src/stores/connect-store-core.ts)
