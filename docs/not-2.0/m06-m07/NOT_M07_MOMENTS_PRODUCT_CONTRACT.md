# NOT_M07_MOMENTS_PRODUCT_CONTRACT (M07-A)

- **Trạng thái Gate:** `moments_mvp` mặc định **OFF** (`false`) trong bản candidate chuẩn; bật qua `Cài đặt -> Chẩn đoán phát nhạc -> Thử nghiệm M07 (Hồ sơ UAT cô lập)` hoặc env `NOT_ENABLE_MOMENTS_MVP=1`.
- **Lưu trữ & Schema:**
  - Windows (`not-storage` v16): Bảng `track_moments` (`id`, `track_id`, `recording_identity`, `edition_signature`, `timestamp_ms`, `track_duration_ms`, `label`, `created_at`, `updated_at`, `revision`, `deleted_at` tombstone, `source_device_id`).
  - Android (`NotLibraryDatabase` v3): Bảng `track_moments` đồng bộ contract + nâng cấp an toàn từ v2.
- **Quy tắc Identity & Conflict:**
  - Gắn theo `recording_identity` (`sha256:...` khi có), không gắn thuần theo path/URL/tên bài.
  - Kiểm tra `timestamp_ms <= track_duration_ms`, cảnh báo `master_mismatch` hoặc `track_unavailable` nếu bản thu đổi/mất.
  - `merge_remote_moments` / `mergeRemoteMoments` dùng LWW theo `(revision, updated_at, id)` và **tombstone thắng** các bản ghi cũ chưa xóa để Moment đã xóa không bao giờ phục hồi nhầm.
- **Host Sync API (`not-connect`):** `GET /api/v1/moments`, `POST /api/v1/moments/sync` yêu cầu Bearer token hợp lệ và trả `403 FEATURE_DISABLED` khi tắt cờ.
- **Bảo toàn MiniBar:** Không chỉnh sửa `MiniPlayer.tsx`, `HybridWaveformSeekBar.tsx`, hay `waveform-seek.ts`.
