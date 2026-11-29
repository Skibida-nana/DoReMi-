# NEXT_TASK.md — Bộ nhớ tiếp nối công việc

- **Active Task**: `PHASE-6.5-RC9-UAT-FIX2` · `REVIEW_ROUND_2_NEEDS_FIX / AWAITING_USER_DECISION` · Bản ứng viên tại `release/v1.0.0-rc.9-uat-fix.2/` đạt Electron `237/237`, benchmark `25/25` và smoke test hai lần khởi động. Dừng vòng sửa tự động theo AGENTS.md §7. Xem bốn điểm còn mở trong `KNOWN_ISSUES.md` và `qa/logs/codex-phase65-rc9-uat-fix2.json`. UAT vật lý của bản vá đang chờ.
- **Last Updated**: 2026-11-30T02:01+07:00
- **Previous Task**: `PHASE-6.5-PHYSICAL-UAT-STABILIZATION` — Phase 6.5 Physical UAT stabilization & Final Acceptance
- **Previous Task Status**: `Completed for confirmed acceptance scope` (`USER_CONFIRMED_PHYSICAL_UAT: 16/16 PASS` trên 2 máy Windows · `AUTOMATED: 237/237 PASS` · `BENCHMARK: 25/25 PASS`)
- **Current Checkpoint**: `PHASE-6.5-RC9-UAT-FIX3` · `IN_PROGRESS` · Người dùng xác nhận xử lý `FIX2-R2-01..04`. Phạm vi: parser Tailscale, đối soát route, vòng đời IPC Connect và hồi quy Phase 6.5. Artifact `RC9 UAT-fix.2` được giữ để đối chiếu.
- **Next Task**: **Phase 6.6 — Intelligent Playback Buffering** *(tên chính thức theo [`ROADMAP.md`](./ROADMAP.md))*
- **Next Task Status**: `PLANNING / AWAITING_USER_APPROVAL` — **`DO NOT IMPLEMENT UNTIL USER APPROVAL`**

---

## 1. Hồ sơ chuẩn bị cho Phase 6.6 *(Chỉ đọc & chờ phê duyệt — KHÔNG sửa code lúc này)*
- **Kế hoạch chi tiết (24 mục)**: [`docs/phase-6/PHASE_6.6_PLAN.md`](../docs/phase-6/PHASE_6.6_PLAN.md).
- **Required Context Files khi bắt đầu Phase 6.6**:
  1. `AGENTS.md` → `.ai-context/CURRENT_STATE.md` → `.ai-context/NEXT_TASK.md` → `.ai-context/ROADMAP.md`.
  2. `docs/phase-6/PHASE_6.6_PLAN.md`, `.ai-context/DECISIONS.md` (`ADR-046..050`), `.ai-context/KNOWN_ISSUES.md` (`ISS-P63-RELAY-BANDWIDTH`).
- **Relevant Source Entry Points**:
  - Client streaming & byte-range proxy: `src/main/services/connect/connect-client.ts`, `src/main/services/connect/remote-alac-decoder.ts`, `src/main/services/flac-stream-sanitizer.ts`.
  - Transport awareness & handover continuity: `src/main/services/connect/smart-connection-manager.ts`, `src/shared/contracts/media-protocol.ts`.
  - Host range streaming & budget: `src/main/services/connect/audio-streaming-service.ts`, `src/main/services/connect/resource-budget.ts`.
  - Protected Player boundary (chỉ đọc trừ khi được duyệt rõ): `src/renderer/src/player/audio-engine.ts`.
- **Dependencies & Existing Constraints**:
  - Phụ thuộc trực tiếp vào nền tảng đã nghiệm thu của Phase 6.1–6.5 (LAN Direct TLS SPKI, Remote HTTPS Tailscale Funnel `strip-prefix`, `ScopedHttpsAgentPool`, `X-DoReMi-Source-Revision` `<size>:<mtimeMs>`, `Make-Before-Break` / `Break-Before-Make`).
  - **Bất biến bắt buộc**: Offline-first (`0` buffer/timer nền khi nghe nhạc cục bộ hoặc Host/Client nghỉ), **Direct Lossless Original-Byte Streaming** (`0` transcode, `0` resample, `0` giảm bit depth), giới hạn trần RAM nghiêm ngặt cho laptop dòng U / `8 GB RAM`, hủy sạch prefetch ngay khi tua bài/đổi bài/Pause dài/ngắt kết nối/thu hồi quyền, bảo toàn `4G/5G` data-saving (không tải trước cả album không kiểm soát).
- **Required Acceptance Gates cho Phase 6.6**:
  - `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:electron` (`0` fail, `0` skip), benchmark RAM/socket/handle chứng minh không rò rỉ và không vượt trần bộ nhớ, đối chiếu SHA-256 PCM/byte gốc khớp 100%, review chéo Codex `read-only` tier `deep`, và Physical UAT qua mạng 4G/5G/Funnel thật.
- **Known Risks**:
  - Đọc trước quá mức làm nghẽn băng thông relay Tailscale Funnel khi người dùng tua (`HTTP 206`) hoặc tốn dung lượng 4G/5G -> phải dùng cửa sổ trượt có trần cứng và ưu tiên luồng phát hiện tại.
  - Sai lệch byte khi tệp nguồn trên Host thay đổi giữa các đoạn đọc trước -> bắt buộc khóa theo `ETag` / `X-DoReMi-Source-Revision`.
- **Protected Areas**:
  - `audio-engine.ts`, `audio-dsp.ts`, `player-store.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`, `migrations.ts`, `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `ui-store.ts`.

## 2. Điểm khôi phục & Backlog bảo toàn
- **Recovery Checkpoints**: `release/v1.0.0-rc.9-uat-fix/` (bản ứng viên đã vượt Physical UAT `16/16`), `backups/phase-6.4-pre-phase65-checkpoint/` (`352` tệp), `backups/phase-6.3-rc7-checkpoint/` (`324` tệp), `backups/phase-6.2-rc6-checkpoint/`.
- **Deferred Phase 7 UI Backlog *(Giữ nguyên — Không triển khai trong Phase 6.6)***: `UI-BACKLOG-01` (7.3 Vinyl rotation Remote), `UI-BACKLOG-02` (7.2 Unified Main Library Sources), `UI-BACKLOG-03` (7.4 Host Resource Gauges UI), `UI-BACKLOG-04` (7.4 Minimalist Server UI + gợi ý UX cổng `48620`), `UI-BACKLOG-05` (7.3 Lyrics sync investigation).
- **Phase 6.7 & 6.8**: Giữ trạng thái `PENDING / UNCONFIRMED` theo [`ROADMAP.md`](./ROADMAP.md) cho đến khi chủ dự án xác nhận tên và đặc tả chính thức.
