# FEATURE_STATUS.md — Trạng thái chức năng & Ma trận Phase 6 DoReMi

- **04/12/2026 · NRC-02 PoC** Native bridge load qua Utility Process ở experimental build và tắt mặc định. Windows output và audio pipeline giữ Web Audio, Android `PAUSED`. [Owner Review](../docs/native-core/NRC_02_FINAL_REPORT.md)

- **04/12/2026 · NRC-01** Windows Stable v1.0.0 tiếp tục là baseline unsigned nội bộ. Rust workstream ở audit/đo/thiết kế; native output chưa triển khai; Android `PAUSED`. [Hồ sơ Owner Review](../docs/native-core/NRC_01_FINAL_REPORT.md)

- **Last Updated**: 2026-11-30
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130`
- **Verification Scope**: Ma trận tổng hợp đủ 8 giai đoạn của Phase 6 (`6.1..6.8`) và trạng thái chi tiết tính năng sau nghiệm thu thực địa 2 máy Windows (`USER_CONFIRMED_PHYSICAL_UAT: 16/16 PASS` trên `release/v1.0.0-rc.9-uat-fix/`).
- **Source References**: [`ROADMAP.md`](./ROADMAP.md), [`CURRENT_STATE.md`](./CURRENT_STATE.md), [`TEST_MATRIX.md`](./TEST_MATRIX.md), [`docs/phase-6/PHASE_6.6_PLAN.md`](../docs/phase-6/PHASE_6.6_PLAN.md), `src/main/*`, `src/renderer/src/*`, `src/shared/*`
- **Verification Status**: `PHASE 6.1–6.5 CORE ACCEPTANCE PASSED · PHASE 6.6 WINDOWS CANDIDATE VERIFIED · PHYSICAL_UAT_PENDING`

---

## 1. Ma trận Tổng hợp Phase 6 (8 Giai đoạn theo [`ROADMAP.md`](./ROADMAP.md))

> Tỷ lệ theo số mốc giai đoạn: **`5 of 8 core phase milestones` (`62.5% by phase count`)** — chỉ tính trên số giai đoạn của Phase 6, không đại diện khối lượng công việc toàn dự án DoReMi.

| Phase | Official Name (theo `ROADMAP.md`) | Implementation | Automated QA | Physical UAT | Status | Next Action |
|---|---|---|---|---|---|---|
| `6.1` | Personal Hybrid Server Core *(kèm `6.1.1`–`6.1.3`)* | `COMPLETED` | `PASS` (`phase61*`, trong bộ `237/237`) | `CONFIRMED` (kết nối LAN & duyệt/phát thư viện thực tế) | `COMPLETED` | Bảo toàn nền tảng LAN Direct & Read-Only Library |
| `6.2` | Secure Device Pairing, Identity & Access Control | `COMPLETED` | `PASS` (`phase62-*` + `BUG-UAT-003` DOM/VM) | `2/2 PASS` (`USER_CONFIRMED_PHYSICAL_UAT`: dán Payload & quét QR) | `COMPLETED` | Bảo toàn QR `doremi-pair` v1 (`<= 2048 B`), SPKI pin & DPAPI |
| `6.3` | Remote HTTPS / Tailscale Funnel | `COMPLETED` | `PASS` (`phase63-*` + `BUG-UAT-006/007`) | `7/7 PASS` (`USER_CONFIRMED_PHYSICAL_UAT`: phát FLAC qua Hotspot 4G/5G, Client tắt Tailscale) | `COMPLETED` | Bảo toàn `strip-prefix`, Public-DNS readiness & allowlist `403` |
| `6.4` | Smart Connection / LAN–Remote Handover | `COMPLETED` | `PASS` (`phase64-*`) | `4/4 PASS` (`USER_CONFIRMED_PHYSICAL_UAT`: `Automatic` ưu tiên LAN, bàn giao LAN ↔ Remote, giữ Pause) | `COMPLETED` | Bảo toàn `SmartConnectionManager` & handover khi làm 6.6 |
| `6.5` | Resource & Power Management, long-running stability | `COMPLETED` | `PASS` (`phase65-*` + Benchmark `25/25 PASS`) | `3/3 PASS` (`USER_CONFIRMED_PHYSICAL_UAT`: giữ thức khi phát xa, Sleep → Resume, tắt Host dọn Funnel)* | `COMPLETED` *(Core scope)* | *Các mục mở rộng ghi `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE` |
| `6.6` | Intelligent Playback Buffering | `IMPLEMENTED` | `PASS` | `PENDING` | `AWAITING_PHYSICAL_UAT` | [Báo cáo](../docs/phase-6/PHASE_6.6_REPORT.md) |
| `6.7` | *Chưa khôi phục tên/phạm vi gốc* *(giả thuyết: Android Client)* | `NOT_STARTED` | `NOT_EXECUTED` | `NOT_EXECUTED` | `PENDING / UNCONFIRMED` | Chờ chủ dự án chốt tên & đặc tả chính thức |
| `6.8` | *Chưa khôi phục tên/phạm vi gốc* *(giả thuyết: Cross-platform Integration & Stabilization)* | `NOT_STARTED` | `NOT_EXECUTED` | `NOT_EXECUTED` | `PENDING / UNCONFIRMED` | Chờ chủ dự án chốt tên & đặc tả chính thức |

---

## 2. Trạng thái Chi tiết Tính năng Cốt lõi & Backlog

| Feature ID | Tên chức năng | Phase | Backend / Logic | Runtime Integration | Automated / Packaged QA | Physical UAT Scope | Ghi chú & Ranh giới |
|---|---|---|---|---|---|---|---|
| `FEAT-61-LAN-DIRECT` | LAN Direct HTTPS, Read-Only Shared Library, Direct Lossless Original-Byte Range Streaming (`HTTP 200/206/416`) | 6.1–6.1.3 | `IMPLEMENTED_TESTED` | `RUNTIME_OPT_IN` | `PASSED` (`PREVIOUSLY_VERIFIED` `237/237`) | `CONFIRMED` (LAN kết nối, duyệt & phát nhạc) | `host-service.ts`, `audio-streaming-service.ts`, `remote-alac-decoder.ts` |
| `FEAT-62-PAIRING-TLS` | Secure Pairing (`doremi-pair` v1 `TextEncoder` `<= 2048 B`), Offline QR Pairing (`qrcode`/`jsqr`), TLS SPKI Host Verification, DPAPI Fail-Closed | 6.2 + UAT-fix | `IMPLEMENTED_TESTED` | `RUNTIME_ACTIVE` | `PASSED` (`237/237` + Packaged DOM `DoReMi.exe`) | `USER_CONFIRMED_PHYSICAL_UAT` (`2/2 PASS` + `OBS-UAT-004` xác nhận chặn cert lạ) | `connect-pairing.ts`, `device-auth-service.ts`, `ServerPage.tsx` |
| `FEAT-63-REMOTE-FUNNEL` | Remote HTTPS, Tailscale Funnel (`strip-prefix`), Public-DNS Readiness Verification, Remote Endpoint Sync, Remote-Only Mode, Zero-VPN Client | 6.3 + UAT-fix | `IMPLEMENTED_TESTED` | `RUNTIME_OPT_IN` | `PASSED` (`237/237`; cả positive & negative paths) | `USER_CONFIRMED_PHYSICAL_UAT` (`7/7 PASS`: bật UI `>60s`, sync máy B, Hotspot 4G/5G tắt Tailscale, phát/tua/pause FLAC) | Codec ngoài FLAC & negative thủ công ngoài Internet thuộc `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE` |
| `FEAT-64-SMART-HANDOVER` | Smart Connection (`Automatic` ưu tiên LAN, `LAN Only`, `Remote Only`), Bidirectional LAN ↔ Remote Handover giữ trạng thái Play/Pause | 6.4 | `IMPLEMENTED_TESTED` | `RUNTIME_OPT_IN` | `PASSED` (`237/237`, 6 định dạng trên Chromium) | `USER_CONFIRMED_PHYSICAL_UAT` (`4/4 PASS` giữa 2 máy Windows) | `smart-connection-manager.ts`, `audio-engine.ts` |
| `FEAT-65-POWER-RESOURCE` | `HostPowerManager` (`prevent-app-suspension`), Sleep/Resume fail-closed, `ScopedHttpsAgentPool`, SQLite touch throttling, Remote Funnel & Socket Cleanup | 6.5 + UAT-fix | `IMPLEMENTED_TESTED` | `RUNTIME_OPT_IN` | `PASSED` (`237/237` + `VERIFIED_CURRENT_TASK` Benchmark `25/25`) | `USER_CONFIRMED_PHYSICAL_UAT` (`3/3 PASS`: giữ thức khi phát xa, Sleep → Resume, tắt Host dọn Funnel) | `powercfg /requests` Admin chi tiết & soak nhiều giờ ngoài Internet thuộc `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE` |
| `FEAT-65-RESOURCE-SAMPLER` | `HostResourceSampler` (`ScopedHostResourceBreakdown`, `0` idle timers) làm hợp đồng backend cho Phase 7.4 | 6.5 | `IMPLEMENTED_TESTED` | `ON_DEMAND_IPC` | `PASSED` (`237/237` + Packaged RC.9) | `NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE` | Giao diện đồng hồ (`UI-BACKLOG-03`) thuộc Phase 7.4 |
| `FEAT-66-BUFFERING` | Cache byte gốc theo nhu cầu cho range đã xác thực | 6.6 | `ENABLED` | `DEMAND_ONLY` | `PASS` | `PENDING` | Speculative network tắt. [Báo cáo](../docs/phase-6/PHASE_6.6_REPORT.md) |
| `RC9 UAT-fix.3` | Strict Serve status, pending route recovery, Connect IPC shutdown | Phase 6.5 | `IMPLEMENTED` | Không đổi renderer | Electron 238/238 · benchmark 25/25 · 2-boot PASS | `PHYSICAL_UAT_PENDING` | [Báo cáo](../docs/phase-6/PHASE_6.5_FINAL_STABILIZATION.md) |
| `FEAT-667-CONTINUITY` | Search continuation cùng nguồn, ALAC 16 bit khởi động theo cửa sổ ngắn và đồng bộ Vinyl/Lyrics | 6.6.7 | `IMPLEMENTED` | `DEMAND_ONLY` | Xem [báo cáo](../docs/phase-6/PHASE_6.6.7_REPORT.md) | `PENDING` | Còn kiểm chứng rebuffering thật và ca Lyrics của người dùng. |
| `FEAT-667-FIX2` | Admission Host, phục hồi Range, probe FLAC, Search pagination, trace và Focus Lyrics | 6.6.7 FIX2/FIX3 | `FIX3_UI_ACCEPTED` | `USER_CONFIRMED_PASS (15/18)` | `254/254` | `15/18 PASS` (Focus Vinyl, Lyrics, Auto Continue, 10-min Remote) | FIX3 là Visual Baseline chính thức. |
| `FEAT-667-FIX4` | Playback Diagnostics v2 (`SettingsPage`), Vinyl runtime 9-tầng + sửa `data-app-hidden`, dedup Artwork `4→1`, `flacPlanHint` nhẹ, ALAC shared probe/PCM + Conditional Next-Track Warmup (`<= 24 MiB`) | 6.6.7 FIX4 | `CANDIDATE_VERIFIED` | `CONDITIONAL_WARMUP · ADAPTIVE_OFF` | `272/272` · `25/25` · `N=20` · EXE PASS | `PENDING` | [Báo cáo FIX4](../docs/phase-6/PHASE_6.6.7_UAT_FIX4_REPORT.md) |
| `UI-BACKLOG-02/03/04` | Library thống nhất, gauges và Server UI Phase 7.2–7.4 | Phase 7.2–7.4 | `BACKLOGGED` (`03` có backend) | `UNMODIFIED` | `N/A` (Backend `03` `PASSED`) | `DEFERRED` | Theo dõi Vinyl và Lyrics ở [KNOWN_ISSUES](./KNOWN_ISSUES.md). |
