# NEXT_TASK.md — Bộ nhớ tiếp nối công việc

- **Active Task**: `PHASE-6.6.7-PLAYBACK-PERFORMANCE-STABILIZATION` · `PARTIAL · AWAITING_PHYSICAL_UAT`.
- **Last Updated**: 2026-11-30
- **Previous Task**: `PHASE-6.6-COMBINED-IMPLEMENTATION` · `COMPLETED` · [Báo cáo](../docs/phase-6/PHASE_6.6_REPORT.md).
- **Current Checkpoint**: `release/v1.0.0-rc.9-phase66-uat-fix/` · Electron 248/248, benchmark 25/25, smoke hai boot, 5 SHA-256. Review `APPROVED_WITH_NOTES`.
- **Recovery**: `backups/phase-6.6-pre-6.6.7-checkpoint/` chứa 59 tệp working tree trước khi sửa. HEAD `21f1dc4`.
- **Next Task**: Thử lại Host/Client thật với 6.6.7. Ưu tiên codec và transport đang gặp chuyển chậm hoặc rebuffer, rồi Search, Vinyl và Lyrics. [Checklist](../docs/phase-6/PHASE_6.6.7_WINDOWS_UAT.md).
- **Next Task Status**: `AWAITING_USER_VALIDATION`. Phase 6.7/6.8 giữ `UNCONFIRMED`. Windows Sleep `SKIPPED · TASK_PARTIAL`. [Báo cáo](../docs/phase-6/PHASE_6.6.7_REPORT.md).

---

## 1. Checkpoint Phase 6.6.7

| Stage | Việc đã thực hiện | Phần cần tiếp tục |
|---|---|---|
| A | Đo baseline Chromium và xác định metric throughput Host theo cửa sổ 5 giây. | Tách các mốc auth/TLS và tái hiện với Funnel thật. |
| B | Hủy retry/connect metadata cũ, chặn slot Host của request đã đóng. | Đo nguyên nhân giật khi đủ băng thông. Speculative giữ tắt. |
| C | Thu nhỏ cửa sổ đầu ALAC 16 bit; giữ chính sách 24 bit sau test rebuffer. | UAT codec/transport 3–4 giây. |
| D | Auto Continue Search cùng nguồn, tôn trọng queue, Repeat và intent. | Thử Local, LAN và Hotspot bằng ứng viên. |
| E | Trạng thái media Vinyl, khóa Lyrics theo ID và timestamp; so sánh 12 ảnh mỗi bản. | Lỗi Vinyl và Lyrics cụ thể trên hai máy. |
| F | Suite 248/248, benchmark 25/25 và đóng gói kiểm thử hai boot. | Nghiệm thu vật lý trước khi đóng Phase 6.6. |

## 2. Hồ sơ Phase 6.6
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
  - **Bất biến**: Offline-first (`0` buffer/timer nền khi nghe local hoặc khi phiên kết thúc), truyền byte gốc, giới hạn RAM, bảo toàn dung lượng 4G/5G. Nếu bật speculative trong tương lai, Pause/Stop hủy network speculative ngay. Seek, đổi bài, ngắt kết nối và thu hồi quyền làm mất hiệu lực công việc liên quan.
- **Required Acceptance Gates cho Phase 6.6**:
  - `npm.cmd run lint`, `npm.cmd run build`, `npm.cmd run test:electron` (`0` fail, `0` skip), benchmark RAM/socket/handle chứng minh không rò rỉ và không vượt trần bộ nhớ, đối chiếu SHA-256 PCM/byte gốc khớp 100%, tự review có cấu trúc theo Codex Only, và Physical UAT qua mạng 4G/5G/Funnel thật.
- **Known Risks**:
  - Đọc trước quá mức làm nghẽn băng thông relay Tailscale Funnel khi người dùng tua (`HTTP 206`) hoặc tốn dung lượng 4G/5G -> phải dùng cửa sổ trượt có trần cứng và ưu tiên luồng phát hiện tại.
  - Sai lệch byte khi tệp nguồn trên Host thay đổi giữa các đoạn đọc trước -> bắt buộc khóa theo `ETag` / `X-DoReMi-Source-Revision`.
- **Protected Areas**:
  - `audio-engine.ts`, `audio-dsp.ts`, `player-store.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`, `migrations.ts`, `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `ui-store.ts`.

## 3. Điểm khôi phục & Backlog bảo toàn
- **Recovery Checkpoints**: `release/v1.0.0-rc.9-uat-fix/` (bản ứng viên đã vượt Physical UAT `16/16`), `backups/phase-6.4-pre-phase65-checkpoint/` (`352` tệp), `backups/phase-6.3-rc7-checkpoint/` (`324` tệp), `backups/phase-6.2-rc6-checkpoint/`.
- **Phase 7 backlog**: `UI-BACKLOG-02/03/04` vẫn theo kế hoạch. Theo dõi các phần Vinyl/Lyrics còn mở của `UI-BACKLOG-01/05/06` ở [KNOWN_ISSUES](./KNOWN_ISSUES.md).
- **Phase 6.7 & 6.8**: Giữ trạng thái `PENDING / UNCONFIRMED` theo [`ROADMAP.md`](./ROADMAP.md) cho đến khi chủ dự án xác nhận tên và đặc tả chính thức.
