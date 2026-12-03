# NOT_UI_IMPLEMENTATION_ROADMAP.md — Lộ trình Triển khai Tinh chỉnh UI/UX NỐT

> **Ngày**: 2026-12-03 · **Nguyên tắc đối chiếu**: Không tạo số Phase xung đột với hệ thống `Phase 07 / 08 / 09` và `7.1–7.10` hiện hữu trong [`.ai-context/ROADMAP.md`](../../.ai-context/ROADMAP.md). Lộ trình 8 chặng dưới đây đóng vai trò **bản đồ thực thi tinh chỉnh UI/UX** (tương ứng các lát công việc nối tiếp `Phase 7.10 RC5` → `Combined Phase 7 UAT` → `Phase 08/09`).

---

## Tổng quan 8 Giai đoạn (Stages 01–08)

| Giai đoạn | Tên giai đoạn | Liên kết Phase dự án | Trạng thái |
|---|---|---|---|
| **Stage 01** | Discovery & Audit | Nối tiếp kiểm toán `7.1/7.2` trên nền `7.10 RC5` | **COMPLETED** |
| **Stage 02** | Design Direction & Design System | **Immersive Editorial × Adaptive Glass** (`MASTER.md` v2.0) | **APPROVED (`DESIGN_APPROVED`)** |
| **Stage 03** | Visual Concepts & Owner Approval | **Concept 03 — Editorial Signature** (`nốt.` / `n.`) | **APPROVED (`DESIGN_APPROVED`)** |
| **Stage 04** | Global UI Foundation | Sửa Shell (`NOT-UX-01, 02, 03, 05, 06`) | **IMPLEMENTED (Awaiting Audit/UAT)** |
| **Stage 05** | Screen-by-Screen Refinement | Home Editorial, Library Collection, `EmptyStateCard` (`NOT-UX-04, 08, 09, 11`) | **IMPLEMENTED / PARTIAL (`NOT-UX-09`)** |
| **Stage 06** | NỐT Brand Integration | Tích hợp bộ `nốt.` / `n.` SVG/ICO (`NOT-UX-07`) | **IMPLEMENTED (Awaiting Audit/UAT)** |
| **Stage 07** | Accessibility & Final Polish | Contrast, Keyboard, `NỐT Mini`, Shape Lock (`NOT-UX-10, 12`) | **IMPLEMENTED (`NOT-UX-12` Dev-Only)** |
| **Stage 08** | Regression Testing & Physical UAT | Codex Audit + `Combined Phase 7 UAT` (2 máy A/B + DPI + 8 GB RAM) | **IN PROGRESS (Audit & UAT Required)** |

---

## Chi tiết từng Giai đoạn

### Stage 01 — Discovery & Audit *(Đã hoàn tất)*
- **Mục tiêu**: Kiểm toán toàn diện UI/UX, Design System, User Journeys, Brand Identity và xác lập baseline kỹ thuật.
- **Deliverables**: Bộ 7 tài liệu `NOT_*.md` trong `docs/phase-7/` + cập nhật `.ai-context/NEXT_TASK.md`.
- **Exit Condition**: Chủ dự án xem xét báo cáo Stage 01 và phê duyệt Design Direction + Brand Concept.

### Stage 02 — Design Direction & Design System
- **Mục tiêu**: Khóa bộ token bổ sung (`--surface-floating-player`, `--status-*`, radius scale, Light scrim) trong `index.css` và spec cho `CustomSelect`.
- **Phạm vi**: Tài liệu & token CSS (chưa thay thế hàng loạt màn hình).
- **Bảo vệ**: Giữ nguyên `--np-*` (Now Playing) và `data-quality` presets.
- **Exit Condition**: `npm.cmd run lint` & `build` PASS; chủ dự án chốt Direction (khuyến nghị **Direction A + Refined Floating Glass**).

### Stage 03 — Visual Concepts & Owner Approval
- **Mục tiêu**: Tạo mockup/concept isolated cho Brand `nốt.` (chữ `ố` lồng đĩa than) + `concept_sheet.py` đối chiếu ở 16/32/64 px trước khi đưa vào `build/icon.ico`.
- **Bảo vệ**: Không đổi `appId`, `%APPDATA%\Lossless Player`, IPC hay SQLite schema.
- **Exit Condition**: Chủ dự án chọn 1 Brand Concept chính thức.

### Stage 04 — Global UI Foundation
- **Mục tiêu**: Triển khai sửa các lỗi nền tảng P0/P1:
  - `NOT-UX-01`: `MiniPlayer` opacity + `<main>` bottom scroll padding.
  - `NOT-UX-02`: `Sidebar` responsive ở chiều cao `600 px`.
  - `NOT-UX-03` & `NOT-UX-06`: Light Mode scrim/contrast & `:focus-visible` theo `lightSafeHex`.
  - `NOT-UX-05`: Xây dựng `CustomSelect` trên `OverlayPortal` và thay thế 17 `<select>`.
- **Automated Tests**: `lint`, `build`, `smoke:electron`, `phase710-accessibility-and-refinement.test.ts`, kiểm tra ảnh `960×600`, `1280×720`, `1920×1080` Dark & Light.

### Stage 05 — Screen-by-Screen Refinement
- **Mục tiêu**: Tinh gọn luồng trên từng trang thường:
  - `NOT-UX-04`: Sửa gradient cứng thẻ Featured Mix trong `HomePage.tsx`.
  - `NOT-UX-08`: Thu gọn toolbar 2 tầng của `LibraryPage.tsx`.
  - `NOT-UX-09`: Tách rõ Client/Host & phần Nâng cao trong `ServerPage.tsx` (`UI-BACKLOG-04`).
  - `NOT-UX-11`: Thống nhất `EmptyStateCard`.
- **Bảo vệ**: Tuyệt đối không sửa 10 bề mặt Protected Design Areas (`PlaylistsPage` 7 thẻ, `NowPlayingPage`, `FocusMinimalLyrics`, `VinylTurntable`, `AlbumCoverflow`).
- **Automated Tests**: `phase74-library.test.ts`, `phase710-discovery-rc4.test.ts`, toàn bộ suite Connect `phase61*..65*`.

### Stage 06 — NỐT Brand Integration
- **Mục tiêu**: Áp dụng bộ SVG/PNG/ICO `nốt.` đã duyệt vào `build/icon.ico`, `build/tray.ico`, `NotBrandMark.tsx`, `TopHeader.tsx`, `AboutSection.tsx`.
- **Automated Tests**: `svg_audit.py` (`>= 90/100`, 0 `FAIL`), `phase710-brand-glass-rc5.test.ts` (`5/5 PASS`).

### Stage 07 — Accessibility & Final Polish
- **Mục tiêu**: Hoàn thiện `DesktopMiniPlayerApp` (`onAccentText`), chuẩn hóa Shape Lock, dọn hex cứng (`NOT-UX-10, 12`), kiểm tra keyboard-only navigation toàn app.
- **Automated Tests**: Full Electron test suite (`test:electron`), `docs:sync --check`, `codecs:verify`.

### Stage 08 — Regression Testing & Physical UAT
- **Audit 03/12/2026**: Đã chạy regression trên Node và Electron với FFmpeg 9.1, gồm `phase667-fix4-transition-and-warmup.test.ts`. [Audit, giới hạn và artifact](NOT_FINAL_TECHNICAL_AUDIT.md).
- **Mục tiêu**: Thực hiện [Combined Phase 7 UAT A01–A32](PHASE7-COMBINED-UAT-CHECKLIST.md) trên hai máy Windows, gồm laptop dòng U 8 GB RAM, DPI 100/125/150/200%, Local/LAN/Hotspot 4G/5G, Focus Vinyl `UI-BACKLOG-06` và Lyrics `UI-BACKLOG-05`.
- **Exit Condition**: Toàn bộ checklist UAT đạt `PASS`, đủ điều kiện mở cổng sang **Phase 08 (Optimization)** & **Phase 09 (Final Release)**.

---

## Future Adaptive UI Backlog — DEFER (Ngoài phạm vi Windows Release Candidate)

Các hạng mục sau được ghi nhận cho giai đoạn mở rộng Android tương lai (chưa gán số phase, **không** triển khai trong đợt Windows UI Rebuild hiện tại):
- **Nền tảng mục tiêu**: Android Phone, Android Tablet, Android TV, Automotive displays (`UX-40`).
- **Yêu cầu kỹ thuật dự kiến**: Adaptive layout & portrait/landscape breakpoints, Touch-first hit targets, TV remote / D-pad focus navigation, Input-aware navigation, Device-aware visual effects (giảm blur/ambient trên thiết bị cấu hình thấp).
- **Bảo đảm kiến trúc hiện tại**: Design System token (`--radius-*`, `--surface-*`, `--status-*`) và state store (`ui-store.ts`, `player-store.ts`) giữ ranh giới sạch để không cản trở mở rộng sau này.
