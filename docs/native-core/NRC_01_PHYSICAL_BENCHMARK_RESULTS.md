# NRC-01.1 · Kết quả và các phép đo vật lý còn mở

**Kết luận:** `NRC_01_PARTIAL_PHYSICAL_BENCHMARK_REQUIRED`. Windows Stable v1.0.0 qua cổng integrity. Product Owner cho phép tiếp tục NRC-02 dưới dạng PoC cô lập ở trạng thái này.

| Kịch bản | Thiết bị / môi trường | Kết quả | Trạng thái |
|---|---|---|---|
| Launcher, export JSON/Markdown | Desktop Windows 11 Pro 26200, i5-14600K/20 logical CPUs, 31.65 GiB, RTX 3060, NVMe | 1 boot tới visible HWND 445 ms. Smoke idle 5.234 s, 2 mẫu, 4 process, 0 tiến trình NỐT đồng thời lúc preflight. | Runner đã chạy. Idle 5 phút tham chiếu từ [NRC-01](NRC_01_RESOURCE_BASELINE.md). |
| ALAC first PCM | Electron 45.4.1, fetcher mô phỏng Range | 20 mẫu fresh decoder, 5 mẫu/cell. Xem phân rã bên dưới. | Lab đã chạy. |
| BENCH-01–17, 20–21, 24 | Laptop Windows 8 GB, U-series/iGPU | Cần reboot cold, active audio/DSP, UI/GPU, scan/cache và lifecycle theo matrix. | `PHYSICAL_UAT_REQUIRED` |
| BENCH-18–19, 25 | Hai máy vật lý và hai mạng | Lab pin TLS/HTTPS tham chiếu từ NRC-01. Chưa có host/client trace physical. | `PHYSICAL_UAT_REQUIRED` |
| BENCH-22–23 | Laptop Windows, nguồn AC/battery thực tế | Sleep/wake và soak physical 60 phút còn mở. | `PHYSICAL_UAT_REQUIRED` |
| Hardware PCM/USB DAC, wattmeter | Chưa có thiết bị capture trong phiên | Default endpoint, đổi/rút/cắm và bit-perfect cần kiểm trên thiết bị thực. | `NOT_AVAILABLE` |

[Hướng dẫn chạy](NRC_01_PHYSICAL_BENCHMARK_GUIDE.md) · [Ma trận](NRC_01_BENCHMARK_MATRIX.md) · [Evidence cục bộ](../../qa/logs/nrc011/)

## ALAC first PCM

Timed replay chạy lại cùng hai profile. Clock bắt đầu trước `resolveEntry` và kết thúc ở chunk PCM đầu tiên. Fetcher đợi theo request delay và throughput, trả một Range body hoàn chỉnh từ RAM. Raw sample lưu offsets, timestamp từng Range, probe, virtual WAV response, header và PCM.

| Fixture | Requests / tổng byte | Probe / demand-window bytes | First PCM median nhanh / giới hạn |
|---|---:|---:|---:|
| 16/44.1 faststart | 1 / 131,072 | 131,072 / 0 | **141.28 ms / 1,459.21 ms** |
| 24/48 tail moov | 4 / 600,671 | 132,251 / 468,420 | **645.28 ms / 6,596.12 ms** |

Ở 24/48, resolve entry median 171.32 ms và 1,700.19 ms theo hai profile. Chi phí sau resolve bao gồm Range còn thiếu, chuẩn bị container và decode. Phần hiện có chưa đo riêng DNS/TLS, TTFB thật, WASM CPU, readiness của renderer hoặc âm thanh tới DAC. Fixture 16 và 24 bit khác sample rate và vị trí `moov`; dữ liệu hỗ trợ phân tích pattern truy cập và ảnh hưởng transport trên từng fixture. Việc phân bổ chi phí decode cần thêm trace theo cùng byte input. [Runner](../../scripts/benchmark-phase667-alac.ts) · [Raw](../../qa/logs/nrc011/alac-first-pcm.json)
