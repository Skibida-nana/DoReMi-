# PROJECT_CONTEXT.md — Tổng quan nhanh dự án DoReMi

- **Last Updated**: 2026-11-30T01:22+07:00
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130` (theo CURRENT_STATE)
- **Verification Scope**: Đồng bộ bản tổng quan từ package.json, tài liệu kiến trúc, handoff và checkpoint ổn định `RC9 UAT-fix`.
- **Source References**: [AGENTS](../AGENTS.md), [Core Principles](../DOREMI_CORE_PRINCIPLES.md), [CURRENT_STATE](CURRENT_STATE.md), [ARCHITECTURE_MAP](ARCHITECTURE_MAP.md), [FILE_INDEX](FILE_INDEX.md), [ROADMAP](ROADMAP.md), [package.json](../package.json).
- **Verification Status**: `PHASE 6.1–6.5 CORE ACCEPTANCE PASSED · PHASE 6.6 PLANNING READY`

## 1. Sản phẩm
DoReMi là trình nghe nhạc lossless cá nhân Windows 10/11 x64, offline-first, miễn phí, không quảng cáo, tài khoản, telemetry hoặc cloud bắt buộc. Package `lossless-player`, appId `com.losslessplayer.desktop`, userData legacy `%APPDATA%\Lossless Player` phải giữ nguyên. Target laptop CPU U, 8 GB RAM, iGPU, chạy pin.
Ưu tiên P0 Playback Stability > P1 Audio Quality > P2 Personalization/UI > P3 Library > P4 Music Sources > P5 Codec Infrastructure > P6 Optional Tools. Xem AGENTS và Core Principles; không đổi Protected Areas khi chưa có yêu cầu và test hồi quy.

## 2. Stack và runtime
Electron 45, React 19, TypeScript strict/noEmit, electron-vite 6, Vite 8, Tailwind 4, better-sqlite3 13 (WAL, FK), music-metadata 12, ALAC WASM, qrcode/jsqr. Phiên bản chính xác xem package.json.
- Main: lifecycle, DB, file/metadata/media services, Connect, codec lazy, IPC validation.
- Preload: typed contextBridge, sandboxed CJS; không expose Node trực tiếp.
- Renderer: React SPA state-based routing, lazy pages, stores, HTMLAudioElement/Web Audio DSP opt-in.
- Shared: IPC channels, types, media/connect contracts, utilities, User Guide.
- Local playback: renderer audio engine -> lossless-media://track/<uuid> -> Main Range streaming / ALAC decoder / FLAC sanitizer -> local file.
- Remote playback: lossless-media://remote-track/... -> Main Client proxy -> LAN SPKI-pinned HTTPS hoặc Remote HTTPS -> Host Range stream file gốc. Remote ALAC decode trên Client; không transcode trên Host.
- IPC thay đổi phải đối chiếu channels -> types -> handler/validator -> preload -> caller.
- Audio transparency: Source, Decoded PCM, Post-DSP, Device Output là bốn tầng riêng; không giả Bit-Perfect.

## 3. Phân hệ và đường dẫn đọc chọn lọc
| Phân hệ | Entry / đường dẫn gợi ý | Trạng thái |
|---|---|---|
| Playback | renderer/src/player/audio-engine.ts, audio-dsp.ts, playback-queue.ts; stores/player-store.ts; main/services/audio-protocol.ts, audio-stream-handler.ts, alac-decoder.ts | RUNTIME_ACTIVE / Protected |
| Library | main/database/, main/services/library-service.ts, scanner-service.ts, metadata-service.ts; renderer LibraryPage | RUNTIME_ACTIVE / Protected data |
| Artwork/Lyrics/Profile/Stats | main/services/{artwork,lyrics,profile,statistics}-service.ts | RUNTIME_ACTIVE |
| UI | renderer/src/pages/, components/, stores/ui-store.ts; EditorialPlaylistGallery, NowPlayingPage, MiniPlayer, VinylTurntable | RUNTIME_ACTIVE / Protected một phần |
| Connect | main/services/connect/; shared/contracts/connect-*.ts, shared/types/connect.ts; renderer connect-store-core.ts, ServerPage.tsx | RUNTIME_OPT_IN |
| Codec | main/services/codec/; shared/utils/codec-registry.ts, codec-command-builder.ts | ISOLATED / Lazy |
| QA | tests/, scripts/, qa/, docs/phase-6/ | Development only |

Các đường dẫn trong bảng tính từ src/ trừ QA. Tra FILE_INDEX và tìm symbol/caller trước khi mở file lớn. Bảng là định tuyến từ handoff và tài liệu, không chứng minh mọi chi tiết triển khai còn đúng.

## 4. Ràng buộc dữ liệu, mạng và tài nguyên
- SQLite schema v10 tại RC.9; migration mới tăng version, backup trước migrate, giữ UUID và userData. Cấu hình đơn giản dùng app_preferences.
- Host mặc định OFF: không cổng mạng, khóa chống ngủ hoặc timer nền không cần thiết. LAN SPKI pinning, Remote CA + verify-host trước gửi token, tách LAN/remote token; DPAPI fail-closed; Gateway loopback allowlist. Không tự mở Funnel khi resume, không reset route ngoài DoReMi.
- Smart Connection ưu tiên LAN, handover giữ trạng thái phát. Không chuyển JSON lỗi thành audio; không timeout cứng stream sau headers.
- Codec/FFmpeg/Server không là điều kiện cho local playback. Codec concurrency mặc định 1.
- Không đọc/copy .env, secrets, token hoặc dữ liệu nhạc thật vào memory.

## 5. Trạng thái và kế hoạch
Không duy trì bản sao version, test counts hoặc next task ở đây: đọc CURRENT_STATE, NEXT_TASK và TEST_MATRIX. Baseline tham chiếu: `1.0.0-rc.9` (`release/v1.0.0-rc.9-uat-fix/`), Phase 6.1–6.5 đã vượt Physical UAT cốt lõi (`16/16 PASS`), đang ở bước chuẩn bị kế hoạch **Phase 6.6 — Intelligent Playback Buffering** (`AWAITING_USER_APPROVAL`). Roadmap dài hạn và các phase chưa khôi phục nằm tại ROADMAP; không tự mở 6.6 hoặc UI backlog Phase 7.

## 6. Cách nạp ngữ cảnh tiết kiệm
1. Mỗi nhiệm vụ: AGENTS -> CURRENT_STATE -> NEXT_TASK.
2. Chỉ đọc phần liên quan trong PROJECT_CONTEXT (onboarding), ROADMAP (kế hoạch), FILE_INDEX (tìm file), ARCHITECTURE_MAP (ràng buộc runtime), FEATURE_STATUS, KNOWN_ISSUES, DECISIONS, TEST_MATRIX.
3. Đọc đúng source, symbol, caller, contracts và test bị ảnh hưởng trước khi sửa; không coi bản tóm tắt thay thế source. Mở rộng phạm vi khi lỗi chưa rõ hoặc liên quan bảo mật/dữ liệu/nhiều module.
4. Windows dùng npm.cmd run lint, build, test:electron theo TEST_MATRIX; test codec thật cần môi trường tương ứng. Không tuyên bố PASS nếu chưa chạy.
5. Lưu IN_PROGRESS trước sửa, checkpoint khi gián đoạn; cập nhật có chọn lọc file memory bị ảnh hưởng sau nhiệm vụ, giữ roadmap đã phê duyệt. Không reset --hard hay git clean.
Hệ thống memory chỉ phục vụ phát triển, không được app đọc lúc runtime.
