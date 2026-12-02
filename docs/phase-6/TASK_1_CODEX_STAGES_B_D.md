# Task 1 — Kết quả Codex Stages B–D

Ngày 01/12/2026. Baseline FIX2-R2 ở `2ae4607` cùng working tree đã lưu trong checkpoint Stage A. Phép thử dùng fixture tổng hợp, AudioEngine/Chromium thật, LAN loopback và proxy Remote HTTPS với CA riêng. Chưa có trace Host/Client từ lần lỗi thực địa để đối chiếu.

## B. Remote HTTPS và Host admission

Đã tái hiện socket reset sau khi nhận header Range hợp lệ nhưng trước byte audio đầu tiên. FIX2-R2 chỉ nối lại sau khi đã chuyển ít nhất một byte. FIX3 cho phép nối lại từ offset đầu của chính response, tối đa một lần. Đường phục hồi vẫn xác minh 206, Range còn thiếu, tổng chiều dài, ETag mạnh, revision, content type, Host và generation. Targeted E2E kiểm tra reset trước byte đầu, reset sau 8 KiB, toàn bộ 393.216 byte khớp SHA-256 và từ chối revision khác. [Regression log](../../qa/logs/fix3-targeted.log).

Host admission dùng lại logic FIX2. Các phép thử xác minh giới hạn 4 slot/thiết bị, tối đa 1 speculative đang hoạt động, giữ slot đến khi drain và 0 eviction foreground trong kịch bản kiểm thử. Route auth/revocation tiếp tục được kiểm tra bằng Electron E2E.

## C. Buffering và chuyển bài

| Phương án | Kết quả |
|---|---|
| A · Foreground trực tiếp | Dùng làm đối chứng. Trong ca Range lặp tải lại 131.072 byte. |
| B · Demand cache có HEAD | Trả 131.072 byte đã lưu qua hai hit. HEAD tái xác thực quyền và revision. Test đo byte reuse, với số request tổng trên proxy bằng đối chứng. Đây là reuse của Range đến theo demand. |
| C · Forward read-ahead | Giữ tắt. Các phép đo hiện có chưa chứng minh Range speculative được Chromium lấy lại đủ để cải thiện rebuffer. |
| D · Foreground + speculative | Giữ tắt cùng next-track warmup. Cần bằng chứng reuse và lợi ích dưới giới hạn foreground trước khi bật. |

Estimator thụ động được mở rộng từ các capture nhỏ sang các response direct-original hợp lệ nhận đủ byte. Nó bỏ qua cache hit, response đã nối lại và mẫu có backpressure quá 5 ms. Ngân sách giữ nguyên 4 MiB raw, 2 MiB work và 6 MiB PCM ALAC, tổng cấu hình 12 MiB trong trần 24 MiB. [Đối chứng A](../../qa/logs/fix3-stagec-foreground.json), [phép B](../../qa/logs/fix3-stagec-demand.json).

Trace opt-in ghi thêm thao tác Next/Previous, thời điểm resolve track, ý định phát và media state trước sự kiện. Dùng cùng mốc request, header, first byte, metadata, playing và timeupdate hiện có. Chưa có timeline T0–T12 hoàn chỉnh cho từng chuyển bài trên hai máy, số đo click-to-audible hoặc p95 đáng tin cậy theo thao tác. Các mốc startup và media progression được ghi như các đại lượng riêng. Profile dưới bitrate và outcome của đợt 180 giây vẫn dùng để phân biệt recovery với giới hạn băng thông.

| Đo Chromium | FIX2-R2 | FIX3 trong đợt đo Stage C |
|---|---:|---:|
| Local tới Playing, 1 lượt | 5 ms | 4 ms |
| LAN tới media ≥0,35 giây, 6 codec | 568–573 ms | 548–585 ms |
| HTTPS WAV 180 giây, jitter/outage và một socket reset | 180,001 s · 0 stall | 180,022 s · 0 stall |
| HTTPS WAV dưới bitrate | 1 stall · 665 ms | 1 stall · 673 ms |
| HTTPS startup với outage kéo dài | 6.082 ms | 6.073 ms |

Mẫu dài xác nhận cả hai phiên bản phát qua profile có jitter 30 ms, pause 2,2 giây, 408 KiB/s và một reset. Lần này chưa chứng minh giảm rebuffer hoặc đạt mục tiêu chuyển bài tổng thể. Đợt đo Stage C chạy trước phần mở rộng estimator và guard source cuối Stage D. Tác động tới CPU/RSS cho bản tích hợp cuối thuộc Stage G. [Baseline](../../qa/logs/fix3-stageb-fix2-r2.json), [FIX3](../../qa/logs/fix3-stagec-candidate.json).

## D. Search và giao diện đọc trạng thái

AudioEngine là nguồn của `PlaybackState`. `intendsToPlay` giữ ý định trong lúc chờ dữ liệu hoặc reconnect. `activity` phân biệt `starting`, `playing`, `buffering`, `paused`, `ended`, `stopped`, `seeking`, `recovering`, `idle`, `error`. `playing` chỉ được xác nhận qua native Playing hoặc media tiến với dữ liệu hiện tại. Pause/Stop vô hiệu đường async cũ. Engine bỏ qua tiến trình/sự kiện của nguồn đã thay trong ca source mismatch. Natural ending dùng cờ `ended` của media thật và giữ thứ tự Repeat, Auto Next, queue thủ công, Auto Continue và ứng viên cùng nguồn.

`currentTimeSeconds` là vị trí từ AudioEngine của máy đang phát. Dùng `usePlaybackTimeSeconds()` hoặc selector `useActiveLyricGroupIndex(groups, trackId)`. Selector trả `-1` khi dữ liệu lời lệch track ID hoặc trước timestamp đầu theo dung sai hiện có. Giữ guard kết quả lời đến trễ, dùng lại local media clock sau seek/resume/handover. `usePlaybackCoreState()` nhận thay đổi activity/intent mà không cần render theo mọi time tick.

Stage E có thể dùng `activity === 'playing'` để quyết định rotor, cùng guard Reduced Motion/thiết lập Vinyl. Dùng `intendsToPlay` và activity để giữ transport/tonearm trên rãnh lúc buffering/recovery. Giữ bố cục vòng cung của baseline đã khóa. [Đặc tả hình học](./TASK_1_FOCUS_VINYL_BASELINE.md).

Smoke Search đi qua giao diện thật, đợi bài fixture 3 giây kết thúc tự nhiên và xác minh bài tiếp theo. Dùng dữ liệu riêng trong profile cô lập. EXE thử nghiệm Stage D r2 chuyển sau 3.031 ms ở Local và 3.027 ms ở LAN, tính từ click Search đến khi tên bài kế xuất hiện, gồm toàn bộ thời lượng fixture. Production harness còn xác nhận natural ending và Manual Next khi chạy qua LAN và Remote HTTPS mô phỏng. Ma trận đầy đủ trong EXE gồm Remote HTTPS, tổ hợp preference, revocation và Search trên profile nâng cấp vẫn còn thiếu. Smoke riêng mở được profile từ FIX2-R2, giữ track, power policy, thiết bị và Host đã nhớ. [Kết quả EXE và SHA-256](../../qa/logs/fix3-stage-d-packaged-search-final.json), [Search harness](../../qa/logs/fix3-stage-d-search-harness.json).

## Ranh giới bàn giao

Lint, build, Electron 252/252 với 0 fail và 0 skip đã chạy với FFmpeg và encoder pack. Các tệp layout Focus Vinyl khớp checkpoint Stage A; `git diff --check` đạt. Stage E thuộc Antigravity theo Single Writer. Stage F/G, bản release FIX3 và nghiệm thu vật lý vẫn chờ sau phần UI. Bản EXE dưới `qa/packaged/` phục vụ kiểm thử Stage D. [Suite](../../qa/logs/fix3-stage-d-electron-complete.log), [handoff](../../.ai-context/TASK_1_COORDINATION.md).
