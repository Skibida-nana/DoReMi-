# Báo cáo Kỹ thuật & Nghiệm thu Ứng viên — DoReMi Phase 6.6.7 UAT-FIX4

- **Task ID**: `PHASE-6.6.7-UAT-FIX4` (*Task 1 Final Stabilization — Vinyl Runtime Diagnostics & Fast Track Transition*)
- **Chế độ điều phối**: `HYBRID` (**Antigravity** điều phối chính & thực thi UI / Visual Regression; **Codex CLI** thực thi backend, mạng, diagnostics core, warmup và kiểm tra chéo độc lập `read-only`)
- **Ứng viên phát hành**: [`release/v1.0.0-rc.9-phase66-uat-fix.4/`](../../release/v1.0.0-rc.9-phase66-uat-fix.4/) (`buildId = phase66.7-uat-fix4-20261201`, Git base `2ae46070c3f7bd89aaa6630ece1e543a6d0fcea2`)
- **Điểm khôi phục trước FIX4**: [`backups/phase-6.6.7-pre-uat-fix4-checkpoint/`](../../backups/phase-6.6.7-pre-uat-fix4-checkpoint/README-ROLLBACK.md) (`53` tệp working tree FIX3, `344` mã băm SHA-256 mã nguồn, `5/5` artifact FIX3 nguyên vẹn)

---

## 1. Tổng hợp Đóng góp Đa Agent (`Antigravity` + `Codex CLI`)

| Giai đoạn | Chủ sở hữu thực thi (Single-Writer) | Nội dung bàn giao & Bằng chứng |
|---|---|---|
| **Stage A** | **Antigravity** | Kiểm tra trạng thái Git, lưu recovery checkpoint FIX3, phân tích pháp y log 64 request của Máy B ([`fix4-machine-b-fix3-input.json`](../../qa/logs/fix4-machine-b-fix3-input.json)), thiết lập runner khóa quyền ghi theo tệp và ghi telemetry vào [`qa/logs/codex-usage.jsonl`](../../qa/logs/codex-usage.jsonl). |
| **Stage B** | **Codex CLI** (`FIX4-STAGE-B-DIAG-BACKEND`) | Nâng cấp `playback-trace.ts` lên `schemaVersion: 2` (`IDLE -> RECORDING -> STOPPED -> EXPORT`, trần `1024` sự kiện / `15` phút, hạn ngạch `512` mẫu Vinyl + gộp mẫu trùng, `0` timer khi nghỉ), bổ sung IPC lấy thông tin runtime/GPU/zoom và hộp thoại Save gốc, gắn cột mốc `T0`–`T12` trong `AudioEngine` & `ConnectStore` ([`fix4-codex-stage-b.md`](../../qa/logs/fix4-codex-stage-b.md)). |
| **Stage C & D** | **Antigravity** | Bổ sung mục **Cài đặt → Chẩn đoán phát nhạc** hoạt động 100% offline không cần Host/Client, đồng bộ `ServerPage.tsx` (xuất bản chụp không ngắt phiên đang ghi + hộp thoại xác nhận trước khi ghi đè phiên chưa lưu), thu mẫu 9 tầng runtime trên `[data-testid="vinyl-rotor"]` (gồm Web Animations API `currentTime`/`playbackRate`/`pending`, `computedTransform`, lý do chặn chi tiết), và sửa lỗi kẹt cờ `data-app-hidden="true"` khi cửa sổ khởi tạo với `BrowserWindow({ show: false })` trong [`animation-policy.ts`](../../src/renderer/src/utils/animation-policy.ts). Đạt `12/12` cổng GUI E2E ([`verification-summary.json`](../../qa/logs/fix4-packaged-diagnostics-ui-e2e/verification-summary.json)). |
| **Stage E & F** | **Codex CLI** (`FIX4-STAGE-E-F-TRANSITION-AND-WARMUP`) | Gộp request Artwork trùng đang bay (`4 → 1` GET) có giới hạn ngân sách `<= 1.5 MiB` và nhường ưu tiên cho luồng audio foreground (`PERF-NEW-01`); bổ sung `flacPlanHint` nhẹ trên Host cho cả duyệt danh mục lẫn chi tiết bài và gộp probe FLAC `32 KiB` (`PERF-NEW-02`); chia sẻ probe ALAC `128 KiB`, chỉ tải phần đuôi `moov` còn thiếu, tái sử dụng cửa sổ PCM đầu tiên kèm xác thực `HEAD` sống (`PERF-NEW-03`); bật **Conditional Next-Track Warmup** ở cuối bài (`<= 18s`) cho metadata + ALAC container/PCM đầu tiên trong trần `<= 24 MiB` ([`fix4-codex-stage-e-f.md`](../../qa/logs/fix4-codex-stage-e-f.md)). |
| **Stage G** | **Antigravity** (Visual) + **Codex CLI** (`read-only` 2 vòng + sửa) | Antigravity xác minh `20` ảnh chụp GUI (`14/14` cấu hình viewport/zoom `0` chồng chữ, `51/51` frame rAF `0` chồng chữ, `3/3` tệp hình học Focus Vinyl khớp tuyệt đối SHA-256 của FIX3 → `VISUAL_APPROVED`, [`manifest.json`](../../qa/logs/fix4-visual-stage-g/manifest.json)). Codex `read-only` thực hiện 2 vòng kiểm tra chéo độc lập ([`codex-fix4-stage-g-review.json`](../../qa/logs/codex-fix4-stage-g-review.json), [`codex-fix4-stage-g-review-r2.json`](../../qa/logs/codex-fix4-stage-g-review-r2.json)); toàn bộ phát hiện (streaming trực tiếp artwork lớn/vượt ngân sách, `HEAD` xác thực lại ALAC đã cache, bỏ prefetch artwork khi warmup, quét header FLAC nhẹ tối đa 4 luồng khi duyệt catalog và xóa `flacPlanHint` cũ khi tệp nguồn đổi revision) đã được xử lý và phủ test hồi quy (`17/17 PASS`). |
| **Stage H** | **Antigravity** | Chạy toàn bộ suite kiểm thử tự động (`272/272 PASS`), benchmark tài nguyên Phase 6.5 (`25/25 PASS`), đo chuyển bài `N = 20` mẫu trên Local/LAN/Remote HTTPS, đóng gói `release/v1.0.0-rc.9-phase66-uat-fix.4/`, xác minh trực tiếp trên `DoReMi.exe` đóng gói và cập nhật tài liệu + bộ nhớ dự án. |

---

## 2. Phân tích Nguyên nhân Gốc & Trạng thái Thực tế Từng Vấn đề

1. **`DIAG-NEW-01` (Thiếu giao diện Playback Diagnostics & xuất `sessionId: null, events: []`) — `RESOLVED_IN_LAB`**:
   - **Nguyên nhân gốc**: Ở FIX3, `SettingsPage.tsx` chưa có mục Chẩn đoán phát nhạc; người dùng bấm trực tiếp nút `Xuất JSON` trong `ServerPage` khi chưa khởi tạo phiên ghi nên `playbackTrace.stop()` kết thúc trên phiên rỗng và xuất tệp chỉ có snapshot kết nối (`sessionId: null, events: []`).
   - **Giải pháp**: Đưa bảng điều khiển **Chẩn đoán phát nhạc** đầy đủ vào **Cài đặt** (hoạt động ngay cả khi chỉ nghe Local), hiển thị cảnh báo rõ khi chưa có sự kiện, giữ sự kiện khi bấm **Dừng ghi**, hỗ trợ xuất snapshot khi đang ghi mà không làm dừng phiên ghi, và cảnh báo xác nhận trước khi ghi đè phiên chưa lưu.

2. **`UI-BACKLOG-01` (Đĩa than trên Máy B không quay cả ở Local, LAN và Remote) — `PARTIAL` (`FIX4-A` hoàn tất, `FIX4-B` chờ trace vật lý từ Máy B)**:
   - **Lỗi thực tế đã tìm thấy và sửa trong mã nguồn**: Cửa sổ chính khởi tạo với `BrowserWindow({ show: false })` khiến `sharedResumeState.isHidden` trong `animation-policy.ts` khởi đầu bằng `true` (`data-app-hidden="true"`). Nếu cửa sổ hiển thị mà không phát sinh sự kiện `visibilitychange` hoặc `focus` kế tiếp, **chỉ riêng** `@keyframes lp-vinyl-spin` bị khóa cứng ở `paused !important` trong khi mọi hiệu ứng CSS transition khác (`modeTransitionMs`, `lyricsTransitionMs`, cần kim, Gallery) vẫn chạy bình thường — khớp hoàn toàn với triệu chứng người dùng mô tả trên Máy B. Đã sửa đồng bộ lại `!document.hidden` ngay khi mount và khi có tương tác chuột/phím.
   - **Báo cáo trung thực về Máy B**: Vì trên Máy B vật lý cũng có thể đồng thời tồn tại thiết lập profile lưu sẵn (`vinylAnimation: false`) hoặc cờ `prefers-reduced-motion: reduce` từ Windows (nơi DoReMi vẫn cho chạy transition ngắn `120 ms` nhưng dừng `@keyframes` quay vô tận) hay khác biệt GPU compositor, nguyên nhân vật lý trên Máy B giữ trạng thái **`NOT_CONFIRMED`** cho đến khi kiểm tra lại bản FIX4 (hoặc đọc tệp `Machine-B-Vinyl-FIX4.json`).

3. **`BUF-UAT-01` (Chuyển bài Remote mất 3–4 giây) — `IMPROVED_IN_LAB · PHYSICAL_RETEST_PENDING`**:
   - **Nguyên nhân gốc từ log thực tế 64 request của Máy B**: (a) 4 vùng giao diện gọi trùng `GET /artwork` cùng lúc với luồng mở audio (`24/64` tổng request là artwork); (b) FLAC phải dò tuần tự nhiều Range nhỏ để kiểm tra `ID3`/`PICTURE`; (c) ALAC tải chồng lấn `64 KiB` đầu với `moov` và chờ thêm request header WAV.
   - **Giải pháp**:
     - Gộp request Artwork trùng đang bay (`4 → 1` GET, không lưu cache dài hạn sau khi xong để bảo toàn thu hồi quyền tức thì) và giới hạn tối đa `1` request artwork nền khi đang mở luồng audio foreground.
     - Host đính kèm `flacPlanHint` đã kiểm chứng theo `sourceRevision` (chỉ đọc header khối nhẹ, `0` byte cấp phát đệm chuẩn hóa khi duyệt catalog, giới hạn tối đa `4` lượt kiểm tra đồng thời) giúp FLAC chuẩn bỏ hoàn toàn bước probe Range khi phát từ danh sách đã duyệt (`0` probe). Các tệp FLAC cần chuẩn hóa gộp đọc đầu tệp `32 KiB` dùng chung.
     - ALAC dùng probe đầu `128 KiB` chia sẻ, chỉ tải phần đuôi `moov` chưa có, giải mã sẵn cửa sổ PCM đầu tiên khi dữ liệu đầu đủ packet (giữ nguyên cửa sổ `48` packet cho ALAC 24-bit để tránh hụt đệm ở băng thông thấp), và xác thực `HEAD` sống (`ETag` + `X-DoReMi-Source-Revision`) trước khi tái sử dụng cache ALAC.
     - **Conditional Next-Track Warmup (`CONDITIONAL`)**: Khi bài hiện tại còn `<= 18s`, đang thực sự `playing`, có duy nhất 1 ứng viên kế tiếp và không có khởi động foreground cạnh tranh, Client chuẩn bị trước metadata + chỉ mục/cửa sổ PCM đầu cho ALAC (không tải trước artwork, không tải trước luồng raw direct-original; hủy tức thì khi Pause/Stop/Seek/đổi bài/ngắt kết nối/thu hồi quyền). **Adaptive Forward Buffer** cho bài đang phát giữ trạng thái **`DISABLED`** trung thực.

---

## 3. Kết quả Đo Hiệu năng Chuyển bài (`N = 20` Mẫu Mỗi Kịch bản trên Mã Nguồn FIX4 Cuối)

Nguồn dữ liệu thô: [`qa/logs/fix4-final-n20-transition-benchmark.json`](../../qa/logs/fix4-final-n20-transition-benchmark.json) (đo từ lúc phát yêu cầu media + **4 yêu cầu UI artwork đồng thời** đến khi nhận khối dữ liệu audio khả dụng đầu tiên; so sánh đối chiếu cùng RTT `160 ms` với baseline FIX3 trong [`qa/logs/fix4-transition-benchmark.json`](../../qa/logs/fix4-transition-benchmark.json)).

| Môi trường & Kịch bản (`N = 20` mẫu/kịch bản) | FIX3 Baseline Median (Request HTTP) | FIX4 Median | FIX4 p95 (`N = 20`) | FIX4 Min–Max | FIX4 Số Request HTTP (Audio + 4× UI Artwork) |
|---|---:|---:|---:|---:|---:|
| **Local** · FLAC | — | **0.56 ms** | 1.23 ms | 0.42–5.54 ms | 0 (Local stream) |
| **Local** · ALAC 16-bit (WASM) | — | **1.58 ms** | 2.20 ms | 1.34–4.74 ms | 0 (Local stream) |
| **Local** · WAV | — | **0.26 ms** | 0.39 ms | 0.22–0.44 ms | 0 (Local stream) |
| **LAN (`4 ms` RTT)** · FLAC từ danh sách đã duyệt (`flacPlanHint`) | — | **16.40 ms** | 17.34 ms | 15.77–18.74 ms | **2** (`1` audio + `1` artwork gộp) |
| **LAN (`4 ms` RTT)** · FLAC Cold | — | **30.90 ms** | 31.33 ms | 29.79–32.31 ms | **3** |
| **LAN (`4 ms` RTT)** · ALAC 16-bit Cold | — | **31.24 ms** | 43.56 ms | 29.34–46.03 ms | **3** |
| **LAN (`4 ms` RTT)** · WAV Cold | — | **30.83 ms** | 31.79 ms | 29.51–32.25 ms | **3** |
| **Remote HTTPS (`160 ms` RTT)** · FLAC từ danh sách đã duyệt (`flacPlanHint`) | 521.0 ms (`7` req) | **172.27 ms** | **174.35 ms** | 169.76–174.75 ms | **2** (`-71.4%` request) |
| **Remote HTTPS (`160 ms` RTT)** · FLAC Cold | 521.0 ms (`7` req) | **342.60 ms** | **344.60 ms** | 340.25–346.17 ms | **3** (`-57.1%` request) |
| **Remote HTTPS (`160 ms` RTT)** · FLAC + ID3v2 chuẩn hóa | 1,199.0 ms (`11` req) | **513.29 ms** | **514.85 ms** | 510.92–516.82 ms | **4** (`-63.6%` request) |
| **Remote HTTPS (`160 ms` RTT)** · ALAC 16-bit Cold | 695.0 ms (`8` req) | **343.04 ms** | **354.69 ms** | 339.62–355.13 ms | **3** (`-62.5%` request) |
| **Remote HTTPS (`160 ms` RTT)** · ALAC 16-bit đã Warmup (`<= 18s` cuối bài trước) | 695.0 ms (`8` req) | **172.16 ms** | **173.66 ms** | 169.95–174.31 ms | **2** (`1` `HEAD` xác thực + `1` artwork) |
| **Remote HTTPS (`160 ms` RTT)** · ALAC 24-bit Cold (`48` packet) | 539.0 ms (`7` req) | **528.67 ms** | **534.32 ms** | 520.72–537.80 ms | **4** |
| **Remote HTTPS (`160 ms` RTT)** · WAV Cold | 339.0 ms (`6` req) | **342.27 ms** | **346.67 ms** | 339.91–347.14 ms | **3** (`-50.0%` request) |

> **Giới hạn trung thực của phép đo**: Các số liệu trên đo qua HTTPS cục bộ xác minh CA riêng với độ trễ RTT tiêm có kiểm soát (`4 ms` / `160 ms`), chưa bao gồm biến thiên băng thông relay Tailscale Funnel ngoài Internet thực tế và độ trễ giải mã đầu ra thiết bị âm thanh vật lý trên 2 máy của người dùng.

---

## 4. Kiểm thử Tự động, Tài nguyên, Đóng gói & Khôi phục

- **Kiểm thử tĩnh & bảo mật**: `npm.cmd run lint` (`PASS`), `npm.cmd run build` (`PASS`), `npm.cmd run docs:sync -- --check` (`PASS`), `npm.cmd run codecs:verify` (`PASS`), `npm.cmd audit --omit=dev` (`0` lỗ hổng — [`fix4-final-npm-audit.log`](../../qa/logs/fix4-final-npm-audit.log)).
- **Toàn bộ Electron Test Suite**: **`272 PASS · 0 FAIL · 0 SKIP`** ([`fix4-final-electron.log`](../../qa/logs/fix4-final-electron.log)), bao gồm toàn bộ hồi quy byte/PCM SHA-256 parity cho FLAC, FLAC chuẩn hóa, WAV và ALAC 16/24-bit qua nhiều lần Seek.
- **Benchmark Tài nguyên Phase 6.5 (`25/25` kịch bản)**: **`25/25 PASS · 0 ERRORS`** ([`fix4-final-resources.json`](../../qa/logs/fix4-final-resources.json)) — `peakManagedBytes = 1.50 MiB` (trần `<= 24 MiB`), `managedBytes = 0` & `finalPostShutdownArrayBuffersMb = 0` sau khi tắt, `finalPostShutdownRssMb = 121.57 MB` (thấp hơn `149.84 MB` của FIX3), `0` foreground eviction, `0` vi phạm trần bộ nhớ.
- **Xác minh thực tế trên `DoReMi.exe` đóng gói**:
  - Smoke 2 lần khởi động bền vững SQLite `v10` + DPAPI, nâng cấp profile từ `release/v1.0.0-rc.9-phase66-uat-fix.3`, tự động phát tiếp từ Search trên Local & LAN, và xuất trace JSON với `build.buildId = "phase66.7-uat-fix4-20261201"` ([`fix4-final-packaged-audited.json`](../../qa/logs/fix4-final-packaged-audited.json)).
  - Luồng GUI đầy đủ `Settings → Start → Library → Focus Vinyl → Pause/Resume/Next → Settings → Stop → Export JSON` thu `57` sự kiện hợp lệ, `redactionClean = true` ([`verification-summary.json`](../../qa/logs/fix4-packaged-diagnostics-ui-e2e/verification-summary.json)).

### Bảng Mã Băm SHA-256 (`release/v1.0.0-rc.9-phase66-uat-fix.4/SHA256SUMS.txt`)

| Tệp phát hành | SHA-256 |
|---|---|
| `DoReMi-1.0.0-rc.9-x64-setup.exe` | `d20e82d83b3d10cc88b44f104416637961c8f6fb812d64be2c6789785bc2cf4e` |
| `DoReMi-1.0.0-rc.9-x64-portable.exe` | `430c0a752238599d81b273418d7c2f7a4a3bf7527b2f5fe57cc31215164218f7` |
| `DoReMi-1.0.0-rc.9-x64-portable.zip` | `57225ea6365cbaf769c7f36da8c9ba84357199dc73c6cea93f1076e092431f0f` |
| `win-unpacked/DoReMi.exe` | `54a9b23419f46c461183e11179eb06eb27686e5fa0046f1e94a23ff8e3921a70` |
| `win-unpacked/resources/app.asar` | `070c01f19c1e1bc15dc00ed19512288e53955f4facfb62e781e3deed905bfc10` |

Toàn bộ `17/17` manifest phát hành trước (bao gồm `5/5` tệp của `release/v1.0.0-rc.9-phase66-uat-fix.3/`) và `43/43` bundle biên dịch trong `app.asar` đã được đối chiếu khớp tuyệt đối ([`fix4-final-release-evidence.json`](../../qa/logs/fix4-final-release-evidence.json)).

- **Safe Windows Sleep (`§39`)**: Đã kiểm tra chỉ-đọc `powercfg /a` & `powercfg /requests` ([`fix4-final-sleep-check.json`](../../qa/logs/fix4-final-sleep-check.json)) và **bỏ qua đưa máy vào Sleep** (`SKIPPED · TASK_PARTIAL`) vì Task 1 còn chờ xác nhận thực địa trên Máy B.

```text
TASK_1: PARTIAL
AGENT_POLICY: HYBRID
ORCHESTRATOR: Antigravity
CODEX_CLI_DELEGATION: USED
PLAYBACK_DIAGNOSTICS_UI: PASS
LOCAL_DIAGNOSTICS_EXPORT: PASS
VINYL_RUNTIME_DIAGNOSTICS: READY
VINYL_ROOT_CAUSE: NOT_CONFIRMED
MACHINE_B_PHYSICAL_VINYL: PENDING
ARTWORK_REQUEST_DEDUP: PASS
FLAC_STARTUP_OPTIMIZATION: PASS
ALAC_STARTUP_OPTIMIZATION: PASS
NEXT_TRACK_WARMUP: CONDITIONAL
ADAPTIVE_FORWARD_BUFFER: DISABLED
TRACK_TRANSITION_TARGET: PARTIAL
CONTINUOUS_REMOTE_STABILITY: PRESERVED
PROTECTED_FIX3_UI: PRESERVED
AUDIO_INTEGRITY: PASS
AUTOMATED_TESTS: 272 PASS · 0 FAIL · 0 SKIP
RESOURCE_BENCHMARK: 25/25 · 0 ERRORS
PACKAGED_VERIFICATION: PASS
RELEASE_CANDIDATE: release/v1.0.0-rc.9-phase66-uat-fix.4/
TASK_2: NOT_STARTED
TASK_3: NOT_STARTED
FINAL_ACCEPTANCE: AWAITING_USER_VALIDATION
SLEEP_STATUS: SKIPPED · TASK_PARTIAL
```
