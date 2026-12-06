# NRC-01 · Công nghệ Rust và Windows Core Audio

### Toolchain và phát hành

Visual Studio có workload VC x86/x64 (instance version 18.12.12412.261), máy có Windows SDK Lib 10.0.26100.0. `rustup`, `rustc` và `cargo` chưa phát hiện trên PATH hoặc thư mục Cargo mặc định. Việc link MSVC đích `x86_64-pc-windows-msvc` chưa được thử. Khi mở NRC-02, chọn Rust Stable đã pin trong `rust-toolchain.toml`, dùng `Cargo.lock` và `cargo build --locked`, khóa SDK/toolchain trong build metadata, kiểm crate features, transitive licenses, RustSec, SBOM và debug symbols. Rebuild sạch và so hash trước khi tuyên bố reproducible. Cross-compile và Android để sau gate Windows. [Rustup MSVC](https://rust-lang.github.io/rustup/installation/windows-msvc.html) · [Cargo build](https://doc.rust-lang.org/cargo/commands/cargo-build.html) · [RustSec](https://rustsec.org/)

| Boundary | ABI, ownership và crash | Packaging và kiểm chứng |
|---|---|---|
| Node-API addon trong Main | ABI ổn định trong phạm vi Node-API được hỗ trợ. Ít IPC cho gọi control. Native access violation có thể làm chết Main và SQLite session. | Phải ship đúng arch, unpack `.node`/DLL và test runtime thực. Chỉ cân nhắc tác vụ bounded có số đo và rủi ro phù hợp. |
| NAPI-RS trong Electron Utility Process | Giữ binding trong process phụ, MessagePort/structured clone cho command/event thưa. Native crash làm mất engine phiên đó, Main có thể phát hiện exit và phục hồi. Node-API không bảo đảm ABI của thư viện liên kết ngoài. | **PoC ưu tiên**. Test handshake Node-API version, exit, crash, timeout, shutdown, overhead idle/p95 và NSIS/portable/ZIP. Test ký cả host/binary, DLL resolution theo path gói. |
| Rust subprocess | Cô lập crash, phân phối EXE, stdin/stdout hoặc named pipe giới hạn message. Chủ động version/framing, chẩn đoán exit và shutdown. | Phương án thay thế nếu utility process load/đóng gói hoặc overhead không đạt. Đo cold session, p95 request và private bytes dưới cùng fixture. |
| Binary IPC/shared memory | Ownership vòng đời/epoch riêng và nguy cơ stale mapping. Thêm synchronization/cleanup, NT handle permissions, kiểm payload size. | Hoãn nếu control IPC đáp ứng. PCM ở chung process native với endpoint; thêm mapping khi có profile chứng minh nhu cầu. |

[Node-API](https://nodejs.org/api/n-api.html) · [NAPI-RS](https://napi.rs/docs/introduction/getting-started) · [Electron Utility Process](https://www.electronjs.org/docs/latest/api/utility-process) · [electron-builder](https://www.electron.build/configuration/)

### Ứng viên thư viện

Sàng lọc từ upstream ngày 04/12/2026. CPU, allocation, footprint, MSRV, advisories và maintenance của phiên bản pin phải đo hoặc xác minh tại PoC trước khi thêm dependency.

| Thư viện | Phạm vi / license upstream | PoC và quyết định |
|---|---|---|
| Symphonia | Rust demux/decoder, có FLAC/ALAC/WAV/MP3/AAC theo feature; MPL 2.0. | NRC-03, thử ALAC đầu tiên, đối chiếu PCM SHA-256 và seek ở 16/24 bit, index/alloc/throughput. Khoanh feature, kiểm codec profile và MPL obligations. [Upstream](https://github.com/pdeljanov/Symphonia) |
| CPAL | Audio I/O đa nền tảng, WASAPI trên Windows; Apache-2.0. | So sánh nhanh shared/device ergonomics; proof Exclusive/format/hotplug phải dùng API kiểm soát được. Không lấy số liệu cross-platform làm chứng cứ Windows. [Upstream](https://github.com/RustAudio/cpal) |
| Windows-rs | Rust projection Win32/COM, MIT hoặc Apache-2.0. | Ứng viên NRC-04, bật nhóm API cần thiết, thử event-driven WASAPI/endpoint lifecycle và audit phần unsafe/COM ownership. [Upstream](https://github.com/microsoft/windows-rs) |
| Ringbuf | SPSC bounded lock-free, MIT hoặc Apache-2.0. | Thử preallocated PCM slots, producer/consumer cadence, full/empty và wraparound. So chi phí cache miss/copy với buffer đơn giản. [Upstream](https://github.com/agerasev/ringbuf) |
| Rubato | SRC Rust có chế độ resampling và scratch-buffer API, MIT hoặc Apache-2.0. | Chỉ thử nếu Shared cần SRC, đo throughput, latency, passband và allocation sau init. Tắt trong exact path. [Upstream](https://github.com/HEnquist/rubato) |
| RustFFT | FFT với planner và tối ưu SIMD tùy kiến trúc, MIT hoặc Apache-2.0. | Hoãn Audio Lab/Analyzer. Benchmark window/bins và scratch reuse ngoài callback. [Upstream](https://github.com/ejmahler/RustFFT) |
| Lofty | Parse metadata/tag Rust, MIT hoặc Apache-2.0. | PoC có điều kiện ở NRC-09. So coverage tags Việt, artwork, lyrics, ReplayGain, invalid fixture, RSS và end-to-end import. [Upstream](https://github.com/Serial-ATA/lofty-rs) |
| NAPI-RS | Node-API binding và packaging tooling, MIT. | NRC-02 kiểm ABI/runtime, panic/crash, TS type generation, addon artifact và cleanup. [Upstream](https://github.com/napi-rs/napi-rs) |

### Windows native output

Enumerate bằng IMMDeviceEnumerator, chọn endpoint/role và subscribe IMMNotificationClient; theo dõi default device, hotplug và session disconnect. Tại control thread gọi `GetMixFormat`, `IsFormatSupported`, `Initialize` với mode/format đích. Ghi rate, channel mask, container bits và valid bits. Shared cho co-existence và device default; Exclusive giữ endpoint độc quyền, cần exact supported format và thất bại hợp lệ khi bị chiếm, thiết bị ngắt hoặc policy không cho phép. Release endpoint trước khi đổi engine. [WASAPI](https://learn.microsoft.com/en-us/windows/win32/coreaudio/wasapi) · [Device events](https://learn.microsoft.com/en-us/windows/win32/coreaudio/device-events) · [Device formats](https://learn.microsoft.com/en-us/windows/win32/coreaudio/device-formats)

Tách control/decode khỏi render thread. Dùng event handle để chờ buffer, query padding ở Shared và chọn buffer/period từ endpoint; Exclusive event-driven tuân thủ alignment/period negotiation. Xử lý thiếu frames bằng policy đo underrun và recovery, yêu cầu fallback do Main điều phối. Test onboard audio, USB DAC, Bluetooth theo thiết bị/driver thực, sample rate, suspend, unplug và default-change. Bluetooth giữ Shared mặc định cho đến khi có bằng chứng thiết bị cụ thể. ASIO để nghiên cứu sau DAC coverage và license review. [Exclusive streams](https://learn.microsoft.com/en-us/windows/win32/coreaudio/exclusive-mode-streams) · [Steinberg](https://www.steinberg.net/developers/)
