# NỐT Windows · NRC-01 Owner Review

Ngày 04/12/2026 · [Phạm vi và baseline](NRC_01_RESOURCE_BASELINE.md)

**Tiếp nối NRC-01.1:** Product Owner đã duyệt PoC NRC-02 cô lập trong khi số đo vật lý còn mở. Runner, kết quả desktop và ALAC instrumentation xem [hướng dẫn](NRC_01_PHYSICAL_BENCHMARK_GUIDE.md) và [kết quả](NRC_01_PHYSICAL_BENCHMARK_RESULTS.md).

| Mục | Hồ sơ |
|---|---|
| A · Executive Summary | Audit Windows Stable và thiết kế path Hybrid. Ràng buộc còn lại là số đo physical/coverage, theo [benchmark matrix](NRC_01_BENCHMARK_MATRIX.md). |
| B · Baseline Verification | Nhánh `feature/nrc-windows-native-core`, HEAD `ef3d4b3`; dependency/config/build/hardware tại [Resource baseline](NRC_01_RESOURCE_BASELINE.md). |
| C · Architecture Findings | [Architecture audit](NRC_01_ARCHITECTURE_AUDIT.md) và [Audio pipeline](NRC_01_AUDIO_PIPELINE_AUDIT.md). Renderer sở hữu media clock; Main giữ DB/Connect; Windows Shared là giới hạn output hiện tại. |
| D · Benchmark Results | [Resource baseline](NRC_01_RESOURCE_BASELINE.md) và 25 scenario [matrix](NRC_01_BENCHMARK_MATRIX.md). |
| E · Top Bottlenecks | [Bottleneck register](NRC_01_BOTTLENECK_REGISTER.md) ghi giới hạn output, first PCM ALAC và residency trước các giả thuyết cần profile. |
| F · Rust Integration Matrix | [Integration matrix](NRC_01_BOTTLENECK_REGISTER.md) ghi evidence, priority, risk và disposition từng component. |
| G · Recommended Target Architecture | NAPI-RS Utility Process PoC, single lease và Existing Engine fallback. [Target](NRC_01_TARGET_ARCHITECTURE.md) · [Resource manager](NRC_01_RESOURCE_MANAGER_DESIGN.md) · [Fallback](NRC_01_MIGRATION_AND_FALLBACK.md) |
| H · Rust Technology Selection | [Rust ecosystem và WASAPI](NRC_01_RUST_TECHNOLOGY_RESEARCH.md). |
| I · Risks & Limitations | [Risk register](NRC_01_RISK_REGISTER.md). |
| J · Test Results | Hai suite độc lập Node và Electron đều 334 PASS / 0 FAIL / 8 SKIP với FFmpeg 9.1. Cả 8 skip gồm QAAC/FHG optional dependency và native Encoder Pack/flac/refalac/wavpack/LAME/opusenc/oggenc. Lint/build/docs-sync/codecs-verify/packaged startup smoke exit 0. Packaged probe 8/8 và Search/persistence smoke đạt. Visual 13 ảnh, 16/16 assertions. Log thô tại `qa/logs/nrc01/`. |
| K · Changed Files | `docs/native-core/` 12 báo cáo, `scripts/nrc01/` fixture/measurement, hiệu chỉnh phương pháp ở audio report và đồng bộ checkpoint `.ai-context/`. |
| L · Protected Feature Status | Source UI, Audio, Connect, SQLite, Android và release không có diff. Cả ba gói SHA-256 khớp manifest Stable; EXE/app.asar giữ hash trước/sau benchmark. Bằng chứng control từ suites, visual driver, packaged smoke và hiện vật Stable. [Hợp đồng bảo vệ](NRC_01_ARCHITECTURE_AUDIT.md#hợp-đồng-bảo-vệ) |
| M · Next Task | Physical benchmark theo guide và xem kết quả PoC đã được ủy quyền tại [NRC-02](NRC_02_FINAL_REPORT.md). [Roadmap](NRC_MASTER_ROADMAP.md) |
| N · Final Verdict | `NRC_01_PARTIAL_PHYSICAL_BENCHMARK_REQUIRED`. |

### Gate còn mở

- Laptop 8 GB/U-series/iGPU, khởi động reboot cold, audio + rendering traces (DSP, Glass, Focus Vinyl, Lyrics), WPR/ETW, năng lượng, disk và Native/JS memory attribution.
- LAN hai máy và Remote HTTPS qua hai mạng, hardware TTFA/underrun/DAC output, sleep/resume, long playback soak. [Kịch bản và điều kiện đo](NRC_01_BENCHMARK_MATRIX.md)
- Rust/linker smoke và native bridge của PoC đã được ủy quyền riêng. Việc mở NRC-03 thuộc cổng Owner Review.

### Acceptance ledger

| Nhóm yêu cầu | Trạng thái NRC-01 |
|---|---|
| Xác minh Windows Stable; bảo toàn source, artifacts, Android và protected features | Đã kiểm branch/HEAD, dependency/build identity, hash manifest và Git scope. Nghiệm thu Stable lịch sử được giữ theo build đã duyệt. |
| Kiến trúc và audio pipeline | Đã đối chiếu source, luồng dữ liệu và quyền sở hữu; test PCM/Range/DSP được chạy lại. |
| Matrix và baseline | 25 kịch bản có trạng thái, phương pháp và phần thiếu. CPU/private bytes của profile desktop; active playback/hardware/power và topology thật còn mở theo matrix. |
| Bottlenecks và Rust shortlist | Có bằng chứng về Windows Shared constraint, mức chi phí desktop và transport lab. Root-cause profiling theo Renderer/GC/IPC chưa có. |
| Nghiên cứu Windows/Rust, kiến trúc, resource manager và fallback | Hoàn tất hồ sơ đề xuất. Crate pin, license checks theo artifact và feasibility đo tại PoC. |
| Risk register, master roadmap, regression và AI Context | Hồ sơ và test results đã ghi lại; phase sau chờ cổng Owner Review. |

Tiêu chí A/B cho PoC là PCM parity 100% trên fixture exact, giữ đầy đủ playback regressions, báo distribution p50/p95 và failure rate, và cải thiện cao hơn biến động các lượt baseline trong cùng điều kiện. Bất kỳ mức giảm CPU/RAM/năng lượng nào đều cần làm rõ mẫu số và workload. Lặp trên laptop tham chiếu trước khi định ngưỡng ship.
