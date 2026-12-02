# Phase 7.1 · Audit trải nghiệm sản phẩm và kiến trúc DoReMi

> **Cập nhật 02/12/2026 · W03.** Chủ dự án xác nhận FIX4-R3 đạt UAT vật lý (`1.0.0-rc.9`, `phase66.7-uat-fix4-r3-20261202`). Các trạng thái chờ trong nội dung lịch sử là trước xác nhận. Nguồn là xác nhận tổng thể của chủ dự án; chưa cung cấp chi tiết từng ca hoặc số đo. [Hồ sơ nghiệm thu](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md)

**Ngày 02/12/2026 · `AUDIT_COMPLETE` · Cổng triển khai Phase 7 `BLOCKED`.** DoReMi có core local và Connect hoạt động, cùng các giao diện nghe nhạc đã được bảo vệ. Trọng tâm trước khi nâng cấp trải nghiệm là nghiệm thu FIX4-R3, chốt hợp đồng Library/Playback theo nguồn và cung cấp đường Backup/Restore cho Windows Stable. Audit gồm mã, luồng UI, fixtures tự động, artifact lịch sử và thử nghiệm an toàn trên profile tạm. [Chỉ mục bàn giao](../../.ai-context/PHASE7_UX_INDEX.md)

## Baseline đã xác lập

| Mục | Bằng chứng |
|---|---|
| Git | Branch `feature/phase-6.5-resource-power-management`, ahead 1 theo tracking ref tại thời điểm mở audit. `HEAD` `1d46f31a4f0d07a74e2b895f8e3b9023264acfb9` sau `2ae4607` và `21f1dc4`. Source audit là working tree được cung cấp, bao gồm thay đổi FIX4-R2/R3 có sẵn ở index và unstaged. |
| Artifact ứng viên | `release/v1.0.0-rc.9-phase66-uat-fix.4-r3/`. `app.asar` chứa `buildId=phase66.7-uat-fix4-r3-20261202`, `sourceRevision=1d46f31`, `runtimeMode=windows-candidate`. Metadata này xác nhận label compile, không hash toàn bộ source diff. Kiểm lại 5/5 SHA-256. [Manifest](../../release/v1.0.0-rc.9-phase66-uat-fix.4-r3/SHA256SUMS.txt) |
| Identity và DB | Package `1.0.0-rc.9`, Electron `45.4.1` ở smoke ứng viên/dev, appId `com.losslessplayer.desktop`, userData chuẩn `%APPDATA%\Lossless Player`. Source migration cuối v10; SQLite temp/in-memory `max(schema_migrations.version)=10`, engine SQLite `3.54.1`; migration v9→v10 có fixture bảo toàn dữ liệu Connect. [Migrations](../../src/main/database/migrations.ts) [Test](../../tests/database.test.ts) |
| Checkpoint | FIX4-R3 trước khi nghiệm thu, snapshot khôi phục 20 tệp theo hồ sơ. Gói RC9 UAT-fix `.3` là bản Phase 6.1–6.5 được user chấp nhận tổng thể. FIX3 Phase 6.6 là visual baseline khác. [R3 report](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md) [6.5 stabilization](../phase-6/PHASE_6.5_FINAL_STABILIZATION.md) |

Ngoài phạm vi audit gồm thay đổi source, UI, thuật toán, schema, deps, binary và dữ liệu đang dùng. Hành trình được truy từ route→state→IPC→service, số tương tác chưa đo. Hai tài liệu nghiên cứu UX theo tên brief chưa tìm thấy trong workspace hoặc Git; sáu tham chiếu được ghi làm đầu vào đề xuất, 144 ID gốc chưa được xác minh. [Hành trình](DOREMI_USER_JOURNEY_MAP.md) [IA và nghiên cứu](DOREMI_INFORMATION_ARCHITECTURE.md)

## Cổng Phase 6

`PASS` chỉ cho phạm vi, build và loại bằng chứng đã xác nhận. Hai số phase `6.7/6.8` độc lập với tiểu mục `6.6.7`. [Roadmap chính thức](../../.ai-context/ROADMAP.md) [Test matrix](../../.ai-context/TEST_MATRIX.md)

| Checkpoint | Phân loại | Bằng chứng và điều kiện còn lại |
|---|---|---|
| 6.1 Personal Hybrid Server Core | PASS | LAN và read-only share xác nhận vật lý cốt lõi. Test original bytes/range, lifecycle, read-only ACL; 6.1.1–6.1.3 là tiểu mốc. |
| 6.2 Secure Device Pairing, Identity & Access Control | PASS | RC9 UAT-fix 2/2 vật lý, QR/code pairing. PIN SPKI và contracts kiểm qua suite. |
| 6.3 Remote HTTPS / Tailscale Funnel | PASS | RC9 UAT-fix 7/7 vật lý, Client tắt Tailscale chơi FLAC qua Hotspot. Gồm endpoint READY, permission và sync qua LAN. Negative internet và nhiều codec trên hotspot còn ngoài tập cốt lõi. |
| 6.4 Smart Connection / LAN–Remote Handover | PASS | RC9 UAT-fix 4/4 vật lý hai chiều và giữ Pause. Test race, mode và security trên baseline hiện tại. |
| 6.5 Resource & Power Management | PASS | RC9 UAT-fix 3/3 vật lý, sau idle/power/Sleep/quit cho phạm vi cốt lõi. Các ca ngâm dài, Admin powercfg và mạng đặc biệt chưa nghiệm thu. |
| RC9 UAT-fix / `.3` | PASS | 16/16 vật lý thuộc RC9 UAT-fix gốc. `.3` có user acceptance tổng thể riêng. |
| 6.6 Intelligent Playback Buffering / 6.6.7 ban đầu, FIX2-R2 | FAIL lịch sử | Người dùng báo giật Remote, chuyển 3–4 s, Search dừng, Vinyl và Lyrics; FIX2-R2 còn regression hình học. Các ca cần được đối chiếu lại trên ứng viên cuối. |
| FIX3 | PARTIAL | 15/18 physical UAT gồm Search 4/4 qua các nguồn, 10 phút Remote `0` stall, arc FIX3 user accepted. Một số latency và máy/scale còn mở. |
| FIX4 / FIX4-R2 | PARTIAL | FIX4 lab RTT 160 ms N=20 median chuyển bài từ 521–1199 ms xuống 172–513 ms theo fixture. Người dùng báo khoảng 1 s và kết nối cải thiện. FIX4-R2 tăng khả năng tìm diagnostics và phân lớp preference; mức latency đó chưa là phân phối số đo R3. |
| UI-BACKLOG-01 Vinyl trên Máy B | PASS theo xác nhận người dùng | Người dùng thay cài đặt Windows chi phối `prefers-reduced-motion` và xác nhận đĩa quay lại. FIX4 trước đó xử lý hidden-window init. Kiểm reduced motion hợp lệ trong regression, không mở lại lỗi Vinyl dựa trên lịch sử. |
| FIX4-R3 / UI-BACKLOG-06 Lyrics | PENDING_UAT | Historical GUI 9 cấu hình DPR cưỡng bức/49 frame không va chạm. Audit suite target vẫn có các case R3 pass. Windows thật DPI A–E và hồi quy Local/LAN/Remote cần ca trên đúng ứng viên; tonearm phủ Lyrics là thiết kế. |
| Remote HTTPS ổn định/chuyển bài/Search trên R3 | PENDING_UAT | Có kết quả lịch sử FIX3, FIX4. Audit vừa xác minh packaged Search Local/LAN bằng fixture. Cần đo chuyển bài, rebuffer/recover và natural end Search khi Local/LAN/Hotspot trên R3 ngoài thực địa. |
| R3 permission/sync/handover và Sleep/Resume | PENDING_UAT | Phạm vi cốt lõi từng pass ở RC9. R3 chưa có ledger physical cho cả nhánh. Xác nhận lại quyền/sync, auth/endpoint failure và Pause/Stop sau wake. |
| Adaptive Forward Buffer | NOT_APPLICABLE để bật trong gate | Adaptive read-ahead giữ `SPECULATIVE_NETWORK_DISABLED`. Demand-cache direct-original 4 MiB vẫn kiểm live HEAD và revision. Test ghi nhận cache closure; không mở read-ahead trong audit. |
| Conditional Next-Track Warmup | PARTIAL | Có trên Remote HTTPS từ FIX4, cửa sổ 2–18 s, bounded thử một lần mỗi context, budget/foreground admission, hủy theo lifecycle và xác minh revision. Audit Electron có test warmup pass; R3 field chưa có phép đo đủ. |
| 6.7 và 6.8 | UNKNOWN | Tên/phạm vi chính thức `UNCONFIRMED`. Android Client và cross-platform chỉ là giả thuyết trong roadmap. Chủ dự án xác nhận phạm vi hoặc quyết định tách khỏi Windows gate. |

[FIX2](../phase-6/PHASE_6.6.7_UAT_FIX2_REPORT.md) [FIX3](../phase-6/PHASE_6.6.7_UAT_FIX3_REPORT.md) [FIX4](../phase-6/PHASE_6.6.7_UAT_FIX4_REPORT.md) [FIX4-R2](../phase-6/PHASE_6.6.7_UAT_FIX4_R2_REPORT.md) [FIX4-R3](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md) [A–E](../phase-6/PHASE_6.6.7_UAT_FIX4_R3_WINDOWS_UAT.md) [ConnectClient](../../src/main/services/connect/connect-client.ts)

Mở cổng production sau khi có nghiệm thu đúng build cho R3 A–E, Remote/Search/permissions và Sleep/Resume theo phạm vi, cùng quyết định rõ cho 6.7/6.8. Giữ ledger riêng theo build. Thiếu native encoder pack tạo 8 skip môi trường trong suite hiện tại; nếu pack thuộc phạm vi phát hành, chạy đủ matrix trong môi trường đã xác minh. Phạm vi kiểm thử lab không chứng minh dữ liệu di động và thiết bị mục tiêu.

## Connect, Audio và tài nguyên

- Host opt-in với shared roots, read-only ACL và xác minh đường dẫn. Pairing sử dụng mã/QR, phê duyệt, TLS SPKI và secrets DPAPI. Remote HTTPS cần verified signed descriptor, permission/consent và provider bên Host. `SmartConnectionManager` chọn transport hợp lệ; Source/Mode/Transport/Output là các trục độc lập. Server hiện nhiều vai trò, nên đánh giá tách thao tác chọn nhạc khỏi quản trị, với guard an ninh giữ nguyên. [Server](../../src/renderer/src/pages/ServerPage.tsx) [ConnectHost](../../src/main/services/connect/host-service.ts) [6.3 report](../phase-6/PHASE_6.3_REPORT.md)
- Pipeline Local dùng Electron media + custom byte-range protocol, FLAC sanitizer và ALAC WASM trong đường hỗ trợ. Remote có direct-original hoặc representation phục vụ decode. Audio Lab có Graphic/Parametric EQ, ReplayGain, preamp/headroom, A/B slots, presets, user volume và spectrum. Fade In/Out áp gain theo chuyển bài. Gapless/Crossfade và quản lý output thiết bị chưa được xác nhận là khả năng sản phẩm. Không tìm thấy app-specific media key bindings, selector audio output hoặc device-change handler. [AudioEngine](../../src/renderer/src/player/audio-engine.ts) [DSP](../../src/renderer/src/player/audio-dsp.ts) [AudioLab](../../src/renderer/src/pages/AudioLabPage.tsx)
- Bản thu nguồn, byte transport, tín hiệu đã decode, DSP/gain, output hệ thống và output phần cứng đã đo là các tầng khác nhau. Badge format/spec phản ánh metadata có sẵn; giới hạn sample rate/channels ở system output cần đo nếu muốn công bố. `verified-lossless`/`Bit-Perfect` cần chứng minh đúng tầng. Converter/analyzer backend và adapter có test, About chỉ dùng lazy probe qua IPC. Core nghe nhạc không phụ thuộc encoder. [Codec Manager](../../src/main/services/codec/codec-manager.ts) [IPC probe](../../src/main/ipc/register-ipc.ts) [Release](DOREMI_RELEASE_READINESS_MATRIX.md)
- Runtime hiện giảm churn bằng queue/library virtualization, core selectors, animation suspension, scoped keep-alive, 30s SQLite activity batching và việc dọn khi quit/suspend. Codec tools dùng mặc định Power Saving concurrency 1 và kiểm tra binary/trust trước spawn, thường không hoạt động trong playback. Artwork, Vinyl frame, CPU/RAM/GPU và thời gian cleanup theo process tree cần profile laptop với nhạc đang phát. Không thay budget. [Resource lifecycle](../phase-6/PHASE_6.5_RESOURCE_LIFECYCLE.md) [Power](../phase-6/PHASE_6.5_POWER_MANAGEMENT.md) [Library benchmark](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md#lib-11--hiệu-năng-và-ma-trận-xác-minh)

## Validation của audit

| Lệnh hoặc phép kiểm | Exit / kết quả | Phạm vi |
|---|---|---|
| `npm.cmd run lint` | `0` | Working tree, TypeScript |
| `npm.cmd run build` | `0` | Working tree; main/preload syntax và renderer asset check. Chỉ tạo output build cục bộ. |
| `npm.cmd run docs:sync -- --check` | `0`, guide khớp `1.0.0-rc.9` | Working tree |
| `npm.cmd run codecs:verify` | `0`, 1 manifest | Source workspace, không bundled codec CLI |
| `npm.cmd run test:electron` · lượt đầu, PATH mặc định | Kết thúc do audit dừng runner đã đứng ở lượt thiếu FFmpeg; wrapper `1`, không có summary đầy đủ | Không tính lượt này vào pass/fail matrix cuối. |
| `npm.cmd run test:electron` · lượt lại với `DOREMI_REAL_FFMPEG_DIR` và PATH trỏ bản fixture FFmpeg có sẵn | `0`, **285 test: 277 PASS, 0 FAIL, 0 CANCELLED, 8 SKIP** | Working tree. Skip native-only/QAAC do chưa có pack được cấu hình. FFmpeg fixtures, transition/warmup, Lyrics R3 và v9→v10 chạy. |
| `npm.cmd run smoke:electron` | `0`, Electron 45.4.1, root children 2 | Working tree build, profile tạm, không có bài thật |
| `npm.cmd run smoke:electron -- --exe release/v1.0.0-rc.9-phase66-uat-fix.4-r3/win-unpacked/DoReMi.exe` | `0`, packaged, Electron 45.4.1, root children 2 | Candidate artifact, profile tạm. |
| `node scripts/verify-packaged-rc9.mjs --dir release/v1.0.0-rc.9-phase66-uat-fix.4-r3 --uat-fix --phase66 --fix4 --search --upgrade-from release/v1.0.0-rc.9-phase66-uat-fix.4-r2 --report <temp-report>` với `FFMPEG_PATH` tới fixture có sẵn | `0`, hai boot, upgrade R2→R3 và Search Local/LAN | EXE ứng viên, FLAC tổng hợp và profile tạm. Có kiểm auth/power/persistence, trace, pairing preview và cache. Đây là smoke mở rộng, chưa chạy installer hoặc hai máy vật lý. |
| `node scripts/run-benchmark-phase51.mjs` | `0`, năm quy mô 100–50.000 | Synthetic Library/DB, 50k snapshot 292,98 ms, search 147,25 ms, heap delta 147,18 MB. [Bảng đầy đủ](DOREMI_LIBRARY_EXPERIENCE_CONTRACT.md#lib-11--hiệu-năng-và-ma-trận-xác-minh) |
| Electron 45.4.1 (`ELECTRON_RUN_AS_NODE=1`) + `node_modules/tsx/dist/cli.mjs scripts/benchmark-phase65.ts --phase after --report <temp-report>` với `FFMPEG_PATH` tới fixture có sẵn | `0`, 25 kịch bản có `errorCount=0` | TLS lab/loopback. RSS cuối 117,75 MB, ArrayBuffers 0, 38 LAN TCP, 20 Remote TLS, 137 HTTP, 10 device touches. Mô phỏng suspend/resume và gateway, không public exposure. |
| `Get-FileHash` so SHA-256 manifest R3, `Get-AuthenticodeSignature` cho ba EXE | 5/5 khớp, ba EXE `NotSigned` | Candidate artifact. |
| Kiểm SQLite trong bộ nhớ và đọc `app.asar` | `0`, SQLite 3.54.1/schema 10, build ID và revision label như bảng baseline | Kết quả runtime trên fixture và metadata artifact, không mở active DB. |
| `git diff --check` trên các tệp AI-context đã sửa và kiểm đường dẫn/anchor Markdown bằng Node | `0`, 254 liên kết nội bộ hợp lệ, đủ 12 deliverable | Diff source/tests/scripts/package đã staged và unstaged có cùng hash trước/sau audit. |

Host máy audit Windows x64, i5-14600K, RAM 31,65 GB, Node shell v26.13.1. Không có phép đo sản phẩm end-to-end trên U-series, Windows thật DPI hai máy, Hotspot thật, Sleep vật lý, output device/media keys hay cài đặt/nâng cấp NSIS đầy đủ trong audit. Test Bench Phase 6.5 trên loopback dùng kịch bản tổng hợp; số `25/25` trong hồ sơ FIX4 là lịch sử và có build riêng. [Benchmark harness](../../scripts/benchmark-phase65.ts)

## Tổng hợp và bàn giao

Library cần định nghĩa identity nguồn/bản thu, Album Artist/edition, chuẩn hóa Search và state theo nguồn trước khi hợp nhất Local/Remote. Playback cần chốt manual queue và cách lặp/tiếp tục trước khi phát từ cursor lớn. Settings cần một owner mỗi tùy chọn, nhóm dễ tìm và boundary developer/release. Các việc này được chia theo phụ thuộc và tìm thấy ở [findings](DOREMI_UX_FINDINGS_REGISTER.md), [kế hoạch đề xuất](DOREMI_PHASE7_IMPLEMENTATION_PLAN.md) và [checklist](DOREMI_UX_ACCEPTANCE_CHECKLIST.md).

**Bước tiếp theo** ghi kết quả Phase 6.6.7 FIX4-R3 A–E và phần Remote/Sleep/permissions còn mở vào hồ sơ đúng ứng viên, rồi chốt phạm vi 6.7/6.8. Thực hiện theo [NEXT_TASK](../../.ai-context/NEXT_TASK.md). Phase 7.1 kết thúc ở tài liệu và bằng chứng kiểm thử. Protected UI, source/test/scripts, staged index, dữ liệu nhạc và artifact release không bị audit sửa.
