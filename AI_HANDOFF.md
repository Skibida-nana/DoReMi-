# AI_HANDOFF.md — Bàn giao toàn diện dự án DoReMi cho AI Coding Agent

**Bàn giao hiện hành**. Chế độ Hybrid có phê duyệt cho Task 1 (`Antigravity` Orchestrator/UI + `Codex CLI` Backend/Review; Task 2 tương lai giữ `Codex Only`). UAT vật lý FIX3 đạt `15/18 PASS` (`USER_CONFIRMED_PASS` cho Focus Vinyl, Lyrics đa dòng, Auto Continue và 10 phút Remote HTTPS `0` stall — FIX3 là Visual Baseline chính thức). **FIX4** (`release/v1.0.0-rc.9-phase66-uat-fix.4/`, build `phase66.7-uat-fix4-20261201`) bổ sung **Cài đặt → Chẩn đoán phát nhạc** (`schemaVersion: 2`), sửa lỗi kẹt `data-app-hidden="true"` + gắn trace 9 tầng cho đĩa than Máy B, tối ưu chuyển bài Remote (gộp Artwork `4→1`, `flacPlanHint` nhẹ, gộp probe/PCM ALAC + Conditional Next-Track Warmup `<= 24 MiB`), đạt **272/272** Electron tests & **25/25** benchmark tài nguyên, chờ UAT vật lý trên 2 máy Windows. [Báo cáo FIX4](docs/phase-6/PHASE_6.6.7_UAT_FIX4_REPORT.md), [checklist FIX4](docs/phase-6/PHASE_6.6.7_UAT_FIX4_WINDOWS_UAT.md), [chẩn đoán](docs/diagnostics/PLAYBACK_DIAGNOSTICS.md).

> **Mục đích**: Giúp một AI Coding Agent hoàn toàn mới (chưa có ngữ cảnh) hiểu **dự án là gì, đã đi qua những giai đoạn nào, kiến trúc chạy ra sao, luật bất biến là gì, đang dừng ở đâu và phải làm gì tiếp** — mà không cần đọc lại hàng chục báo cáo lịch sử.
>
> - **Ngày cập nhật**: 2026-12-01
> - **Checkpoint bàn giao**: `PHASE-6.6.7-UAT-FIX4-CANDIDATE-20261201`
> - **Phiên bản**: `1.0.0-rc.9` · Ứng viên `release/v1.0.0-rc.9-phase66-uat-fix.4/` · Nhánh Git `feature/phase-6.5-resource-power-management` (`HEAD 2ae4607`)
> - **Trạng thái**: `FIX4 CANDIDATE_VERIFIED · IMPLEMENTATION_PARTIAL · AWAITING_USER_VALIDATION`
>
> ⚠️ **Tài liệu này là ảnh chụp tại thời điểm soạn.** Trạng thái sống luôn nằm ở [`.ai-context/CURRENT_STATE.md`](./.ai-context/CURRENT_STATE.md) và [`.ai-context/NEXT_TASK.md`](./.ai-context/NEXT_TASK.md). Nếu mâu thuẫn: **Source code > `.ai-context/*` > tài liệu này**.

---

## MỤC LỤC
0. [TL;DR — 60 giây cho AI mới](#0-tldr--60-giây-cho-ai-mới)
1. [Danh tính & triết lý sản phẩm](#1-danh-tính--triết-lý-sản-phẩm)
2. [Luật bất biến (phải tuân thủ tuyệt đối)](#2-luật-bất-biến-phải-tuân-thủ-tuyệt-đối)
3. [Hệ thống trí nhớ AI & quy trình làm việc](#3-hệ-thống-trí-nhớ-ai--quy-trình-làm-việc)
4. [Tech stack, lệnh build/test, môi trường](#4-tech-stack-lệnh-buildtest-môi-trường)
5. [Cấu trúc thư mục repo](#5-cấu-trúc-thư-mục-repo)
6. [Kiến trúc runtime tổng thể (3 tiến trình Electron)](#6-kiến-trúc-runtime-tổng-thể)
7. [Phân hệ Playback (Audio Engine)](#7-phân-hệ-playback-audio-engine)
8. [Phân hệ Library & Data (SQLite)](#8-phân-hệ-library--data-sqlite)
9. [Phân hệ UI & Personalization (Renderer)](#9-phân-hệ-ui--personalization-renderer)
10. [Phân hệ Codec Engine (cô lập)](#10-phân-hệ-codec-engine-cô-lập)
11. [Phân hệ DoReMi Connect (Server/Client — Phase 6)](#11-phân-hệ-doremi-connect-serverclient--phase-6)
12. [Bảo mật](#12-bảo-mật)
13. [Lịch sử phát triển từ giai đoạn đầu đến nay](#13-lịch-sử-phát-triển-từ-giai-đoạn-đầu-đến-nay)
14. [Quyết định kỹ thuật (ADR) quan trọng](#14-quyết-định-kỹ-thuật-adr-quan-trọng)
15. [Kiểm thử, QA & phát hành](#15-kiểm-thử-qa--phát-hành)
16. [Vấn đề đã biết, giới hạn & cấm regression](#16-vấn-đề-đã-biết-giới-hạn--cấm-regression)
17. [Việc tiếp theo & lộ trình](#17-việc-tiếp-theo--lộ-trình)
18. [Cẩm nang thao tác cho AI (recipes)](#18-cẩm-nang-thao-tác-cho-ai-recipes)
19. [Bẫy thường gặp & độ lệch tài liệu](#19-bẫy-thường-gặp--độ-lệch-tài-liệu)
20. [Bảng tra cứu nhanh tài liệu](#20-bảng-tra-cứu-nhanh-tài-liệu)

---

## 0. TL;DR — 60 giây cho AI mới

- **DoReMi** = trình phát nhạc lossless **cá nhân, offline, Windows** (Electron + React + TypeScript + SQLite). Tác giả: `kamisamao`. Ngôn ngữ UI & tài liệu: **tiếng Việt**.
- **Music Player First**: phát nhạc ổn định (P0) > chất lượng âm thanh (P1) > UI cá nhân hóa (P2) > Library (P3) > nguồn nhạc/Server (P4) > Codec infra (P5) > Audio tools (P6).
- Đã hoàn thành: Core player, Library SQLite, UI Editorial/Focus Vinyl, Codec Engine cô lập, bản Personal RC, và **DoReMi Connect** (máy Host chia sẻ thư viện cho Client qua LAN TLS-pinned hoặc Internet qua Tailscale Funnel), kèm Smart Connection, quản lý tài nguyên & nguồn điện.
- **Tiến độ**: Mục tiêu cốt lõi Phase 6.1–6.5 đạt 16/16 trên RC9 UAT-fix gốc. RC9 UAT-fix.3 đã có xác nhận tổng thể. Theo dõi xác minh và UAT ứng viên Phase 6.6 tại [báo cáo](docs/phase-6/PHASE_6.6_REPORT.md).
- **5 mục UI-BACKLOG-01..05** dành cho Phase 7 — **không được tự ý sửa sớm**.
- **Codex Only**: Codex là Single Writer. Triển khai, chạy test mục tiêu, tự review, kiểm tra diff và nghiệm thu theo `AGENTS.md` §7. Lịch sử review giữ nguyên. Antigravity cần phê duyệt riêng.
- Trước mỗi tác vụ: đọc `AGENTS.md` → `.ai-context/CURRENT_STATE.md` → `.ai-context/NEXT_TASK.md` (và `.ai-context/ROADMAP.md` khi lập kế hoạch). Sau tác vụ: cập nhật `.ai-context/*` bị ảnh hưởng. **Không** `git reset --hard` / `git clean`.
- Test chuẩn: `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:electron` (`237/237` trên 56 tệp test). Trên Windows dùng `npm.cmd` (PowerShell).

---

## 1. Danh tính & triết lý sản phẩm

| Thuộc tính | Giá trị |
|---|---|
| Tên sản phẩm | **DoReMi** (`productName` trong `electron-builder.yml`) |
| Tên package | `lossless-player` (giữ vì tương thích) |
| `appId` | `com.losslessplayer.desktop` |
| Thư mục dữ liệu | `%APPDATA%\Lossless Player` (tên legacy được **giữ cố định** qua `src/main/utils/user-data-path.ts` — không được đổi, nếu đổi sẽ mất thư viện người dùng) |
| Nền tảng | Windows 10/11 x64. Phần cứng mục tiêu: laptop CPU dòng U, 8 GB RAM, iGPU, hay chạy pin |
| Mô hình | Miễn phí, không quảng cáo, không tài khoản, không telemetry, không cloud bắt buộc |

**Tuyên ngôn**: *Music is the priority · Technology is the foundation · Personalization is the identity · Simplicity is the experience · Performance is the discipline.*

**DoReMi LÀ**: trình phát nhạc cá nhân gọn, ổn định, trung thực về âm thanh, đẹp, nhẹ.
**DoReMi KHÔNG PHẢI**: DAW, phần mềm convert gắn nút Play, hay bảng điều khiển kỹ thuật rối mắt.

Hiến pháp đầy đủ: [`DOREMI_CORE_PRINCIPLES.md`](./DOREMI_CORE_PRINCIPLES.md) (315 dòng — bắt buộc đối chiếu khi thêm tính năng).

---

## 2. Luật bất biến (phải tuân thủ tuyệt đối)

### 2.1. Thang ưu tiên & quy tắc xung đột
| Mức | Trụ cột | Ý nghĩa thực tế |
|---|---|---|
| P0 | Playback Stability | Không giật, treo, crash, rớt tiếng; không phụ thuộc Codec Pack/FFmpeg/Server |
| P1 | Audio Quality | Giữ nguyên bit depth / sample rate / kênh; **không** auto resample/normalize/EQ; **không** nhãn `Bit-Perfect`/`verified-lossless` giả |
| P2 | Personalization & UI | Giữ bản sắc Home, Editorial Gallery 7 thẻ, Mini Player, Now Playing, Themes, Fonts, Profile; đổi theme/font **không được** restart bài hay mất Queue |
| P3 | Library | SQLite cục bộ, tìm kiếm tiếng Việt có/không dấu |
| P4 | Music Sources | Local First; Server là opt-in |
| P5 | Codec Infrastructure | Lazy init, `concurrency = 1` mặc định |
| P6 | Optional Tools | Converter/Analyzer chỉ chạy khi người dùng bấm |

**Xung đột** → tầng thấp phải nhường/trì hoãn/cô lập. Lỗi ở P5–P6 không được ảnh hưởng P0–P3.

### 2.2. Minh bạch 4 tầng tín hiệu
Source (file gốc) → Decoded (PCM) → Post-DSP (EQ/Volume/Fade nếu bật) → Device Output. Không đánh tráo thông số giữa các tầng khi hiển thị.

### 2.3. Feature Creep Gate (9 câu hỏi trước khi thêm tính năng)
Phục vụ nghe nhạc? Ảnh hưởng P0? P1? Rối P2? Tốn tài nguyên khi chỉ nghe nhạc? Chạy mượt laptop U/8GB? Ép Internet/đăng nhập? Lỗi thì player còn chạy 100%? Đã cô lập + Progressive Disclosure (Basic/Advanced/Troubleshooting)? → Vi phạm P0–P2 mà không cô lập được ⇒ **từ chối/điều chỉnh**.

### 2.4. Protected Areas (chỉ sửa khi có yêu cầu rõ ràng + test hồi quy)
- **Playback**: `src/renderer/src/player/audio-engine.ts`, `src/renderer/src/player/audio-dsp.ts`, `src/renderer/src/stores/player-store.ts`, `src/main/services/audio-protocol.ts`, `src/main/services/audio-stream-handler.ts`, `src/main/services/alac-decoder.ts`.
- **UI & Personalization**: `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `gallery-motion.ts`, `HomeEditorialTypography.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `theme-presets.ts`, `ui-store.ts`.
- **Data**: `src/main/database/migrations.ts`, mọi repository trong `src/main/database/*`, `library-service.ts`, `profile-service.ts`, `statistics-service.ts`.

### 2.5. Trung thực báo cáo
- Chỉ ghi `PASSED` cho test **thực sự đã chạy sau lần sửa code cuối**.
- Không sửa assertion của test đang fail để "làm xanh" khi chưa rõ nguyên nhân.
- Tách rõ: kiểm chứng tự động / sandbox vs `PENDING_PHYSICAL_UAT` trên máy thật.
- Không tạo binary giả, checksum giả, không tuyên bố đóng gói thành công khi chưa chạy.

### 2.6. Dữ liệu cấm ghi vào `.ai-context/`
Secret, token, đường dẫn cá nhân, dữ liệu nhạc thật. (Lưu ý: repo có file `.env` — **không đọc/không sao chép nội dung** vào tài liệu.)

---

## 3. Hệ thống trí nhớ AI & quy trình làm việc

### 3.1. Các file trí nhớ (`.ai-context/`) — chỉ phục vụ phát triển, app **không** đọc khi chạy
| File | Vai trò | Khi nào đọc |
|---|---|---|
| `AGENTS.md` (root) | Entry point, luật, Protected Areas, UI backlog | Mọi tác vụ |
| `CURRENT_STATE.md` | Bộ nhớ ngắn hạn: phase hiện tại, phiên bản, kết quả test mới nhất | Mọi tác vụ |
| `NEXT_TASK.md` | Việc kế tiếp, checkpoint khôi phục, task `IN_PROGRESS` | Mọi tác vụ |
| `FILE_INDEX.md` | Bản đồ file nguồn theo phân hệ | Khi cần tìm file |
| `ARCHITECTURE_MAP.md` | Phân loại `RUNTIME_ACTIVE` / `RUNTIME_OPT_IN` / `ISOLATED` / `PLANNED` | Khi sửa kiến trúc |
| `FEATURE_STATUS.md` | Bảng trạng thái từng tính năng (Backend/Runtime/UI/Test/UAT) | Khi đụng tính năng |
| `KNOWN_ISSUES.md` | Lỗi mở + lỗi đã sửa (cấm regression) | Khi debug |
| `DECISIONS.md` | ADR-001..050 | Khi đổi thiết kế |
| `TEST_MATRIX.md` | Nhóm test, lệnh, nguồn bằng chứng & độ tươi | Trước khi chạy test |
| `ROADMAP.md` | Lộ trình tổng thể sản phẩm & 8 giai đoạn Phase 6 (`6.1..6.8`) | Khi lập kế hoạch / chuyển phase |
| `PROJECT_CONTEXT.md` | Tổng quan ngắn gọn cho AI onboarding chọn lọc | Khi mới tiếp nhận dự án |
| `CHANGELOG.md` (.ai-context) | Lịch sử phase cũ (⚠️ dừng ở Phase 5.2) | Tham khảo — dùng `CHANGELOG.md` root thay thế |

Mỗi file có header chuẩn: `Last Updated`, `Last Verified Checkpoint`, `Verification Scope`, `Source References`, `Verification Status` — **giữ định dạng này khi cập nhật**.

### 3.2. Context Loading Protocol
1. **Level 1 (bắt buộc)**: `AGENTS.md` → `CURRENT_STATE.md` → `NEXT_TASK.md`.
2. **Level 2 (theo tác vụ)**: chỉ đọc phần liên quan trong các file Level 2 ở trên.
3. **Level 3 (chân lý)**: source code, shared types, IPC/preload contracts, callers, tests. Tài liệu mâu thuẫn code → **sửa tài liệu trước**.
4. **Level 4**: đọc rộng chỉ khi lỗi chưa rõ nguyên nhân / lỗi build / bảo mật / ảnh hưởng nhiều module.

### 3.3. Quy trình 8 bước
Đọc Level 1 → Xác định phạm vi & Protected Areas → Tra `FILE_INDEX.md` → Đọc source liên quan → Xác định dependency & caller → **Sửa tối thiểu đúng phạm vi** → Chạy test theo `TEST_MATRIX.md` → Cập nhật `.ai-context/*` bị ảnh hưởng.

### 3.4. Khôi phục sau gián đoạn (Cancelled / Quota Exceeded)
- **Trước khi làm**: ghi Task ID, phạm vi, file dự kiến sửa, trạng thái `IN_PROGRESS` vào `NEXT_TASK.md`.
- **Sau mỗi bước nhất quán**: lưu checkpoint vào `CURRENT_STATE.md` + `NEXT_TASK.md`.
- **Khi tiếp tục**: đọc Level 1, kiểm tra file thực tế trên đĩa, không làm lại phần đã xong.
- **Tuyệt đối không** chạy `git reset --hard` / `git clean`.
- Điểm khôi phục mã nguồn dạng thư mục: `backups/phase-6.4-pre-phase65-checkpoint/` (352 tệp, SHA-256 verified), `backups/phase-6.3-rc7-checkpoint/` (324 tệp), `backups/phase-6.2-rc6-checkpoint/`, `phase-6.1.3-rc5`, `phase-6.1.2-rc4`, `phase-6.1.1-rc3`, `phase-6.1`.
- Quy ước: **trước mỗi phase lớn tạo một thư mục backup checkpoint mới** + nhánh Git `feature/phase-x.y-...`.

### 3.5. Incremental Memory Update
Chỉ cập nhật file `.ai-context/*` thực sự thay đổi; không nhân bản nội dung; không tuyên bố `Passed` / giảm token khi chưa đo.

---

## 4. Tech stack, lệnh build/test, môi trường

### 4.1. Stack
| Lớp | Công nghệ |
|---|---|
| Shell | Electron `^45.4.1` (Node nội bộ `v24.22.3`) |
| UI | React `^19.0.1`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), `lucide-react`, `@fontsource/poppins` |
| Ngôn ngữ | TypeScript `^7.0.2` (`strict`, `noEmit` — `tsc` chỉ để typecheck) |
| Build | `electron-vite ^6`, Vite `^8.3` |
| DB | `better-sqlite3 ^13.2` (WAL, `foreign_keys = ON`) — native module, cần `electron-rebuild` |
| Metadata | `music-metadata ^12.8` |
| ALAC | `@mgz-dev/alac 0.1.1` (WASM) |
| QR | `qrcode ^1.5.4` (Host tạo) + `jsqr ^1.4.0` (Client đọc ảnh) |
| Test | Node built-in test runner qua `tsx` (không Jest/Vitest) |
| Đóng gói | `electron-builder ^26` (NSIS + Portable, `asar: true`, `asarUnpack: better-sqlite3`) |
| Prod deps | 9 trực tiếp (53 tổng prod), `0` CVE |

### 4.2. Scripts (`package.json`)
| Lệnh | Mục đích |
|---|---|
| `npm.cmd run dev` / `dev:electron` | Chạy dev Electron (`scripts/dev.mjs`, `ensure-electron.mjs`) |
| `npm.cmd run dev:ui` | Web Preview UI-only cổng 3000 (không có Desktop runtime — không hiển thị codec giả) |
| `npm.cmd run lint` | `tsc --noEmit` — phải **0 lỗi** |
| `npm.cmd run build` | `electron-vite build` + `scripts/verify-build.mjs` → `out/main`, `out/preload/index.cjs`, `out/renderer` |
| `npm.cmd run test` | Test bằng Node (có guard chống chạy nhầm Node ABI) |
| `npm.cmd run test:electron` | **Bộ test chuẩn**: 56 tệp chạy trong Electron-as-Node (cần FFmpeg trên PATH + Foobar2000 encoders cho test codec thật; thường phải chạy **ngoài sandbox**) |
| `npm.cmd run smoke:electron` | GUI smoke test |
| `npm.cmd run codecs:verify` | Kiểm tra manifest & license codec bundled |
| `npm.cmd run docs:sync [-- --check]` | Đồng bộ User Guide từ `src/shared/user-guide/*` sang `docs/USER_GUIDE.md` |
| `npm.cmd run doctor` | Chẩn đoán môi trường |
| `npm.cmd run rebuild:electron` | Rebuild `better-sqlite3` cho Electron ABI |
| `npm.cmd run dist` / `dist:nsis` / `dist:portable` | Đóng gói Windows |
| `npm.cmd audit --omit=dev --json` | Audit prod deps |

Script chuyên dụng: `scripts/benchmark-phase5x..65.ts`, `scripts/soak-phase65.ts`, `scripts/verify-windows-power-phase65.mjs`, `scripts/verify-packaged-rc9.mjs`, `scripts/run-electron-ts.mjs` (chạy `.ts` trong Electron). QA launcher 1-click: `qa/DoReMi-QA-{Launch,Performance,SmokeTest,SoakTest}.cmd`. Log benchmark: `qa/logs/*.json`.

### 4.3. Lưu ý môi trường
- Shell là **PowerShell** trên Windows → dùng `npm.cmd`, không dùng `&&` kiểu bash ở PowerShell cũ.
- `better-sqlite3` có ABI khác nhau giữa Node hệ thống và Electron → test DB chạy bằng `test:electron`.
- CI: `.github/workflows/build-windows.yml` (`workflow_dispatch`, build x64 + smoke `better-sqlite3`).

---

## 5. Cấu trúc thư mục repo

```text
g:\Source code DoReMi\
├── AGENTS.md                      # Entry point cho AI (luật)
├── AI_HANDOFF.md                  # (tài liệu này)
├── DOREMI_CORE_PRINCIPLES.md      # Hiến pháp phát triển
├── PHASE_6_HANDOFF.md             # Handoff cũ trước Phase 6 (lịch sử, baseline rc.2)
├── CHANGELOG.md / RELEASE_NOTES.md# Lịch sử phát hành chuẩn (rc.1 → rc.9)
├── README.md, SYSTEM_REQUIREMENTS.md, WINDOWS_INSTALLATION_GUIDE.md,
│   USER_DATA_AND_BACKUP.md, THIRD_PARTY_NOTICES.md
├── DOREMI_CODEC_*_STATUS.md, PHASE-4.5.1-IMPLEMENTATION-REPORT.md  # báo cáo lịch sử
├── .ai-context/                   # Trí nhớ AI (xem §3)
├── docs/
│   ├── USER_GUIDE.md              # Sinh tự động từ src/shared/user-guide (đừng sửa tay)
│   ├── phase-5.1/, phase-5.2/     # Báo cáo tối ưu & ổn định bản Personal
│   └── phase-6/                   # Kiến trúc/Report/UAT của từng sub-phase 6.1 → 6.5
├── src/
│   ├── main/                      # Tiến trình Main (Node/Electron)
│   │   ├── index.ts               # Bootstrap, khởi tạo service, powerMonitor, before-quit
│   │   ├── windows/main-window.ts # BrowserWindow hardened
│   │   ├── ipc/register-ipc.ts    # Đăng ký toàn bộ IPC handler (~50 KB)
│   │   ├── ipc/validators.ts
│   │   ├── database/              # connection, migrations (v1..v10), integrity, repositories
│   │   ├── services/              # library, scanner, metadata, artwork, lyrics, playlist,
│   │   │   │                      # profile, statistics, diagnostics, audio-protocol,
│   │   │   │                      # audio-stream-handler, alac-decoder, flac-stream-sanitizer
│   │   │   ├── codec/             # Codec Engine (ISOLATED, lazy chunk)
│   │   │   └── connect/           # DoReMi Connect (Host + Client), Phase 6
│   │   └── utils/                 # runtime-resilience, user-data-path, cli-audio-args
│   ├── preload/index.ts           # contextBridge → window.api (CJS sandboxed)
│   ├── renderer/src/              # React app
│   │   ├── app/App.tsx            # Router theo state (switch view), React.lazy pages
│   │   ├── pages/                 # Home, Library, NowPlaying, Server, Settings, Profile, ...
│   │   ├── components/            # MiniPlayer, Gallery, VinylTurntable, Queue, EQ, ...
│   │   ├── player/                # audio-engine, audio-dsp, playback-queue, playback-error
│   │   ├── stores/                # player-store, ui-store, library-store, connect-store(-core)
│   │   ├── features/              # about/, user-guide/
│   │   └── utils/                 # adaptive-artwork, gallery-motion, vinyl-*, vietnamese-search...
│   └── shared/                    # Dùng chung main/renderer
│       ├── contracts/             # channels.ts (IPC), media-protocol.ts, connect-*.ts
│       ├── types/                 # track, library, player, playlist, ipc, connect, codec-engine...
│       ├── utils/                 # smart-shuffle, lyrics-parser, replaygain, codec-registry...
│       └── user-guide/            # Nguồn nội dung User Guide (15 chương)
├── tests/                         # 56 tệp *.test.ts (+ helpers/)
├── scripts/                       # build/test/benchmark/soak/verify
├── qa/                            # Launcher .cmd + logs benchmark/soak
├── resources/                     # Tài nguyên đóng gói (codecs manifest, icon...)
├── release/                       # v1.0.0-rc.1 .. rc.9 (giữ tất cả, không xóa)
├── backups/                       # Checkpoint mã nguồn trước mỗi phase
└── out/                           # Output build (generated)
```

---

## 6. Kiến trúc runtime tổng thể

```mermaid
flowchart LR
  subgraph Renderer["Renderer (React, sandbox)"]
    UI["Pages / Components"] --> Stores["Stores: player / ui / library / connect"]
    Stores --> AE["AudioEngine + AudioDspGraph"]
    AE --> AudioEl["HTMLAudioElement"]
  end
  subgraph Preload["Preload (contextBridge)"]
    API["window.api.*"]
  end
  subgraph Main["Main (Node)"]
    IPC["register-ipc.ts"] --> Services["Library / Artwork / Lyrics / Profile / Stats"]
    Services --> DB[("SQLite v10")]
    Proto["lossless-media:// protocol"] --> Stream["audio-stream-handler / ALAC / FLAC sanitizer"]
    IPC --> Connect["ConnectHostService / ConnectClientService"]
    Connect --> Proto
    IPC -.lazy import.-> Codec["Codec Engine (ISOLATED)"]
  end
  Stores -- invoke --> API --> IPC
  AudioEl -- "lossless-media://track|remote-track" --> Proto
```

### 6.1. Ba tiến trình
1. **Main** (`src/main/index.ts`): Giữ `userData` legacy **trước** single-instance lock và `app.whenReady()`; đăng ký privileged scheme `lossless-media` (đồng bộ, trước ready); khởi tạo theo thứ tự `DiagnosticsService → ArtworkService → LyricsService → PlaylistService → ProfileService → StatisticsService → LibraryService → ConnectHostService → ConnectClientService`; gắn `powerMonitor` `suspend`/`resume` chuyển tiếp cho Host + Client; `registerIpcHandlers(...)`; `createMainWindow()`; `before-quit` → `connectHostService.dispose()` + `connectClientService.shutdown()` + WAL checkpoint.
2. **Preload** (`src/preload/index.ts` → `out/preload/index.cjs`): expose API typed qua `contextBridge`. Kiểu API trong `src/shared/types/ipc.ts` (các API chưa nối dùng `?` optional).
3. **Renderer** (`src/renderer/src`): SPA React; điều hướng bằng state trong `ui-store` (`home`, `library`, `album-detail`, `playlist-detail`, `artist-detail`, `now-playing`, `audio-lab`, `search`, `statistics`, `server`, `settings`, `profile`) — không dùng react-router. Hầu hết page là `React.lazy` (ServerPage là chunk lazy ~400 KB).

### 6.2. Hợp đồng IPC
- Tên kênh tập trung tại `src/shared/contracts/channels.ts` (~133 kênh; nhóm lớn nhất là `CONNECT_*`, kế đến Library/Codec/Profile).
- **Thêm IPC mới = sửa 4 nơi**: `channels.ts` → `src/shared/types/ipc.ts` (+ types liên quan) → `src/main/ipc/register-ipc.ts` (validate input!) → `src/preload/index.ts`. Sau đó gọi từ store renderer.
- Main đẩy sự kiện ngược (ví dụ `broadcastTrackStatusChanged`) qua `webContents.send`.

### 6.3. Giao thức media nội bộ `lossless-media://`
Định nghĩa ở `src/shared/contracts/media-protocol.ts`, xử lý ở `src/main/services/audio-protocol.ts`:
| Host | Ví dụ | Dùng cho |
|---|---|---|
| `track` | `lossless-media://track/<uuid>` | Phát file local (Range streaming) |
| `artwork` | `lossless-media://artwork/<uuid>?size=full\|thumb&v=<hash>` | Ảnh bìa cache offline |
| `profile` | `lossless-media://profile/avatar\|background\|font...` | Media cá nhân hóa |
| `playlist` | artwork playlist | Ảnh playlist |
| `remote-track` | `buildRemoteTrackMediaUrl(hostId, trackId)` | Phát nhạc từ Host xa (Client proxy qua Main) |
| `remote-artwork` | `buildRemoteArtworkMediaUrl(...)` | Ảnh bìa từ Host xa |

UUID được validate chặt (`TRACK_UUID_REGEX`). Định dạng bắt buộc: `.flac .mp3 .wav`; tùy chọn: `.m4a .aac .ogg .opus`.

---

## 7. Phân hệ Playback (Audio Engine)

**Trạng thái**: `RUNTIME_ACTIVE` · Protected.

- **`audio-engine.ts`** (renderer, ~63 KB): điều khiển `HTMLAudioElement`, chuyển bài, fade, Auto Next, Repeat (`off/one/all`, có `once/twice` từ Phase 3), Sleep Timer, ReplayGain (opt-in), xử lý lỗi phát (`playback-error.ts` với taxonomy gồm `ERR_REMOTE_*`), **`recoverCurrentTrackTransport`** (đổi transport giữa chừng bằng `?ho=<seq>` giữ vị trí/ý định Play-Pause — dùng cho handover Phase 6.4).
- **`audio-dsp.ts`** (`AudioDspGraph`): Web Audio graph; EQ 10-band Graphic + Parametric, Audio Lab presets — **chỉ hoạt động khi người dùng bật**.
- **`playback-queue.ts`** (`PlaybackQueueController`): Queue, Play Next / Add to Queue, **Album-aware Smart Shuffle** (`src/shared/utils/smart-shuffle.ts`, proportional spread `O(n log n)`, giảm cặp cùng album liên tiếp 18.6 → 0.0), **Auto Continue** (hết danh sách tự phát tiếp từ Local Library, mặc định ON, tôn trọng Auto Next OFF/Repeat/Sleep/Stop, cách ly Remote→Local).
- **`player-store.ts`**: state phát với selector chi tiết (tối ưu re-render Phase 5.1).
- **Main side**:
  - `audio-protocol.ts` + `audio-stream-handler.ts`: phục vụ Range `200/206/416`, chống path traversal.
  - `alac-decoder.ts`: ALAC trong M4A → giải mã WASM `@mgz-dev/alac` → WAV PCM bit-exact (16/24-bit, tới 192 kHz), lọc track không phải âm thanh (`hdlr !== 'soun'`), seek qua header WAV 44 byte.
  - `flac-stream-sanitizer.ts` (`FlacByteSource`): tạo header FLAC ảo cho file có ID3v2 đầu file / PICTURE hỏng mà **không sửa file trên đĩa**; kế hoạch khóa theo `sourceRevision`, trần `8 MB`, `invalidateFlacPlansByPrefix`.
- **Nguyên tắc**: phát qua Chromium media pipeline; không ép chuyển sang FFmpeg; không tự triển khai WASAPI Exclusive/ASIO/Gapless engine khi chưa có đặc tả.

---

## 8. Phân hệ Library & Data (SQLite)

**Trạng thái**: `RUNTIME_ACTIVE` · Protected.

### 8.1. Kết nối & toàn vẹn
- `connection.ts`: WAL, `foreign_keys = ON`, `wal_checkpoint(PASSIVE)` khi thoát.
- `integrity.ts`: `PRAGMA integrity_check` + `foreign_key_check` lúc khởi động; `createDatabaseSnapshotBackup()` (`db.backup()` an toàn với WAL); `restoreDatabaseBackupSafely()` (validate trước khi khôi phục).
- Migration luôn tạo backup tự động trước khi nâng cấp (`createSafeMigrationBackup()`).

### 8.2. Lịch sử schema (`migrations.ts`)
| v | Tên | Nội dung chính |
|---|---|---|
| 1 | `001_initial_library_schema` | tracks, albums/artists cơ bản |
| 2 | `002_stage3_artwork_lyrics_metadata_overrides` | artwork, lyrics, metadata override |
| 3 | `003_stage5_profile_preferences_stats` | profile, `app_preferences`, listening stats |
| 4 | `004_stage6_replaygain_watcher_backup` | ReplayGain, watcher, backup |
| 5 | `005_phase8_library_exclusions` | loại trừ file/thư mục |
| 6 | `006_phase3_library_sources_availability_metadata` | library roots, trạng thái missing/available |
| 7 | `007_phase3_playlists_favorites_and_demo_cleanup` | playlist, favorites, dọn demo |
| 8 | `008_phase451_track_metadata_version` | `metadata_version` để revalidate ALAC cũ |
| 9 | `009_phase61_connect_hybrid_server` | bảng Connect: thiết bị, host đã ghép, token hash, budget |
| 10 | `010_phase63_remote_https_access` | Remote HTTPS: quyền remote theo thiết bị, route sở hữu, token `r1.*` |

> **Không thay đổi khóa chính UUID** của `tracks`, `playlists`, `listening_sessions`. Thêm tính năng mới → migration tăng dần `v11+`, hoặc dùng `app_preferences` (key-value) nếu chỉ là cấu hình (Phase 6.5 làm vậy: `connect.host.power_policy`).

### 8.3. Repositories & Services
- Repositories (`src/main/database/`): `track`, `playlist`, `artwork`, `lyrics`, `metadata-override`, `exclusion`, `library-root`.
- `library-service.ts` (~64 KB): quét/rescan tăng dần (`VERIFY_CONCURRENCY = 16`), relink file bị di chuyển, revalidate metadata legacy, quản lý nguồn thư viện & file missing.
- `scanner-service.ts`, `metadata-service.ts` (`music-metadata` + override MP4/ALAC chính xác).
- `artwork-service.ts`: cache manifest (nhanh ~52× ở 50k track), thumb/full.
- `lyrics-service.ts`: **ưu tiên Custom > External `.lrc` > Embedded**; xử lý encoding CJK/Việt (`shared/utils/lyrics-encoding.ts`, `lyrics-parser.ts`).
- `profile-service.ts`: preferences, avatar/background/font tùy chỉnh, Auto Continue.
- `statistics-service.ts` + `shared/utils/statistics-engine.ts`: thống kê nghe.
- Tìm kiếm tiếng Việt có/không dấu: `renderer/src/utils/vietnamese-search.ts` (LRU 65,536).

---

## 9. Phân hệ UI & Personalization (Renderer)

**Trạng thái**: `RUNTIME_ACTIVE` · Protected (một phần).

- **Home** (`HomePage.tsx`) + **Giant Editorial Typography** (`HomeEditorialTypography.tsx`, `shared/utils/editorial-typography.ts`, hỗ trợ tiếng Việt/CJK).
- **Editorial Playlist Gallery 7 thẻ** (`EditorialPlaylistGallery.tsx` + `gallery-motion.ts`): chuyển động 2 chiều Next/Prev — bản sắc thị giác cốt lõi. Ngoài ra có `EditorialAlbumGallery.tsx`, `AlbumCoverflow.tsx`.
- **Now Playing** (`NowPlayingPage.tsx`, ~105 KB): 2 chế độ — *Dual-Tone Editorial* (Standard/Lyrics) và *Focus Vinyl* (radial minimalist, `VinylTurntable.tsx`, `focus-radial-layout.ts`, `vinyl-geometry.ts`, `vinyl-swap-controller.ts`, tonearm physics, lyrics radial nhiều dòng `FocusMinimalLyrics.tsx`). Màu thích ứng theo artwork (`adaptive-artwork.ts`, `dynamic-color.ts`).
- **Mini Player** (`MiniPlayer.tsx`), `PlaybackBar`, `PlaybackQueuePanel` (virtualized), `QueueDrawer`.
- **Sidebar** auto-hide trong Now Playing (hotspot 10px cạnh trái, `Alt+M`), `animation-policy.ts`.
- **Library** (`LibraryPage.tsx`): tabs, folder view, virtualized list, nút "Về đầu trang", "+ Tạo playlist", "Phát ngẫu nhiên".
- **Settings**: Themes (`theme-presets.ts`), fonts, Audio & Codecs, **Giới thiệu** (`AboutSection.tsx`) và **Hướng dẫn sử dụng** (`UserGuideSection.tsx`, 15 chương, tìm kiếm có/không dấu) — cả hai lazy.
- **Profile**, **Statistics**, **Audio Lab**, **Search**, **Server** (`ServerPage.tsx` ~139 KB — UI DoReMi Connect).
- `ui-store.ts` (~99 KB): state điều hướng, chế độ Now Playing, personalization, memoization. Protected.
- `AppErrorBoundary.tsx`: lỗi view không làm dừng MiniPlayer/âm thanh.
- **Progressive Disclosure**: không đưa chỉ báo kỹ thuật/codec lên Home, Mini Player, Now Playing; không thêm mục Sidebar riêng cho Audio Tools.

---

## 10. Phân hệ Codec Engine (cô lập)

**Trạng thái**: `ISOLATED` (backend hoàn chỉnh, nạp lười).

- File: `src/main/services/codec/{codec-manager, audio-processing-service, audio-analyzer, ffmpeg-capabilities, process-execution, resource-policy}.ts` + `src/shared/utils/{codec-registry, codec-command-builder}.ts` + `src/shared/types/codec-engine.ts`.
- Build ra chunk lazy riêng (`codec-manager` ~122 KB); **0 static import** từ Renderer hay hot path Audio/Connect. Chỉ khởi tạo khi người dùng mở khu vực Codec/Tools.
- Tính năng: quản lý Foobar2000 Free Encoder Pack (2026-03-13: `flac, lame, opusenc, oggenc2, qaac64, refalac64, fhgaacenc, mpcenc, wavpack, nsutil.dll`) + FFmpeg/FFprobe tùy chọn; Trust Policy; kiểm tra kiến trúc PE x64 + DLL; streaming SHA-256; `spawn` với `shell: false`; dọn cả cây tiến trình khi hủy; Resource Modes `Power Saving` (mặc định, `concurrency = 1`) / `Balanced` / `Performance`; phân tích trung thực (không gắn `verified-lossless` theo tên codec; WavPack hybrid; R128 vs LUFS).
- DI qua `process-execution.ts` (`CodecProcessAdapter`) để test cross-platform (`tests/helpers/cross-platform-codec-harness.ts`).
- Thiếu FFmpeg/Encoder Pack **không phải lỗi nghiêm trọng** — player vẫn chạy 100%.

---

## 11. Phân hệ DoReMi Connect (Server/Client — Phase 6)

**Trạng thái**: `RUNTIME_OPT_IN` — mặc định **TẮT**: `0` cổng mạng, `0` khóa chống ngủ, `0` timer nền khi không dùng.

### 11.1. Mô hình
- **Host** (máy có thư viện) chia sẻ thư viện **chỉ-đọc** và stream **byte gốc** (HTTP Range, không transcode) cho **Client** đã ghép nối.
- **Client** (Windows; tương lai Android single-APK) duyệt Remote Library trong `ServerPage`, phát qua `lossless-media://remote-track/...` → Main proxy request TLS-pinned tới Host → trả về `<audio>`.
- Hai transport:
  - **LAN Direct** (`lan-direct`): HTTPS tự ký, Client **pin SPKI SHA-256** của Host; khám phá qua mDNS `_doremi._tcp.local`.
  - **Remote HTTPS** (`remote-https`): qua **Tailscale Funnel** trên Host (cert CA công cộng); Client **không cần cài Tailscale/VPN**.

```mermaid
flowchart LR
  subgraph Client["Client (Windows)"]
    CA["<audio> lossless-media://remote-track"] --> CC["ConnectClientService"]
    CC --> SCM["SmartConnectionManager"]
  end
  subgraph Host["Host (Windows)"]
    LAN["LAN HTTPS server (self-signed, SPKI pinned)"] --> HS["ConnectHostService"]
    GW["RemoteGatewayService 127.0.0.1"] --> HS
    TS["Tailscale Funnel /doremi-connect"] --> GW
    HS --> LIB[("Library SQLite")]
  end
  SCM -- "LAN Direct (mDNS + TLS pin)" --> LAN
  SCM -- "Remote HTTPS (public CA)" --> TS
```

### 11.2. Bản đồ file `src/main/services/connect/`
| File | Vai trò |
|---|---|
| `host-service.ts` (~71 KB) | `ConnectHostService`: vòng đời `STOPPED → STANDBY → ACTIVE`, HTTP routes, `libraryViewCache` theo `stateToken`, `inflightArtwork`, lyrics cache (`mtimeMs`), timer quét luồng tự tắt, tích hợp Power/Resource |
| `connect-client.ts` (~124 KB) | `ConnectClientService`: ghép nối, gọi API, proxy stream, `ScopedHttpsAgentPool`, `inflightTrackMeta`, `remoteLyricsCache`, xử lý suspend/resume |
| `smart-connection-manager.ts` | Chọn transport tự động, máy trạng thái 19 trạng thái, handover |
| `network-monitor.ts` | `NetworkChangeMonitor` — tắt hoàn toàn khi rảnh |
| `lan-discovery-service.ts`, `network-interfaces.ts`, `lan-direct-provider.ts` | mDNS & LAN provider |
| `device-auth-service.ts` (~44 KB) | Thiết bị, lời mời, token, rate limit, revocation, `touchDeviceActivityThrottled` (30s), `deviceAuthCache` (10s) |
| `host-identity-service.ts`, `x509-cert.ts` | Khóa ECDSA P-256 / cert tự ký; giải phóng private key khi `STOPPED` |
| `secret-storage.ts` | Lưu bí mật bằng DPAPI `safeStorage`; **fail-closed** (không fallback file trong GUI) |
| `connect-repository.ts` | Truy cập bảng Connect + `app_preferences`, `getLibraryStateToken()` |
| `audio-streaming-service.ts` | Stream Range từ Host, `ETag` + `X-DoReMi-Source-Revision` (`<size>:<mtimeMs>`) |
| `remote-alac-decoder.ts` | `RemoteAlacStreamManager`: chỉ fetch `moov` (hỗ trợ moov đầu/cuối), giải mã micro-window `mdat` (<512 KB) bằng WASM → WAV seekable; cửa sổ ≤6 MB / 3 chỉ mục, tự dọn 20s/60s |
| `filesystem-guard.ts` | Chống path traversal/symlink escape cho file phục vụ |
| `resource-budget.ts` | Ngân sách đồng thời theo thiết bị/toàn cục, lane `artwork` tách lane `default` |
| `remote-gateway-service.ts` | Gateway loopback `127.0.0.1` cho Funnel: allowlist method/path, chặn `/enrollment`, `/remote/provision`, `/auth/rotate-token`, `/admin`, `/diagnostics` (403), chặn path encode, xóa header giả mạo |
| `remote-trust.ts` | `RemoteEndpointDescriptorV1` có chữ ký + challenge `verify-host` |
| `tailscale-cli.ts`, `tailscale-funnel-provider.ts` | `SafeTailscaleCliExecutor` (`shell:false`, đường dẫn binary chính thức, chống injection, redaction); provider theo hợp đồng `RemoteTransportProvider` (thay thế được); chỉ gỡ route do DoReMi sở hữu (không bao giờ `tailscale funnel reset`) |
| `host-power-manager.ts` | Chính sách nguồn điện (Phase 6.5) |
| `resource-sampler.ts` | Lấy mẫu CPU/RAM theo yêu cầu (Phase 6.5) |

Hợp đồng chung: `src/shared/contracts/{connect-api, connect-pairing, connect-remote}.ts`, `src/shared/types/connect.ts`. Renderer: `stores/connect-store-core.ts` (+ `connect-store.ts`), `pages/ServerPage.tsx`.

### 11.3. HTTP API của Host (tiền tố `/api/v1`; qua Funnel nằm dưới mount `/doremi-connect`)
| Route | Ghi chú |
|---|---|
| `GET /capabilities` | Không xác thực, rate-limited |
| `POST /enrollment`, `/enrollment/requests/*` | Ghép nối bằng lời mời (chỉ LAN, bị chặn qua Remote Gateway) |
| `POST /auth/rotate-token`, `/auth/rotate-remote-token`, `/auth/disconnect` | Xoay vòng/thu hồi token |
| `POST /remote/provision` | Cấp quyền remote (chặn qua Gateway) |
| `POST /remote/verify-host` | Challenge-response chứng minh danh tính Host trước khi Client gửi token |
| `GET /library/summary`, `/library/tracks[/<id>]`, `/library/albums`, `/library/artists` | Duyệt thư viện (canonical sort `disc → track → filename → title → id`) |
| `GET /stream/<trackId>` | Range `200/206/416`, byte gốc |
| `GET /artwork/...` | Lane riêng |

### 11.4. Tiến hóa qua các sub-phase
- **6.1 Hybrid Server Core (`rc.3` nền)**: Host mặc định OFF, TLS SPKI Pinning, Single-Use Enrollment, Read-Only Library, Original-File Range Streaming, Windows Client, SQLite `v9`.
- **6.1.1 (`rc.3`)**: Smart Shuffle album-aware, Auto Continue, nút Phát ngẫu nhiên, sidebar auto-hide, sửa cắt chữ tiêu đề tiếng Việt, sắp xếp track album chuẩn.
- **6.1.2 (`rc.4`) — Khôi phục phát Remote**: sửa `429 CONCURRENCY_LIMIT` làm "đầu độc" `<audio>` bằng JSON (nâng budget 4→16/thiết bị, 12→48 toàn cục; tách lane artwork; semaphore artwork ≤4; retry 80/180 ms; chặn status ≥400 và Content-Type không phải audio); xây `RemoteAlacStreamManager`; tắt idle timeout socket sau khi có header (pause >10s không rớt); ReadableStream có backpressure; FLAC sanitizer cho nguồn remote; taxonomy `ERR_REMOTE_*`; Stream Traces + Copy Report.
- **6.1.3 (`rc.5`)**: `BUG-P613-01` — trạng thái tìm kiếm Remote Library chuyển vào `ConnectStore` (không mất khi rời ServerPage), cache thư viện không lọc, guard `libraryRequestSeq` + `hostId`.
- **6.2 (`rc.6`) — Bảo mật ghép nối**: QR offline `doremi-pair` v1 (≤2048 B, từ chối scheme nguy hiểm/prototype pollution/IP công cộng), vòng đời lời mời `ACTIVE | PENDING_APPROVAL | CONSUMED | EXPIRED | CANCELED | REJECTED`, rate-limit bounded (≤512 entries/map), chặn redirect 3xx, 0 byte ứng dụng khi SPKI mismatch, DPAPI fail-closed, `recentSecurityEvents` đã làm sạch. Threat model T01–T17: `docs/phase-6/PHASE_6.2_SECURITY_ARCHITECTURE.md`.
- **6.3 (`rc.7`) — Remote HTTPS**: `RemoteTransportProvider` + Tailscale Funnel (yêu cầu Tailscale ≥1.52, MagicDNS, HTTPS cert, ACL `funnel`), Gateway loopback, descriptor ký ECDSA P-256 + `verify-host`, token `r1.<deviceId>.<secret>` tách biệt LAN, quyền remote per-device mặc định OFF, grace xoay token 60s, tối đa 4 stream/thiết bị, SQLite `v10`. Không có fallback ngầm giữa transport ở 6.3.
- **6.4 (`rc.8`) — Smart Connection**: chế độ `automatic` (mặc định cho Host mới; ưu tiên LAN) / `lan-only` / `remote-only`; 19 trạng thái với `connectionGeneration` + `AbortController`; debounce mạng 800 ms, xác nhận LAN ổn định 2,500 ms, cooldown 15,000 ms (bỏ qua khi lỗi thật), ngưỡng lỗi 2 (`DEGRADED`), backoff `[500,1000,2000,4000,8000]` ms tối đa 6 lần rồi nghỉ ở `HOST_UNAVAILABLE`/`NETWORK_UNAVAILABLE` với 0 timer; mDNS rediscovery chỉ cập nhật địa chỉ sau khi verify SPKI + `hostId`; **Make-Before-Break** (Remote→LAN, drain 600 ms) và **Break-Before-Make** (LAN→Remote), giữ Queue/Shuffle/Repeat/Volume/EQ/ReplayGain/Lyrics/Stats.
- **6.5 (`rc.9`) — Tài nguyên & Nguồn điện** (chi tiết §11.5).

### 11.5. Phase 6.5 chi tiết (mới nhất)
- **`ScopedHttpsAgentPool`**: Keep-Alive cách ly theo `(hostId, transport, SPKI/origin, gen)`; `maxSockets = 6`, `maxFreeSockets = 2`, `keepAliveMsecs = 15000`; **verify lại SPKI trên cả socket tái sử dụng**; không đặt `agent.timeout` cứng (giữ stream pause >30s, `req.setTimeout(0)`); probe LAN chưa xác thực vẫn `agent: false`. Kết quả: LAN TCP −64.8% (108→38), TLS Remote −81.5% (108→20).
- **Giảm ghi SQLite**: `touchDeviceActivity` gom 30s/thiết bị (bỏ qua khi IP đổi), flush khi disconnect/stop/suspend; `deviceAuthCache` 10s xóa tức thì khi revoke/rotate/đổi quyền. Ghi −93.9% (165→10).
- **Vòng đời bộ nhớ**: private key rời RAM khi `STOPPED`; dedup artwork/lyrics in-flight; Tailscale status cache dương tính `ready` 5s (không cache lỗi để người dùng sửa xong thấy ngay); ALAC copy PCM độc lập.
- **`HostPowerManager`** (lưu `connect.host.power_policy` trong `app_preferences`):
  - `follow-system` — "Theo hệ thống" (mặc định)
  - `keep-awake-streaming` — "Giữ thức khi đang phát từ xa" (đệm 45s giữa các bài, nhả ngay khi thiết bị bị thu hồi)
  - `keep-awake-host-on` — "Giữ thức khi bật Host"
  - Dùng `powerSaveBlocker.start('prevent-app-suspension')` → màn hình vẫn tắt bình thường. Nhận biết `on-ac`/`on-battery`. Khi `resume`: kiểm tra lại Remote Access **fail-closed** (không tự mở lại Funnel ngầm).
  - **Từ chối Wake-on-LAN công cộng qua Internet** (không khả thi + rủi ro) — thay bằng chế độ giữ thức tường minh.
- **`HostResourceSampler`**: `ScopedHostResourceBreakdown` theo yêu cầu, 0 timer khi không subscribe, tách tiến trình DoReMi vs Tailscale (chỉ-đọc). IPC: `CONNECT_HOST_SET_POWER_POLICY`, `CONNECT_HOST_GET_RESOURCE_BREAKDOWN`. Backend sẵn cho `UI-BACKLOG-03`.
- UI ServerPage: bộ chọn chính sách nguồn tối thiểu, huy hiệu chống ngủ/pin; timer UI dừng khi cửa sổ ẩn (`visibilitychange`).

---

## 12. Bảo mật

- **Electron** (`main-window.ts`): `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, CSP.
- **IPC**: validate mọi input (`ipc/validators.ts`); UUID regex.
- **Tiến trình con**: `spawn({ shell: false })`, Trust Policy trước khi chạy binary, bounded stdout/stderr, timeout, dọn cây tiến trình.
- **Filesystem**: `fs.realpath` chống path traversal / symlink / junction escape (`path-utils.ts`, `filesystem-guard.ts`).
- **Mạng**: chống SSRF / DNS rebinding / redirect sang IP private; chặn 3xx; TLS pinning (LAN) / CA công cộng + `verify-host` (Remote); `rejectUnauthorized: true`.
- **Bí mật**: DPAPI `safeStorage`, fail-closed; token lưu dạng hash trên Host; diagnostics đã redaction.
- **Resilience** (`runtime-resilience.ts`): bắt `uncaughtException`, `unhandledRejection` (lọc `AbortError`), `render-process-gone` (cooldown 15s), `child-process-gone`; crash log xoay vòng ≤512 KB.
- Tài liệu: `docs/phase-5.2/PHASE_5.2C_SECURITY_PRIVACY_REPORT.md`, `docs/phase-6/PHASE_6.2_SECURITY_ARCHITECTURE.md`, `docs/phase-6/PHASE_6.3_SECURITY_REVIEW.md`.

---

## 13. Lịch sử phát triển từ giai đoạn đầu đến nay

> Lưu ý: dự án có **hai hệ đánh số phase** — hệ "Phase 01–09" (roadmap chính thức, số 2 chữ số) và hệ "Phase 1–7" (sub-phase triển khai thực tế). Ngoài ra có "Stage 3/5/6" và "Phase 8 Library Management" là **tên lịch sử** từ thời tiền-recovery, còn sót lại trong tên migration/test/type (`stage5.ts`, `005_phase8_...`). Không nhầm "Phase 8 lịch sử" với "Phase 08 Optimization" tương lai.

| Giai đoạn | Nội dung | Mốc / Kết quả |
|---|---|---|
| **Tiền-recovery** (Stage 3/5/6, Phase 8 lịch sử) | Bản prototype ban đầu: library, artwork/lyrics, profile/stats, ReplayGain, exclusions | Migrations v1–v5; commit `eeb62b0`, `e0e8544`, `e4d9daa` |
| **Phase 01** Recovery & Source Audit | Khôi phục & kiểm toán mã; cô lập Codec Engine khỏi runtime; API chưa nối để optional `?` | `DOREMI_CODEC_RECOVERY_STATUS.md` |
| **Phase 02** Music Player First | Thiết lập hiến pháp `DOREMI_CORE_PRINCIPLES.md` | Completed |
| **Phase 03A/03B** | Codec Manager bảo mật, Registry, Resource Modes, 20 hạng mục sửa codec, test codec | `DOREMI_CODEC_PHASE03_STATUS.md` |
| **Phase 03.5** | Hệ trí nhớ AI (`AGENTS.md`, `.ai-context/*`) | Completed |
| **Phase 1 (1A–1E)** Stabilization | Build ổn định, tương thích audio, Unicode diagnostics, đóng gói Windows | `PHASE-1-UAT-STABLE-BASELINE-20261125` |
| **Phase 2 (2A–2G)** | Unified Playback Controls, Shuffle, Repeat, Auto Next, Queue | Completed |
| **Phase 3 (3A–3L)** | Library Management, Playlists SQLite, toàn vẹn dữ liệu, Folder View, relink, Repeat once/twice | Migrations v6–v7 |
| **Phase 4 (4A–4N), 4.3, 4.4** | Adaptive Artwork, Dual-Tone Editorial Now Playing, Focus Vinyl radial, chuyển cảnh 2 chiều, typography Việt/CJK, True Shuffle, khôi phục Queue | UAT 4.4: 58 PASS |
| **Phase 4.5 / 4.5.1** | Ổn định Codec Engine, tích hợp Foobar2000, adapter cross-platform, ALAC metadata/24-bit, migration v8, build hardening | 173 PASS |
| **Phase 5.1 (A–G)** | Tối ưu khởi động & tài nguyên: React.lazy, artwork manifest cache, rescan tăng dần, selector store, LRU tìm kiếm | `docs/phase-5.1/*` |
| **Phase 5.2 (A–H)** → **`rc.1`** | Resilience, Error Boundary, DB integrity/backup, stress test, đóng gói RC | 185/185 PASS |
| **Phase 5.2.1** → **`rc.2`** | UI polish, Back-to-top, Tạo playlist, Unified Focus layout, About, User Guide offline 15 chương | 189 PASS; `PHASE_6_HANDOFF.md` |
| **Phase 6.1** | Personal Hybrid Server Core (LAN), migration v9 | |
| **Phase 6.1.1** → **`rc.3`** | Smart Shuffle, Auto Continue, fix typography & album order | |
| **Phase 6.1.2** → **`rc.4`** | Khôi phục phát Remote đa định dạng, Remote ALAC | |
| **Phase 6.1.3** → **`rc.5`** | Ổn định trạng thái tìm kiếm Remote | UI-BACKLOG-01/02 được ghi nhận |
| **Phase 6.2** → **`rc.6`** | Ghép nối QR, bảo mật thiết bị | ADR-045 |
| **Phase 6.3** → **`rc.7`** | Remote HTTPS qua Tailscale Funnel, migration v10 | ADR-046; UI-BACKLOG-03..05 |
| **Phase 6.4** → **`rc.8`** | Smart Connection Manager & handover | ADR-047 |
| **Phase 6.5** → **`rc.9`** ✅ | Tài nguyên, nguồn điện, sampler | ADR-048; **232/232 PASS** |

Lịch sử Git rất thưa (commit gộp lớn: `b5f3cb7` = rc.2, `bc8e4c3` = rc.9) — **lịch sử chi tiết nằm ở `CHANGELOG.md` root và `docs/phase-*`**, không phải Git log.

---

## 14. Quyết định kỹ thuật (ADR) quan trọng

| ADR | Tóm tắt |
|---|---|
| 001..044 | Music Player First, Offline First, SQLite WAL, Runtime Resilience, Codec Isolation, Hybrid Server Core, Smart Shuffle, Auto Continue, Remote HTTP Lane Isolation, Range ALAC WASM, Store-Owned Remote Search |
| 045 (6.2) | QR offline versioned, fail-closed secret, rate limit bounded, token rotation |
| 046 (6.3) | `RemoteTransportProvider` thay thế được, Gateway `127.0.0.1`, challenge ECDSA P-256, token `r1.*` tách biệt, SQLite v10 |
| 047 (6.4) | `SmartConnectionManager` cô lập, monitor tắt khi rảnh, mDNS chống spoof, handover 2 chiến lược |
| 048 (6.5) | Keep-Alive pool cách ly + verify lại SPKI, throttle SQLite, buffer ALAC độc lập, `prevent-app-suspension`, resume fail-closed, **từ chối WoL công cộng** |
| 049 (Workflow, lịch sử) | Quy trình đa-AI trước khi chuyển sang Codex Only. Chính sách hiện hành tại `AGENTS.md` §7. |
| 050 (6.5 UAT-fix) | `upstreamMountBehavior = 'strip-prefix'` cho Tailscale Funnel + kiểm tra raw pathname trước `new URL()`, tự kiểm tra sẵn sàng 2 tầng qua DNS công cộng (chặn MagicDNS CGNAT/ULA), `parseServeConfigPortsStrict`, `TextEncoder` UTF-8 trên sandboxed Renderer, khóa epoch/action trên `ConnectStore` & idempotent `READY` |

Chi tiết: [`.ai-context/DECISIONS.md`](./.ai-context/DECISIONS.md). Muốn đi ngược một ADR → phải có yêu cầu người dùng + ghi ADR mới.

---

## 15. Kiểm thử, QA & phát hành

### 15.1. Kết quả mới nhất (`v1.0.0-rc.9` / `release/v1.0.0-rc.9-uat-fix/`, Windows 11 x64)
| Nhóm | Kết quả |
|---|---|
| `audit --omit=dev` | `0` lỗ hổng / `53` prod deps (`PREVIOUSLY_VERIFIED`) |
| `docs:sync --check`, `codecs:verify`, `lint`, `build` | PASS (`0` lỗi TS; `main 838.87 kB` + codec lazy `122.05 kB`; `preload 19.66 kB`; renderer `677.38 kB` + `ServerPage` lazy `403.02 kB`) |
| `test:electron` (56 tệp, gồm `phase65-physical-uat-regressions.test.ts`) | **`237 PASS / 0 FAIL / 0 SKIP`** (`~20.1 s`, `PREVIOUSLY_VERIFIED` khớp snapshot cuối) |
| Benchmark tài nguyên 25 kịch bản (`qa/logs/phase65-benchmark-after.json`) | **`25 / 25 PASS`** (`VERIFIED_CURRENT_TASK`: LAN TCP `-64.8%`, Remote TLS `-80.6%`, SQLite writes `-93.9%`, `arrayBuffersMb = 0`) |
| Soak `118.93 s` (pause `31.5 s`) & probe `powerSaveBlocker` | PASS (`0` lỗi, `rssEnd = 94.64 MB`, `PREVIOUSLY_VERIFIED`) |
| Packaged smoke + 2-boot functional (`release/v1.0.0-rc.9-uat-fix/win-unpacked/DoReMi.exe`) | PASS (gồm dán Pairing Payload `2048 B`/`2049 B` trên Renderer sandbox không có `Buffer`) |
| **Physical UAT trên 2 máy Windows vật lý (`USER_CONFIRMED_PHYSICAL_UAT`)** | **`16 / 16 PASS`** (6.2 `2/2`, 6.3 `7/7` qua Hotspot 4G/5G tắt Tailscale trên Client, 6.4 `4/4` bàn giao hai chiều, 6.5 `3/3` giữ thức + Sleep/Resume + dọn Funnel) |

### 15.2. Danh mục test (`tests/`)
Core: `audio-engine`, `audio-protocol`, `database`, `library-service`, `metadata-*`, `lyrics-service`, `artwork-service`, `flac-sanitizer`, `path-utils`, `user-data-path`, `vietnamese-search`, `diagnostics-unicode`.
UI logic: `gallery-motion`, `dynamic-color`, `editorial-typography`, `vinyl-geometry`, `vinyl-swap-controller`, `volume-slider`, `circular-progress`.
Phase: `phase2-*`, `phase3-*`, `phase4-*`, `phase43/44/451-*`, `phase52-*`, `phase521-*`, `phase61*`, `phase612/613-*`, `phase62-*`, `phase63-*`, `phase64-*`, `phase65-*`, `phase7-audio-dsp`, `phase7-m4a-alac`, `stage5-*`.
Codec: `codec-analyzer`, `codec-conversion`, `codec-manager`, `codec-phase45-integration`, `codec-real-integration`, `codec-resource-policy`.

> ⚠️ `phase7-*.test.ts` là tên lịch sử (DSP/ALAC), **không phải** Phase 07 tương lai.

### 15.3. Phát hành
- Mỗi RC ở thư mục riêng `release/v1.0.0-rc.N/` gồm `Portable EXE`, `Portable ZIP`, `NSIS Setup`, `win-unpacked/DoReMi.exe`, `SHA256SUMS.txt`. **Giữ nguyên các bản cũ.**
- Quy trình RC mới: bump `package.json` + `package-lock.json` → `docs:sync` (User Guide hiển thị version) → lint/build/test → `electron-builder` → smoke packaged → `SHA256SUMS.txt` → cập nhật `CHANGELOG.md`, `RELEASE_NOTES.md`, `README.md`, `.ai-context/*` → tạo backup checkpoint.
- Mỗi sub-phase sinh bộ tài liệu chuẩn trong `docs/phase-6/`: `*_ARCHITECTURE.md`, `*_REPORT.md`, `*_WINDOWS_UAT.md` (+ benchmark/security nếu có). Giữ quy ước này.

---

## 16. Vấn đề đã biết, giới hạn & cấm regression

### 16.1. Giới hạn & hạng mục đang hoãn
| ID | Mô tả | Trạng thái |
|---|---|---|
| `EXT-P65-EXTENDED-CHECKS` | Các bài kiểm tra thủ công mở rộng ngoài 16 mục cốt lõi (negative security thủ công ngoài Internet, `powercfg /requests` Admin chi tiết, soak nhiều giờ ngoài Internet, các codec ngoài FLAC qua 4G/5G thật) | `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE` |
| `OBS-UAT-002` | Xung đột cổng `48620` (`EADDRINUSE`) khi chạy song song bản đóng gói `DoReMi.exe` và `npm run dev` | `ENVIRONMENT_ISSUE` (gợi ý UX ở 7.4) |
| `OBS-UAT-004` | `HOST_IDENTITY_MISMATCH` sau khi chứng chỉ Host thay đổi (khắc phục bằng ghép nối lại có cấp quyền) | `EXPECTED_SECURITY_BEHAVIOR` |
| `ISS-P65-PUBLIC-WOL` | Không đánh thức được máy đã Sleep từ Internet | By design |
| `ISS-P63-RELAY-BANDWIDTH` | Funnel gói free giới hạn băng thông relay, tốn data di động | By design (cảnh báo User Guide ch.13; tối ưu ở 6.6) |
| `OBS-51-01`, `ISS-OPEN-03/07`, `ISS-P61-FIREWALL-LAN` | Quan sát Library, codec manifest, preflight test, firewall Private Network cho mDNS | Mitigated |
| `UI-BACKLOG-01..05` | Xem §17.3 | Deferred Phase 7 |

### 16.2. Đã sửa — **CẤM regression**
- `BUG-UAT-006` (Tailscale Funnel `strip-prefix` 404 + raw pathname check) · `BUG-UAT-007` (Public-DNS readiness probe, `parseServeConfigPortsStrict`, strict route ownership) · `BUG-UAT-003` (`TextEncoder` UTF-8 trên sandboxed Renderer) · `BUG-UAT-001` (silent poll, `hostSnapshotEpoch`, action lock, idempotent `READY`, `RemoteShutdownReason`, awaited `before-quit`) · `UAT-005` (xác nhận đồng bộ Remote descriptor qua LAN).
- `P65-TLS-SQLITE-CHURN` (agent:false + ghi SQLite mỗi Range) · `P65-AUTO-ENROLL-CACHE`.
- `P64-MDNS-SPOOF-DOS` · `P64-MBB-STREAM-DRAIN`.
- `P63-ROTATE-GRACE` · `BUG-P613-01` (search state) · `P0-612-*` (429 JSON poisoning, Remote ALAC, socket timeout khi pause).
- Phase 5.2: clamping virtualization; Phase 6.1.1: `BUG-01` cắt dấu tiếng Việt, `BUG-02` thứ tự track album.

Nguồn: [`.ai-context/KNOWN_ISSUES.md`](./.ai-context/KNOWN_ISSUES.md), [`docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md`](./docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md).

---

## 17. Việc tiếp theo & lộ trình

### 17.1. Phase 6.6 — Intelligent Playback Buffering
- Toàn bộ mục tiêu cốt lõi **Phase 6.1–6.5** đã vượt Physical UAT trên 2 máy Windows (`16/16 PASS` trên `release/v1.0.0-rc.9-uat-fix/`).
- Kế hoạch chính thức 24 mục cho **Phase 6.6 — Intelligent Playback Buffering** đã sẵn sàng tại [`docs/phase-6/PHASE_6.6_PLAN.md`](./docs/phase-6/PHASE_6.6_PLAN.md).
- Chủ dự án đã xác nhận gate `.3`. [Báo cáo](docs/phase-6/PHASE_6.6_REPORT.md) ghi Option B, kết quả tự động và artifact. [Checklist Windows](docs/phase-6/PHASE_6.6_WINDOWS_UAT.md) dành cho ứng viên mới.

### 17.2. Lộ trình sau đó (theo [`.ai-context/ROADMAP.md`](./.ai-context/ROADMAP.md) — cần chủ dự án xác nhận từng bước)
- **Phase 6.7 & 6.8** — `UNCONFIRMED` trong `ROADMAP.md` (chưa khôi phục tên gốc; giả thuyết định hướng: Single-APK Android Client & Cross-platform Integration/Stabilization — không tự triển khai khi chưa có xác nhận).
- **Phase 07** — Advanced Listening Experience + **UI Fix phases 7.2 / 7.3 / 7.4**.
- **Phase 08** — Comprehensive Optimization · **Phase 09** — Final Release (`v1.0.0` stable).

### 17.3. Deferred UI Backlog (không triển khai trước phase đích)
| ID | Phase đích | Nội dung | File dự kiến |
|---|---|---|---|
| `UI-BACKLOG-01` | 7.3 | Client Vinyl Rotation Bug. Nhạc từ Host vẫn phát nhưng đĩa trên Client đứng yên. Đĩa cần quay khi phát và dừng khi Pause/Stop. Nguyên nhân `NOT_CONFIRMED`. | `NowPlayingPage.tsx`, `VinylTurntable.tsx` |
| `UI-BACKLOG-02` | 7.2 | Thư viện chính hợp nhất nguồn **All / Local / Remote Server Sources**, dùng chung search/Album/Artist/Playlist/Queue, **không chép file remote vào SQLite cục bộ** | `LibraryPage.tsx`, `connect-store-core.ts`, `ui-store.ts` |
| `UI-BACKLOG-03` | 7.4 | Đồng hồ tài nguyên Host nhẹ (CPU, RAM, upload, số Client; tách local/LAN/Remote) — **backend `HostResourceSampler` đã xong** | `ServerPage.tsx`, `resource-sampler.ts` |
| `UI-BACKLOG-04` | 7.4 | Thiết kế lại Server UI tối giản, chi tiết kỹ thuật vào **Nâng cao** | `ServerPage.tsx` |
| `UI-BACKLOG-05` | 7.3 | Điều tra lyrics: `Love Option` unsynced (Host & Client) vs `DNA` synced & `Love Option Instrumental`; giữ ưu tiên Custom > LRC > Embedded | `lyrics-service.ts`, `lyrics-parser.ts`, `lyrics-encoding.ts` |

---

## 18. Cẩm nang thao tác cho AI (recipes)

**A. Bắt đầu phiên mới**
1. Đọc `AGENTS.md`, `CURRENT_STATE.md`, `NEXT_TASK.md`.
2. `git status` + `git branch` để biết nhánh và file đang dở (không reset/clean).
3. Nếu `NEXT_TASK.md` có task `IN_PROGRESS` → kiểm tra trên đĩa phần nào đã xong rồi tiếp tục.

**B. Sửa một lỗi**
1. Ghi Task ID + phạm vi + file dự kiến + `IN_PROGRESS` vào `NEXT_TASK.md`.
2. Kiểm tra file có thuộc Protected Areas không → nếu có, cần yêu cầu rõ ràng + test hồi quy.
3. Tìm test liên quan trong `tests/` → viết test tái hiện lỗi trước nếu được.
4. Sửa tối thiểu → `npm.cmd run lint` → test mục tiêu → `npm.cmd run test:electron` toàn bộ → `npm.cmd run build`.
5. Cập nhật `KNOWN_ISSUES.md` (chuyển sang mục đã sửa), `CURRENT_STATE.md`, `TEST_MATRIX.md`, `FEATURE_STATUS.md` nếu cần.

**C. Thêm IPC / tính năng Main↔Renderer**
`channels.ts` → `shared/types/ipc.ts` (+ types) → handler trong `register-ipc.ts` (validate) → `preload/index.ts` → store renderer → UI. Nếu thuộc Connect: đảm bảo vẫn opt-in, 0 timer khi tắt.

**D. Thay đổi schema DB**
Thêm migration `v11` mới trong `migrations.ts` (không sửa migration cũ), giữ backup trước migrate, cập nhật `tests/database.test.ts` (số version) + test migration nâng cấp từ v10, cập nhật tài liệu. Nếu chỉ là cấu hình → dùng `app_preferences`.

**E. Sửa User Guide**
Sửa `src/shared/user-guide/guide-content.ts` → `npm.cmd run docs:sync` → **không** sửa tay `docs/USER_GUIDE.md`; `docs:sync -- --check` phải PASS.

**F. Làm việc với Connect**
- Không phá ranh giới: LAN token ≠ `r1.*`; không gửi token trước `verify-host`/SPKI pin; không fallback transport ngầm ngoài logic `SmartConnectionManager`; không mở route nhạy cảm qua Gateway; không gọi `tailscale funnel reset`.
- Stream phải chịu được pause dài (không đặt timeout cứng sau khi có header).
- Mọi status ≥400 / Content-Type không phải audio không được tới `<audio>`.

**G. Kết thúc phiên**
Cập nhật checkpoint vào `CURRENT_STATE.md` + `NEXT_TASK.md` (Last Updated, Checkpoint ID dạng `PHASE-X.Y-<TÊN>-<YYYYMMDD>`, Verification Status trung thực).

---

## 19. Bẫy thường gặp & độ lệch tài liệu

1. **`.ai-context/PROJECT_CONTEXT.md` và `.ai-context/ROADMAP.md` đã được đồng bộ tinh gọn**: `ROADMAP.md` giữ lộ trình dài hạn (trong đó 6.7/6.8 đang `UNCONFIRMED`), còn trạng thái sống/số liệu test luôn xem ở `CURRENT_STATE.md` + `TEST_MATRIX.md`.
2. **`.ai-context/CHANGELOG.md` dừng ở Phase 5.2** → dùng `CHANGELOG.md` root.
3. **`PHASE_6_HANDOFF.md`** là tài liệu trước Phase 6 (nói "chưa có server/socket") — **đã lỗi thời về trạng thái**, chỉ còn giá trị về nguyên tắc ranh giới.
4. **`DOREMI_CORE_PRINCIPLES.md` §9, §14** mô tả trạng thái cũ (Server "chưa triển khai", test 38/38, `database.test.ts` 4 vs 5). Nguyên tắc vẫn hiệu lực; trạng thái thì xem `.ai-context`.
5. **Trùng tên phase**: `phase7-*.test.ts`, `005_phase8_*`, `stage5/6` là tên lịch sử.
6. **Tên `Lossless Player`** trong `userData`/`appId` là cố ý — không "sửa cho đẹp".
7. **Test codec thật** cần FFmpeg trên `PATH` + Foobar2000 encoder; thiếu sẽ SKIP/FAIL môi trường, không phải lỗi code. `test:electron` thường cần chạy ngoài sandbox.
8. **`better-sqlite3` ABI**: lỗi `NODE_MODULE_VERSION` → `npm.cmd run rebuild:electron`, chạy test bằng `test:electron`.
9. **Web Preview (`dev:ui`)** không có `window.api` thật — đừng kết luận lỗi Desktop từ Web Preview.
10. **File rất lớn** (`connect-client.ts` 124 KB, `ServerPage.tsx` 139 KB, `codec-manager.ts` 114 KB, `NowPlayingPage.tsx` 105 KB, `ui-store.ts` 99 KB): đọc theo vùng, tìm symbol bằng search thay vì đọc toàn bộ.
11. **Không xóa** `release/v1.0.0-rc.*`, `backups/*`, `qa/logs/*`.

---

## 20. Bảng tra cứu nhanh tài liệu

| Cần biết | Đọc |
|---|---|
| Luật & entry point | [`AGENTS.md`](./AGENTS.md) |
| Hiến pháp | [`DOREMI_CORE_PRINCIPLES.md`](./DOREMI_CORE_PRINCIPLES.md) |
| Trạng thái hiện tại / việc tiếp | [`.ai-context/CURRENT_STATE.md`](./.ai-context/CURRENT_STATE.md), [`.ai-context/NEXT_TASK.md`](./.ai-context/NEXT_TASK.md) |
| Vị trí file | [`.ai-context/FILE_INDEX.md`](./.ai-context/FILE_INDEX.md) |
| Kiến trúc | [`.ai-context/ARCHITECTURE_MAP.md`](./.ai-context/ARCHITECTURE_MAP.md), `docs/phase-6/PHASE_6.1_ARCHITECTURE_AND_API.md`, `PHASE_6.3_REMOTE_HTTPS_ARCHITECTURE.md`, `PHASE_6.4_SMART_CONNECTION_ARCHITECTURE.md`, `PHASE_6.5_RESOURCE_ARCHITECTURE.md` |
| Bảo mật | `docs/phase-6/PHASE_6.2_SECURITY_ARCHITECTURE.md`, `PHASE_6.3_SECURITY_REVIEW.md` |
| Handover / nguồn điện | `docs/phase-6/PHASE_6.4_HANDOVER_POLICY.md`, `PHASE_6.5_POWER_MANAGEMENT.md`, `PHASE_6.5_RESOURCE_LIFECYCLE.md` |
| Tailscale Funnel setup | `docs/phase-6/PHASE_6.3_FUNNEL_SETUP.md` |
| UAT | `docs/phase-6/PHASE_6.5_WINDOWS_UAT.md`, `PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md` |
| Lịch sử phát hành | [`CHANGELOG.md`](./CHANGELOG.md), [`RELEASE_NOTES.md`](./RELEASE_NOTES.md) |
| Bản Personal (5.x) | `docs/phase-5.1/*`, `docs/phase-5.2/*` |
| Hướng dẫn người dùng | `docs/USER_GUIDE.md` (sinh từ `src/shared/user-guide/`) |
| Dữ liệu & backup người dùng | [`USER_DATA_AND_BACKUP.md`](./USER_DATA_AND_BACKUP.md) |

---

*Hết tài liệu bàn giao. AI tiếp nhận: hãy bắt đầu bằng §0 và §18-A.*
