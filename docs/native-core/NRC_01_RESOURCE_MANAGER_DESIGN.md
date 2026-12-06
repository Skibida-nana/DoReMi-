# NRC-01 · Intelligent Resource Manager

Đề xuất policy chạy event-driven ở Main, nối vào existing admission/host budget và telemetry hữu hạn. Sau khi có native backend, worker xuất counter ring/frame/underrun qua snapshot. Inputs gồm playback intent, visibility/minimize, host workload, Windows power status, memory pressure, suspend/resume, logical CPU count và RAM. Thermal là optional khi có số liệu đáng tin cậy. [Resource budget hiện tại](../../src/main/services/connect/resource-budget.ts) · [Host sampler](../../src/main/services/connect/resource-sampler.ts) · [Host Power](../../src/main/services/connect/host-power-manager.ts) · [Renderer lifecycle](../../src/renderer/src/utils/animation-policy.ts)

| State / signal | Admission, budget và cleanup |
|---|---|
| Idle / Paused | Để jobs chạy theo queue hữu hạn. Hủy speculative work, dùng TTL hiện có cho cache; chỉ lấy mẫu khi diagnostic hoặc còn active task. |
| Playing / Remote Playback | Giữ foreground media ưu tiên, reserve buffer theo bytes + thời lượng, cache chỉ admit sau auth/revision. Hoãn tác vụ artwork/index nặng khi continuity hoặc budget xấu. |
| Seeking | Tăng generation, dừng công việc lạc phiên, ưu tiên range hoặc decode mới, hủy speculative, giữ UI transport responsive. |
| Library Scanning | Chia batch metadata/artwork có cancel và budget, giữ một writer SQLite. Commit batch nhất quán, cho phép resume scan qua nguồn hiện có. |
| Host Mode | Quản lý admission foreground/scoped client dựa active streams, giữ power policy theo lựa chọn người dùng; phase metrics phải ghi Host-only và Client riêng. |
| Background / Minimized | Giữ audio continuity và queue behavior. Theo visibility để giảm công việc presentation hiện thời theo policy hiện có. |
| Memory pressure | Evict cache cold, hạn chế artwork/scan admission, bảo vệ buffer audio active và trim budgets theo observed pressure. |
| Sleep / Resume / Shutdown | Quiesce/cancel work, đóng handle, flush DB/session. Sau resume kiểm lại endpoint/transport/Host rights, khôi phục theo intent hiện hành. |

Ngưỡng ban đầu lấy từ peak private bytes, CPU delta, duration/throughput và `p95` thực tế trên desktop và laptop 8 GB, với hysteresis và cooldown. Khi counters chưa có, giữ default budget thận trọng và giới hạn hiện hành. Đánh giá peak/growth/reclamation, CPU time theo role, continuity, range latency, IO/queue depth và drain time. PCM nguồn giữ nguyên. UI bảo vệ theo registry hiện hành, metric xuất ở chẩn đoán hiện có.
