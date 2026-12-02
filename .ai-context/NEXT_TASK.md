# NEXT_TASK.md — Bộ nhớ tiếp nối công việc

- **Checkpoint** `PHASE-7.10-FINAL-PRODUCT-UX-OVERHAUL-RC3`. Phase 7.3–7.10 hoàn tất (bao gồm khôi phục nhận diện đĩa than tím cổ điển giữ tên **NỐT**, điều khiển cửa sổ Windows gốc & bỏ toolbar góc trên phải, sửa 2 thanh dọc Editorial Gallery, cải tổ Sidebar/Library/Search/Connect, sửa nền trong suốt, độ mờ kính, dynamic palette & vòng đời Ultra Compact cho NỐT Mini), đóng gói ứng viên `release/v1.0.0-rc.9-phase7-integrated-uat-rc3` và qua kiểm thử Electron không-FFmpeg (`296 PASS / 0 FAIL / 4 SKIP`). W11-B0 `PASS_FIXTURE`. [Tiến độ và giới hạn](../docs/phase-7/DOREMI_PHASE7_PROGRESS.md)
- **Tiếp theo** `COMBINED-PHASE-7-UAT` trên ứng viên `phase7-integrated-uat-rc3` theo [Checklist UAT tích hợp](../docs/phase-7/PHASE7-COMBINED-UAT-CHECKLIST.md) (nghiệm thu thủ công 2 máy A/B cho nhóm A–L, và chạy bổ sung `phase667-fix4-transition-and-warmup.test.ts` trên môi trường có `ffmpeg.exe`). Không tự động chuyển sang Phase 08 khi chưa có phê duyệt sau UAT.
- **Cổng** Combined Phase 7 UAT `PENDING`. Windows Stable `BLOCKED`. Phase 6.7/6.8 `UNKNOWN` ngoài Windows gate. W11/W12 giữ nghĩa vụ phát hành trong Phase 08/09. [Ma trận](../docs/phase-7/DOREMI_RELEASE_READINESS_MATRIX.md)
- **Ứng viên đã nghiệm thu** FIX4-R3 `phase66.7-uat-fix4-r3-20261202`, recovery checkpoint 20 tệp. [Báo cáo](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_R3_REPORT.md) [SHA256SUMS](../release/v1.0.0-rc.9-phase66-uat-fix.4-r3/SHA256SUMS.txt)
- **Last Updated** 2026-12-02

---

## 1. Checkpoint lịch sử Phase 6.6.7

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
- **Phase 7 backlog** `UI-BACKLOG-02` chờ UAT tích hợp. `UI-BACKLOG-03/04` thuộc 7.9. Theo dõi Lyrics theo `UI-BACKLOG-05/06`. [KNOWN_ISSUES](./KNOWN_ISSUES.md)
- **Phase 6.7 & 6.8** `UNKNOWN` ngoài Windows gate. [ROADMAP](./ROADMAP.md)
