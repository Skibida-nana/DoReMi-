# NOT_M07_ADAPTIVE_LIBRARY_CONTRACT (M07-B)

- **Trạng thái Gate:** `adaptive_library_mvp` mặc định **OFF** (`false`) trong bản candidate chuẩn.
- **Định danh & Hash lười (`Lazy Cached SHA-256`):**
  - Windows (`not-storage::repositories::compute_or_get_content_sha256`) và Android (`NotLibraryDatabase` v3 + `MainActivity::computeLazyTrackSha256`) chỉ tính SHA-256 theo nhu cầu và cache theo file metadata (không hash đồng loạt lúc khởi động).
  - Hàm `mergeVerifiedExactCopies` trong `src/shared/utils/adaptive-source-resolver.ts` **chỉ gộp** khi `exactContentSha256` 64 ký tự hex trùng khớp tuyệt đối; không bao giờ tự gộp theo title, artist, album, duration hay filename.
- **Thứ tự chọn nguồn (`resolveAdaptivePlaybackSource`):**
  1. Nếu `adaptiveLibraryMvp == false`: giữ nguyên chọn nguồn đơn lẻ.
  2. Nếu có bản Local đã xác minh `exactContentSha256` trùng khớp và đọc được → ưu tiên Local (`selected_local`).
  3. Nếu không có Local khả dụng và Host được ủy quyền (`authorized`) + kết nối được → phát từ Host (`selected_host`, dùng endpoint động hiện tại).
  4. Nếu Host bị thu hồi quyền (`revoked`) → **fail-closed** (`revoked`, không dùng cache/URL cũ).
  5. Mọi trạng thái `unavailable` / `revoked` đều bảo toàn nguyên vẹn playlist, queue, favorites và Moments (`preserveQueueAndPlaylists: true`).
