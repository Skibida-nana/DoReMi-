# NỐT · Native Core roadmap

Product Owner đã duyệt NRC-01.1 và NRC-02 PoC cô lập. Physical baseline vẫn mở tại NRC-01 và NRC-03 trở đi qua Owner Review. Thứ tự ưu tiên giữ continuity → fidelity → UI và personalization → offline library → công cụ codec tùy chọn.

| ID / phạm vi đề xuất | Entry và module dự kiến | Gate đo, test và UAT | Rủi ro / rollback |
|---|---|---|---|
| NRC-01 Required · Architecture audit | Stable v1.0.0 và fixture metrics. | [Acceptance ledger](NRC_01_FINAL_REPORT.md). | Bảo toàn baseline. |
| NRC-02 Required · Rust foundation, bridge | Owner duyệt, toolchain MSVC/Rust, Utility Process/NAPI-RS probe. | Build pinned, NSIS/ZIP/portable lab, cold/idle private bytes/IPC p50–p95, malformed command/crash/load/uninstall/persistence; laptop 8 GB startup. | ABI/process hoặc distribution. Flag off và fallback. |
| NRC-03 Required · Decoder and engine PoC | NRC-02 pass; Rust audio/decoder adapter, local synthetic playback. | ALAC PCM SHA-256, fixture WAV/FLAC tương ứng, seek/EOF/queue/cancel, CPU/peak/private bytes/throughput; laptop Hi-Res. | Decode regressions. Roll back từng codec. |
| NRC-04 Required · WASAPI / bit-perfect | NRC-03 và ownership proof; Windows adapter, Shared trước, Exclusive opt-in. | Device selection, battery, xrun/late buffers, sample parity, USB DAC/onboard/Bluetooth, unplug, default-change, exclusive busy, sleep/resume. | Exclusive lock hoặc sai format. Shared/Existing fallback. |
| NRC-05 Conditional · Buffering | NRC-03/04 và xrun/seek traces; PCM ring/cache adapter. | A/B continuity, TTFA/seek p95, cancel, admission, auth/revision; LAN/Remote thật nếu thao tác đặc thù network. | Stale/ring starvation. Giữ bounded demand baseline. |
| NRC-06 Conditional · Resource policy | Baseline và counters hợp lệ; Main policy + metrics snapshot. | Quiet/playing/scan/pressure/suspend matrix, low-power laptop; ưu tiên foreground và recovery. | Scheduler starvation. Tắt policy mới. |
| NRC-07 Conditional · Cache and memory | NRC-05/06 và heap/native profiling; ownership cache phục vụ admission. | Growth/reclamation, startup/flush, warm/cold hit, auth/revision parity, artwork pressure physical. | Invalidation/copies. Giá trị cap và cache cũ. |
| NRC-08 Conditional · DSP and Audio Lab | Native path stable, unity baseline và profile. | EQ response, noise/headroom/gain once, audio parity, CPU/latency/XRun; DAC/2 thiết bị. | FFT/SRC/glitch. Chọn graph hiện hữu. |
| NRC-09 Conditional · Scanner / metadata | NRC-01 capture parse/I/O vs SQL, fixtures tags; Rust parser worker. | 1k–50k, artwork corpus/cancel/rescan, identifiers/DB parity; HDD/NVMe/laptop. | Metadata khác hoặc write stalls. Parser TypeScript fallback. |
| NRC-10 Conditional · Hardware adaptation | NRC-06 + capability metrics; platform policy. | Thermal/power/noise tương đương, laptop 8 GB + desktop; stability/visual contracts. | Policy dao động. Default conservative. |
| NRC-11 Conditional · Background & power | NRC-06, visibility/suspend diagnostics. | Minimize/restore/sleep, wakeups/energy, clean stop, uninterrupted audio; physical AC/battery. | Lost intent. Existing lifecycle. |
| NRC-12 Conditional · LAN/Remote optimization | Physical traces; Connect team boundary/Main authorization. | LAN/HTTPS A/B on 2 machines, RTT/loss/throughput, preemption/revision/cache/cleanup/auth. | Trust and staleness. Keep current Connect. |
| NRC-13 Optional · Converter/Analyzer | Product Owner duyệt scope; tooling lazy và isolated. | Format/codec license, fidelity/output/cancel, CPU/RAM concurrency=1; thiết bị 8 GB nếu ship. | Tooling gây ảnh hưởng phát. Flag/feature off. |
| NRC-14 Optional · Electron/Tauri feasibility | Owner duyệt đề tài; prototype hoàn toàn riêng nếu cần. | Process baseline tương đương, risks API/WebView/media/power/installer/portability. | Hợp đồng UI/audio. Kết quả nghiên cứu, migration cần quyết định mới. |
| NRC-15 Required · Full regression and release | Các phase đã duyệt có signed dispositions, số đo và rollback. | Combined Windows UAT + benchmark trên desktop, laptop 8 GB, DAC, real LAN/Remote, installer/portable, upgrade và distribution signing policy. | Regression Stable. Quay về gói v1.0.0 và SQLite v10. |

Android adapter và cross-platform release **Deferred** sau nghiệm thu Windows. Mục tiêu nghiên cứu tham khảo 20–30% Audio CPU/native memory và 15–20% năng lượng nền chỉ có ý nghĩa sau khi đo cùng workload và cao hơn run-to-run variance. PCM parity trên fixture exact path yêu cầu 100%. Giữ stability, UI, queue, source media và compatible data trước khi ship thay đổi.
