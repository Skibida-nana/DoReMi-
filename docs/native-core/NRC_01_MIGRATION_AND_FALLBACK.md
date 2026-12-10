# NRC-01 · Migration và fallback

| Chế độ | Chọn và kiểm tương thích | Degrade / rollback |
|---|---|---|
| Existing Engine | Default. Giữ media protocol, DB, preference và restore contract. | Tắt flag native và chạy Stable. |
| Experimental Rust | Opt-in trong PoC fixture, kiểm bridge handshake/arch/version, capability chủ động, Local trước. | Load fail/timeout → Existing, log reason redacted. Crash circuit breaker tắt native trong phiên. |
| Rust Standard Playback | Chỉ sau PCM/seek/clock/queue parity và baseline resource. Shared mode hoặc giai đoạn shadow decode không phát audio. | Cancel generation, revoke endpoint, resolve nguồn và position, tái mở Existing nếu intent còn hợp lệ. |
| Rust Native Output | Shared trước. Kiểm endpoint/device/session route và capability. | Default-device/hotplug → re-probe Shared hoặc Existing; không replay tự động từ session restored paused. |
| Exclusive opt-in | Confirm endpoint + exact integer format + policy, DSP/ReplayGain/volume processing tắt cho chế độ exact, ghi negotiated format. | Có hai lựa chọn UX cần Product Owner duyệt: pause và thông báo, hoặc dùng Shared có hiển thị rõ mode. Không báo exact ở fallback. |

Handshake thất bại phải được xử lý trước khi dừng backend đang phát nếu có thể chuẩn bị backend mới mà chưa mở endpoint. Handover có state `prepare → revoke → release confirmed → grant → restore position → apply intent`. Khi native crash, Main đợi process exit trước khi grant backend khác. Timeout cleanup dừng process con do Main tạo nếu cần. Đổi bài/seek/pause hủy handover generation cũ. Snapshot DB và queue do app quản lý, trạng thái lỗi native chỉ ở diagnostic. Dựa trên [architecture contract](NRC_01_TARGET_ARCHITECTURE.md) và [risks](NRC_01_RISK_REGISTER.md).

NRC-02–04 dùng artifact lab riêng khi được duyệt, tối thiểu test installer/portable, native DLL missing, runtime mismatch, crash on start/play, rapid seek/pause trong handover, device busy/unplug, TTL và shutdown. Giữ forward/backward compatibility của SQLite v10, appId, userData, pairing và protocol.
