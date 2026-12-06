# IRO (NRC-05/06/07) · Hướng dẫn Physical UAT Bổ sung

Tài liệu này **chỉ** bao gồm các kịch bản mới hoặc bị ảnh hưởng bởi **IRO** (Adaptive Buffering, Unified Resource Manager, Artwork LRU & Memory Reclaim) trên bản `qa/packaged/nrc07/win-unpacked/NOT NRC-07 IRO Experimental.exe` (`--nrc04-native-audio --nrc07-iro`). **Không** yêu cầu Product Owner lặp lại 29/29 bài NRC-04 đã nghiệm thu.

| ID | Kịch bản IRO | Điều kiện | Kỳ vọng | Trạng thái |
|---|---|---|---|---|
| `UAT-IRO-01` | Rapid Seek (10 lần kéo thanh tua liên tiếp) trên FLAC/ALAC Hi-Res | Native Shared & Exclusive | Không treo UI, vị trí cuối cùng thắng, không phát tiếng cũ, giữ trạng thái Pause nếu đang Pause. | `PENDING_PHYSICAL_UAT` |
| `UAT-IRO-02` | Quét thư viện lớn trong lúc đang phát nhạc Hi-Res | Laptop 8 GB (Pin / AC) | Nhạc không giật/underrun; `IroResourceCoordinator` tự giới hạn concurrency xuống `1–2` khi phát hoặc chạy pin. | `PENDING_PHYSICAL_UAT` |
| `UAT-IRO-03` | Cuộn nhanh danh sách nhiều ảnh bìa (Library / Playlist) | Thư viện nhiều ảnh | Ảnh thumbnail tải mượt (LRU 4 MiB), RAM không tăng vọt, không giảm chất lượng ảnh bìa Now Playing / Focus Vinyl. | `PENDING_PHYSICAL_UAT` |
| `UAT-IRO-04` | Soak test 60 phút trên laptop RAM 8 GB | Native Shared/Exclusive + Focus Vinyl | `0` underrun, `0` leak tiến trình, Utility Process đóng sạch khi thoát app. | `PENDING_PHYSICAL_UAT` |
