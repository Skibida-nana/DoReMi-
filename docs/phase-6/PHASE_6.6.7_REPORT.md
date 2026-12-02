# DoReMi Phase 6.6.7 — Playback Performance, Continuity & Experience Stabilization

**Cập nhật 01/12/2026.** Chủ dự án xác nhận trên hai máy rằng các lỗi đã báo vẫn xảy ra ở ứng viên này. Kết quả 248/248 phía dưới thuộc lab của bản cũ. Xem [bản FIX2](./PHASE_6.6.7_UAT_FIX2_REPORT.md) và [hướng dẫn ghi trace trên hai máy](./PHASE_6.6.7_UAT_FIX2_WINDOWS_UAT.md).

## 1. Tổng kết

UAT của ứng viên Phase 6.6 ghi nhận chờ chuyển bài 3–4 giây, giật và tải lại trên Client, Search dừng sau một bài, đĩa đứng yên và Lyrics lỗi trong Focus Vinyl. Bản 6.6.7 sửa tiếp tục phát từ Search, vòng đời request Connect và thời điểm hiển thị Lyrics. Phép đo lab cho thấy ALAC 16 bit khởi động nhanh hơn trên profile có RTT cao. Rebuffering thường xuyên khi mạng đủ băng thông và lỗi đĩa đứng yên trên máy người dùng vẫn cần tái hiện trên LAN/Funnel thật.

## 2. Nguyên nhân và phạm vi xác minh

| ID | Bằng chứng | Thay đổi | Trạng thái |
|---|---|---|---|
| BUF-UAT-01 | Client ALAC phải nhận và giải mã cửa sổ đầu 48 packet trước PCM đầu tiên. File 24 bit có `moov` cuối còn cần range dò metadata. WAV dưới bitrate tái hiện chờ khoảng 4 giây. Codec và transport trong UAT chưa rõ. | ALAC 16 bit đến 48 kHz dùng tối đa 16 packet cho lần đọc PCM đầu. Đường hủy request metadata/range cũ được giới hạn theo kết nối và intent. | PARTIAL |
| BUF-UAT-02 | 120 giây WAV có outage và đủ băng thông không có stall ở cả hai bản. WAV dưới bitrate vẫn có một stall. Host có thể cấp slot cho request đã ngắt trong lúc xác thực file. | Chặn request đã ngắt trước slot admission. Hủy retry khi transport hoặc request hết hiệu lực. Giữ cửa sổ đầu 48 packet cho ALAC 24 bit sau khi thử nghiệm cửa sổ nhỏ tạo stall. | OPEN |
| PLAY-UAT-01 | Engine chặn Auto Continue cho mọi track remote. UAT lab của bản gốc dừng sau một kết quả LAN. Ca Local một kết quả đã tiếp tục được ở cấu hình mặc định. | Resolver Connect lấy trang ứng viên có quyền của cùng Host khi queue cạn. Search giữ thứ tự ưu tiên Play Next và mục người dùng thêm. Search local ưu tiên metadata liên quan. | RESOLVED_IN_LAB |
| UI-BACKLOG-01 | Code có thể xử lý `waiting` hoặc `pause` sau khi media đã hồi phục. Baseline và ứng viên đều quay trên LAN lab. | Engine đối chiếu trạng thái media và nhận lại trạng thái Playing khi media thực sự tiến. Rotor giữ 1,8 giây/vòng và chính sách Reduced Motion. | PARTIAL · cần UAT |
| UI-BACKLOG-05/06 | Baseline tô dòng đầu trước timestamp và có thể giữ lời bài trước khi chờ response. Cụ thể lỗi bố cục người dùng báo chưa xác định. | Gắn response và bộ chọn vị trí với ID Local hoặc ID Host/track. Bỏ highlight sớm, reset state khi đổi bài và ngắt dòng từ dài an toàn trong vùng Lyrics. | PARTIAL · NOT_FULLY_REPRODUCED |

## 3. Hiệu năng trước và sau

Hai lượt Electron Chromium dùng cùng fixture, LAN loopback và proxy TLS CA riêng để mô phỏng Remote HTTPS. Giá trị `playing` và vị trí đầu tiên đến từ sự kiện media. Tín hiệu từ thiết bị xuất âm thanh chưa đo được. Mô phỏng độ trễ ALAC thêm 110 ms trước thân phản hồi, cùng giới hạn 96 KiB/s và jitter. [Baseline](../../qa/logs/phase667-profile-before.json), [ứng viên](../../qa/logs/phase667-profile-final.json).

| Transport và thao tác | Baseline | Ứng viên | Phạm vi mẫu |
|---|---:|---:|---|
| Local FLAC tới `playing` | 6 ms | 5 ms | 1 lần mỗi bản |
| LAN tới vị trí ≥0,35 giây | 551–595 ms | 548–603 ms | 6 định dạng mỗi bản, gồm thời gian media tiến |
| Remote ổn định WAV, FLAC, Hi-Res FLAC tới `playing` | 50 / 17 / 13 ms | 56 / 16 / 14 ms | 1 lần/định dạng/bản |
| Remote ALAC 16 bit, RTT cao, lượt lạnh tới `playing` | 1.252 ms | 471 ms | 1 lượt lạnh/bản và 4 lượt warm, mỗi lượt warm ≤6 ms |
| Remote ALAC 16 bit, RTT cao, lượt lạnh tới vị trí đầu tiên | 1.522 ms | 747 ms | 1 lượt lạnh/bản |
| Remote ALAC 24 bit EOF, RTT cao, lượt lạnh tới `playing` | 5.512 ms | 5.498 ms | 1 lượt lạnh/bản, 0 stall ở cả 5 lượt mỗi bản |
| WAV outage 120 giây, Remote | 0 stall | 0 stall | 1 lượt/bản |
| WAV dưới bitrate, Remote | 1 stall, 669 ms | 1 stall, 672 ms | 1 lượt/bản, startup ~4,1 giây |
| LAN→Remote / Remote→LAN | 1.248–1.269 / 134–142 ms | 1.250–1.305 / 135–159 ms | 6 định dạng mỗi bản |

Phép đo riêng trực tiếp tại decoder tạo instance mới từng lượt, với năm mẫu lạnh cho mỗi tổ hợp. Các số dưới đây đo từ lúc bắt đầu index đến PCM hữu dụng đầu tiên. P95 dùng nearest rank. Phương sai là phương sai quần thể theo ms². [Baseline](../../qa/logs/phase667-alac-before.json), [ứng viên](../../qa/logs/phase667-alac-final.json).

| Fixture | Profile | Median trước → sau | P95 trước → sau | Phương sai trước → sau |
|---|---|---:|---:|---:|
| ALAC 16 bit faststart | Nhanh | 155,5 → 107,9 ms | 170,8 → 128,7 ms | 63 → 76 |
| ALAC 16 bit faststart | RTT cao | 1.680,2 → 1.161,9 ms | 1.689,0 → 1.163,0 ms | 29 → 4 |
| ALAC 24 bit EOF | Nhanh | 579,4 → 577,5 ms | 594,7 → 589,7 ms | 149 → 46 |
| ALAC 24 bit EOF | RTT cao | 5.925,7 → 5.925,0 ms | 5.937,3 → 5.935,8 ms | 34 → 65 |

Range đầu của ALAC 16 bit dùng 25.255 byte nén thay cho 75.842 byte trên fixture. Bản thử dùng 16 packet cho cả 24 bit làm xuất hiện khoảng 1.143 ms rebuffer trong lượt lạnh và khoảng 1.133–1.150 ms trong các lượt warm của fixture 24 bit. Phương án đó bị loại. [Bằng chứng thử nghiệm](../../qa/logs/phase667-profile-rejected-all-bit-depths.json).

22 response qua shaper mang tổng 32.529.895 byte ở mỗi bản. Benchmark 25 kịch bản ghi 38 kết nối TCP LAN, 18 bắt tay TLS Remote ở cả hai bản, 122 → 139 HTTP request, RSS peak trong kịch bản 181,18 → 177,90 MiB và RSS sau shutdown 167,77 → 169,68 MiB. ArrayBuffer sau shutdown bằng 0 ở cả hai lượt. CPU/RSS của benchmark gồm Host và Client trong một process Electron-as-Node. Không có đo RSS tách tiến trình trên hai laptop. [Baseline tài nguyên](../../qa/logs/phase667-resources-baseline.json), [ứng viên](../../qa/logs/phase667-resources-final.json).

Thông số tốc độ Host hiển thị dạng `MB/s` dùng phép chia theo 1024, thực chất là MiB/s. Backend cộng payload gửi qua streamer của mọi phiên trong cửa sổ 5 giây rồi chia cho 5. Có số tách LAN/Remote trong snapshot. Giá trị tổng bao gồm các Client đang stream và không cho biết độ dài từng khoảng không có dữ liệu.

Phân đoạn T0, `canplay`, `playing`, vị trí, `waiting`, `stalled`, buffer occupancy và range-body latency có trong log. TTFB direct và thời gian HEAD validation có trong trace của Chẩn đoán. Các mốc TLS, auth, media URL và decoder chưa được đồng hồ xuyên tiến trình ghi riêng cho từng lượt end-to-end. Thiếu năm lượt cho ma trận đầy đủ từng thao tác/transport. Lab chưa tái hiện lỗi rebuffer thường xuyên khi đủ băng thông. `PERFORMANCE_TARGET_NOT_MET` cho mục tiêu giảm rebuffer và `PHYSICAL_UAT_ISSUE_NOT_REPRODUCED_IN_LAB` cho ca đã báo trên hai máy.

## 4. Buffering, admission và vòng đời

- Cache demand direct-original giữ giới hạn raw 4 MiB, work/reservations 2 MiB và cửa sổ PCM ALAC 6 MiB. Ngân sách cấu hình là 12 MiB dưới trần 24 MiB. Peak ghi nhận cao nhất mỗi loại là raw 1,50 MiB và reserve 0,125 MiB. Đây là các đỉnh riêng. Peak tổng đồng thời gồm PCM chưa được đo đồng bộ theo ba thành phần.
- Cache hit vẫn thực hiện HEAD xác thực, đối chiếu revision và transport. TTL idle giữ cơ chế hiện có. Benchmark trả managed bytes và reservations về 0 sau shutdown. Bản ghi benchmark có 22 cache hit và tái sử dụng 1 MiB ở Client chính.
- Giới hạn Host vẫn bốn stream mỗi thiết bị. Chặn request đã đóng trong lúc mở file tránh để lượt bị hủy lấy slot của luồng đang dùng. Cơ chế giải phóng luồng cũ tồn tại cho request foreground. Một race test xác nhận đóng handle và không đăng ký slot khi abort đúng thời điểm resolve file.
- Adaptive Current-Track Read-Ahead và Next-Track Warmup giữ `DISABLED`. Host cũ có thể trục xuất stream cũ nhất, chưa có admission end-to-end cho workload speculative. Lượng byte warmup hữu ích và lãng phí đều bằng 0 vì không phát request warmup. Thử nghiệm cửa sổ ALAC chỉ dùng request của response đang được đọc.

## 5. Auto Continue

Chọn đúng bài Search trước, sau đó ưu tiên explicit queue và ngữ nghĩa Repeat/Auto Next hiện hành. Auto Continue mặc định bật và dùng đúng cài đặt đã lưu. Khi queue cạn và cài đặt cho phép, Local Search dùng nghệ sĩ, album, thể loại và lịch sử gần đây. Connect truy vấn một trang tối đa 100 mục từ Host đang được xác thực, xếp ứng viên liên quan và nạp tối đa 64 bài vào queue hiện có. Queue tiếp tục dùng Smart Shuffle với danh sách này khi bật. Kết quả muộn sau Pause, chọn bài khác, đổi queue hoặc mất quyền được loại. Ca thư viện nhỏ dừng khi hết ứng viên ngoài lịch sử gần đây.

Electron xác nhận Search một kết quả, natural ending và Manual Next trên hai transport. Search / natural ending / Next mất 5 / 28 / 15 ms trên LAN và 6 / 26 / 3 ms trên HTTPS mô phỏng. Mỗi transport có một lượt với phiên đã kết nối. Số liệu từ sự kiện media hoặc snapshot Playing, không có baseline thời gian tương ứng cho Next và Search. [Bằng chứng](../../qa/logs/phase667-search-continuity.json).

## 6. Vinyl và Lyrics

Các chỉnh sửa ở `AudioEngine.bindAudioEvents` khôi phục trạng thái từ sự kiện PCM/media. `NowPlayingPage`, `FocusMinimalLyrics` và `useActiveLyricGroupIndex` khóa lời theo bài, tách vị trí xem trước và dòng đã đến timestamp, đồng thời giữ hình học và chuyển động Focus. Nội dung tĩnh vẫn dùng panel Lyrics chuẩn. Kiểm tra rotor qua CSS play state và transform runtime, gồm Pause và Resume, cùng fixture tiếng Việt, tiếng Anh và CJK. Thư viện thật `Love Option`, `DNA` và bản instrumental chưa có bằng chứng.

Đã chụp 12 ảnh baseline và 12 ảnh ứng viên, gồm Home, Library, Now Playing, Focus Vinyl, Lyrics Local/LAN, MiniPlayer, Queue, Server và Settings. Home và Library có cả light/dark. Ảnh Lyrics của ứng viên chụp sau timestamp đầu thay cho sớm như baseline. GUI xác nhận Local và LAN đều tự tiếp tục sau khi tua gần hết bài, bỏ lời cũ, highlight sớm chuyển từ 0 sang -1 và rotor giữ 1,8 giây/vòng. Fixture Local ở viewport 922 × 565 với zoom 115% ghi nhận 2 nhóm hiện hữu, 0 nhóm tràn và 0 nhóm chồng. GUI qua Remote thật vẫn để UAT. [Trước](../../qa/logs/phase667-visual-compare-before/manifest.json), [sau](../../qa/logs/phase667-visual-final/manifest.json), [viewport nhỏ](../../qa/logs/phase667-visual-compact/manifest.json).

Đối chiếu kích thước khớp ở cả 12 cặp ảnh. Mẫu lưới mỗi 4 pixel trùng ở Home, Library, MiniPlayer và Settings. Queue, Now Playing, Focus khi dừng và Server lệch tối đa 0,072% mẫu. Hai ảnh Lyrics đang phát có thay đổi ở vị trí progress và góc quay do mốc chụp khác nhau. [So sánh ảnh](../../qa/logs/phase667-visual-image-comparison.json).

## 7. Xác minh và tự review

- Electron đạt 248/248, 0 fail và 0 skip. Kiểm thử hồi quy gồm byte WAV, FLAC và các định dạng passthrough, PCM ALAC 16/24 và EOF `moov`. Có 31 lần đọc seek mỗi fixture ALAC, gồm 30 offset với seed tái lập, và đối chiếu SHA-256 từng đoạn PCM. Handover sáu định dạng, Pause/Resume, thu hồi quyền, power, quit barrier và cleanup đã chạy trong lab. [Electron](../../qa/logs/phase667-final-electron.log).
- Lint, build, kiểm tra đồng bộ hướng dẫn, xác minh codec và production audit đạt trong lượt cuối. Audit báo 0 lỗ hổng production. Benchmark tài nguyên 25/25, 0 lỗi. [Validation](../../qa/logs/phase667-final-validation.json), [benchmark](../../qa/logs/phase667-resources-final.json).
- Tự review Codex gồm phạm vi Protected Areas, thứ tự queue, state media, liveness và lifecycle auth, PCM ngang bằng, nguồn build và giới hạn số liệu. Đã loại thử nghiệm ALAC 24 bit gây rebuffer và chạy lại profile. Trạng thái `APPROVED_WITH_NOTES` cho ứng viên UAT. Hai máy và 4G/5G/Funnel là điều kiện xác nhận cải thiện ngoài lab.

## 8. Release và khôi phục

Ứng viên Windows `1.0.0-rc.9` ở `release/v1.0.0-rc.9-phase66-uat-fix/` gồm setup EXE, portable EXE/ZIP, `win-unpacked/DoReMi.exe` và `win-unpacked/resources/app.asar`. Hai lần khởi động packaged đã thử Local và LAN, profile SQLite/DPAPI, stream, power và cleanup. [SHA-256](../../release/v1.0.0-rc.9-phase66-uat-fix/SHA256SUMS.txt), [smoke hai boot](../../qa/logs/phase667-packaged-verification.json), [nguồn build và hash](../../qa/logs/phase667-release-evidence.json).

Kiểm toàn vẹn 3 archive, đối chiếu 41 tệp build trong ASAR và kiểm tra 22 hash ở năm bản cũ. Digest của manifest 287 tệp source/test/build là `3037ed870936f4232652282a540bd39d105bb197415536fafc37d39626a93af7`. [Manifest source](../../qa/logs/phase667-source-sha256.txt).

Git ở nhánh `feature/phase-6.5-resource-power-management`, HEAD `21f1dc4`. Checkpoint `backups/phase-6.6-pre-6.6.7-checkpoint/` chứa 59 tệp có thay đổi trước khi làm và manifest SHA-256 cho 283 tệp. Bản sao workspace baseline phục vụ so sánh, giữ cùng code và runtime. Có thể dùng các bản sao theo từng tệp để đối chiếu hoặc khôi phục có chọn lọc, và dùng ứng viên Phase 6.6 trước để quay lại binary. [Checklist nghiệm thu 6.6.7](./PHASE_6.6.7_WINDOWS_UAT.md).

Điều kiện Sleep chưa đạt vì nhiệm vụ còn `PARTIAL`. Kiểm tra cuối ghi nhận không còn tiến trình QA thuộc nhiệm vụ. [Trạng thái Git](../../qa/logs/phase667-git-status.txt), [trạng thái Sleep](../../qa/logs/phase667-sleep-check.json).

```text
AGENT_POLICY: CODEX_ONLY
ANTIGRAVITY_USAGE: 0
BUF_UAT_01: PARTIAL
BUF_UAT_02: OPEN
PLAY_UAT_01: RESOLVED_IN_LAB
UI_BACKLOG_01: PARTIAL
VINYL_LYRICS_RENDERING: NOT_FULLY_REPRODUCED
LYRICS_SYNCHRONIZATION: PARTIAL
ADAPTIVE_READ_AHEAD: DISABLED
NEXT_TRACK_WARMUP: DISABLED
HOST_FOREGROUND_SAFETY: PASS_FOR_TESTED_ABORT_PATH
TRACK_TRANSITION_TARGET: PARTIAL
REBUFFER_IMPROVEMENT: NOT_DEMONSTRATED
AUTO_CONTINUE: PASS_IN_LAB
AUDIO_INTEGRITY: PASS
CONTROLLED_MEMORY: RAW_PEAK_1.50_MIB · RESERVE_PEAK_0.125_MIB · CONFIGURED_12_MIB
LOCAL_PLAYBACK_REGRESSION: PASS
UI_CONSISTENCY: VERIFIED_FOR_CAPTURED_FIXTURES
AUTOMATED_TESTS: 248 PASS · 0 FAIL · 0 SKIP
FINAL_REVIEW: APPROVED_WITH_NOTES
PACKAGED_VERIFICATION: PASS
PHASE_6_6_7_IMPLEMENTATION: PARTIAL
PHASE_6_6_PHYSICAL_UAT: PENDING
PHASE_6_6_FINAL_ACCEPTANCE: AWAITING_USER_VALIDATION
GIT_CHECKPOINT: PREPARED
SLEEP_STATUS: SKIPPED · TASK_PARTIAL
NEXT_ACTION: UAT trên hai máy với ứng viên Phase 6.6.7
```
