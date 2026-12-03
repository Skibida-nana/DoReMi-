# Ma trận sẵn sàng phát hành Windows

> **03/12/2026 · Ứng viên UAT nội bộ.** Audit xác minh appId/userData cũ, SQLite v10, bundle loại Storyboard, source maps và test files, codec chỉ manifest, license kèm gói. Diagnostics và smoke hooks còn ở profile nội bộ. Cổng Developer/Release và signing phân phối chính thức vẫn chờ. [Chi tiết audit](NOT_FINAL_TECHNICAL_AUDIT.md)

> **Disposition 02/12/2026.** 6.7/6.8 `UNKNOWN` và ngoài Windows gate. W11-B0 đã qua fixture. D11 Backup/Restore sản phẩm và W12 phát hành vẫn P0. Combined Phase 7 UAT sau 7.10, Windows Stable `BLOCKED`. [Tiến độ](DOREMI_PHASE7_PROGRESS.md)

> **02/12/2026 · D11/D14/D15.** Backup/Restore app data là P0 Stable và prerequisite cho migration/thay đổi có rủi ro dữ liệu bị ảnh hưởng. File nhạc nằm ngoài backup mặc định; DPAPI/re-pair còn review. Phase 6.7/6.8 UNKNOWN. Giữ cổng Phase 08/09 chính thức và nghiệm thu FIX4-R3. [Review backup và migration](PHASE-7.3-ARCHITECTURE-REVIEW-BRIEF.md) [Hợp đồng](DOREMI_PRODUCT_DECISION_CONTRACT.md)

**Windows Stable: BLOCKED.** Phase 6.6 đã `PRODUCT_OWNER_UAT_PASS` theo đúng build, 6.7/6.8 còn `UNKNOWN`, và Backup/Restore trong sản phẩm là khoảng trống cần triển khai ở bước sau. Bảng đánh giá FIX4-R3 và working tree đã nhận diện trong báo cáo. [Baseline và cổng Phase 6](PHASE-7.1-AUDIT-REPORT.md)

| Prerequisite | Bằng chứng audit | Cổng và tiêu chí trước phát hành |
|---|---|---|
| Playback, Library, Playlist, Search | Lint/build, startup smoke, Electron/SQLite fixture; một số UAT trên các bản Phase 6 | Nghiệm thu Local/LAN/Remote, lỗi media, queue context/intent và giữ UI. Blocked theo [AC01–AC10](DOREMI_UX_ACCEPTANCE_CHECKLIST.md). |
| Audio Lab, quality information, codec isolation | DSP/ReplayGain/Fade, codec lazy, manifests; core playback local không cần encoder pack | Giữ Audio Lab, source specs, bit depth/sample rate/channels khi biết và trạng thái DSP. Kiểm codec native tùy scope. |
| Connect, hỗ trợ và security | Pair/permissions, transport, TLS/DPAPI và power có coverage tự động và RC9 UAT; R3 có xác nhận tổng thể từ chủ dự án | Giữ Connect, revoke/consent, error recovery và offline Guide. Kiểm A/B Hotspot, endpoint sync, suspend/resume và no-autoplay. |
| Protected UI | FIX3 có visual acceptance, R3 có regression automated và lịch sử GUI | Chủ dự án đã nghiệm thu R3 tổng thể; chưa có kết quả A–E riêng. Khi phát hành bản mới, giữ vòng cung, tonearm phủ lyrics và typography. |
| Backup/Restore | Settings là info-only. Auto migration backup checkpoint rồi copy. WAL-safe online backup/restore helpers có tests nhưng không có đường vào product | P0 cho Stable. Duyệt phạm vi, đưa thao tác vào Data & Privacy, verify trước restore, rollback, profile round-trip và xử lý mất điện. [Backup Safety](DOREMI_BACKUP_RESTORE_CONTRACT.md) |
| Upgrade identity | appId `com.losslessplayer.desktop`, `%APPDATA%\Lossless Player`, `library.db`, schema `10`; `deleteAppDataOnUninstall: false` | Verify v9→v10, NSIS/portable, same-user persist và rollback, không ghi dữ liệu fixture vào profile thật. |
| Developer / Release build | `electron-vite` 3 targets, `electron-builder` exclude source/tests/maps và unpack native SQLite, cả hai flavor hiện chưa có capability boundary đầy đủ | W11 tách ở compile/package + runtime. Kiểm thiếu dev IPC/preload/route trong Release và shared production behavior giữa các gói. |
| Kênh phân phối và signing | 5 mục FIX4-R3 khớp SHA-256. Authenticode `NotSigned` cho setup.exe, portable.exe và win-unpacked exe. ZIP/native SQLite bao gói theo config | Chốt signed/public hay internal candidate, verify publisher và hash từ clean machine, file ownership và NSIS/uninstall. [Electron code signing](https://www.electronjs.org/docs/latest/tutorial/code-signing) |
| Binary/license | Source và gói R3 có `resources/codecs/manifest.json`, chưa thấy binary CLI trong resources/codecs. Native SQLite và JS/WASM dependencies cần notices riêng | SBOM, version/hash/provenance và notices cho từng binary thực đưa vào gói. Phạm vi license tùy build flags của FFmpeg và dependency; đối chiếu quyền phân phối pack/DLL và source offer nếu có nghĩa vụ. [FFmpeg licensing](https://www.ffmpeg.org/legal.html) |
| Tài nguyên và hardware | Benchmark laptop chưa chạy. Audit desktop có 25 kịch bản Connect loopback/HTTPS lab và Library 100–50k | Trên U-series/8 GB/iGPU đo startup, minimized/idle, artwork/FPS, search/audio/transition latency, rebuffer và cleanup. HOTSPOT và Sleep/Resume có ledger riêng. |

## Phân ranh Developer và Release

| Thành phần hiện tại | Developer | Release mục tiêu và xác minh |
|---|---|---|
| `PlaybackDiagnosticsPanel`, link Playback Settings và Server Diagnostics, trace JSON, debug sampler/WAAPI | Giữ để chạy UAT và xuất phiên ghi sanitized | Không xuất UI/trace/dev route trong bundle; user-facing status, build ID và hướng dẫn vẫn có. |
| `getRuntimeDiagnosticsIdentity` và `exportPlaybackDiagnosticsJson` | API dev có allowlist và save native | Build ID/user support ở hợp đồng tối thiểu độc lập. Dev preload methods và IPC registration vắng ở Release; test runtime gọi trực tiếp kênh bị từ chối. |
| `--diagnostic-profile`, `--diagnostic-disable-gpu`, `.cmd` launchers, smoke/test env hooks | Có ở candidate/dev harness | Kiểm package allowlist, loại dev launchers và entry smoke nội bộ; smoke Release qua entry người dùng và profile fixture độc lập. Không chỉ ẩn bằng CSS. |
| Server resources, error recovery và crash logs | Cho phép đo nội bộ, trace bounded | Giữ status, lỗi actionable, quyền, cơ chế phục hồi, log cục bộ giới hạn; đánh giá gauges rõ cho người dùng theo backlog và sampling budget. |
| Benchmark, debug views/Storyboard | Scripts/tests hoặc source-only | Kiểm artifact không có scripts/tests/QA/internal overlay. Phân loại debug info còn trong About/Server trước release. |

[Main](../../src/main/index.ts) [Main IPC](../../src/main/ipc/register-ipc.ts) [Preload](../../src/preload/index.ts) [Build config](../../electron.vite.config.ts) [Builder](../../electron-builder.yml)

## Dữ liệu và phục hồi

- Bảo toàn `library.db` cùng schema migration ledger và ID bản thu. Kiểm playlist entries/order/favorites, override, custom lyrics/history, profile/theme/fonts/background, EQ presets và file artwork/assets dưới userData. Backup DB đơn lẻ cần ghi rõ asset/renderer keys được bao phủ. `connection.ts` checkpoint trước copy và nuốt lỗi checkpoint, vì vậy cần kiểm fixture WAL bận hoặc dùng helper SQLite Online Backup cho quy trình người dùng. [Connection](../../src/main/database/connection.ts) [Integrity](../../src/main/database/integrity.ts)
- Giữ quyền Connect hiện hữu ở upgrade cùng Windows profile và xác minh lại endpoint theo policy. Chốt scope secret store, ownership và portability với DPAPI. Cross-machine restore phải fail-closed khi thiếu quyền và có luồng ghép lại rõ. Không đưa token hoặc input thật vào báo cáo. [Connect secrets](../../src/main/services/connect/secret-storage.ts)
- Fixtures kiểm file nguồn trước/sau theo hash, thử ngắt restore và nâng cấp, keep valid userData khi uninstall theo gói. Xác nhận app phục hồi dữ liệu cần thiết, có lối rollback và bảo toàn file gốc. [Acceptance](DOREMI_UX_ACCEPTANCE_CHECKLIST.md)
