# CURRENT_STATE.md — Bộ nhớ ngắn hạn DoReMi

- **Bản ứng viên**: `PHASE-6.5-RC9-UAT-FIX2` có Electron `237/237 PASS, 0 FAIL, 0 SKIP`, benchmark `25/25` kịch bản với `0` lỗi và smoke test hai lần khởi động `PASS` trên `release/v1.0.0-rc.9-uat-fix.2/win-unpacked/DoReMi.exe`. Review chéo vòng 2 trả `NEEDS_FIX` với bốn điểm tại `KNOWN_ISSUES.md`. Bản gốc giữ kết quả UAT vật lý `16/16`. UAT vật lý của bản vá đang chờ.

- **Last Updated**: 2026-11-30T02:01+07:00
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130`
- **Verification Scope**: Nghiệm thu cuối, đóng đợt ổn định Phase 6.1–6.5 trên bản ứng viên ổn định `release/v1.0.0-rc.9-uat-fix/` và chuẩn bị kế hoạch Phase 6.6 (`IMPLEMENTATION_NOT_STARTED`).
- **Source References**: `qa/logs/phase65-rc9-uat-fix2-evidence.json`, [`ROADMAP.md`](./ROADMAP.md), [`NEXT_TASK.md`](./NEXT_TASK.md), [`FEATURE_STATUS.md`](./FEATURE_STATUS.md), [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md), [`TEST_MATRIX.md`](./TEST_MATRIX.md), [`docs/phase-6/PHASE_6.5_REPORT.md`](../docs/phase-6/PHASE_6.5_REPORT.md), [`docs/phase-6/PHASE_6.5_WINDOWS_UAT.md`](../docs/phase-6/PHASE_6.5_WINDOWS_UAT.md), [`docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md`](../docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md), [`docs/phase-6/PHASE_6.6_PLAN.md`](../docs/phase-6/PHASE_6.6_PLAN.md)
- **Verification Status**: `RC9 UAT-FIX: USER_CONFIRMED_PHYSICAL_UAT 16/16 PASS · RC9 UAT-FIX.2: ELECTRON 237/237 PASS, BENCHMARK 25/25 PASS, PACKAGED SMOKE PASS, REVIEW ROUND 2 NEEDS_FIX, PHYSICAL UAT PENDING · PHASE 6.6 PLAN READY`

---

## 1. Trạng thái hiện tại
- **Version & Stable Candidate**: `package.json`: `"version": "1.0.0-rc.9"`, `appId`: `com.losslessplayer.desktop`, `userData`: `%APPDATA%\Lossless Player` (**SQLite schema `v10`** bảo toàn 100%). Bản ứng viên ổn định hiện tại: `release/v1.0.0-rc.9-uat-fix/` (`setup.exe`, `portable.exe`, `portable.zip`, `win-unpacked/DoReMi.exe`, `SHA256SUMS.txt` đã đối chiếu khớp 100%), bảo toàn `release/v1.0.0-rc.1/`..`v1.0.0-rc.9/`.
- **Completed Milestones**: Hoàn tất triển khai và nghiệm thu mục tiêu cốt lõi **Phase 6.1 → Phase 6.5** (`5 of 8 core phase milestones` — `62.5% by phase count`, tính theo số mốc giai đoạn trong [`ROADMAP.md`](./ROADMAP.md), không phải khối lượng toàn dự án).
- **Next Phase**: **Phase 6.6 — Intelligent Playback Buffering** (`PLANNING / AWAITING_USER_APPROVAL` · **`IMPLEMENTATION_NOT_STARTED`** — không triển khai code trước khi người dùng phê duyệt).

## 2. Tóm tắt kiến trúc & ổn định hiện hành (`RC9 UAT-fix`)
- **Offline-First & Music Player First**: Phát nhạc cục bộ qua `lossless-media://` (`HTTP 206`), `@mgz-dev/alac 0.1.1` WASM, `FlacByteSource` sanitizer và `AudioDspGraph`; Codec Engine cô lập hoàn toàn (`ISOLATED`, lazy chunk).
- **DoReMi Connect (`RUNTIME_OPT_IN`, mặc định OFF)**:
  - **LAN Direct (6.1–6.2)**: HTTPS tự ký ghim SPKI SHA-256, ghép nối QR/JSON offline `doremi-pair` v1 (`<= 2048 B` đo bằng `TextEncoder` tương thích sandboxed Renderer), lời mời một lần, DPAPI `safeStorage` fail-closed.
  - **Remote HTTPS (6.3 + UAT-fix)**: `TailscaleFunnelProvider` (`upstreamMountBehavior = 'strip-prefix'`, `parseServeConfigPortsStrict`, tự kiểm tra sẵn sàng 2 tầng qua DNS công cộng lọc bỏ CGNAT `100.64.0.0/10` / ULA `fc00::/7` của MagicDNS, kiểm tra sở hữu `localTarget` chặt chẽ), `RemoteGatewayService` chỉ lắng nghe `127.0.0.1` với allowlist đường dẫn nghiêm ngặt và chặn raw path traversal trước `new URL()`, descriptor ký ECDSA P-256 + `POST /remote/verify-host`, tách token `r1.*` vs LAN; **Client không cần cài Tailscale/VPN**.
  - **Smart Connection (6.4)** & **Power/Resource (6.5 + UAT-fix)**: 3 chế độ `automatic` / `lan-only` / `remote-only`, bàn giao hai chiều `Make-Before-Break` & `Break-Before-Make` giữ trạng thái Play/Pause; `ScopedHttpsAgentPool` tái sử dụng TLS có kiểm tra lại SPKI, gom nhịp ghi SQLite `30s`, `HostPowerManager` (`prevent-app-suspension`), đối soát `suspend`/`resume` fail-closed, khóa đua poll/epoch/click trên `ConnectStore`/`ServerPage`, hủy tức thì khi `before-quit`, và giữ nguyên **5 mục `UI-BACKLOG-01..05`** cho Phase 7.

## 3. Tổng hợp bằng chứng kiểm chứng & giới hạn phạm vi
- **Physical UAT (`USER_CONFIRMED_PHYSICAL_UAT` trên 2 máy Windows vật lý, bản `RC9 UAT-fix`)**: **`16 / 16 PASS`** (`Phase 6.2`: `2/2 PASS`, `Phase 6.3`: `7/7 PASS` gồm phát FLAC từ xa qua Hotspot 4G/5G khi máy Client tắt Tailscale, `Phase 6.4`: `4/4 PASS` bàn giao hai chiều LAN ↔ Remote, `Phase 6.5`: `3/3 PASS` giữ thức khi phát từ xa, Sleep → Resume và dọn sạch Funnel khi tắt Host).
- **Automated & Benchmark Validation**:
  - `test:electron` (`VERIFIED_CURRENT_TASK` trên toàn bộ **56 tệp test**, `20,898.72 ms`): **`237 / 237 PASS, 0 FAIL, 0 SKIP`**; `lint` & `docs:sync -- --check` (`VERIFIED_CURRENT_TASK`): **`PASSED`**; Resource Benchmark (`VERIFIED_CURRENT_TASK` tại `qa/logs/phase65-benchmark-after.json`): **`25 / 25 PASS`** (`lanTcpConnections: 38` `-64.8%`, `remoteTlsHandshakes: 21` `-80.6%`, `sqliteDeviceTouches: 10` `-93.9%`, `finalPostShutdownRssMb: 111.77 MB`, `finalPostShutdownArrayBuffersMb: 0`).
  - Packaged GUI Smoke & 2-boot `DoReMi.exe` DOM/E2E (`PREVIOUSLY_VERIFIED` lúc `2026-11-29 17:18` trên chính bộ binary `release/v1.0.0-rc.9-uat-fix/`, kèm đối chiếu SHA-256 `VERIFIED_CURRENT_TASK` cho `setup.exe`, `portable.exe`, `portable.zip`, `win-unpacked/DoReMi.exe` & `app.asar`): **`PASSED`**; `npm audit --omit=dev` (`PREVIOUSLY_VERIFIED`): `0` lỗ hổng.
- **Codex Final Checkpoint Audit (`PHASE-6.5-FINAL-CHECKPOINT-AUDIT`, `qa/logs/codex-phase65-final-checkpoint.json`)**:
  - Audit bản `RC9 UAT-fix` xác nhận nguyên nhân gốc của `UAT-001/003/006/007` và ghi nhận ba ca biên `CHK-BLK-01..03`. Người dùng chọn xử lý trong `RC9 UAT-fix.2`. Thay đổi bản vá nằm trong working tree trên `df3e500`.
- **Giới hạn nghiệm thu (`NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE`)**: Ma trận kiểm thử bảo mật âm tính thủ công qua Internet thật, kiểm tra chi tiết `powercfg /requests` quyền Admin & đo giây nhả khóa chính xác, chạy ngâm nhiều giờ qua Internet, các codec ngoài FLAC trên mạng di động thực tế, và cấu hình mạng đặc biệt (xem [`TEST_MATRIX.md`](./TEST_MATRIX.md) & [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md)).
