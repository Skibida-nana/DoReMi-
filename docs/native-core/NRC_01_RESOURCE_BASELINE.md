# NRC-01 · Windows Stable resource baseline

### Artifact và môi trường

| Mục | Giá trị xác minh ngày 04/12/2026 |
|---|---|
| Repo / branch / commit | `lossless-player` · `feature/nrc-windows-native-core` · `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba` |
| Build | NỐT Windows v1.0.0 x64, package `lossless-player`, Electron 45.4.1, electron-vite 6.0.0, electron-builder 26.18.0. Gói nội bộ unsigned. |
| Dependency lock | Host Node 26.13.1; React 19.3.1, TypeScript 7.0.2, better-sqlite3 13.2.0, music-metadata 12.8.1, @mgz-dev/alac 0.1.1. |
| Data / config | SQLite schema v10, WAL, appId `com.losslessplayer.desktop`, legacy userData `%APPDATA%\Lossless Player`. NSIS/portable ZIP/EXE của bản v1.0.0. [Lockfile](../../package-lock.json) · [Builder](../../electron-builder.yml) · [Migration](../../src/main/database/migrations.ts) |
| Host đo | Windows 11 Pro 10.0.26200; Core i5-14600K (20 logical CPUs), 31.65 GiB RAM, NVMe SSD/NTFS, Balanced; RTX 3060, 1920×1080 100 Hz. Realtek High Definition Audio có mặt. Endpoint active, mix format và DAC chưa xác minh. |
| Hash unpacked | EXE `f8f163729fe43d481d86ebbf5759dd80b31c21102854dcebccf0edc6a1b27b67`; app.asar `df2060f2a9604634277baa9d38c88769becee96155b19a7e0eb18a59911ad8f9`. |

Working tree khi Codex tiếp tục gồm checkpoint NEXT_TASK và hai fixture scripts từ lượt trước. Nghiệm thu vật lý 40/40 PASS thuộc Windows release gate lịch sử. [Checkpoint Stable](../../.ai-context/CURRENT_STATE.md) · [Stable manifest](../../release/v1.0.0/SHA256SUMS.txt)

### Packaged Windows desktop

Idle Home profile trống, 60 mẫu trong 302.13 giây sau 5 giây settle. Cây đo giữ bốn PID, có sáu tiến trình của phiên NỐT khác đang mở tại preflight. CPU % chia CPU time delta cho wall time và 20 logical CPUs. Working set median tính theo role. Đo I/O bằng byte transfer của mỗi process giữa mẫu đầu và cuối.

| Process | CPU trung bình / peak interval (%) | Private bytes median / peak (MiB) | Working set median (MiB) |
|---|---:|---:|---:|
| Main | 0.0093 / 0.1381 | 83.89 / 96.12 | 163.78 |
| Renderer | 0.0005 / 0.0153 | 37.18 / 41.55 | 123.53 |
| GPU process | 0.0057 / 0.0306 | 128.56 / 129.65 | 160.31 |
| Utility | 0.0013 / 0.0299 | 11.48 / 11.85 | 104.35 |
| Process tree | **0.0168 / 0.1535** | **261.10 / 278.98** | — |

Private bytes đi từ 278.98 xuống 261.34 MiB trong cửa sổ đo. I/O transfer toàn cây là khoảng 0.004 MiB read và 0.006 MiB write. GPU process chiếm khoảng 49% median private bytes của cây ở idle. Chỉ số CPU và memory của GPU process không đại diện GPU engine utilization hoặc VRAM.

Cả năm lần đều dùng profile mới. Launch → visible HWND lần đầu 420 ms (OS cache chưa kiểm soát). Bốn lượt tiếp theo 385, 331, 334 và 350 ms (median 342 ms, N=4). Graceful close → Main exit 129, 119, 131, 116 và 129 ms (median 129 ms). Minimize/restore xác nhận trạng thái HWND một lần; độ phân giải phụ thuộc polling nên không dùng làm UI animation latency. [Cách tái chạy và giới hạn](NRC_01_BENCHMARK_MATRIX.md#protocol-tái-đo)

Packaged format probe đạt **8/8** fixture ở cả Local và LAN loopback. Mỗi lần sau Host stop có 0 active stream và power blocker đã tắt. Packaged Search phát tiếp bài sau fixture 3 giây trong 3.043 s Local và 3.033 s LAN loopback. Đây là elapsed tới UI natural continuation, gồm thời lượng track. Boot 2 đọc lại fixture database và giữ Host policy, một thiết bị authorized và một Host remembered.

### Library và artwork (synthetic service benchmark)

| Workload | Kết quả | Method scope |
|---|---:|---|
| Snapshot 100 / 1k / 5k / 10k / 50k | 0.62 / 4.90 / 22.91 / 45.91 / 297.75 ms | getSnapshot service |
| 50k serialize thử | 97.03 ms, 87,346,548 bytes | V8 serialize riêng; IPC production chưa trace |
| 50k ranked search | 43.85 ms | Search algorithm, chưa đo input-to-paint |
| 1k rescan có cập nhật / steady | 1,130.69 / 39.03 ms | Fixture rescan, lượt steady skip 1,000 |
| Adaptive artwork 200 lần / radial + queue 5k | 122.46 / 11.50 ms | Microbench thuật toán, chưa bao gồm compositor |

Library benchmark dùng Electron-as-Node 45.4.1 (Node 24.22.3 embedded) và một lượt workload. Source test và package smoke dùng module boundaries khác nhau. 50k snapshot/serialization là chi phí đã đo ở service, cần IPC và UI trace để xác nhận ảnh hưởng đối với người dùng. [Phase 5.1 benchmark](../../scripts/benchmark-phase51.ts)

### Renderer production bundle

Driver Electron với production bundle, profile tạm và 6 WAV synthetic đạt 16/16 assertions và lưu 13 ảnh. Có Focus Vinyl/tonearm/lyrics đa dòng, Mini giữ chung playback, Glass preferences và custom wallpaper exclusion. [Visual driver](../../scripts/capture-phase710-rc5-visual.cjs) · [Manifest runtime](../../qa/logs/nrc01/visual/manifest.json)

| Single snapshot | Main WS (MiB) | Renderer WS (MiB) | GPU process WS (MiB) | Utility WS (MiB) |
|---|---:|---:|---:|---:|
| Frosted Default Home | 133.54 | 116.39 | 129.59 | 53.11 |
| Frosted Custom Wallpaper Profile | 161.13 | 175.85 | 163.41 | 53.13 |

Hai snapshot ở các route và thời điểm khác nhau. Resize, điều hướng và cache đã được warm giữa hai mẫu. GPU utilization, VRAM, FPS, frame time và delta nhân quả của wallpaper cần capture A/B riêng.

### Connect và seek/switch ở lab

Phase 6.5 chạy mode B với các service trong một process Electron-as-Node. **25/25 kịch bản, 0 lỗi harness.** Điều kiện LAN loopback và Remote HTTPS reverse proxy xác thực bằng CA fixture. Các transfer timing của bài nhóm dưới đây tích lũy các request; mỗi bài có một lượt; RSS là toàn process harness.

| Scenario | CPU normalized trung bình | RSS settled (MiB) | Workload |
|---|---:|---:|---|
| Host LAN-only | 0.00% theo độ phân giải | 102.33 | 913.40 ms, Host bật, không stream |
| LAN FLAC | 0.13% | 106.24 | 512 KiB trong bài 1.25 s |
| Remote HTTPS FLAC | 0.19% | 110.06 | 512 KiB trong bài 1.25 s |
| Remote HTTPS ALAC | 0.43% | 117.43 | 1 MiB trong bài 1.26 s |
| Seek Range | 5.05% | 110.57 | 24 lượt, 1 MiB, 77.20 ms tổng bài |
| Track switch/range abort | 4.75% | 113.16 | 12 lượt, 276,286 bytes, 49.51 ms tổng bài |

Ngân sách ngắn cho seek/switch thấp hơn sampling interval thông thường; CPU nhóm là quan sát harness, chưa đủ để kết luận peak per-track. Các số trên không đại diện T0→T12, TTFA, GPU, device xrun hoặc runtime production Host/Client trên hai máy. Tổng harness 137 requests, 20 Remote TLS handshakes, 10 SQLite device writes, RSS sau cleanup 118.25 MiB. [Phase 6.5 runner](../../scripts/benchmark-phase65.ts)

Paced transport soak `--minutes 2.5` đạt **118.83 s thực đo**, 23 mẫu, 31.5 s pause, 16,711,816 payload bytes và 0 lỗi harness. Trong cửa sổ lấy mẫu RSS peak 92.41 MiB, CPU normalized peak 0.22%. Sau cleanup RSS 93.17 MiB, heap 19.82 MiB và external 10.28 MiB. Cần active playback soak dài để đánh giá growth, xrun và reclaim. [Soak runner](../../scripts/soak-phase65.ts)

### Remote ALAC first PCM

20 mẫu, fresh decoder mỗi lượt, timing bắt đầu khi resolve entry và dừng khi stream virtual WAV trả chunk PCM đầu tiên. Mỗi cell có N=5, báo median và khoảng quan sát. Profile nhanh 5 ms/request và 1 MiB/s, profile chậm 110 ms/request và 96 KiB/s. Fixture thay đổi đồng thời bit depth, sample rate và vị trí MP4 `moov`.

| Fixture | Reads | PCM chunk đầu | Nhanh median (min–max) | Chậm median (min–max) |
|---|---:|---:|---:|---:|
| ALAC 16/44.1 faststart | 1 | 256 KiB | 141.04 (138.89–162.10) ms | 1,459.99 (1,449.35–1,462.62) ms |
| ALAC 24/48 moov ở cuối | 4 | 1,152 KiB | 652.34 (636.52–655.24) ms | 6,600.61 (6,582.21–6,606.34) ms |

Cùng fixture, profile chậm tăng first-PCM khoảng 10 lần, cho thấy chi phí transport giả lập quan trọng với workload này. Để tách CPU decode khỏi probe/window size cần benchmark local theo frame count và cache mode riêng. [ALAC runner](../../scripts/benchmark-phase667-alac.ts)

### Định nghĩa phép đo và nguồn

- [Packaged idle sampler](../../scripts/nrc01/measure-packaged-idle.ps1) chạy bản Stable với profile chẩn đoán riêng. Visible HWND chỉ đại diện startup cửa sổ; polling 50 ms. Máy còn phiên NỐT khác, sampler lọc theo PID/process tree của phiên do runner tạo; tài nguyên cạnh tranh của máy vẫn có thể ảnh hưởng. Private bytes là memory commit riêng theo process. Working set theo role là view residency của nhóm process, có thể bao gồm tính trùng shared pages nếu cộng các process; không dùng để báo physical RAM toàn app. I/O byte counters là `Win32_Process` read/write transfers.
- [Packaged media probe](../../scripts/nrc01/probe-packaged-formats.mjs) chạy mỗi fixture trong smoke profile mới, import một track rồi gọi extended smoke Local và pinned LAN loopback. Fixture 2 kênh ~120 giây, xác minh sample rate, codec, bit depth và duration qua FFprobe 9.1. Media Foundation tạo ALAC có duration 120.001–120.021 s theo timestamp/padding của container; playback readiness và decoder parity dùng các test riêng.
- [Phase 5.1](../../scripts/run-benchmark-phase51.mjs) đo synthetic library, 1k rescan, search và algorithm. [Phase 6.5](../../scripts/benchmark-phase65.ts) đo 25 kịch bản source services, LAN loopback và CA-verified TLS reverse proxy trong một process harness. [ALAC](../../scripts/benchmark-phase667-alac.ts) dùng fetcher mô phỏng có delay/byte rate và fresh decoder; first byte là PCM output từ decoder, trước renderer/output.
- Đo watt/power, wakeups, GPU utilization/VRAM, frame timeline, JS heap của packaged Renderer, decoder throughput steady-state, audio buffer occupancy, hardware TTFA/xrun và disk I/O vật lý cần counters/capture tương ứng. Số liệu không khả dụng được ghi `NOT_RUN` hoặc `PHYSICAL_UAT_REQUIRED` ở [matrix](NRC_01_BENCHMARK_MATRIX.md).

### Tái chạy

```powershell
$stable = Get-ChildItem release/v1.0.0/win-unpacked -Filter '*.exe' |
  Where-Object Name -Match '^N.T\.exe$'
New-Item -ItemType Directory -Force qa/logs/nrc01
./scripts/nrc01/measure-packaged-idle.ps1 -Exe $stable.FullName -Output qa/logs/nrc01/packaged-idle.json
$fixtures = Join-Path $env:TEMP 'not-nrc-fixtures'
node scripts/nrc01/generate-fixtures.mjs $fixtures 120
./scripts/nrc01/transcode-fixtures.ps1 -Dir $fixtures
node scripts/nrc01/probe-packaged-formats.mjs $stable.FullName $fixtures qa/logs/nrc01/packaged-formats.json
```

Với `FFMPEG_PATH` trỏ vào FFmpeg 9.1 đã xác thực, chạy `node scripts/verify-packaged-rc9.mjs --dir release/v1.0.0 --search --report qa/logs/nrc01/packaged-functional.json`; báo cáo runner chứa version label tĩnh RC9, nhận diện Stable bằng path/hash/package. Chạy `node scripts/run-benchmark-phase51.mjs`, `node scripts/run-electron-ts.mjs scripts/benchmark-phase65.ts --phase after --report qa/logs/nrc01/phase65-benchmark.json` và `node scripts/run-electron-ts.mjs scripts/benchmark-phase667-alac.ts qa/logs/nrc01/phase667-alac.json` tuần tự để giảm nhiễu. Output thô lưu ở `qa/logs/nrc01/` (ignored); bản tóm tắt nằm trong hồ sơ NRC-01.
