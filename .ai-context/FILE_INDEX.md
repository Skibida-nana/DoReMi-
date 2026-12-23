# FILE_INDEX.md — Bản đồ điều hướng Source Code DoReMi

- **IPX-01 FIX2 (Artistic Composition & Physical Vinyl)** `computeEclipseTonearmGeometry` (`vinyl-geometry.ts`) & `VinylTurntable.tsx` đặt pivot cần kim Eclipse ở `(645, 905)`; `NveSpectrumCanvas.tsx` & `audio-telemetry.ts` vẽ phổ 360° quanh đĩa Focus; `Sidebar.tsx` ẩn tuyệt đối khi ở Now Playing (chỉ mở qua `Alt+M`); `adaptive-rotation.ts` & `index.css` khôi phục 33⅓ RPM (`1.8s`). [RCA](../docs/design/IPX01_FIX2_ROOT_CAUSE_ANALYSIS.md) · [Báo cáo](../docs/release/IPX01_FIX2_IMPLEMENTATION_REPORT.md)

- **IPX-01 FIX1 (Adaptive Cinematic Playback)** `src/renderer/src/utils/adaptive-rotation.ts` điều khiển tốc độ quay chậm thích ứng (`52–115s/vòng`); `computeAdaptiveLightingProfile` (`adaptive-artwork.ts`) điều phối ánh sáng điện ảnh; `computeEclipseFocusArcGeometry` (`circular-progress.ts`) & `adaptive-geometry.ts` quản lý bố cục Eclipse trên-phải và Orbital 2.1 mở rộng. [Thiết kế](../docs/design/IPX01_FIX1_DESIGN_RESEARCH.md) · [Báo cáo](../docs/release/IPX01_FIX1_IMPLEMENTATION_REPORT.md)

- **IPX-01 (Immersive Playback 2.0)** `src/renderer/src/utils/adaptive-geometry.ts` sở hữu `AdaptiveGeometryModel` thống nhất cho Focus Vinyl 2.0 & Orbital 2.0; `src/renderer/src/utils/radial-waveform.ts` & `use-track-waveform.ts` phục vụ Radial Waveform Seekbar; `VinylTurntable.tsx` hỗ trợ `Picture`/`Artistic`/`Classic` surface & `orbital-circle` presentation; `NowPlayingPage.tsx` điều phối trạng thái và Pure View; `tests/ipx01-immersive-playback-2.0.test.ts` & `scripts/ipx01/visual-qa.cjs` kiểm chứng. [Báo cáo & UAT](../docs/release/IPX01_UAT_REPORT_AND_CHECKLIST.md)

- **NRC-03/04** native/crates/not-audio giữ decoder và PCM ring; native/crates/not-windows/src/audio giữ WASAPI và thiết bị. src/main/native/audio-*.ts giữ giao thức, IPC, controller và Utility Process. scripts/nrc03 và scripts/nrc04 tái lập benchmark và gói thử nghiệm. [Hợp đồng](../docs/native-core/NRC_03_04_NATIVE_AUDIO_CONTRACT.md)

- **NRC-01.1/NRC-02** `scripts/nrc01/run-physical-benchmark.ps1` export desktop/owner evidence. `native/` giữ hai crate và toolchain pin. `src/main/native/` giữ typed bridge/worker và entry experimental, `scripts/nrc02/` giữ build/benchmark verification. [Hồ sơ](../docs/native-core/NRC_02_FINAL_REPORT.md)

- **NRC-01** `docs/native-core/` lưu audit, benchmark matrix và thiết kế Hybrid. `scripts/nrc01/` tạo fixture và đo packaged Windows. [Điểm vào hồ sơ](../docs/native-core/NRC_01_FINAL_REPORT.md) · [Resource baseline và lệnh tái lập](../docs/native-core/NRC_01_RESOURCE_BASELINE.md)

- **Phase 7.3–7.4** `src/shared/contracts/library-source.ts` sở hữu Source ID/capability. `src/renderer/src/stores/library-browse-memory.ts` giữ browse state qua UiStore. `src/renderer/src/components/RemoteLibraryBrowser.tsx` dùng ConnectStore theo trang. `src/main/database/backup-safety.ts` là W11-B0 fixture. [Tiến độ](../docs/phase-7/DOREMI_PHASE7_PROGRESS.md)

- **Last Updated**: 2026-11-30
- **Last Verified Checkpoint**: `PHASE-6.5-FINAL-ACCEPTANCE-RC9-UAT-FIX-20261130`
- **Verification Scope**: Bản đồ điều hướng sau nghiệm thu Phase 6.1–6.5 và triển khai Connect demand cache Phase 6.6.
- **Source References**: `src/`, `qa/`, `scripts/`, `tests/`, `docs/`, `AI_HANDOFF.md`, `.ai-context/ROADMAP.md`, `CHANGELOG.md`
- **Verification Status**: `PHASE 6.1–6.5 CORE ACCEPTANCE PASSED · PHASE 6.6 PRODUCTION CODE INDEXED`

---

## 1. Main Lifecycle, Resilience, Decoders, DB & Connect Backend (`src/main/`)
- **`src/main/index.ts`**, **`src/main/utils/runtime-resilience.ts`**, **`src/main/windows/main-window.ts`**: Hardened Electron shell, `%APPDATA%\Lossless Player`, CSP, `powerMonitor` (`suspend`/`resume`) chuyển tiếp cho cả Host & Client, `connectHostService.dispose()` & `connectClientService.shutdown()` khi `before-quit`.
- **`src/main/database/migrations.ts`** *(SQLite `v10`)*: Bảo toàn 100% schema `v10`; `connect-repository.ts` lưu `connect.host.power_policy` trong `app_preferences`, bỏ qua lệnh ghi cấu hình không đổi, và xuất `getLibraryStateToken()`.
- **`src/main/services/{alac-decoder,flac-stream-sanitizer}.ts`**: Local ALAC WASM (`0.1.1`) + shared `FlacByteSource` sanitizer có trần `8 MB` & `invalidateFlacPlansByPrefix`.
- **`src/main/services/connect/`**:
  - `host-power-manager.ts` *(Mới - Phase 6.5)*: Quản lý 3 chế độ nguồn điện (`follow-system`, `keep-awake-streaming` kèm `45s` đệm + nhả tức thì khi thu hồi, `keep-awake-host-on`) qua `powerSaveBlocker('prevent-app-suspension')` và `powerMonitor` (`suspend`, `resume`, `on-ac`, `on-battery`).
  - `resource-sampler.ts` *(Mới - Phase 6.5)*: Lấy mẫu theo yêu cầu `ScopedHostResourceBreakdown` (`0` timer nền khi không đăng ký), tách bạch tiến trình DoReMi và Tailscale chỉ-đọc.
  - `connect-client.ts` *(Phase 6.5)*: `ScopedHttpsAgentPool` cách ly theo `(hostId, transport, SPKI/origin, gen)` kèm xác minh lại SPKI trên socket tái sử dụng, `inflightTrackMeta`, `remoteLyricsCache` + `inflightLyrics`, khóa `sourceRevision` cho FLAC sanitizer, xử lý `suspend`/`resume`.
  - `remote-playback-buffer.ts` và `connect-client.ts` *(Phase 6.6)*: validation range 206, cache LRU, giữ chỗ đọc/capture, diagnostics thụ động và HEAD tái xác thực khi có hit.
  - `remote-alac-decoder.ts`, `audio-streaming-service.ts` *(6.6.7)*: cửa sổ PCM đầu theo bit depth, slot Host và hủy request đã đóng.
  - `src/renderer/src/player/audio-engine.ts`, `playback-queue.ts`, `src/renderer/src/stores/connect-store-core.ts` *(6.6.7)*: Search context, Auto Continue cùng Host, queue intent và đồng bộ sự kiện media.
  - `resource-budget.ts`, `audio-streaming-service.ts`, `connect-client.ts` *(FIX2)*: admission v1, vòng đời slot, retry body cùng revision và probe FLAC.
  - `src/shared/types/player.ts`, `src/renderer/src/player/audio-engine.ts`, `src/renderer/src/stores/player-store.ts` *(FIX3 Stage D)*: contract activity/intent và selector clock/Lyrics cho Stage E. `scripts/verify-packaged-rc9.mjs --search` chạy Search Local/LAN trong EXE với profile riêng.
  - `src/shared/types/diagnostics.ts`, `src/main/ipc/register-ipc.ts`, `src/preload/index.ts`, `src/renderer/src/player/playback-trace.ts`, `src/renderer/src/pages/SettingsPage.tsx` *(FIX4)*: Playback Diagnostics `schemaVersion: 2`, IPC runtime/GPU/zoom & Save dialog gốc, bảng điều khiển offline-capable trong Cài đặt, đồng bộ `ServerPage.tsx`.
  - `src/renderer/src/utils/animation-policy.ts`, `src/renderer/src/components/VinylTurntable.tsx`, `src/renderer/src/pages/NowPlayingPage.tsx` *(FIX4)*: Sửa kẹt `data-app-hidden="true"` khi mở `BrowserWindow({ show: false })` và bộ lấy mẫu 9 tầng Web Animations API.
  - `src/renderer/src/components/FocusMinimalLyrics.tsx`, `src/renderer/src/utils/focus-radial-layout.ts`, `src/renderer/src/utils/vinyl-geometry.ts` *(FIX3 Accepted Visual Baseline — Bảo toàn 100% SHA-256)*.
  - `host-service.ts` *(Phase 6.5)*: Vòng đời `STOPPED/STANDBY/ACTIVE`, tích hợp `HostPowerManager` & `HostResourceSampler`, đối soát `resume` fail-closed cho Remote Access, `libraryViewCache` lười theo `stateToken`, `inflightArtwork`, `lyricsCache` kèm `mtimeMs` sidecar, timer quét luồng tự tắt.
  - `device-auth-service.ts` *(Phase 6.5)*: `touchDeviceActivityThrottled` (`30s`) + `flushPendingDeviceActivity` + `deviceAuthCache` (`10s`, xóa tức thì khi đổi quyền/token).
  - `remote-alac-decoder.ts` *(Phase 6.5)*: Bản sao độc lập `Buffer.from(decodedChunks[0])` giải phóng bộ nhớ WASM ngay, trần `6 MB` cửa sổ / `3` chỉ mục, tự dọn sau `20s`/`60s` nghỉ.
  - `tailscale-funnel-provider.ts` & `tailscale-cli.ts` *(Phase 6.5 + UAT Fix)*: `upstreamMountBehavior = 'strip-prefix'`, `verifyPublicEndpointReadiness` qua DNS công cộng chặn CGNAT `100.64.0.0/10` / ULA `fc00::/7`, `parseServeConfigPortsStrict`, kiểm tra sở hữu khớp tuyệt đối `localTarget` trên mọi mount, gộp yêu cầu `inflightDetect` + cache `5s` cho trạng thái `ready`.
  - `remote-gateway-service.ts` *(Phase 6.5 UAT Fix)*: Hỗ trợ `upstreamMountBehavior` (`'strip-prefix'` / `'preserve-prefix'`), kiểm tra ranh giới segment chính xác + kiểm tra raw origin-form trước `new URL()` (chặn `.`/`..`, `//`, `%2e`/`%2f`/`%5c`/`%00`, double-encoding).
  - `host-service.ts` *(Phase 6.5 + UAT Fix)*: Vòng đời `STOPPED/STANDBY/ACTIVE`, xác minh sẵn sàng 2 tầng (`probeLoopbackGatewayCapabilities` + `verifyPublicEndpointReadiness`), idempotent `enableRemoteAccess` khi `READY`, hủy `remoteWorkAbort` và đợi HTTP đang xử lý khi `stop`/`dispose`/`before-quit`, đối soát `ownedRemoteRoute` trước khi đổi cổng, `RemoteShutdownReason` + `remoteLastError`, tích hợp `HostPowerManager` & `HostResourceSampler`.
  - `host-identity-service.ts` *(Phase 6.5)*: Cache khóa công khai + `releasePrivateKeyFromMemory()` khi `STOPPED`.
  - `smart-connection-manager.ts`, `network-monitor.ts`, `audio-streaming-service.ts`, `resource-budget.ts`, `remote-trust.ts`, `lan-discovery-service.ts`, `secret-storage.ts`, `lan-direct-provider.ts`, `filesystem-guard.ts`.

## 2. Shared Contracts, IPC & UI (`src/shared/`, `src/preload/`, `src/renderer/src/`)
- **`src/main/services/connect/connect-work-barrier.ts`**, **`src/main/utils/quit-cleanup.ts`**: Chặn IPC mới, đợi công việc Connect đang chạy. Quit Electron một lần và đóng DB sau drain. `RemoteOwnedRouteRecord.activationPending` giữ trong JSON cũ của Connect repository.
- **`src/shared/contracts/{channels,connect-pairing}.ts`**, **`src/shared/types/{connect,ipc}.ts`**, **`src/preload/index.ts`**, **`src/main/ipc/register-ipc.ts`**: `getUtf8ByteLength` dùng `TextEncoder` tương thích sandboxed Renderer (`<= 2048 B`), kiểm tra chặt `confirmPublicExposure === true`, các kiểu `RemoteReadinessStage`/`RemoteProbeFailureKind`/`RemoteShutdownReason`, kênh `CONNECT_HOST_SET_POWER_POLICY` & `CONNECT_HOST_GET_RESOURCE_BREAKDOWN`.
- **`src/renderer/src/stores/connect-store-core.ts`**, **`src/renderer/src/pages/ServerPage.tsx`**: Tách `refreshSnapshots({ silent: true })` kèm `hostSnapshotEpoch` & khóa `remoteAccessAction`, gắn `key` riêng cho nút Bật/Tắt Remote HTTPS, hiển thị `remoteReadinessStage`/`remoteLastShutdownReason`/`remoteLastError` trong Chẩn đoán, bảo toàn `UI-BACKLOG-01..05`.

## 3. Tests, Benchmarks, Docs, QA & Artifacts
- **`src/renderer/src/stores/connect-store.ts`**, **`src/renderer/src/app/App.tsx`** và **`src/main/ipc/register-ipc.ts`** phối hợp signal `CONNECT_CLIENT_PLAYBACK_CONTEXT` cho vòng đời cache remote.
- **`tests/phase66-remote-playback-buffer.test.ts`**, **`tests/phase63-remote-playback-e2e.test.ts`**, **`tests/phase64-playback-handover-e2e.test.ts`** bao phủ giới hạn, byte/PCM parity, handover và so sánh A/B. [Kết quả và artifact](../docs/phase-6/PHASE_6.6_REPORT.md).
- **`tests/phase65-{physical-uat-regressions,power-management,resource-lifecycle}.test.ts`** + `53` tệp test trước đó = **56 tệp (`237/237` PASS)**.
- **`scripts/{run-electron-ts.mjs,benchmark-phase65.ts,soak-phase65.ts,verify-windows-power-phase65.mjs,verify-packaged-rc9.mjs}`**, **`scripts/codex/{run-codex-review.ps1,review-schema.json}`**, **`qa/logs/phase65-*.json`**, **`qa/logs/codex-*.{json,jsonl}`**.
- **`docs/phase-6/PHASE_6.5_{RESOURCE_ARCHITECTURE,POWER_MANAGEMENT,BENCHMARK_REPORT,RESOURCE_LIFECYCLE,WINDOWS_UAT,REPORT}.md`**, **`docs/phase-6/PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md`**, **`docs/phase-6/PHASE_6.6_{PLAN,REPORT,WINDOWS_UAT}.md`**, **`.ai-context/{ROADMAP,PROJECT_CONTEXT}.md`**, **`AI_HANDOFF.md`**, **`release/v1.0.0-rc.9-uat-fix/*`** *(và bảo toàn `release/v1.0.0-rc.1..rc.9`)*, **`backups/phase-6.4-pre-phase65-checkpoint/`**.
