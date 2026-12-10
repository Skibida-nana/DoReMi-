# NRC-02 · Hợp đồng Native Bridge thử nghiệm

```mermaid
flowchart LR
  A[Experimental Electron entry] --> W[Existing Main và Renderer]
  A -->|Explicit option| M[Main NativeService]
  M -->|v1 typed request/response| U[Electron Utility Process]
  U --> N[not-windows NAPI-RS]
  N --> C[not-core Rust]
```

Entry thử nghiệm chọn profile chẩn đoán. `--nrc02-native-core` mở service. Build Stable dùng entry hiện tại. Renderer và preload chạy hợp đồng hiện có. Binary thử nghiệm chỉ mở ở đường dẫn do build đặt; worker phân biệt file thiếu, lỗi load, kiến trúc và mismatch giao thức.

| Message / behavior | Hợp đồng |
|---|---|
| Handshake | `ready` với version, capabilities, Electron Node-API version, x64 và addon load time. `startup-error` chỉ chứa mã lỗi allowlisted. |
| Request | `{version:1,id,command,payload?}`, ID nguyên dương an toàn, allowlist `ping/getVersion/getCapabilities/checksum`. |
| Response | `{kind:'response',version:1,id,ok,result/code}`. Validate theo command, clear timer khi settle, bỏ kết quả muộn. |
| Capacity | 4 requests đang bay, cap 4 MiB/payload. Request quá hạn làm fail và dừng child trước khi chấp nhận generation mới. |
| Lifecycle | Disabled → unavailable; enabled bắt đầu stopped, sau đó starting → ready/failed. Shutdown rejects pending và đợi exit với deadline. Restart explicit. |
| Binary ownership | Main tạo bản sao đúng byte range của Uint8Array; Electron structured clone; worker biểu diễn Buffer view, Rust mượn đồng bộ `BufferSlice` trong call. Cấp phát và thời gian thực đo ở [báo cáo](NRC_02_FINAL_REPORT.md). |

NRC-03 dự kiến bắt đầu bằng source local opaque handle, decoder từng chunk và format integer PCM đã định nghĩa. Player hiện tại giữ clock cho tới khi backend mới được cấp lease riêng. Native decode/ring thuộc process phụ, future render thread chỉ đọc buffer có sẵn. Windows output adapter và exclusive device negotiation nằm ở NRC-04. [Kiến trúc mục tiêu](NRC_01_TARGET_ARCHITECTURE.md) · [Fallback](NRC_01_MIGRATION_AND_FALLBACK.md)
