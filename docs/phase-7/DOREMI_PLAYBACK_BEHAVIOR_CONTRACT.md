# Hợp đồng hành vi phát nhạc

> **Nền tảng đã triển khai 7.3–7.4.** Play thay context và giữ entries manual/Play Next theo source ref. Batch giữ thứ tự, Play Next giữa các lượt theo LIFO. Next/Previous giữ Pause và mốc >3 giây. Global Search dùng một ref rồi phát tiếp nhạc liên hệ cùng nguồn. Scope lọc dừng khi hết tập đã chụp. Clear Upcoming giữ track/history và chặn Auto Continue. Session Restore và Sleep Timer tiếp tục ở 7.5. [Tiến độ](DOREMI_PHASE7_PROGRESS.md)

> **02/12/2026 · Hành vi đích đã duyệt.** D02 giữ manual queue khi explicit Play; D03 LIFO giữa các thao tác Play Next; D04 Previous ngưỡng 3 giây; D05 capture filtered/sorted Library scope; D06 Auto Continue giữ nguồn và filter, dừng khi cạn; D07 restore track/position/queue paused; D12 Sleep Timer nhỏ trong Player. Bảng hành vi hiện tại là baseline audit. [D02–D07/D12](DOREMI_PRODUCT_DECISION_CONTRACT.md) [Bảng chuyển trạng thái W03](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md#bảng-chuyển-trạng-thái-để-duyệt)

## Sở hữu trạng thái

| Khái niệm | Chủ sở hữu ở baseline |
|---|---|
| Bài hiện tại, position, trạng thái media và ý định | `AudioEngine` dùng `PlaybackState.activity`, `intendsToPlay`, generation và event của HTMLAudioElement. `player-store` có selector tách timeupdate cho thanh phát, Lyrics và UI. |
| Ngữ cảnh phát, queue và lịch sử phiên | `PlaybackQueueController` giữ context snapshot, current, upcoming (`context`, `play-next`, `manual`) và history. Auto Continue tạo context mới, không có recommendation queue độc lập. Lịch sử phiên khác SQLite listening sessions. |
| Nhận diện nguồn và transport | Local track ID hoặc ref ghép Host/bản thu. `ConnectStore` chuyển yêu cầu, main `ConnectClientService` và `SmartConnectionManager` nắm transport/generation. `automatic`, `lan-only`, `remote-only` là mode kết nối. Transport là đường LAN/HTTPS hiện tại; output ở pipeline Electron/Windows. |
| Tùy chọn và trình bày | `UiStore`/`ProfileService` giữ playback controls, Auto Continue, Fade, DSP, ReplayGain; sessionStorage giữ route và trình bày Now Playing. Không tìm thấy snapshot durable đầy đủ của current/queue/playhead. |

[AudioEngine](../../src/renderer/src/player/audio-engine.ts) [store](../../src/renderer/src/stores/player-store.ts) [queue](../../src/renderer/src/player/playback-queue.ts) [ConnectStore](../../src/renderer/src/stores/connect-store-core.ts)

## Hành vi xác lập từ code

| Tác vụ | Baseline | Kỳ vọng kiểm thử Phase 7 |
|---|---|---|
| Play/Pause/Resume/Stop | Play từ Library/Album/Playlist/Artist tạo context, Search giữ explicit entries. Engine kiểm file local, đổi generation, chống media event cũ. Pause giữ bài/vị trí. Stop đặt lý do và chặn continuation; API tồn tại dù Play/Pause là điều khiển chính. | Play explicit luôn thắng; Pause/Stop trong auth, warmup, recover hoặc handover phải hủy việc có thể phát lại. Tôn trọng media clock đang chờ buffer. |
| Next/Previous | Manual Next có thể tiến khi Auto Next tắt hoặc Repeat One, và có thể wrap khi Repeat All. Previous ở `>3s` tua về đầu; dưới/ngang ngưỡng dùng history thật nếu có. | Chốt threshold và phát từ Pause, test ở 2,99/3,00/3,01 giây và trên từng bề mặt điều khiển. |
| Seek | Seek theo media duration; giữ intent, không tính phần nhảy là thời gian đã nghe. Remote có generation và range/recovery riêng. | Seek khi Pause vẫn Pause. Seek sát EOF, mất mạng và change-source phải loại sự kiện cũ. |
| Auto Next / Repeat | End tự nhiên ưu tiên Repeat One hoặc số lượt còn lại của Once/Twice nếu bài còn phát được. Auto Next quyết định chuyển upcoming; Repeat All cho phép vòng context. Lỗi không lặp vô hạn. | Chốt reset counter khi seek, manual next/previous, đổi repeat giữa bài và bắt đầu context mới. Test lỗi bài ở mọi mode. |
| Shuffle / Smart Shuffle | Một tùy chọn Shuffle điều phối Smart Shuffle theo album và recent IDs. Toggle off khôi phục thứ tự nguồn, có handling cho explicit queue và không sửa playlist DB. | Snapshot thứ tự vẫn xác định sau page refill; không tạo history giả; không làm đổi dữ liệu lưu. |
| Play Next / Add to Queue / Clear | Play Next chèn đầu (gọi liên tiếp ưu tiên lần cuối); Add to Queue nối cuối. Clear Upcoming giữ current/history và thu context về current. | Chốt LIFO/FIFO và diễn giải Clear với Repeat All và Auto Continue; test lưu mục thủ công trước chuyển context. |
| Auto Continue | Engine chỉ xét end phù hợp, trạng thái/repeat/controls, queue đã cạn và intent chưa thay đổi. UiStore có kế hoạch local và Connect có tiếp tục theo Host, page và permission. | Phân biệt kết quả Search, filter Library, context đang phát và phiên Similar Music chủ động. Test queue edit khi response pending, playback mới, Pause, Stop và revoke. |
| Sleep Timer | `SleepTimerController`, reason `sleep-timer` và hook blocker có test. Tìm thấy helper/test và action wrapper; chưa có call site sản phẩm khởi tạo timer trong renderer. | Chỉ mở UI khi duyệt. Test hết hạn theo wall clock, end-of-track, sleep/resume và tranh chấp với Repeat/Auto Continue. |
| Reopen / restore | Khởi tạo UI và tùy chọn, không tự phát. Presentation snapshot dùng `sessionStorage` cho vòng đời renderer. | Khôi phục paused và kiểm identity/revision; hiển thị source/file unavailable; không dùng metadata để tự đổi version. |
| LAN/HTTPS | Direct-original và representation FLAC/ALAC phù hợp; handover giữ vị trí/intent và phân biệt auth/security với lỗi khả dụng. Demand cache có HEAD và revision; warmup hủy khi đổi intent. | Test Local/LAN/Funnel, hot-switch, offline, lỗi auth, endpoint mismatch và không dùng lại byte sai revision. |

Nguồn đối chiếu gồm [playback queue tests](../../tests/phase2-playback-queue.test.ts), [Search, Repeat và Sleep Timer](../../tests/phase611-fixes-and-playback.test.ts), [handover E2E](../../tests/phase64-playback-handover-e2e.test.ts) và [buffering tests](../../tests/phase66-remote-playback-buffer.test.ts).

## Câu hỏi từ audit Phase 7.1

- Chính sách explicit Play khi manual queue có mục và khi playlist sửa/xóa trong lúc phát. Ưu tiên ghi rõ sự khác nhau giữa sửa danh sách đã lưu và cập nhật phiên đang nghe.
- Thứ tự nhiều Play Next, ngưỡng Previous, Repeat Once/Twice sau manual Next/Previous và tương tác giữa Repeat All với Clear Queue.
- Điều kiện mở rộng Auto Continue sau Library filter và Global Search, nguồn hợp lệ, xử lý khi hết catalog hoặc mất quyền, và giới hạn query đang chờ.
- Phạm vi restore (track/position/context/manual queue), tình huống resume paused và thời gian lưu. Chính sách Sleep Timer, media keys và output device cần nghiệm thu UI riêng nếu được đưa vào phạm vi.

Các câu hỏi lịch sử về giữ manual queue, LIFO, ngưỡng 3 giây, scope tiếp tục, restore paused và vị trí Sleep Timer đã được chốt ở đầu tài liệu. Các refinement còn mở ở brief W03 là điều kiện đầu vào của W04/W05. [Ma trận nghiệm thu](DOREMI_UX_ACCEPTANCE_CHECKLIST.md)

## W03 · Chuyển trạng thái đề xuất

| Sự kiện | Baseline xác nhận | Phương án W03 |
|---|---|---|
| Global Search | Có đường khởi tạo context và preserve explicit queue riêng. | Explicit Play bắt đầu một ref đã chọn và giữ manual. Capture source/session boundary cho Auto Continue; query Global Search có áp như filter hay không còn cần duyệt. |
| Play Library / saved playlist | Song view lấy filtered set; Folder có đường lấy cả folder canonical. | Capture displayed scope/order và anchor. Mở detail/sort/filter sau đó không đổi phiên. Nút Play Folder có scope được nói rõ. Sửa, reorder hoặc xóa playlist đã lưu không thay captured session; explicit queue edit và revoke/availability mới tác động. |
| Play Next batch | playNext chèn từng entry đầu queue. | Prepend batch nguyên khối, LIFO giữa thao tác. Nội bộ theo thứ tự view đã capture, tie-break ordinal/entry ID; không phụ thuộc thứ tự Ctrl-click. Batch stale/vượt quyền phải được xử lý rõ. Chốt partial batch. |
| End tự nhiên | Once/Twice khởi tạo 1/2, decrement khi chọn replay hợp lệ. Finite replay chạy cả khi Auto Next off; sau khi cạn mới xét Auto Next. Repeat One lặp bài hợp lệ. | Giữ baseline. Timer/Stop/revoke/stale intent phải chặn replay/resolve; hết ứng viên trong scope thì dừng. |
| Manual Next | Không bị Auto Next off hoặc Repeat One chặn; Repeat All có thể wrap. Entry mới reset counter. | Giữ explicit intent; review Next khi Pause và Clear đang hiệu lực. |
| Previous / Seek | >3s về đầu, ≤3s đi history. Thiếu history thì seek 0 nếu position >0. Vào history entry reset; seek cùng entry giữ counter. | Giữ baseline, test 2,99/3,00/3,01 giây, không history và seek sát cuối. Review Prev khi Pause. |
| Mode / context | Đổi mode reset counter, cùng mode giữ; startContext reset theo current. | Giữ baseline; Shuffle không sửa playlist lưu. |
| Playback failure | Failed/deleted entry không replay; auto-skip có trần và xét Repeat One/Auto Next; entry mới reset. | Giữ giới hạn, stale/revoked bị loại; không chọn bản thu tương tự. |
| Clear Upcoming | clearUpcoming giữ current/history, thu context về current nên list cũ không được dựng lại. | Đề xuất latch thuộc generation để chặn regeneration. Review single-item Repeat All, suppress Auto Continue và khi nào rearm. |
| Pause/Stop/revoke/queue edit | Engine có intent, generation và kiểm queue snapshot trước Auto Continue commit. | Dùng guard hiện có, thêm kiểm scope/revision vào đường mới. Khi queue edit xảy ra, hủy kết quả cũ; giải lại có giới hạn. |
| Restore | Chưa có durable restore đầy đủ. | Paused, counter validate theo entry/mode, không consume replay khi restore. [Session Restore](DOREMI_SESSION_RESTORE_CONTRACT.md) |

[PlaybackQueueController](../../src/renderer/src/player/playback-queue.ts) [AudioEngine](../../src/renderer/src/player/audio-engine.ts)

## D12 · Sleep Timer

Đề xuất reuse SleepTimerController một instance theo phiên và một control trong Player. Preset đề xuất Off, 15/30/45/60/90 phút, End of current track. Countdown dùng deadline wall clock, vẫn chạy khi Pause; Resume không cấp Play intent. Khi wake, kiểm deadline trước media recovery; expire một lần qua Stop/invalidate generation, thắng Repeat, Auto Next và Auto Continue. Remote handover cùng entry giữ timer/deadline.

End-of-track không cần interval. Helper re-arm khi đổi track; đề xuất re-arm theo queue entry khi người dùng chủ động đổi bài và review chọn lại cùng track. Natural end hợp lệ của entry đang arm thắng Repeat; stale ended event bị bỏ. Manual Stop/quit disarm theo đề xuất, restore luôn Off. Lỗi bài/skip và tùy chọn re-arm cần review. AC08 kiểm Pause, wake quá deadline, Repeat, race Next/end, stale, Remote handover và restart. [Controller](../../src/shared/utils/sleep-timer.ts) [Test nền](../../tests/phase611-fixes-and-playback.test.ts)
