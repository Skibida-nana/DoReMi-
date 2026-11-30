# CURRENT_STATE.md — Bộ nhớ ngắn hạn DoReMi

- **Bản đã nghiệm thu gần nhất**: `release/v1.0.0-rc.9-uat-fix.3/` · Chủ dự án xác nhận “UAT đạt, tiếp tục”. Xác nhận tổng thể cho đúng bản `.3`, chưa có số lượng theo từng mục. Bản RC9 UAT-fix gốc có kết quả riêng 16/16. [Báo cáo](../docs/phase-6/PHASE_6.5_FINAL_STABILIZATION.md).
- **Ứng viên 6.6.7**: `release/v1.0.0-rc.9-phase66-uat-fix/` · 248/248 Electron, benchmark 25/25, smoke hai boot và 5 SHA-256. Cần UAT lại Windows trên LAN và Funnel. [Checklist](../docs/phase-6/PHASE_6.6.7_WINDOWS_UAT.md).

- **Last Updated**: 2026-11-30
- **6.6.7**: Search tiếp tục cùng nguồn, hủy request Connect cũ, giảm cửa sổ PCM đầu cho ALAC 16 bit và sửa đồng bộ media/Lyrics. Bản gốc `phase66` có lỗi khi thử thực tế. ALAC 16 bit cải thiện trong lab, giảm rebuffer ngoài thực địa chưa chứng minh. [Báo cáo](../docs/phase-6/PHASE_6.6.7_REPORT.md).
- **Last Verified Checkpoint**: `PHASE-6.6.7-WINDOWS-CANDIDATE-20261130`
- **Verification Scope**: Source, so sánh lab, kiểm thử và đóng gói ứng viên Windows 6.6.7.
- **Source References**: [Phase 6.5 Final Stabilization](../docs/phase-6/PHASE_6.5_FINAL_STABILIZATION.md), [Phase 6.6 Report](../docs/phase-6/PHASE_6.6_REPORT.md), [Phase 6.6 UAT](../docs/phase-6/PHASE_6.6_WINDOWS_UAT.md), [NEXT_TASK](./NEXT_TASK.md), [TEST_MATRIX](./TEST_MATRIX.md).
- **Verification Status**: `CODEX_ONLY · 6.6.7 PARTIAL · FINAL ACCEPTANCE AWAITING USER VALIDATION`

---

## 1. Trạng thái hiện tại
- **Version**: `1.0.0-rc.9`, appId `com.losslessplayer.desktop`, userData `%APPDATA%\Lossless Player`, SQLite schema `v10`. Phase 6.6 có thư mục riêng và manifest 5 tệp. Các manifest của RC9, RC9 UAT-fix, .2 và .3 khớp 17/17 mục đã kiểm tra.
- **Completed Milestones**: Hoàn tất triển khai và nghiệm thu mục tiêu cốt lõi **Phase 6.1 → Phase 6.5** (`5 of 8 core phase milestones` — `62.5% by phase count`, tính theo số mốc giai đoạn trong [`ROADMAP.md`](./ROADMAP.md), không phải khối lượng toàn dự án).
- **Phase 6.6**: Cache demand direct-original 4 MiB với HEAD xác thực mỗi hit. Read-ahead và warmup giữ tắt vì admission cho speculative chưa được kiểm chứng. Review 6.6.7 `APPROVED_WITH_NOTES`. [Báo cáo](../docs/phase-6/PHASE_6.6.7_REPORT.md).

## 2. Tóm tắt kiến trúc & ổn định hiện hành (`RC9 UAT-fix`)
- **Offline-First & Music Player First**: Phát nhạc cục bộ qua `lossless-media://` (`HTTP 206`), `@mgz-dev/alac 0.1.1` WASM, `FlacByteSource` sanitizer và `AudioDspGraph`; Codec Engine cô lập hoàn toàn (`ISOLATED`, lazy chunk).
- **DoReMi Connect (`RUNTIME_OPT_IN`, mặc định OFF)**:
  - **LAN Direct (6.1–6.2)**: HTTPS tự ký ghim SPKI SHA-256, ghép nối QR/JSON offline `doremi-pair` v1 (`<= 2048 B` đo bằng `TextEncoder` tương thích sandboxed Renderer), lời mời một lần, DPAPI `safeStorage` fail-closed.
  - **Remote HTTPS (6.3 + UAT-fix)**: `TailscaleFunnelProvider` (`upstreamMountBehavior = 'strip-prefix'`, `parseServeConfigPortsStrict`, tự kiểm tra sẵn sàng 2 tầng qua DNS công cộng lọc bỏ CGNAT `100.64.0.0/10` / ULA `fc00::/7` của MagicDNS, kiểm tra sở hữu `localTarget` chặt chẽ), `RemoteGatewayService` chỉ lắng nghe `127.0.0.1` với allowlist đường dẫn nghiêm ngặt và chặn raw path traversal trước `new URL()`, descriptor ký ECDSA P-256 + `POST /remote/verify-host`, tách token `r1.*` vs LAN; **Client không cần cài Tailscale/VPN**.
  - **Smart Connection (6.4)** & **Power/Resource (6.5 + UAT-fix)**: 3 chế độ `automatic` / `lan-only` / `remote-only`, bàn giao hai chiều `Make-Before-Break` & `Break-Before-Make` giữ trạng thái Play/Pause; `ScopedHttpsAgentPool` tái sử dụng TLS có kiểm tra lại SPKI, gom nhịp ghi SQLite `30s`, `HostPowerManager` (`prevent-app-suspension`), đối soát `suspend`/`resume` fail-closed, khóa đua poll/epoch/click trên `ConnectStore`/`ServerPage`, hủy tức thì khi `before-quit`, và giữ nguyên **5 mục `UI-BACKLOG-01..05`** cho Phase 7.

## 3. Tổng hợp bằng chứng kiểm chứng & giới hạn phạm vi
- **Physical UAT (`USER_CONFIRMED_PHYSICAL_UAT` trên 2 máy Windows vật lý, bản `RC9 UAT-fix`)**: **`16 / 16 PASS`** (`Phase 6.2`: `2/2 PASS`, `Phase 6.3`: `7/7 PASS` gồm phát FLAC từ xa qua Hotspot 4G/5G khi máy Client tắt Tailscale, `Phase 6.4`: `4/4 PASS` bàn giao hai chiều LAN ↔ Remote, `Phase 6.5`: `3/3 PASS` giữ thức khi phát từ xa, Sleep → Resume và dọn sạch Funnel khi tắt Host).
- **Bằng chứng lịch sử RC9**: RC9 UAT-fix gốc đạt Electron 237/237, benchmark 25/25 và smoke hai boot. RC9 UAT-fix.3 đạt Electron 238/238, benchmark 25/25 và smoke hai boot. [Phase 6.5](../docs/phase-6/PHASE_6.5_FINAL_STABILIZATION.md), [TEST_MATRIX](./TEST_MATRIX.md).
- **Ứng viên Phase 6.6**: Electron 243/243, 0 fail/skip, benchmark 25/25 và smoke hai boot. Không đưa Windows vào Sleep vì `powercfg /requests` yêu cầu quyền quản trị. [Validation](../qa/logs/phase66-validation.json).
- **Codex Final Checkpoint Audit (`PHASE-6.5-FINAL-CHECKPOINT-AUDIT`, `qa/logs/codex-phase65-final-checkpoint.json`)**:
  - Audit bản `RC9 UAT-fix` xác nhận nguyên nhân gốc của `UAT-001/003/006/007` và ghi nhận ba ca biên `CHK-BLK-01..03`. Người dùng chọn xử lý trong `RC9 UAT-fix.2`. Thay đổi bản vá nằm trong working tree tại checkpoint lịch sử `df3e500`. Bản `.3` dùng `21f1dc4` và diff local đã đo.
- **Giới hạn nghiệm thu (`NOT_IN_CONFIRMED_PHYSICAL_UAT_SCOPE`)**: Ma trận kiểm thử bảo mật âm tính thủ công qua Internet thật, kiểm tra chi tiết `powercfg /requests` quyền Admin & đo giây nhả khóa chính xác, chạy ngâm nhiều giờ qua Internet, các codec ngoài FLAC trên mạng di động thực tế, và cấu hình mạng đặc biệt (xem [`TEST_MATRIX.md`](./TEST_MATRIX.md) & [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md)).
