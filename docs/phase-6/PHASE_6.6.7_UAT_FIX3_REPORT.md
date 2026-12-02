# DoReMi Phase 6.6.7 UAT-FIX3

## 1. Kết luận

FIX3 là ứng viên Windows cho Task 1. Antigravity khôi phục vòng cung Focus Vinyl và xử lý Lyrics nhiều dòng. Codex bổ sung phục hồi Range trước byte audio đầu, contract playback dùng chung cho giao diện và xác minh trên EXE. Task 1 giữ trạng thái `PARTIAL` trong khi chờ kiểm tra lại trên hai máy Windows qua Funnel và chạy hết ma trận EXE.

| Phạm vi | Đóng góp thực tế |
|---|---|
| Backend, playback, Auto Continue, trạng thái media | Codex · Stages B–D |
| Điều tra baseline, khôi phục vòng cung và layout Lyrics, visual review | Antigravity · Stages A, E, F.1 |
| Review kỹ thuật, hồi quy, kiểm thử và đóng gói | Codex · Stages F.2, G |

## 2. Lỗi và phạm vi xác minh

| ID | Thay đổi | Hiện trạng |
|---|---|---|
| BUF-UAT-01 | Giữ probe FLAC cold gộp và trace các mốc chuyển bài. | Tổng độ trễ chuyển bài trên hai máy còn chưa xác minh. |
| BUF-UAT-02 | Nối lại tối đa một lần sau reset, kể cả khi mới nhận header. Chỉ ghép Range, ETag, revision và content type khớp. | Byte parity đạt trong lab. Mức giảm rebuffer qua Funnel vẫn chưa chứng minh. |
| PLAY-UAT-01 | Chặn ended muộn từ source cũ, giữ thứ tự Repeat, Auto Next, queue, Auto Continue và ứng viên cùng nguồn. | EXE Search Local/LAN đạt; Remote HTTPS đã kiểm tra trong harness, chờ xác minh trên EXE và hai máy. |
| UI-BACKLOG-01 | Rotor lấy trạng thái media đã xác nhận. Tonearm bám rãnh trong lúc có ý định phát và buffering/seek/recovery. | Local/LAN và Reduced Motion đã kiểm tra bằng GUI; Remote vật lý chờ thử lại. |
| UI-BACKLOG-05 | Lyrics dùng đồng hồ media trên Client và kiểm tra ID bài hiện tại. | Còn kiểm tra dữ liệu lời thực tế và độ đồng bộ Host/Client. |
| UI-BACKLOG-06 · UI-REGRESSION-01 | Khôi phục vòng cung `2ae4607`. Nhóm lời dùng đo chiều cao DOM và tìm lại độ rộng theo vị trí trên cung. | Matrix Electron đạt; kiểm tra ảnh đối chiếu và DPI vật lý trong UAT. |

Chi tiết từng phần ở [Codex B–D](./TASK_1_CODEX_STAGES_B_D.md), [Antigravity E/F](./TASK_1_ANTIGRAVITY_STAGE_E_F.md) và [baseline Focus Vinyl](./TASK_1_FOCUS_VINYL_BASELINE.md).

## 3. Focus Vinyl

Bố cục từng nhóm, typography, độ mờ và chuyển động theo cung giữ thiết kế baseline. Bỏ lề dịch toàn cục và thanh cuộn của FIX2-R2. Bộ đo layout thống nhất bucket độ rộng 8 px, hội tụ hai bước và giới hạn vòng ổn định. ResizeObserver ngắt khi effect dọn dẹp. Listener font, thay đổi DPR, timer chuyển cảnh và rAF có đường dọn dẹp. Trong review tích hợp, Codex sửa trạng thái lỗi terminal để nút Phát thử lại ngay lần đầu. Engine giữ intent nội bộ khi cần phục hồi transport.

GUI cuối chụp 20 ảnh. Cả 14 tổ hợp viewport/zoom, 51 frame chuyển lời và 4 lần resize không ghi nhận chồng dòng. Các tổ hợp giữ typography, vòng cung và active text nằm trong button. Rotor Local/LAN quay 1,8 giây/vòng và dừng khi Reduced Motion yêu cầu. Ở ảnh compact khi Pause, cần kim đỗ có vùng chồng lớp với phần lời mờ. Giữ bố cục nguyên bản trong mẫu này; khả năng đọc ở DPI thật vẫn là tiêu chí UAT. [FIX2](../../qa/logs/fix2-visual-r2-final/focus-lyrics-compact-dark.png), [FIX3 compact](../../qa/logs/fix3-final-visual-r2/focus-lyrics-compact-dark.png), [manifest GUI](../../qa/logs/fix3-final-visual-r2/manifest.json).

## 4. Hiệu năng và xác minh

Probe FLAC gộp giảm median từ 560 xuống 140 ms trong thử nghiệm cold của FIX2. Đây là thời gian tới byte đầu của fixture trong lab. FIX3 bảo toàn đường probe đó. Phép A/B Range lặp của Stage C tránh tải lại 131.072 byte, vẫn dùng HEAD để xác thực quyền và revision. Kiểm tra T0–T12 trên mạng thật, p95 chuyển bài theo thao tác và thời điểm âm thanh tới loa còn thiếu.

| Phép đo Chromium trên cùng harness | FIX2-R2 | FIX3 |
|---|---:|---:|
| Local tới Playing, một lượt | 5 ms | 6 ms |
| LAN tới media ≥ 0,35 giây, sáu codec | 568–573 ms | 554–594 ms |
| LAN từ thao tác tua tới `seeked` | 1–2 ms | 1–2 ms |
| HTTPS ổn định FLAC/WAV tới Playing, một lượt mỗi codec | 15/52 ms | 4/39 ms |
| HTTPS ổn định Hi-Res FLAC/ALAC 24-bit tới Playing, một lượt mỗi codec | 16/93 ms | 30/117 ms |
| HTTPS ALAC 16/24-bit cold với RTT thêm | 471/5.490 ms | 471/5.510 ms |
| HTTPS WAV 180 giây, một reset, jitter/outage | 0 stall · startup 2.923 ms | 0 stall · startup 2.924 ms |
| HTTPS WAV dưới bitrate | 1 stall · 665 ms | 1 stall · 671 ms |
| Tổng payload qua proxy | 43.146.727 B / 24 response | 43.212.263 B / 24 response |

Lab dùng Remote HTTPS với CA riêng và proxy cô lập. Đợt 180 giây đặt 408 KiB/s, jitter 30 ms và outage 2,2 giây. Kết quả cho thấy playback qua profile này và củng cố ca phục hồi Range, đồng thời chưa chứng minh cải thiện tổng thể về rebuffer hoặc chuyển bài. [Baseline](../../qa/logs/fix3-stageb-fix2-r2.json), [FIX3](../../qa/logs/fix3-stage-g-continuous.json).

Client dùng foreground và demand cache. Read-ahead và warmup giữ tắt vì chưa chứng minh Chromium sẽ dùng byte speculative và giảm rebuffer. Trần cấu hình 12 MiB gồm raw 4 MiB, work 2 MiB và ALAC PCM 6 MiB, trong giới hạn 24 MiB. Host giữ 4 slot trên mỗi thiết bị và chỉ trả slot khi pipeline đã drain; kiểm thử auth/revocation, TLS và giới hạn admission chạy cùng suite. Byte parity của original FLAC, WAV, codec passthrough và PCM parity của ALAC được kiểm tra trong Electron. [Suite](../../qa/logs/fix3-final-electron.log).

Benchmark tài nguyên đạt 25/25, 0 lỗi. So với log FIX2, cả hai mẫu ghi 38 kết nối TCP LAN, 17 bắt tay TLS Remote và 125 HTTP request. RSS cuối sau shutdown lần lượt 154,76 và 149,84 MiB. Peak raw ghi 1,50 MiB, peak work 0,125 MiB, đo riêng. Managed, reserved và ArrayBuffer về 0 sau shutdown. Chưa đo peak tổng cùng PCM. [FIX2](../../qa/logs/fix2-resources.json), [FIX3](../../qa/logs/fix3-final-resources.json).

Lint, build, Electron **254/254** với 0 fail và 0 skip, codec manifest và docs sync đều đạt. Audit production ghi 0 lỗ hổng. Self-review kỹ thuật Codex `APPROVED_WITH_NOTES` theo phạm vi ứng viên. Các giới hạn còn lại là hiệu năng Funnel, Remote HTTPS/ma trận preference đầy đủ trong EXE và DPI/ảnh thực địa. [Audit](../../qa/logs/fix3-final-npm-audit.log).

## 5. Đóng gói, khôi phục và UAT

Build `phase66.7-uat-fix3-20261201`, app version `1.0.0-rc.9`. Phát hành ứng viên tại `release/v1.0.0-rc.9-phase66-uat-fix.3/`. Git vẫn ở `2ae4607` với thay đổi trong working tree. Checkpoint trước FIX3 ở `backups/phase-6.6.7-pre-uat-fix3-checkpoint/`. [Hướng dẫn khôi phục](../../backups/phase-6.6.7-pre-uat-fix3-checkpoint/README-ROLLBACK.md), [Checklist UAT](./PHASE_6.6.7_UAT_FIX3_WINDOWS_UAT.md).

EXE thực qua smoke hai boot, mở profile cô lập do FIX2-R2 tạo, phát Local/LAN, và xuất trace với đúng build ID. Search Local/LAN đợi hết bài fixture 3 giây rồi tự chuyển tiếp ở khoảng 3.045/3.091 ms tính từ click. Hai mốc này gồm toàn bộ thời lượng fixture. Đã hash 5 artifact, kiểm tra 3 container, đối chiếu 41 tệp build với app.asar, kiểm tra 16 manifest cũ và 5 hash thực của FIX2-R2. [Smoke và kết quả Search](../../qa/logs/fix3-final-packaged-audited.json), [SHA-256 ứng viên](../../release/v1.0.0-rc.9-phase66-uat-fix.3/SHA256SUMS.txt), [chứng thực bản build](../../qa/logs/fix3-final-release-evidence.json).

Windows Sleep chỉ đủ điều kiện khi implementation hoàn tất. FIX3 còn `PARTIAL` nên bỏ qua Sleep. [Kiểm tra Git](../../qa/logs/fix3-final-git-status.txt), [trạng thái Sleep](../../qa/logs/fix3-final-sleep-check.json).

```text
AGENT_POLICY: HYBRID
VISUAL_REVIEW: VISUAL_APPROVED_WITH_NOTES
TECHNICAL_REVIEW: APPROVED_WITH_NOTES
BUF_UAT_01: PARTIAL
BUF_UAT_02: PARTIAL
PLAY_UAT_01: RESOLVED_IN_LAB · PHYSICAL_RETEST_PENDING
UI_REGRESSION_01: RESTORED_IN_LAB
UI_BACKLOG_01: PASS_LOCAL_LAN · REMOTE_PHYSICAL_PENDING
UI_BACKLOG_06: PASS_FOR_TESTED_VIEWPORTS · PHYSICAL_DPI_PENDING
HOST_STREAM_ADMISSION: PASS_FOR_TESTED_PATHS
ADAPTIVE_FORWARD_BUFFER: DISABLED
NEXT_TRACK_WARMUP: DISABLED
TRACK_TRANSITION_TARGET: PARTIAL
REBUFFER_IMPROVEMENT: NOT_DEMONSTRATED
AUTO_CONTINUE_PACKAGED_E2E: PASS_LOCAL_LAN · REMOTE_NOT_RUN
AUDIO_INTEGRITY: PASS
AUTOMATED_TESTS: 254 PASS · 0 FAIL · 0 SKIP
RESOURCE_BENCHMARK: 25/25 · 0 ERRORS
PACKAGED_VERIFICATION: PASS · TRACE · TWO_BOOTS · UPGRADE
IMPLEMENTATION: PARTIAL
PHYSICAL_UAT: PENDING
FINAL_ACCEPTANCE: AWAITING_USER_VALIDATION
SLEEP_STATUS: SKIPPED · TASK_PARTIAL
```
