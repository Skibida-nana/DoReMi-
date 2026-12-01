# NEXT_TASK.md — Bộ nhớ tiếp nối công việc

- **Active Task**: `PHASE-6.6.7-UAT-FIX4` (Task 1 Final Stabilization — Vinyl Runtime Diagnostics & Fast Track Transition) · `CANDIDATE_VERIFIED · PARTIAL · AWAITING_USER_VALIDATION` (`HYBRID`: Antigravity Orchestrator + Codex CLI).
- **Coordination & Handoff**: [`.ai-context/TASK_1_COORDINATION.md`](./TASK_1_COORDINATION.md) (`active_stage: H_COMPLETED`, `status: AWAITING_PHYSICAL_UAT`) · Accepted Visual Baseline: `FIX3` ([`TASK_1_FOCUS_VINYL_BASELINE.md`](../docs/phase-6/TASK_1_FOCUS_VINYL_BASELINE.md)).
- **Ứng viên phát hành hiện hành**: [`release/v1.0.0-rc.9-phase66-uat-fix.4/`](../release/v1.0.0-rc.9-phase66-uat-fix.4/SHA256SUMS.txt) (`buildId = phase66.7-uat-fix4-20261201`; `272/272` Electron tests PASS, `25/25` resource benchmark PASS, `N = 20` transition benchmark PASS, `DoReMi.exe` 2-boot + upgrade từ FIX3 + Search Local/LAN + Diagnostics GUI E2E PASS).
- **Recovery FIX4**: `backups/phase-6.6.7-pre-uat-fix4-checkpoint/` (`53` tệp working tree FIX3 + `344` mục SHA-256 + `5/5` artifact FIX3 khớp + `17` manifest release cũ khớp).
- **Tiến độ các Stage của FIX4**:
  - **Stage A (Antigravity — `COMPLETED`)**: Preflight, recovery checkpoint `backups/phase-6.6.7-pre-uat-fix4-checkpoint/`, phân tích log 64 request Máy B (`qa/logs/fix4-machine-b-fix3-input.json`).
  - **Stage B (Codex CLI — `COMPLETED`)**: Schema `v2` `playback-trace.ts`, IPC runtime/GPU/zoom & Save dialog, cột mốc `T0`–`T12`.
  - **Stages C & D (Antigravity — `COMPLETED`)**: Mục `Cài đặt → Chẩn đoán phát nhạc` offline-capable, đồng bộ `ServerPage.tsx`, sửa lỗi kẹt `data-app-hidden="true"` trong `animation-policy.ts`, gắn mẫu 9 tầng Web Animations API cho đĩa than (`12/12` cổng GUI E2E PASS).
  - **Stages E & F (Codex CLI — `COMPLETED`)**: Gộp Artwork `4→1` (`PERF-NEW-01`), `flacPlanHint` nhẹ trên Host + gộp probe `32 KiB` (`PERF-NEW-02`), chia sẻ probe/đuôi `moov`/cửa sổ PCM ALAC + xác thực `HEAD` sống (`PERF-NEW-03`), và **Conditional Next-Track Warmup** `<= 18s` cuối bài (`<= 24 MiB`).
  - **Stage G (Antigravity + Codex CLI `read-only` — `COMPLETED`)**: Visual review `20` ảnh GUI `0` overlap (`VISUAL_APPROVED`) + hoàn tất 2 vòng cross-review độc lập và đóng toàn bộ phát hiện (`17/17` targeted tests PASS).
  - **Stage H (Antigravity — `COMPLETED`)**: `272/272` Electron tests, `25/25` benchmark tài nguyên (`121.57 MB` RSS), `N = 20` Local/LAN/Remote-HTTPS transition benchmark, đóng gói & xác minh `release/v1.0.0-rc.9-phase66-uat-fix.4/`, Sleep `SKIPPED · TASK_PARTIAL`. [Báo cáo FIX4](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_REPORT.md).
- **Last Updated**: 2026-12-01
- **Previous Candidate**: `release/v1.0.0-rc.9-phase66-uat-fix.3/` · `USER_CONFIRMED_VISUAL_BASELINE` (`15/18` Physical UAT PASS). [Báo cáo FIX3](../docs/phase-6/PHASE_6.6.7_UAT_FIX3_REPORT.md).
- **Recovery**: `backups/phase-6.6-pre-6.6.7-checkpoint/` (trước 6.6.7) và `backups/phase-6.6.7-pre-uat-fix4-checkpoint/` (trước FIX4).
- **Next Executable Action**: Nghiệm thu vật lý bản `release/v1.0.0-rc.9-phase66-uat-fix.4/` trên hai máy Windows theo [checklist ngắn A–E](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_WINDOWS_UAT.md): (1) kiểm tra quay đĩa than trên Máy B (và xuất `Machine-A-Vinyl-FIX4.json` / `Machine-B-Vinyl-FIX4.json` nếu cần khóa `FIX4-B`), (2) đo 10 lượt chuyển bài Remote HTTPS, (3) xác nhận giữ nguyên 10 phút Remote `0` stall & giao diện Focus Vinyl.
- **Future Tasks (chưa bắt đầu)**: Task 2 (*Intelligent Music Recommendation* — `NOT_STARTED`, Codex Only) và Task 3 (`UI-BACKLOG-02/03/04` — `NOT_STARTED`, Hybrid) chỉ thực hiện sau khi người dùng nghiệm thu Task 1. Phase 6.7/6.8 giữ `UNCONFIRMED`.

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
