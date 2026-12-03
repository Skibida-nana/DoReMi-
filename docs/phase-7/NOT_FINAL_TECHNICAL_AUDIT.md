# NỐT — Kiểm toán kỹ thuật độc lập và ứng viên Windows

Ngày 03/12/2026 · `NOT-FINAL-TECHNICAL-AUDIT-AND-RC` · Codex review trực tiếp source, diff, kiểm thử và gói. RC nội bộ cho nghiệm thu. [Checklist A01–A32](PHASE7-COMBINED-UAT-CHECKLIST.md)

## Baseline và bảo toàn dữ liệu

- Nhánh `feature/phase-6.5-resource-power-management`, HEAD `0f9d5e8`. Audit bắt đầu với 158 tệp staged, 10 tệp có thay đổi ngoài index, 0 untracked. Không thay index, history hay thư mục RC5. Version thực `1.0.0-rc.9`, Electron 45.4.1, `lossless-player`, `com.losslessplayer.desktop`, `%APPDATA%\Lossless Player\library.db`, schema v10. Giữ endpoint/protocol/mDNS Phase 6 và DSN dữ liệu cũ.
- So với HEAD, source Gallery, Typography, gallery-motion, VinylTurntable, FocusMinimalLyrics và hai helper hình học không có diff. `App.tsx` ở HEAD và candidate đều dùng `isNowPlaying || isPlaylists` để loại wallpaper chung. Manifest runtime xác nhận wallpaper quay lại ở Home/Library và không xuất hiện trong hai bề mặt được bảo vệ. Fixture ảnh xác nhận cấu trúc, chưa là pixel match với từng album/lyric ở UAT R3.
- Rà soát ownership theo diff. Shell quản lý wallpaper, điều hướng và scroll; Profile/Settings dùng uiStore cùng IPC qua preload; Mini nhận snapshot từ cửa sổ chính. Không phát hiện audio engine mới trong Mini. Những sửa về ProfileService trong bản bàn giao kiểm canonical root và target bằng lstat/realpath; test fixture hợp lệ, ảnh giả mạo và path invalid. Các boundary connect/TLS/revision, SQLite backup/migration, session và power có regression tương ứng. Dữ liệu fixture dùng profile tạm.
- 17 JSX call sites trên 9 tệp: Library (5, view, smart collection, status, sort, facet), Server (4, port dạng số, power policy, mode đang chạy, mode đã nhớ), Playlist Detail (2, album động, sort), Folders/SourcePicker/MissingModal/Parametric EQ/RemoteLibrary/Now Playing (mỗi tệp 1, gồm giá trị rỗng của default sort, relink và encoding tiếng Việt). Tất cả truyền controlled string và tên. Port dùng chuyển số ở caller, source selection kiểm còn trong danh sách, callback trạng thái ở caller hiện có. Scope test runtime bao phủ picker chung và hai đường sort/lyrics; các trạng thái Connected, thiết bị thật và screen reader còn UAT.
- Preferences nguồn `appearance-presets.ts`: opacity 0.08–0.98, blur 0–40 px, overlay 0–0.85. Crystal 0.14/4/0.10, Frosted 0.30/12/0.20, Ambient 0.45/22/0.26, Solid 0.94/0/0.45; Custom là phối hợp độc lập. Kiểm đường Profile → uiStore → preload/SQLite → `App.tsx` → token và CSS. Các JS fixture qua IPC ở manifest cũ kiểm render; thao tác slider được thêm vào driver riêng. Font/accent/Windows high contrast và mọi tổ hợp wallpaper cần A25–A26.
- Đọc các tài liệu điều phối Phase 7 và release, đặc tả, journey, findings, protected registry, thiết kế Master và hướng dẫn brand. Các mốc lịch sử giữ nguyên disposition, đặc biệt 6.7/6.8 UNKNOWN, Android Adaptive UI DEFER và cổng Backup/Restore sản phẩm cho Stable.

## Findings, sửa và rủi ro còn lại

| ID | Mức | Tái hiện và nguyên nhân | Sửa / evidence | Còn lại |
|---|---|---|---|---|
| RC-A01 | P1 | Library → Filters → Sort → Space/End/Tab. Focus đi ra, popup còn mở; active option không có quan hệ ARIA. Lyrics editor đặt popup mức 60 dưới backdrop hộp thoại mức 80. | `CustomSelect.tsx` giữ focus trên combobox, quản lý active option theo value, bỏ qua option disabled, scroll nội bộ, thoát focus, chọn có chủ đích và dùng cùng tầng với modal. Runtime Space/End/Enter/Tab/Escape và hit-testing theo tọa độ. | UAT Narrator, IME, Shift+Tab và các layout DPI. Tab rời và đóng menu, Enter/Space chọn. |
| RC-A02 | P1 | SHA-256 ICO trước audit bằng artifact RC5 dù master đã đổi sang n.; service còn rasterize đĩa Resonance ở app-accent/system. | Raster lại PNG/ICO từ master được duyệt. Runtime recolor điểm Warm Stone của cùng raster, giữ alpha và nét glyph. Test bitmap và đóng gói tài nguyên icon tĩnh/động. | Taskbar/Explorer cache, icon NSIS và Tray theo setting Windows cần A32. |
| RC-A03 | P1 | Hai test Node 26 thất bại khi quay lại LAN pinned connection. Socket mới có thể resume phiên TLS và thiếu chứng chỉ để tính SPKI. | LAN scoped Agent tắt session caching, tiếp tục reuse keep-alive và xác minh pin trước khi flush. Không sửa Agent Remote/public CA. Hai fixture đã từng fail và test packaging đạt 13/13 Node sau sửa. | Đo lại latency khi phải mở kết nối mới trên mạng thật. [Node HTTPS Agent](https://nodejs.org/download/release/v26.3.0/docs/api/https.html#new-agentoptions) |
| RC-A04 | P1 | Trình packaged verification cũ chỉ tìm DoReMi.exe và dùng Search/Connect selector từ các màn hình trước. | Nhận NỐT.exe hoặc executable cũ khi dựng upgrade fixture. Smoke Search đi qua Sidebar và bộ chọn nguồn hiện hành. | Kết quả từng lệnh ở mục kiểm thử. |
| RC-A05 | P1 | Gói RC5 thiếu notice ứng dụng; builder copy toàn bộ thư mục codec. | Allowlist codec manifest và đóng gói notice cùng văn bản license của dependency trực tiếp. Source và artifact được kiểm riêng. | SBOM/đối chiếu đầy đủ nghĩa vụ phân phối cho Stable theo UX-37. |
| RC-A06 | P2 | Ảnh Light có bóng chữ phía dưới pill, sàn opacity thực tế thấp hơn backlog. Mini desktop dùng luminance chưa tuyến tính để chọn foreground. | Áp sàn material 0.86/0.92 riêng pill; giữ biến Glass và gradient. NỐT Mini dùng luminance tuyến tính và chọn foreground đủ 4.5:1. | Kiểm lại khi cuộn, min/max và mọi loại wallpaper trên máy thật. |
| RC-A07 | P2 | `NOT-UX-09` — Connect vẫn có cấu trúc Host/Client/Diagnostics theo bố cục cũ, từng tab đã có chức năng. | Giữ PARTIALLY_FIXED. Handoff Antigravity: dùng ảnh RC5 Connect ở tab Host/Client với dữ liệu mẫu; thử người mới nhận lời mời, điều chỉnh thứ bậc, đưa thông số chuyên sâu vào Advanced; giữ đồng hồ, quyền, guard, consent. Khi duyệt thiết kế, cùng kiểm A18/A21/A22. | Cổng usability và review thiết kế. |
| RC-A08 | Gate Stable | Artifact nội bộ chứa Playback Diagnostics, IPC chẩn đoán, cờ smoke và hooks do dự án dùng cho UAT. | Kiểm kê ASAR và ghi disposition UX-37. VinylStoryboard không xuất hiện trong entry/ASAR. | Hoàn thiện profile phân phối và kiểm packaged release từ entry chuẩn trước Stable. |
| RC-A09 | P1 | Light Mode với wallpaper tím làm caption Chọn nhanh chìm; mẫu nền cạnh caption cho 2.13–2.46:1 với foreground thực tế. | Lớp bảo vệ cục bộ ngay dưới caption khi có wallpaper. Capture với glyph tạm trong suốt đo năm điểm nền composited, 6.75–6.93:1. | Giới hạn fixture và vị trí đã đo; toàn bộ bề mặt và extreme wallpaper ở A25–26. |
| RC-A10 | P1 | Space trên nút Favorite trong row của Library bị handler row bắt và phát nhạc thay vì đổi Favorite. | Handler row chỉ đọc phím khi row giữ focus. Driver runtime tái hiện trước sửa, đối chiếu Favorite qua Space và button cuối ở 960×600 CSS sau sửa. | Các biến thể media và DPI khác ở A26. |

## Automated regression và runtime

Log tập trung trong [not-final-technical-audit](../../qa/logs/not-final-technical-audit/). FFmpeg 9.1 Essentials, SHA-256 gói 7z `835b9a733445ba7a56a37a26cf7bde84e2f3ce7da2a8ec984276bb2abb1b922c` đối chiếu digest của release Gyan. Chỉ dùng thư mục temp, bổ sung PATH, FFMPEG_PATH và DOREMI_REAL_FFMPEG_DIR cho tiến trình test. [Nguồn FFmpeg](https://ffmpeg.org/download.html)

| Kiểm tra | Exit / kết quả | Evidence |
|---|---|---|
| `npm.cmd run lint` | 0 · PASS | `lint-final.log` |
| `npm.cmd run build` và verify-build nội tại | 0 · PASS | `build-search-harness.log` và log dist |
| `npm.cmd run docs:sync -- --check`, `npm.cmd run codecs:verify`, `npm.cmd run smoke:electron` | 0 cả ba · PASS | `docs-sync.log`, `codecs-verify.log`, `smoke-electron.log` |
| `npm.cmd test` (Node 26.13.1) | 0 · 330 PASS / 0 FAIL / 8 SKIP · 23.49 s | `test-uat.log` |
| `npm.cmd run test:electron` (45.4.1) | 0 · 330 PASS / 0 FAIL / 8 SKIP · 22.35 s | `test-electron-uat.log` |
| `npm.cmd audit --omit=dev --json` | 0 · registry báo 0 advisory ở cây production | `npm-audit.json` |
| `capture-phase710-rc5-visual.cjs` | 0 · 13 ảnh, 16 checks. Có Focus lyrics tiếng Việt đa dòng, Pause/Resume giữa NỐT Mini và cửa sổ chính, Space cho action Library, hit-test 960×600 CSS, ba slider cập nhật/lưu/reload, reset, dropdown modal và wallpaper scope. | `visual-row-red/manifest.json`, `visual-uat-verified/manifest.json` |
| Packaged functional, upgrade, Search | 0 · PASS · 12.19 s | `packaged-uat.log`, `packaged-uat.json` |
 
Bốn skip lịch sử được định danh: `Phase 4.5.1 Real Encoder Matrix: separate FFmpeg & Foobar2000 discovery, native vs FFmpeg isolation, lossless PCM fidelity & lossy checks` (`codec-real-integration.test.ts`, thiếu toàn bộ tooling, đã chạy phần FFmpeg); `Phase 4.5.1C: Existing SQLite Library Metadata Recovery repairs wrong 48kHz ALAC 96kHz while keeping true 48kHz, Track ID & user data intact` và `Phase 4.5.1D: Asymmetric 24-bit ALAC LSB integrity & WAV header-boundary Byte-Range seek` (`phase451-regression.test.ts`, tìm ffmpeg qua PATH, đã chạy); `M4A AAC (Lossy) vs ALAC 16-bit/44.1kHz & 24-bit/96kHz (Lossless) real metadata detection, bit-exact offline WAV streaming, 206 seeking & LRU cleanup` (`phase7-m4a-alac.test.ts`, tìm ffmpeg qua PATH, đã chạy). Suite có FFmpeg cũng chạy `phase667-fix4-transition-and-warmup.test.ts` đầy đủ.

Tám skip hiện tại đều thuộc [codec-real-integration.test.ts](../../tests/codec-real-integration.test.ts). Optional dependency behavior (QAAC CoreAudioToolbox.dll & FHG AAC enc_fhgaac.dll) đòi qaac64.exe và runtime tương ứng. Native Encoder Matrix parent skip vì không có foobar2000 Encoder Pack; sáu subtests `Native flac -> flac`, `Native refalac -> alac`, `Native wavpack -> wv`, `Native lame -> mp3`, `Native opusenc -> opus`, `Native oggenc -> ogg` đều skip khi tool không ready. Đây là kiểm tra encoder tùy chọn, khác luồng playback. FFmpeg-only matrix đã chạy 8 định dạng và các fixture FLAC/ALAC/WAV/AAC playback đã chạy. Candidate chỉ đóng gói manifest codec nên không cài toàn bộ native pack vào máy audit.

## Performance

i5-14600K 20 logical cores, RAM 31.65 GB. Benchmark dùng SQLite/track synthetic và Connect loopback. Số là absolute trong môi trường này, so baseline chỉ khi cùng build và tình huống.

| Metric | Baseline | Candidate | Chênh lệch / điều kiện | Disposition |
|---|---:|---:|---|---|
| Cold/Warm mở SQLite | — | 16.63/2.03 ms | Electron 45.4.1, một lượt fixture | Đo được |
| Khởi động đóng gói đến Home | — | 412 ms | Cửa sổ với profile fixture mới, 1 mẫu qua CDP loopback | Warm startup và startup laptop còn A29 |
| Search ranked, 100 / 1k / 10k / 50k | — | 0.21 / 0.56 / 15.45 / 96.60 ms | `benchmark-phase51.ts`, cùng fixture synthetic | Đo được; UI input-to-paint và laptop còn A29 |
| Search tiếng Việt 50k | — | 219.09 ms | Synthetic, 50k matches | Đo được; không đặt SLO mới |
| Snapshot serialize 50k | — | 153.97 ms, 87.35 MB | Export trong harness, không suy ra route nào tải ngần ấy | Ứng viên cần benchmark UX-36/laptop |
| Rescan steady, 1k | — | 37.71 ms | 1k bỏ qua, không đổi | Đo được |
| Frosted working set | 452.12 MB | 434.13 MB | 6 WAV, production bundle qua driver, một mẫu mỗi lượt | Snapshot −17.99 MB, chưa suy ra regression dài hạn |
| Select scroll | Listener cập nhật cả khi cuộn trong listbox | Bỏ cập nhật theo scroll nội bộ | Review listener cleanup, runtime fit | Sửa phép tính thừa cục bộ, chưa đo CPU riêng |
| Connect lifecycle | — | 25 kịch bản loopback | `benchmark-phase65.json`, lấy mẫu CPU/RSS/TLS | A29–A30 đo laptop, mạng thật, rebuffer và latency dài hạn |
| Connect soak | — | 118.8 s thực tế, 23 mẫu, 0 lỗi | `soak-phase65.ts --minutes 2.5` trong workspace tạm, 16,711,816 bytes, Pause 31.5 s, RSS 102.67 MB sau cleanup | Thử tải ngắn; 30 phút, 2 giờ, 8 giờ chưa chạy |

Mục 25 trong benchmark là fixture suspend/resume, chưa xác nhận Sleep Windows thật. Chưa có đo GPU/FPS, warm/cold startup cửa sổ, bộ nhớ dài hạn, p95 với 4G/5G hoặc kiểm chứng toàn bộ WCAG trên wallpaper thật.

## Đối chiếu UX-01–40

Tên/ID và 144 research candidates giữ tại [Traceability](DOREMI_UX_TRACEABILITY.md). `AUTO` là bài tự động liên quan, `RUNTIME` là tương tác/capture thực trên fixture, `UAT` là ca chủ dự án, `GATE` là phần còn mở. Suite log chứa tên ca cụ thể.

| UX | Hành vi mong đợi và đối chiếu triển khai | Evidence / disposition |
|---|---|---|
| 01 | Core offline độc lập. `audio-engine.ts`, Local từ `library-service.ts`, codec manager lazy. | AUTO E2E WAV/FLAC/ALAC, packaged smoke, A01/A13. |
| 02 | Giữ Gallery/Focus; `EditorialPlaylistGallery`, `HomeEditorialTypography`, `FocusMinimalLyrics`, `VinylTurntable`. | RUNTIME 10–12 và test FIX4-R3, A23–25 giữ gate hình ảnh. |
| 03 | Điều hướng theo ý định. `Sidebar` và `App` tách Home, Playlist, Library, Search, Connect. | RUNTIME Home/Library/Playlist; walkthrough route còn A25/A26. |
| 04 | Back/Forward và scroll restore. `ui-store.ts` lưu history và route scroll, `App.tsx` ref theo route. | AUTO Phase 7.4/RC4; A03. |
| 05 | Browsing/playback/transport/output độc lập. `library-source`, `ConnectStore`, queue, `audio-engine`. | AUTO source-aware and Phase 6.4, A17/A20. |
| 06 | Onboarding Local ít bước. `HomePage` cold-start và thêm thư mục. | RUNTIME fixture import; cài mới A01. |
| 07 | Import incremental và xử lý tệp lỗi. `library-service`, SQLite track repository. | AUTO recursive/duplicate/unavailable, rescan 1k; A27. |
| 08 | Empty state chỉ rõ hành động. `HomePage`, `EmptyStateCard`, `LibraryPage`, `PlaylistDetailPage`. | AUTO discovery cold-start; kiểm toàn bộ empty/error bằng A01/A27. |
| 09 | Context theo nơi bắt đầu. `SearchPage`, `LibraryPage`, queue controller. | AUTO capture scope và single-track Search; A05/A06. |
| 10 | Manual queue, duplicate theo entry. `PlaybackQueuePanel` và controller. | AUTO queue identity, reorder, RC4 revalidation; A07/A08. |
| 11 | Shuffle giữ manual/context. Queue controller và `ui-store.ts` shuffleOverride. | AUTO album-aware Smart Shuffle/RC4; A09. |
| 12 | Repeat/eof đúng hợp đồng. `audio-engine.ts`, queue và SleepTimer. | AUTO 6-cell Auto Next, 10-cell finite Repeat, A09. |
| 13 | Restore paused, queue và position. Session sidecar/entity revisions. | AUTO Phase 7.5/restore >200; packaged fixture persistence; A12. |
| 14 | Async giữ generation, source revision và intent. `player-store`, `connect-client` và transport. | AUTO Phase 6.4/FIX4 races; A10/A11/A20. |
| 15 | Chọn một nguồn, giữ ID và quyền. `LibrarySourcePicker`, `RemoteLibraryBrowser`. | AUTO Phase 7.4/6.1.3; A17. |
| 16 | Tìm tiếng Việt/mixed metadata, bỏ query stale. `SearchPage`, `ConnectStore`, normalization. | AUTO 6.1.3 + Vietnamese search, A04/A05. |
| 17 | Giữ Track ID, album edition và folder. Repositories, `discovery-engine.ts`, Library/Album Detail. | AUTO rapid update/relink, RC4 albumKey; A15. |
| 18 | Tag override cục bộ, giữ file gốc. `TrackMetadataModal`, metadata repository. | AUTO persistence/relink; batch tùy disposition. |
| 19 | Gợi ý theo source/lịch sử, manual ưu tiên. `discovery-engine`, queue. | AUTO RC4/Phase 7.6 cohort, A05. |
| 20 | Lịch sử không tính lặp khi handover. `statistics-service`, personalization history flag. | AUTO Phase 6.4 vai trò và RC4 privacy; A20. |
| 21 | Smart Collections hiện tại; radio/saved filters tùy phê duyệt. Library + discovery. | AUTO Phase 7.6; mở rộng DEFER. |
| 22 | Settings 7 nhóm cùng state. `SettingsPage`, `ProfilePage` và `ui-store`. | AUTO Phase 7.7; Profile RUNTIME, A25/A26. |
| 23 | Setting phụ thuộc trạng thái hợp lệ. `ServerPage` guards, `ProfilePage` background fit. | AUTO Connect security và appearance; UAT A18/A26. |
| 24 | Preset, reset, lưu prefs. `appearance-presets`, `ProfileService`, App. | AUTO Phase 7.10, RUNTIME Profile/capture, A25. Search Settings tùy scope. |
| 25 | Context menu nhất quán và không cắt. OverlayLayer, LibraryTrackMenu. | Review module, RUNTIME sort/lyrics; context menu đầy đủ A26. |
| 26 | Lỗi ngắn, phục hồi và actionable. `EmptyStateCard`, `PlaybackErrorBanner`, Library. | AUTO media/connection lifecycle; A27. |
| 27 | Keyboard, DPI, motion, lyrics và Focus. `keyboard-shortcuts`, `CustomSelect`, Focus geometry. | AUTO FIX4-R3; RUNTIME combobox/lyric modal; A23–26. |
| 28 | Pairing/Host/Client/readiness. `ServerPage`, Connect services. | AUTO pairing QR/TLS và packaged smoke; A18. RC-A07 cho usability. |
| 29 | LAN Only/Remote Only/Auto và state xác thực. SmartConnectionManager và RemoteEndpointDescriptor. | AUTO 6.4 + pin, A19–21. |
| 30 | Power policy và cleanup. HostPowerManager/Setup. | AUTO Phase 6.5 và 25 kịch bản benchmark; A22. |
| 31 | Source/DSP/output báo đúng, không gắn Bit-Perfect giả. Audio Lab/DSP/analyzer. | AUTO Codec Analyzer và Audio DSP; A13/A14. |
| 32 | EQ/ReplayGain/headroom và state. `AudioLabPage`, `ParametricEqPanel`, `audio-dsp`. | AUTO DSP graph và Phase 7 preferences; A14 với phần cứng. |
| 33 | Thiết bị output, transition và fail recovery. `audio-engine`, device preference. | AUTO engine, A13/A27; native backend DEFER. |
| 34 | Codec tùy chọn, preserve source, trust gate. Codec Manager và manifest. | AUTO FFmpeg-only 8 format, 8 native skip được giải trình; artifact allowlist. |
| 35 | Resource isolation/prefetch/background. HostResourceSampler, buffer/cache và agent. | AUTO 6.5/6.6/FIX4, benchmark; A29/A30. |
| 36 | Scale Library/renderer. `library-service`, queue virtualization, Remote page. | Benchmark 100–50k fixture; UI scroll và long-run trên laptop còn A29. |
| 37 | Tách Developer và license. Builder, main, preload. | RC-A05/08; internal candidate có diagnostics, Stable GATE. |
| 38 | Backup, relink, upgrade. SQLite v10/W11-B0 và identity. | AUTO WAL/rollback, packaged v10 profile upgrade, A02/A28/A32; Stable GATE UI backup. |
| 39 | Chạy artifact thật và xác minh hash. `verify-packaged-rc9.mjs`. | Evidence artifact và upgrade fixture bên dưới; A32 cho installer thật. |
| 40 | Giữ hợp đồng đa nền tảng. Product Decisions và Roadmap. | Windows audited; Android, Google Drive và nguồn mới DEFER. |

## Bàn giao và giới hạn

[NOT-UX-01–12](NOT_UI_REDESIGN_BACKLOG.md) ghi tình trạng từng finding. Checklist duy nhất là [Combined Phase 7 UAT](PHASE7-COMBINED-UAT-CHECKLIST.md). Giữ PENDING cho kết quả Product Owner, xác minh 2 máy, 4G/5G, mất điện, DPI thật và nghiệm thu toàn bộ contrast/assistive technology. Báo cáo này không thay thế các mốc FIX4-R3 hoặc kết quả RC3 lịch sử.

## Release Candidate Windows

**`PHYSICAL_UAT_REQUIRED`** · Build ID `not-final-rc-20261203` · Version `1.0.0-rc.9` · 03/12/2026. Không đổi version, tag hay kênh phát hành. Gói x64 nội bộ unsigned. Windows Stable tiếp tục `BLOCKED` theo cổng Backup/Restore, Developer/Release, signing và UAT.

- Thư mục tuyệt đối `G:\Source code DoReMi\release\v1.0.0-rc.9-not-final-uat`. Lệnh `npm.cmd run dist -- nsis zip portable --config.directories.output=release/v1.0.0-rc.9-not-final-uat`, exit 0, 190.89 s. Build từ working tree đã audit trên HEAD `0f9d5e8c57aca0595f4c9283ab5ef73648e741b2` với source revision `0f9d5e8+working-tree`. SHA-256 của diff binary vùng production so HEAD `4785bda6e7fbfa1b2eafcb9c5e03a17622bb46e2035bd3bdc5d319363348b07a`.
- `NỐT.exe` thật mở Home, Library và Settings từ profile tạm, ngoài thư mục nguồn, với IPC sandboxed. Runner packaged xác nhận Local/LAN playback, Search Auto Continue với fixture 3 s (3.028 s Local, 3.035 s LAN), lặp khởi động, SQLite/pairing/power persistence và nâng profile fixture tạo bằng RC5. Chạy installer/rollback thực tế ở A02/A32. [Smoke chức năng](../../qa/logs/not-final-technical-audit/packaged-uat.json) · [Entry người dùng](../../qa/logs/not-final-technical-audit/packaged-uat-normal-entry.json)
- ASAR có production renderer, hai preload và main, SQLite native nằm ngoài ASAR. Kiểm thấy 0 test/fixture hoặc sourcemap, codec chỉ manifest, icon/Tray và license đi kèm. Diagnostics nội bộ và hooks có disposition RC-A08. [Kiểm kê ASAR](../../qa/logs/not-final-technical-audit/asar-inspection.json)
- RC5 cũ khớp 5/5 SHA-256. `git diff --check` phần working tree đạt. `git diff --cached --check` báo whitespace đã có ở design Markdown/SVG trong index bàn giao, index vẫn 158 tệp. Không commit/push.

| Tệp | Bytes | SHA-256 | Signing |
|---|---:|---|---|
| [NSIS setup](../../release/v1.0.0-rc.9-not-final-uat/NOT-1.0.0-rc.9-x64-setup.exe) | 135,033,753 | `9f8ec447b313331b1ecc42dd987c046cc042605c0e7ad80fa9c91f91e97a440e` | NotSigned |
| [Portable EXE](../../release/v1.0.0-rc.9-not-final-uat/NOT-1.0.0-rc.9-x64-portable.exe) | 122,459,054 | `28d90aee79c365050039fb2b78531382ed8e50d614b85f8a3dd7a26f5e3029dc` | NotSigned |
| [Portable ZIP](../../release/v1.0.0-rc.9-not-final-uat/NOT-1.0.0-rc.9-x64-portable.zip) | 170,499,556 | `b9b9926e431a3194a3092ee3f7d90d7275e592b736f2a316c53209a66dc89a1e` | N/A |

[SHA256SUMS.txt đầy đủ](../../release/v1.0.0-rc.9-not-final-uat/SHA256SUMS.txt). Kiểm hash trước khi chạy. Đóng app và sao lưu toàn bộ profile trước khi nâng cấp profile đang dùng. Dùng tài khoản Windows thử cho cài mới và thử rollback.
