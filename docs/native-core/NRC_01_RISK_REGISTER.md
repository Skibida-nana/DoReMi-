# NRC-01 · Risk register

| ID | Rủi ro / mức | Giảm thiểu và bằng chứng đóng |
|---|---|---|
| NRC-R01 | Native crash làm chết Main, cao | Utility process; test kill/load failure/handshake và rollback phục hồi đúng position/intent. |
| NRC-R02 | Hai clock/engine hoặc gain áp hai lần, cao | Session lease và generation; test exclusivity, queue semantics, seek và fixture DSP/ReplayGain parity. |
| NRC-R03 | Underrun, endpoint thread bị block, cao | Preallocation, event-driven buffer, counters; trace xrun, continuity và cold seek dưới load trên laptop. |
| NRC-R04 | Bit-perfect claim khi SRC/gain/driver thay mẫu, cao | Capability + actual format path, loopback/USB DAC verification theo thiết bị và cấu hình; giữ `BIT_PERFECT_NOT_VERIFIED` đến khi đạt proof. |
| NRC-R05 | Kéo theo security regression của Connect hoặc lưu secrets trong addon, cao | Main giữ auth, revision và scoped transport. Test revocation, handover, cancellation và protocol compatibility. |
| NRC-R06 | App không load binary ở installer/portable/Windows security, cao | Pin build, kiểm architecture, provenance, DLL loading, ký khi có chứng thư, test launch trong fixture và rollback artifact. |
| NRC-R07 | Pressure/duplicate memory do thêm Utility Process, vừa-cao | Đo delta process-tree private bytes và start/IPC p95 trong NRC-02, lazy launch, cleanup; chọn subprocess nếu lợi hơn. |
| NRC-R08 | PCM/ring/data races sau seek/stop, cao | Bounded SPSC, generation assertions, fault tests full/empty, shutdown và concurrent cancellation. |
| NRC-R09 | Bằng chứng desktop bị suy rộng sang laptop, mạng hiện trường hoặc DAC, cao | Physical Windows 8 GB/U-series/iGPU, LAN hai máy, public HTTPS, sleep/resume, battery/ETW và endpoint matrix là các gate riêng. |
| NRC-R10 | Rust crate license/MSRV/format coverage hoặc advisory, vừa | Pin version + features, audit SBOM/licenses/advisories, parser fixtures hostile và coverage thực. |
| NRC-R11 | Regression UI qua lifecycle/personalization, cao | Giữ ownership Renderer; regression Gallery/Focus Vinyl arc, Canvas/CSS, Mini, background, restore. |
| NRC-R12 | Kết quả cold/quiet nhiễu do OS file cache hoặc tải nền, vừa | Tách reboot cold, fresh profile và cache-warm; log background load, lặp N đủ lớn và chạy thiết bị/fixture giống nhau. |
