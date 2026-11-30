# ARCHITECTURE_MAP.md — Bản đồ kiến trúc thực tế DoReMi

- **Last Updated**: 2026-11-30
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130`
- **Verification Scope**: Kiến trúc thực tế **Audio Engine (`RUNTIME_ACTIVE` + Handover Recovery)**, **DoReMi Connect Phase 6.1–6.5 (`RUNTIME_OPT_IN` — SmartConnectionManager + Scoped Keep-Alive Pool + HostPowerManager + HostResourceSampler + LAN Direct TLS Pinning + Remote HTTPS qua Tailscale Funnel `strip-prefix` + Public-DNS Readiness Verification)**, **Codec Engine (`ISOLATED`)**, SQLite schema **`v10`**, và **User Guide (`v1.0.0-rc.9`)**.
- **Source References**: `src/main/services/connect/*`, `src/renderer/src/player/audio-engine.ts`, [`docs/phase-6/PHASE_6.5_RESOURCE_ARCHITECTURE.md`](file:///G:/Source%20code%20DoReMi/docs/phase-6/PHASE_6.5_RESOURCE_ARCHITECTURE.md), [`docs/phase-6/PHASE_6.5_POWER_MANAGEMENT.md`](file:///G:/Source%20code%20DoReMi/docs/phase-6/PHASE_6.5_POWER_MANAGEMENT.md), [`docs/phase-6/PHASE_6.6_PLAN.md`](file:///G:/Source%20code%20DoReMi/docs/phase-6/PHASE_6.6_PLAN.md)
- **Verification Status**: `PHASE 6.1–6.5 CORE ACCEPTANCE PASSED · PHASE 6.6 WINDOWS CANDIDATE VERIFIED · PHYSICAL_UAT_PENDING`

---

## 1. Phân loại trạng thái tích hợp thực tế
- **Đang hoạt động (`RUNTIME_ACTIVE`)**: Core Electron/SQLite `v1–v10`, `verifyDatabaseIntegrity()`, `RuntimeResilience`, FLAC Sanitizer (`FlacByteSource` có khóa `sourceRevision` & trần `8 MB`), `@mgz-dev/alac 0.1.1` WASM (Local + Remote Range với bản sao PCM độc lập & tự dọn `20s`/`60s`), `AudioDspGraph`, `PlaybackQueueController` (Album-aware Smart Shuffle + Auto Continue), `AudioEngine.recoverCurrentTrackTransport` (`?ho=<seq>`), Unified Focus Player, Virtualized Queue & Library, `AboutSection` & `UserGuideSection`.
- **Tùy chọn Opt-In (`RUNTIME_OPT_IN` — Mặc định `0` cổng mạng, `0` khóa chống ngủ, `0` timer quét khi tắt)**:
  - **Resource & Power Management (Phase 6.5)**: `ScopedHttpsAgentPool` tái sử dụng kết nối an toàn theo từng `(hostId, transport, SPKI/origin)`, gom nhịp ghi SQLite `30s`, `HostPowerManager` (`follow-system` mặc định, `keep-awake-streaming` + `45s` đệm, `keep-awake-host-on` dùng `prevent-app-suspension`), đối soát `suspend`/`resume` fail-closed, `HostResourceSampler` theo yêu cầu (`0` timer nền khi không gọi).
  - **Smart Connection Manager (Phase 6.4)**: 3 chế độ `Automatic` / `LAN Only` / `Remote Only`, `NetworkChangeMonitor` tắt khi nghỉ, mDNS rediscovery chống giả mạo, `Make-Before-Break` & `Break-Before-Make`.
  - **LAN Direct (Phase 6.1–6.2)** & **Remote HTTPS (Phase 6.3)**: `ConnectHostService` (`STOPPED -> STANDBY -> ACTIVE`, giải phóng khóa riêng khi `STOPPED`), `RemoteGatewayService` loopback `127.0.0.1`, token tách biệt `r1.*` vs LAN, Client không cần Tailscale/VPN.
- **Cô lập có chủ đích (`ISOLATED` Backend)**: Toàn bộ Codec Engine (`src/main/services/codec/*`) — `0` static import từ Renderer hay Audio/Connect hot paths.
- **Quit Connect**: Barrier IPC chặn việc mới, hủy tác vụ được hỗ trợ, đợi Host HTTP và Client background, sau đó đóng SQLite. **6.6.1** ghi native buffers, FLAC/ALAC representation, proposal demand cache và admission trong [kế hoạch](../docs/phase-6/PHASE_6.6_PLAN.md).
- **Phase 7 UI Backlog**: Library thống nhất (`7.2`), Host gauges và Server UI tối giản (`7.4`). Các vấn đề Vinyl/Lyrics còn lại sau 6.6.7 theo [KNOWN_ISSUES](./KNOWN_ISSUES.md).
- **Phase 6.6**: Connect Client sở hữu cache RAM 4 MiB cho byte direct-original, với 2 MiB giữ chỗ chung và cửa sổ PCM ALAC 6 MiB hiện có. Mỗi hit HEAD xác thực trên transport hiện hành. Lifecycle observer từ renderer gửi trạng thái qua IPC, hủy managed work khi hết hiệu lực. FLAC chuẩn hóa và ALAC WASM tiếp tục đi qua pipeline sẵn có. Speculative network tắt. [Báo cáo](../docs/phase-6/PHASE_6.6_REPORT.md).
- **Phase 6.6.7**: ALAC 16 bit đến 48 kHz có cửa sổ PCM đầu ngắn. AudioEngine gọi resolver Connect khi queue remote tự kết thúc, theo connection generation và cùng Host. Trạng thái Vinyl bắt nguồn từ media của Client. [Báo cáo](../docs/phase-6/PHASE_6.6.7_REPORT.md).
- **Kế hoạch tương lai**: Phase 6.7 / 6.8 giữ `UNCONFIRMED` theo [ROADMAP](./ROADMAP.md).
