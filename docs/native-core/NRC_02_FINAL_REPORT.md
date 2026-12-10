# NỐT · NRC-01.1 và NRC-02 Owner Review

## A–D · Phạm vi, nền tảng và benchmark vật lý

NRC-01.1 xác minh lại Windows Stable v1.0.0, bổ sung runner dùng PowerShell và đo lại ALAC theo từng Range. Baseline phần cứng còn mở, theo [kết quả NRC-01.1](NRC_01_PHYSICAL_BENCHMARK_RESULTS.md) và [hướng dẫn chạy](NRC_01_PHYSICAL_BENCHMARK_GUIDE.md).

| Mục | Bằng chứng |
|---|---|
| Repository | `lossless-player`, `feature/nrc-windows-native-core`, HEAD `ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`. Các thay đổi NRC-01 hiện hữu được giữ trong working tree. |
| Desktop | Windows 11 Pro 26200, i5-14600K (14 cores/20 logical), 31.65 GiB, RTX 3060, NVMe, 1920×1080/100 Hz, Balanced. Endpoint active chưa được đo. |
| Runtime | Electron 45.4.1, Node nhúng 24.22.3, Node-API 10/ABI 150. Host Node 26.13.1. SQLite v10. |
| Rust | Rustup 1.29.3, Rust/Cargo 1.100.1 pin, VS Community 18 với MSVC 14.52.37025, SDK Lib 10.0.26100.0, native x86-64 MSVC. |

Rustup chính thức đã xác minh SHA-256 `38027d51d69a5d05493627a0634dbea52d6cd793c8f072d2373d3f4163eec7db`, cài theo user hiện tại và không sửa PATH. Lượt gọi đầu tiên cần dùng lại basename `rustup-init.exe` để launcher chọn đúng chế độ. [Rustup MSVC](https://rust-lang.github.io/rustup/installation/windows-msvc.html) · [Toolchain log](../../qa/logs/nrc02/rust-bootstrap.log)

## E–F · Rust architecture và integration

`not-core` giữ protocol/cap và phép FNV-1a 32 bit. `not-windows` xuất Node-API 6 qua NAPI-RS 3.16.3, với NAPI borrowed buffer trong call synchronous. `NativeService` nằm ở Main của build thử nghiệm, tạo Utility Process theo cờ explicit và giữ request IDs, timeout, cap 4 request × 4 MiB, cùng hướng xử lý lỗi. Electron Main và Renderer hiện có khởi chạy từ entry gốc. [Sơ đồ và contract](NRC_02_NATIVE_BRIDGE_CONTRACT.md)

Handshake packaged **101.62 ms** gồm startup, worker module, addon resolution/load (**47.61 ms**) và reply. Dev handshake **51.10 ms** trong lượt verification khác. Các giá trị là một lượt, dễ chịu ảnh hưởng cache. Dev và packaged mỗi môi trường đạt **14/14** assertion. [Packaged raw](../../qa/logs/nrc02/packaged-verification.json) · [Dev raw](../../qa/logs/nrc02/dev-verification.json)

## G · Chi phí process và startup

So sánh A/B/C dùng cùng Windows, cửa sổ Home profile trống và Windows WMI sampler. Startup lấy launch tới visible HWND, 8 lần mỗi profile, OS cache uncontrolled. Sau settle lấy mẫu idle 30 giây. App CPU chuẩn hóa theo 20 logical CPUs, private bytes là commit riêng. Số Startup catalogue hiện tại phụ thuộc artifact khác nhau giữa Stable và Experimental; B/C dùng cùng executable và khác cờ kích hoạt.

| Metric | A · Stable | B · Disabled | C · Ready | C − B |
|---|---:|---:|---:|---:|
| Startup median, ms | 384 | 384 | 388 | +4 (+1.0%) |
| Process count median | 4 | 4 | 5 | +1 |
| Cây private bytes median, MiB | 301.70 | 292.65 | 301.52 | +8.87 (+3.0%) |
| Cây private bytes peak, MiB | 387.46 | 294.37 | 303.11 | +8.74 (+3.0%) |
| Cây private bytes end − start, MiB | +84.45 | −14.77 | −12.89 | +1.88 |
| App tree CPU normalized, % | 0.84414 | 0.01777 | 0.02279 | +0.00502 điểm % |

Có 6 tiến trình NỐT khác ở preflight. A có spike CPU/private bytes. Đo lại A với 4 startup (median 391 ms) và 30.85 s idle khi preflight còn 0 tiến trình NỐT khác cho **277.73 MiB median**, **281.62 MiB peak** và **0.06584%** CPU. Sự khác biệt tải nền và biến thiên giữa hai lượt A giới hạn diễn giải A − B. Chênh lệch 4 ms giữa B/C thấp hơn bước polling HWND 50 ms và chưa phải startup penalty đáng tin cậy.

Trong packaged integration harness, native worker riêng ở Ready dùng **27.10 MiB private bytes**, **98.65 MiB working set**, CPU API báo 0% ở 8 mẫu idle 1 giây. Working set per-process gồm resident shared pages. [So sánh packaged](../../qa/logs/nrc02/packaged-comparison/) · [Metrics per-process](../../qa/logs/nrc02/packaged-verification.json)

## H · IPC và binary

Mỗi cell 32 request tuần tự trong cùng worker. Round trip bắt đầu trước Main copy và dừng khi response đã validate. P95 nearest rank. Native call median gồm tạo view + NAPI/Rust. Peak working set bên dưới là đỉnh tích lũy từ lúc process chạy tới cuối cell, và private bytes đo cuối cell. Main CPU là tổng user+kernel time cho 32 request, độ phân giải Windows gây một số mẫu 0.

| Payload | Samples | Round trip median / p95 (ms) | Native call median (ms) | Main CPU (ms) | Worker private cuối / peak WS tích lũy (MiB) |
|---|---:|---:|---:|---:|---:|
| 4 KiB | 32 | 0.268 / 0.336 | 0.005 | 15 | 27.42 / 99.72 |
| 64 KiB | 32 | 0.356 / 0.448 | 0.051 | 0 | 29.52 / 101.25 |
| 256 KiB | 32 | 0.815 / 1.700 | 0.228 | 16 | 37.13 / 108.85 |
| 1 MiB | 32 | 2.521 / 3.346 | 0.807 | 0 | 69.52 / 142.01 |
| 4 MiB | 32 | 8.916 / 12.964 | 3.206 | 125 | 61.15 / 179.72 |

Raw lưu thêm Electron worker CPU theo cell, byte throughput, memory snapshots, timed round trips và computation. Từ 4 KiB tới 4 MiB round trip và memory tăng đáng kể. Kết quả hỗ trợ giữ PCM trong native process và dùng bridge cho control, không suy rộng thành lợi ích CPU của audio engine. [Benchmark evidence](../../qa/logs/nrc02/packaged-verification.json)

## I · Lỗi, cô lập và phục hồi

| Tình huống | Kết quả packaged |
|---|---|
| Missing addon / file không phải PE | `ADDON_MISSING` / `ADDON_LOAD_FAILED`, Renderer còn hoạt động. |
| Unsupported arch / protocol mismatch | `UNSUPPORTED_ARCH` / `PROTOCOL_MISMATCH` qua fixture có kiểm soát. |
| Invalid command, quá kích thước, request thứ 5 | Validation/cap hoạt động, payload không hợp lệ bị từ chối. |
| Rust panic có kiểm soát | Bắt phía Rust và trả `COMPUTATION_FAILED`. Ping kế tiếp thành công. |
| Timeout | **233.48 ms** tới reject, pending về 0, explicit restart **51.95 ms**. |
| Native process crash | **73.33 ms** tới detect, Renderer còn hoạt động, restart **48.71 ms**. |
| Windows terminate đúng PID | Pending báo `PROCESS_EXIT`, Main và Renderer còn hoạt động. |
| 10 vòng start/stop và app quit khi đang có request | Median start **55.10 ms**, stop **3.17 ms**. Quit cleanup **5.12 ms**, pending về 0, không thấy PID do harness tạo còn sống. |

Hai bước xác minh cleanup đọc OS PID rồi đợi Electron metrics cập nhật. Wait này chỉ thuộc harness, service idle chạy theo event. [Crash/lifecycle raw](../../qa/logs/nrc02/packaged-verification.json)

## J · Build và phân phối thử nghiệm

- `electron.vite.nrc02.config.ts` kế thừa build settings và thêm experimental entry/worker. `scripts/nrc02/electron-builder.yml` kế thừa builder và đặt output/module riêng. Stable source build dùng entry gốc.
- Build x64, unsigned, dạng unpacked; EXE và ASAR tại `qa/packaged/nrc02/win-unpacked/`. `resources/nrc02/addon.node` ở ngoài ASAR và chỉ Utility worker load.
- Smoke mặc định mount Renderer bằng preload hiện có. Khi tạm vắng addon trong riêng gói thử, bật cờ native vẫn mở cửa sổ trong 410 ms và thoát sạch trong 150 ms. Thư mục gói đã khôi phục addon và hash. Installer và portable EXE của PoC `NOT_RUN`.
- SHA-256 EXE `7204b51cdea1d733596782f0bd679372f7adfeab00b2882f490a24a776248eb7`; ASAR `f3333b7ce278273cdbd42402babc1b6d0177afd281f373434f1d7092360ad139`; addon `32049e06df13fcc2b5fa36e8916119acfc6301b0a594ed24dc359e326ec5c8d7` (331,776 bytes). Gói thử chạy với runtime trong thư mục này.

```powershell
Push-Location native
cargo build --locked --release --target x86_64-pc-windows-msvc -p not-windows
Pop-Location
New-Item -ItemType Directory -Force native/target/nrc02
Copy-Item native/target/x86_64-pc-windows-msvc/release/not_windows.dll native/target/nrc02/addon.node
node node_modules/electron-vite/bin/electron-vite.js build --config electron.vite.nrc02.config.ts
node scripts/nrc02/verify-experimental.mjs dev qa/logs/nrc02/dev-verification.json
node node_modules/electron-builder/cli.js --config scripts/nrc02/electron-builder.yml --win --x64 --dir --publish never
node scripts/nrc02/verify-experimental.mjs 'qa/packaged/nrc02/win-unpacked/NOT NRC-02 Experimental.exe' qa/logs/nrc02/packaged-verification.json
```

Bài so sánh lặp từ repo root bằng `./scripts/nrc02/compare-packaged.ps1 -StableExe <NỐT.exe> -ExperimentalExe <experimental.exe> -OutputDirectory qa/logs/nrc02/packaged-comparison`. Cả hai executable dùng profile chẩn đoán tạm. Ghi tải nền và giữ bình thường phiên NỐT đang dùng.

## K–M · Test, file và protected features

Rust: fmt/check/clippy và debug/release build đạt, 3 Cargo tests và 9 direct ABI assertions đạt. Node và Electron đều **336 PASS / 0 FAIL / 8 SKIP**, gồm 2 protocol tests mới. Typecheck, build/verify-build và docs sync đạt. Packaged default smoke và Utility Process Dev/Packaged xác nhận integration. [Log](../../qa/logs/nrc02/)

Hai suite dùng FFmpeg 9.1. Tám skip hiện hữu thuộc encoder tùy chọn QAAC/FHG và native Encoder Pack.

| File/nhóm | Mục đích |
|---|---|
| `scripts/nrc01/run-physical-benchmark.ps1`, `measure-packaged-idle.ps1` | Owner runner, export và sampler đối chiếu explicit flag. |
| `scripts/benchmark-phase667-alac.ts` | Lab per-Range timing/bytes. |
| `native/.gitignore`, `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, `crates/not-core/*`, `crates/not-windows/*` | Rust workspace, pin, checksum, NAPI và tests. |
| `src/main/native/{experimental-entry,protocol,service,worker,verify}.ts`, `tests/nrc02-native-protocol.test.ts` | Entry, typed bridge, fault/benchmark driver và regression. |
| `electron.vite.nrc02.config.ts`, `scripts/nrc02/{electron-builder.yml,verify-experimental.mjs,compare-packaged.ps1}` | Isolated package và lệnh xác minh. |
| `docs/native-core/`, `.ai-context/` | Kết quả, guide, contract, checkpoint. |

Production entry, UI, playback/DSP, SQLite, Connect, Android và Windows Stable artifacts giữ tại baseline. Experimental app dùng isolated profile. API renderer, CSP, preload và sandbox giữ thiết lập hiện hành. Build thường tái tạo output chuẩn, không có entry/worker NRC-02.

## N–Q · Quyết định, Owner action và gate tiếp theo

Utility Process cô lập native failure đã được thử. Subprocess Rust là phương án xem xét nếu overhead Ready cản trở mục tiêu trên laptop 8 GB. Native addon trong Main có chi phí IPC thấp hơn nhưng đặt lỗi native cùng process giữ SQLite và orchestration. Các ngưỡng latency/RAM cho release phụ thuộc lần đo trên laptop thật.

Owner bổ sung evidence laptop 8 GB, DAC và LAN/Remote thật theo [guide](NRC_01_PHYSICAL_BENCHMARK_GUIDE.md). NRC-03 đề xuất Symphonia với fixtures FLAC/ALAC/WAV, PCM SHA-256, first PCM, seek và decoder RSS. Cổng Owner Review giữ phạm vi tại NRC-02.

- NRC-01: `NRC_01_PARTIAL_PHYSICAL_BENCHMARK_REQUIRED`
- NRC-02: `NRC_02_POC_COMPLETE_BASELINE_PENDING`
