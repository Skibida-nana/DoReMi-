# DoReMi Phase 6.6.7 UAT-FIX2

## 1. Tổng kết

Ngày 01/12/2026, chủ dự án xác nhận ứng viên 6.6.7 vẫn giật qua Remote HTTPS, chờ chuyển bài khoảng 3–4 giây, dừng sau một bài từ Search, Vinyl Client đứng dù có audio và Lyrics Client chồng dòng. Host hiển thị Lyrics bình thường theo mô tả. Ca giật tương đương trên LAN chưa được báo. Kết quả 248/248 thuộc lab của ứng viên cũ.

FIX2 bổ sung admission bốn slot, phục hồi byte sau socket reset, giảm lượt probe FLAC cold và sửa hai đường dừng Search. Focus Lyrics xếp nhóm lời theo chiều cao thực và dành khoảng trống cho cần kim. Chế độ ghi và xuất trace có trong Chẩn đoán. Build `phase66.7-uat-fix2-diagnostic-20261201-r2` là ứng viên chẩn đoán `IMPLEMENTATION_PARTIAL`, chờ UAT trên LAN và Funnel thật.

## 2. Nguyên nhân và phạm vi xác minh

| ID | Bằng chứng | Thay đổi | Trạng thái |
|---|---|---|---|
| BUF-UAT-01 | Với FLAC cold, 4 range metadata tuần tự làm tăng thời gian tới byte media đầu. Ca 3–4 giây trên hai máy chưa có trace codec/transport. | Gộp các range nhỏ thành probe tối đa 4 KiB, kiểm tra đúng range và revision. | PARTIAL |
| BUF-UAT-02 | Response đơn của ứng viên cũ lỗi khi proxy reset giữa thân. Chromium tự gửi range khác được trong phép thử dài. Host cũ có thể đẩy stream đang mở khi cấp slot thứ năm. | Tiếp tục đúng byte còn thiếu một lần trong cùng response. Host giữ slot đến khi stream và handle đã đóng, trả 429 nếu full. | PARTIAL |
| PLAY-UAT-01 | Stop → Resume giữ cờ Stop, có thể chặn natural ending. Resolver Host cũ đọc trang đầu duy nhất. | Reset cờ khi Resume hợp lệ và đọc tiếp trang khi chưa tìm được ứng viên hợp lệ. | RESOLVED_IN_LAB · UAT_PENDING |
| UI-BACKLOG-01 | Renderer có thể còn Paused/Loading trong khi media đã tiến. Baseline GUI có lỗi timeout rotor trong harness, nhưng thiếu dữ liệu để xác định cùng nguyên nhân với máy Client. | Nhận lại Playing khi media thật sự tiến và có dữ liệu hiện tại, với guard Pause/Seek/Stop. Trace thêm trạng thái và lý do rotor dừng. | PARTIAL |
| UI-BACKLOG-06 | Code đo nhóm theo độ rộng thực nhưng bộ xếp dòng tra theo bucket độ rộng ước tính. Offset Y tuyệt đối có thể sai khi wrap hoặc đổi cỡ chữ. Ảnh compact của FIX2 vòng đầu còn thấy cần kim chạm chữ. | Đưa row về normal flow, đo lại để chọn số nhóm vừa khung, giữ highlight/fade và lấy biên chuyển động thật của cần kim để đặt lề. | PARTIAL · AWAITING_PHYSICAL_UAT |

Ca `Em Vẫn Cần Anh` dùng mô tả dòng active xuống nhiều dòng và đè lên dòng kế tiếp. Harness dùng fixture Việt, Anh, CJK và từ dài tự tạo. Ảnh gốc và dữ liệu bài thực chưa có trong phiên này. `UI-BACKLOG-05` vẫn theo dõi đồng bộ lời Host/Client.

## 3. Remote playback, admission và bộ nhớ

Host xác nhận device/quyền Remote ngay trước khi cấp stream. Số lượng và slot được kiểm tra đồng bộ. Host giữ giới hạn bốn slot/thiết bị và budget HTTP hiện có. Request foreground mới có thể hủy speculative đang tranh slot, và slot được giữ tới khi pipeline/file handle đã đóng. Admission test xác nhận foreground đang phát không bị đẩy ra, 429 khi full, finish idempotent, kiểm soát nhiều thiết bị và đầu vào auth qua route hiện hành.

Header `X-DoReMi-Stream-Admission: v1` nằm trên endpoint đã xác thực. Intent gồm `playback`, `seek`, `recovery`, `read-ahead`, `warmup`. Các nhãn foreground dùng chung quyền và budget. Speculative chỉ được cấp cho GET một range hữu hạn tối đa 256 KiB, tối đa một và khi cùng thiết bị đang phát một mình. Legacy request không có header dùng lane playback cũ. Client FIX2 không tự gửi request speculative.

Remote direct-original nối phần byte còn thiếu nếu response mới khớp chính xác range, tổng kích cỡ, ETag, revision, content type và generation. Tối đa một lần nối lại và 4 giây chờ headers. Pause, Stop, đổi lượt phát, disconnect và handover hủy công việc đang chờ. Ca revision khác bị từ chối trong test. Cache hit tiếp tục dùng HEAD cùng authorization/revision.

Trần cấu hình 12 MiB gồm raw cache 4 MiB, work 2 MiB, PCM ALAC 6 MiB, trong giới hạn 24 MiB. Vùng probe FLAC giữ chỗ trong work budget trước khi đọc. Forward read-ahead và next-track warmup ở trạng thái `DISABLED`. Test hiện chứng minh admission và probe theo demand. Reuse speculative qua Chromium, benchmark warmup và lợi ích rebuffer chưa được chứng minh.

Tailscale công bố Funnel có giới hạn băng thông không cấu hình được. Tài liệu đó xác nhận ràng buộc của relay. Nguyên nhân giật trên hai máy vẫn cần trace thực địa. Lab dùng CA riêng và proxy cô lập. [Tài liệu Tailscale](https://tailscale.com/docs/features/tailscale-funnel).

## 4. Hiệu năng trước và sau

Phép FLAC cold có 5 fixture khác ID ở mỗi build, thêm 125 ms trước thân mỗi probe ≤4 KiB. Phép đo từ request nội bộ đến byte media đầu tiên. P95 dùng nearest rank. Đồng hồ thiết bị xuất audio chưa được đo. [Trước](../../qa/logs/fix2-flac-baseline.json), [sau](../../qa/logs/fix2-flac-candidate.json).

| Chỉ số | 6.6.7 | FIX2 |
|---|---:|---:|
| FLAC cold tới byte đầu, median | 560,0 ms | 140,1 ms |
| FLAC cold, p95 | 561,8 ms | 152,4 ms |
| FLAC cold, miền quan sát | 559,0–561,8 ms | 138,5–152,4 ms |
| GET probe / byte probe mỗi lượt | 4 / 22 | 1 / 4096 |
| Reset sau 8 KiB trong Range 393.216 byte | Response lỗi | Toàn bộ byte khớp SHA-256 |

Ở phép reset Range đơn, ứng viên mất khoảng 58 ms gồm reset nhân tạo và lần nối lại. Body thay revision bị từ chối. [Reset trước](../../qa/logs/fix2-reset-baseline.json), [reset sau](../../qa/logs/fix2-reset-candidate.json), [byte/PCM E2E](../../qa/logs/fix2-flac-candidate.log).

| Mẫu Chromium | 6.6.7 | FIX2 |
|---|---:|---:|
| Local FLAC tới Playing, 1 lượt/bản | 5 ms | 6 ms |
| LAN tới media ≥0,35 giây, 6 codec/bản | 575–648 ms | 561–594 ms |
| LAN tới sự kiện `seeked`, 6 codec/bản | 1–2 ms | 1 ms |
| HTTPS WAV liên tục 180 giây, jitter/outage và một reset | Media tới 180,011 s · 0 stall | Media tới 180,013 s · 0 stall |
| HTTPS WAV dưới bitrate, 1 lượt/bản | 1 stall · 666 ms | 1 stall · 675 ms |
| HTTPS stable FLAC / WAV tới Playing, 1 lượt/codec/bản | 12 / 25 ms | 6 / 35 ms |
| HTTPS stable Hi-Res FLAC / ALAC 24-bit `moov` cuối tới Playing, 1 lượt/codec/bản | 30 / 137 ms | 30 / 138 ms |
| HTTPS thêm RTT, ALAC 16-bit / ALAC 24-bit `moov` cuối tới Playing, lượt cold | 475 / 5.510 ms | 475 / 5.474 ms |
| Tổng payload trên proxy qua các profile | 42.950.119 B · 24 response | 43.212.263 B · 24 response |

Ca dài chứng minh phát tới mục tiêu trong lab và không có stall ở cả hai build. Mục tiêu giảm 50% rebuffer chưa đánh giá được ở profile này. WAV dưới bitrate vẫn giật. Ca Remote HTTPS vật lý chưa tái hiện đầy đủ. Ca Local/LAN/Remote theo thao tác chuyển bài có ít mẫu, nên mục tiêu tổng thể giữ `PARTIAL`. [Chromium trước](../../qa/logs/fix2-profile-baseline.json), [Chromium sau](../../qa/logs/fix2-profile-candidate.json).

Resource benchmark đạt 25 kịch bản, 0 lỗi. Peak raw 1,50 MiB và peak work 0,125 MiB là hai đỉnh riêng. Peak tổng gồm PCM chưa đo đồng thời. Managed, reserved và ArrayBuffer sau shutdown về 0. Run ghi 38 TCP LAN, 17 TLS Remote, 125 HTTP request và 154,76 MiB RSS cuối. Với một Client FLAC phát qua HTTPS, CPU Host trung bình 0,25% chuẩn hóa và RSS đỉnh 151,29 MiB. Benchmark network và resource dùng FIX2 vòng đầu. Vòng `r2` giữ logic playback/network đó và sửa vùng Lyrics. [Bằng chứng](../../qa/logs/fix2-resources.json).

## 5. Auto Continue

Natural ending vẫn nghe theo Repeat, Auto Next, Auto Continue và hàng đợi thủ công. FIX2 quét tối đa năm trang mỗi Host, mỗi trang tối đa 100, và dừng khi có trang chứa bài hợp lệ. Kết quả cùng nguồn, ngoài recent, được xếp theo nghệ sĩ, thể loại và album rồi áp dụng Shuffle hiện có. Kết quả muộn bị loại khi generation, queue hoặc intent đổi. Trace cho thấy `no-candidates` khi hết phạm vi tìm.

Electron E2E xác nhận một kết quả Search, natural ending và Manual Next qua LAN và HTTPS mô phỏng. Test riêng xác nhận Stop/Resume và trang đầu chỉ chứa bài hiện tại. Kiểm tra GUI production build xác nhận Local và LAN tiếp tục sang bài kế sau khi tua sát cuối bài. Chưa thực thi Auto Continue E2E trực tiếp trong EXE đóng gói. Chưa có trace của bản cũ từ hai máy để xác định đường lỗi cụ thể ở đó. [E2E](../../qa/logs/fix2-search-continuity.json), [suite](../../qa/logs/fix2-r2-electron.log), [GUI](../../qa/logs/fix2-visual-r2-final/manifest.json).

## 6. Vinyl và Lyrics

Rotor lấy trạng thái AudioEngine và giữ 1,8 giây/vòng. Harness đo thời gian animation, transform và cùng node giữa hai mẫu, kèm Pause/Resume trên Local/LAN. Trace có animation play state, Reduced Motion và lý do dừng. Chưa đo rotor trên Remote HTTPS thực địa.

FIX2 `r2` có 14 ảnh và 7 tổ hợp kích thước/zoom Electron từ 1024 × 600 đến 2560 × 1440, zoom 90–150%. Cả 7 tổ hợp đều có 0 dòng chồng, 0 tràn ngang, 0 giao với hộp bao cần kim, và active text nằm trong button. 51 frame chuyển dòng cũng ghi 0 overlap và 0 giao cần kim. Fixture 922 × 565 CSS px có một row nằm ngoài viewport theo chiều dọc trong vùng cuộn. Ảnh compact giữa hai vòng FIX2 cho thấy khoảng trống được thêm vào. Hai lần thử bundle 6.6.7 cũ gặp timeout rotor, nên chưa có ảnh đối chiếu của bundle cũ ở ca Lyrics. Windows DPI vật lý vẫn chờ kiểm tra. [Ảnh compact vòng đầu](../../qa/logs/fix2-visual-candidate/focus-lyrics-compact-dark.png), [ảnh compact r2](../../qa/logs/fix2-visual-r2-final/focus-lyrics-compact-dark.png), [số đo](../../qa/logs/fix2-visual-r2-final/manifest.json), [baseline](../../qa/logs/fix2-visual-baseline-extracted/manifest.json).

| File / điểm thay đổi | Hành vi cũ | Thay đổi đích | Kiểm thử |
|---|---|---|---|
| AudioEngine resume, bindAudioEvents, handleNaturalTrackEnded | Cờ Stop tồn tại sau Resume. Media tiến chỉ cập nhật Loading với readyState ≥3. | Reset intent, phục hồi nguồn đã invalidated, đồng bộ media thật và xuất reason. | Unit Stop/Resume, Source intent, Local/LAN/HTTPS E2E. |
| ConnectStore resolveAutoContinue | Một trang duy nhất. | Duyệt tiếp có trần cùng Host/generation. | Ineligible first page và natural ending. |
| FocusMinimalLyrics sizing và render | Lookup chiều cao ở chiều rộng ước tính, tọa độ Y tuyệt đối. | Chiều cao row thực và vùng cuộn, giới hạn lề cạnh Vinyl. | DOM bounds, resize, zoom, transition frames. |
| VinylTurntable spin | Không có lý do dừng ở trace. | Giữ CSS spin và thêm trạng thái thực của rotor. | Animation time, transform và Resume trong GUI. |

## 7. Xác minh, schema trace và review

Electron đạt 252/252 với 0 fail và 0 skip. Lint, build, docs sync, codecs verify và production audit đạt với 0 lỗ hổng production. Suite gồm byte WAV/FLAC/passthrough, PCM ALAC 16/24/EOF moov, 31 seek mỗi fixture ALAC, handover, Host TLS/revocation và shutdown. [Validation](../../qa/logs/fix2-r2-validation.json), [Electron](../../qa/logs/fix2-r2-electron.log).

Trace schema v1 gồm `build`, `session`, `host` và `client`. Renderer giữ UTC và ms monotonic cùng trạng thái/vị trí media, buffered ranges, startup/rebuffer, quyết định Auto Continue và trạng thái Vinyl. Host ghi correlation, intent, admission, range, timestamp, số byte và thời lượng. Client ghi transport, generation, cache, HEAD/GET, headers, first byte và cờ nối lại. Tệp xuất lấy allowlist, không đưa tên bài, endpoint, device, đường dẫn hay credential từ snapshot gốc. Giới hạn renderer là 1.024 event/15 phút. Ring backend giữ các request gần nhất. [Cách xuất](./PHASE_6.6.7_UAT_FIX2_WINDOWS_UAT.md).

Tự review Codex qua hai vòng, kết luận `APPROVED_WITH_NOTES` cho bản chẩn đoán. Vòng đầu đối chiếu auth, slot drain, chống ghép revision, retry hữu hạn, budget, scope playback/Focus và provenance. Vòng hai phát hiện cần kim chạm chữ ở ảnh compact, sửa lề dựa trên biên cần kim và chạy lại hình học, suite và smoke. Các tính năng cần dữ liệu hai máy vẫn để mở.

## 8. Release và khôi phục

Ứng viên `release/v1.0.0-rc.9-phase66-uat-fix.2-r2/` giữ version `1.0.0-rc.9`. Đóng gói Setup EXE, Portable EXE/ZIP, win-unpacked/DoReMi.exe và app.asar. EXE thực đã kiểm tra hai boot, export JSON có build identity, phát thử Local/LAN, và mở profile cô lập do ứng viên trước tạo. Ba container vượt kiểm tra archive. 41 tệp build khớp app.asar và 32 hash của 7 thư mục ứng viên trước khớp manifest. Bản `.2` lưu kết quả vòng đầu. Dùng `.2-r2` cho UAT. [SHA-256](../../release/v1.0.0-rc.9-phase66-uat-fix.2-r2/SHA256SUMS.txt), [packaged verifier](../../qa/logs/fix2-r2-packaged.json), [provenance](../../qa/logs/fix2-r2-release-evidence.json), [UAT](./PHASE_6.6.7_UAT_FIX2_WINDOWS_UAT.md).

Git sạch lúc bắt đầu ở nhánh `feature/phase-6.5-resource-power-management`, HEAD `2ae4607`. Bản sao khôi phục `backups/phase-6.6.7-pre-uat-fix2-checkpoint/` có Git archive, manifest 286 tệp và hash ứng viên cũ. Các thay đổi mới ở working tree, với manifest 288 tệp source/test/build. Sleep được bỏ qua vì triển khai còn `PARTIAL`. [Git](../../qa/logs/fix2-git-status.txt), [manifest source](../../qa/logs/fix2-r2-source-sha256.txt), [trạng thái Sleep](../../qa/logs/fix2-sleep-check.json).

```text
AGENT_POLICY: CODEX_ONLY
ANTIGRAVITY_USAGE: 0
BUF_UAT_01: PARTIAL
BUF_UAT_02: PARTIAL
PLAY_UAT_01: RESOLVED_IN_LAB
UI_BACKLOG_01: PARTIAL
UI_BACKLOG_06: PARTIAL
REAL_WORLD_DIAGNOSTICS: IMPLEMENTED
HOST_STREAM_ADMISSION: PASS_FOR_TESTED_PATHS
ADAPTIVE_FORWARD_BUFFER: DISABLED
NEXT_TRACK_WARMUP: DISABLED
TRACK_TRANSITION_TARGET: PARTIAL
REBUFFER_IMPROVEMENT: NOT_DEMONSTRATED
AUTO_CONTINUE_PACKAGED_E2E: NOT_RUN · PRODUCTION_BUNDLE_GUI_PASS_LOCAL_LAN
VINYL_RUNTIME_ANIMATION: PASS_LOCAL_AND_LAN
LYRICS_GEOMETRY: PASS_FOR_TESTED_VIEWPORTS
WINDOWS_DPI_PHYSICAL_VALIDATION: NOT_RUN
CONTROLLED_AUDIO_MEMORY: RAW_PEAK_1.50_MIB · WORK_PEAK_0.125_MIB · CONFIGURED_12_MIB · CAP_24_MIB
AUDIO_INTEGRITY: PASS
AUTOMATED_TESTS: 252 PASS · 0 FAIL · 0 SKIP
RESOURCE_BENCHMARK: 25/25 · 0 ERRORS
FINAL_REVIEW: APPROVED_WITH_NOTES
PACKAGED_VERIFICATION: PASS · TRACE · TWO_BOOTS · UPGRADE
IMPLEMENTATION: PARTIAL
PHYSICAL_UAT: PENDING
FINAL_ACCEPTANCE: AWAITING_USER_VALIDATION
GIT_CHECKPOINT: PREPARED
SLEEP_STATUS: SKIPPED · TASK_PARTIAL
NEXT_ACTION: UAT trên hai máy với trace Host và Client
```
