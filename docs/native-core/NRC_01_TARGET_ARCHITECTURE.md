# NRC-01 · Hybrid architecture mục tiêu

```mermaid
flowchart LR
    UI[React và TypeScript] --> P[Typed preload API]
    P --> M[Electron Main: phiên, chọn backend và supervision]
    M --> W[Existing Engine: Chromium Web Audio]
    M -->|commands và events| U[Electron Utility Process + NAPI-RS]
    U --> C[Rust core: decode và PCM]
    C --> O[Windows adapter: WASAPI]
    M --> I[SQLite, Library, Connect]
```

NRC-02 chỉ cần addon probe nhỏ và một host adapter TypeScript, đóng gói ngoài ASAR theo bản thử. Đề xuất bắt đầu với một crate cho bridge. Khi có chức năng thật, tách `not-audio` (decoder/PCM), `not-windows` (COM/WASAPI). Thêm `not-buffer` và `not-resource` khi có API sử dụng độc lập. Core dùng type portable và adapter trait, Windows bindings ở crate platform. App giữ Queue/Library/Connect ownership và mọi schema/protocol hiện tại.

| Contract đề xuất | Ownership và giới hạn |
|---|---|
| Transport envelope | Version, request ID, playback generation; bounded control queue; timeout/ack/error có typed category, process exit quy về transport failure. |
| Audio source | Opaque track handle và revision, descriptor có seekability và bit depth/rate/channel. Main kiểm quyền/path và giữ credentials. NRC-03 chỉ chạy local fixture được mở theo descriptor có scope. |
| Playback command | Prepare, Start, Pause, Seek, Stop, QueryCapabilities; terminal ack, invalidate generation khi đổi nguồn/seek/stop. Logical queue thuộc ứng dụng. |
| Playback event | Ready, Playing, Paused, Ended, Error, Underrun, DeviceChanged và Position có timestamp monotonic, generation và native frames. Throttle Position ở UI cadence. |
| Decoder / PCM | Stream decode chunk bounded ở worker; integer PCM exact giữ format và channel order; Shared/DSP conversion có explicit policy. Preallocate bounded PCM ring, ownership producer/consumer qua indices. |
| DSP / device | Versioned DSP, ReplayGain, fade, volume và mute snapshot; một tầng xử lý active, metrics nêu negotiated mode/rate/valid bits/channel mask. |
| Bus / lifecycle | Closed message set, redacted metrics, virtual no-op backend ở NRC-02; drain/terminate theo deadline, DB vẫn do Main flush. |

Một session lease gắn engine và generation. Main yêu cầu revoke backend cũ và xác nhận release trước khi cấp lease mới. Clock active xuất phát từ backend nhận lease, vị trí từ source frame/timestamp, bỏ event stale. Ở Seeking/Stopping, revoke các buffer cũ theo generation. Dùng [fallback](NRC_01_MIGRATION_AND_FALLBACK.md) cho quá hạn, thiết bị lỗi và restart.

Thread render chỉ đọc PCM có sẵn, điền endpoint buffer, xử lý DSP realtime đã preallocate khi enabled và publish counter gọn. Disk/network, SQL, mutex chặn, JSON/IPC, logging và allocation thường xuyên ở ngoài callback. Control plane chuyển command và event theo lô; PCM ở cùng process với output. Future Android giữ integration riêng qua adapter sau nghiệm thu Windows.
