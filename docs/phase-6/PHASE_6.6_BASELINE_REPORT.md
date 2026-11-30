# Phase 6.6.1 — Baseline trước khi triển khai buffer

Đo trên Windows với Electron 45.4.1, snapshot ứng viên RC9 UAT-fix.3 từ `21f1dc4` và working tree. [Evidence và SHA-256 của source/test](../../qa/logs/phase65-rc9-uat-fix3-evidence.json). Harness chạy AudioEngine thật trong Chromium, Host/Client cô lập với fixture tổng hợp, LAN qua loopback gate, Remote qua proxy HTTPS loopback dùng CA kiểm thử. Proxy điều tiết audio body. Hồ sơ outage tạm ngưng body 1,5 giây ở chunk thứ ba, trước khi phát trong lượt đo này.

| Kịch bản | Từ lệnh phát tới mốc đo | Kết quả |
|---|---:|---|
| Local FLAC | 4 ms tới trạng thái playing từ AudioEngine | Phát cục bộ sau khi rời Remote |
| LAN, 6 fixture | 576–607 ms tới vị trí media ≥0,35 giây | Seek tới sự kiện `seeked` 0–3 ms trong vùng đệm thử |
| Remote ổn định, WAV / FLAC / Hi-Res FLAC / ALAC EOF `moov` | 38 / 6 / 15 / 32 ms tới `playing` | 0 lần rebuffer trong cửa sổ quan sát sau khi bắt đầu |
| Remote WAV 256 KiB/s | 1.061 ms | `buffered.end(0)` 4,829 giây, 0 lần rebuffer, proxy gửi 917.504 bytes |
| Remote WAV 256 KiB/s, jitter 125 ms mỗi chunk xen kẽ | 1.299 ms | 4,086 giây, 0 lần rebuffer, 786.432 bytes |
| Remote WAV 256 KiB/s, tạm ngưng body 1,5 giây | 2.551 ms | 4,829 giây, 0 lần rebuffer sau khi phát, 917.504 bytes |
| Remote WAV 64 KiB/s, thấp hơn bitrate 1.411.200 bit/s | 4.061 ms | 2,229 giây, 1 lần rebuffer 672 ms, 393.216 bytes |
| LAN → Remote / Remote → LAN | 1.254–1.269 ms / 135–166 ms | Từ kích hoạt đổi đường đến khi engine tiếp tục. Không đo trực tiếp khoảng lặng âm thanh. |

Mỗi profile WAN dùng một fixture WAV có track ID riêng để tránh reuse từ profile trước. Quan sát khoảng 2,5 giây sau lệnh phát hoàn tất. `playing` là tín hiệu media, chưa đo audio output tới thiết bị. Số liệu vòng này chưa phải median/p95.

- Proxy ghi 10 phản hồi `/stream/` trong 8 kịch bản, gồm 3 phản hồi ALAC. Độ trễ từ lúc nhận upstream headers tới body đầu lần lượt là 250 / 262 / 254 / 1.001 ms ở bốn profile có điều tiết. Số bytes là dữ liệu proxy phát xuống, không phải bytes tới thiết bị âm thanh. Tính throughput proxy được từ `bytes/elapsedMs`; không cộng các range khác track. TTFB từ đầu foreground request, byte trùng across retry và thời gian chuyển track chính xác hiện `NOT_MEASURED`.
- Cùng source snapshot có [benchmark Phase 6.5](../../qa/logs/phase65-rc9-uat-fix3-benchmark.json) 25/25 kịch bản, 0 lỗi, 38 kết nối TCP LAN, 21 TLS handshakes Remote, 10 SQLite activity writes, process RSS sau shutdown 127,91 MB và ArrayBuffers 0 MB. Báo cáo có CPU, RSS, sockets, handle, streams theo kịch bản cho runtime mô phỏng. CPU/RSS Host/Client riêng qua 2 máy hoặc dưới profile WAN này `NOT_MEASURED`.
- Setup giữ Pause intent rồi Resume qua Remote, đổi nguồn về Local và đóng session. Đây là kiểm thử mô phỏng, chưa đo hiệu năng thiết bị tầm thấp hay hotspot thật. Để đánh giá prefetch, cần fixture dài hơn hoặc đưa gián đoạn vào sau khi phát. Baseline chỉ ghi nhận rebuffer ở profile dưới bitrate. Ưu tiên so sánh demand cache và native playback trước khi mở speculative traffic.

## Tái lập

```powershell
# DOREMI_REAL_FFMPEG_DIR trỏ đến thư mục FFmpeg của môi trường kiểm thử.
$env:DOREMI_PHASE66_BASELINE_REPORT = 'qa/logs/phase66-baseline.json'
npm.cmd run test:electron -- tests/phase64-playback-handover-e2e.test.ts
node scripts/run-electron-ts.mjs scripts/benchmark-phase65.ts --phase after --report qa/logs/phase65-rc9-uat-fix3-benchmark.json
```

[JSON phép đo](../../qa/logs/phase66-baseline.json) · [Log chạy Electron](../../qa/logs/phase66-baseline-run.log) · [Quyết định trong kế hoạch 6.6](./PHASE_6.6_PLAN.md#8-architecture-impact)
