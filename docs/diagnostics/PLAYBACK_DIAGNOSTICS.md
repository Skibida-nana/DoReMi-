# Hướng dẫn & Kiến trúc Chẩn đoán Phát nhạc (`Playback Diagnostics` v2)

- **Phiên bản Schema**: `schemaVersion: 2`
- **Mã bản dựng bắt đầu áp dụng**: `phase66.7-uat-fix4-20261201` (nâng cấp thêm `persisted`/`hydrated`/`effective` preference & profile chẩn đoán tại `phase66.7-uat-fix4-r2-20261202`)
- **Lối tắt nhanh**: Có thể mở trực tiếp từ **Cài đặt → Chẩn đoán phát nhạc** hoặc nút **Mở Chẩn đoán phát nhạc** ở cuối tab **Cài đặt → Phát nhạc**.
- **Chế độ khởi chạy cô lập (`--diagnostic-profile` & `--diagnostic-disable-gpu`)**: Sử dụng `Run-Vinyl-Diagnostic-Clean-Profile.cmd` hoặc `Run-Vinyl-Diagnostic-GPU-Off.cmd` trong thư mục phát hành FIX4-R2 để chạy profile tạm riêng biệt dưới `%TEMP%`, không chạm tới `%APPDATA%\Lossless Player`.
- **Phạm vi**: Chẩn đoán cục bộ (Local), LAN Direct và Remote HTTPS mà **không cần bật Server/Connect** và **không gửi bất kỳ dữ liệu nào ra ngoài**.

---

## 1. Kiến trúc & Vòng đời Phiên Ghi (`State Machine`)

Trình ghi chẩn đoán nằm tại `src/renderer/src/player/playback-trace.ts` kết hợp kênh IPC bảo mật `src/main/ipc/register-ipc.ts`, tuân thủ nghiêm ngặt kiến trúc **Offline-First & Zero Overhead When Idle**:

```text
IDLE (Chờ ghi · 0 timer) ──[Bắt đầu ghi]──► RECORDING (Đang ghi · lấy mẫu có giới hạn)
                                                │
                      ┌──[Xuất nhanh]───────────┤ (không ngắt phiên đang ghi)
                      ▼                         ▼ [Dừng ghi / đủ 15 phút]
               Snapshot JSON               STOPPED (Đã dừng · bảo toàn sự kiện)
                                                │
                                                ▼ [Xuất JSON qua hộp thoại Save]
                                          EXPORTED (Đánh dấu đã lưu tệp)
```

### Đặc tính kỹ thuật cốt lõi
1. **Độc lập hoàn toàn với Server/Connect**: Mục **Cài đặt → Chẩn đoán phát nhạc** hoạt động ngay cả khi Host tắt và Client ngắt kết nối (phục vụ chẩn đoán lỗi quay đĩa than Local trên từng máy vật lý).
2. **Bền vững qua điều hướng giao diện**: Trạng thái phiên ghi nằm ở singleton store ngoài cây component React; chuyển qua lại giữa `Cài đặt → Thư viện → Focus Vinyl → Server → Cài đặt` không làm mất `sessionId` hoặc xóa sự kiện.
3. **Giới hạn bộ nhớ cứng & Ưu tiên cột mốc**:
   - Trần tối đa **1.024 sự kiện** và tự động dừng an toàn sau **15 phút** (`SESSION_TIME_LIMIT`).
   - Dành hạn ngạch tối đa **512 mẫu định kỳ Vinyl (`200 ms`)** kèm gộp mẫu trùng (`coalescedEventCount`) để các cột mốc chuyển bài (`T0_user_action`..`T12_time_advancing`), `play`/`pause`/`seek` không bao giờ bị đẩy mất.
   - Khi ở trạng thái `IDLE` hoặc `STOPPED`, bộ lấy mẫu giải phóng hoàn toàn timer (`0` `setInterval`).

---

## 2. Cấu trúc Dữ liệu `schemaVersion: 2` & Quy tắc Redaction

Mọi trường chuỗi đều đi qua bộ lọc **Allowlist + Regex** trước khi xuất tệp JSON. Tuyệt đối **không lưu**: đường dẫn tệp cá nhân, tên người dùng Windows, tên bài hát/album riêng tư, `Bearer` token, `inviteCode`, `pairingPayload`, khóa riêng tư, IP nội bộ hoặc hostname cá nhân.

| Khối JSON | Nội dung chính |
|---|---|
| `build` | `appVersion`, `buildId`, `sourceRevision`, `runtimeMode` |
| `runtime` | Phiên bản Electron/Chromium/OS, `electronZoomFactor`, `hardwareAccelerationEnabled`, `gpuFeatureStatus`, `backgroundThrottlingDisabled`, `allowlistedSwitches`, trạng thái Renderer (`devicePixelRatio`, `innerWidth`/`innerHeight`, `documentVisibilityState`, `prefersReducedMotionMedia`, `appHiddenDataset`, `qualityDataset`, `themeDataset`) |
| `session` | `sessionId`, `scope` (`combined` \| `vinyl` \| `transition`), `state`, `startedAt`, `endedAt`, `durationMs`, bộ đếm theo nhóm (`playbackEventCount`, `vinylEventCount`, `transitionEventCount`, `droppedEventCount`, `coalescedEventCount`), mảng `events` |
| `host` / `client` | Bản chụp chẩn đoán mạng đã lọc trong khung thời gian phiên ghi: thống kê cache Range, `artwork` (`requests`, `inflightDedupHits`, `bytesSaved`), `warmup` (`requests`, `bytesDownloaded`, `bytesConsumed`, `metadataHits`, `foregroundEvictions`, `memoryCapViolations`) và danh sách stream ẩn danh kèm `correlationId` |

### Các trường chẩn đoán sâu Đĩa than (`Focus Vinyl Runtime`)
Trên phần tử thực `[data-testid="vinyl-rotor"]`, trình ghi thu thập đồng thời cả chính sách ứng dụng lẫn trạng thái thực thi của Chromium Web Animations API:
- Vòng đời component: `vinylMounted`, `vinylComponentIdentity`, `vinylMountCount`, `vinylUnmountCount`, `vinylRenderCount`, `stageScale`, `discDiameterPx`.
- Quyết định chuyển động: `rotationRequested`, `rotationAllowed`, mảng lý do chặn cụ thể `rotationSuppressionReasons` (`os-prefers-reduced-motion`, `pref-reduced-motion`, `pref-vinyl-animation-off`, `window-app-hidden`, `disc-swap-phase`, `activity-*`).
- Trạng thái CSS & Compositor thực tế: `animationName`, `animationPlayState`, `animationDuration`, `animationIterationCount`, `animationCurrentTime`, `animationPlaybackRate`, `animationPending`, `computedTransform`.

### Cột mốc chuyển bài `T0`–`T12`
`T0_user_action` → `T1_track_resolved` → `T2_previous_stream_aborted` → `T3_metadata_ready` → `T5_audio_src_assigned` → `T8_loadedmetadata` → `T9_canplay` → `T10_play_resolved` → `T11_playing_event` (sự kiện Chromium `playing`) → `T12_time_advancing` (`currentTime` thực sự tăng), kết hợp với `headersMs` và `firstByteMs` trong `client.streams`.

---

## 3. Hướng dẫn Thu Trace Dưới 1 Phút cho Người Dùng

### Kịch bản 1: Đối chiếu Đĩa than giữa Máy A và Máy B (Local Playback)
Thực hiện giống hệt nhau trên cả **Máy A** (máy quay bình thường) và **Máy B** (máy cần kiểm tra):
1. Mở **Cài đặt (Settings) → Chẩn đoán phát nhạc**.
2. Chọn phạm vi **Tổng hợp (Đĩa than + Chuyển bài)** (hoặc **Đĩa than & Giao diện**), bấm **Bắt đầu ghi**.
3. Chuyển sang **Thư viện**, phát **1 bài nhạc Local**, mở màn hình **Đang phát → Focus Vinyl**.
4. Chờ khoảng **10 giây**, bấm **Tạm dừng (Pause)** → chờ **2 giây** → bấm **Phát tiếp (Resume)** → chờ **5 giây**.
5. Quay lại **Cài đặt → Chẩn đoán phát nhạc**, bấm **Dừng ghi**, sau đó bấm **Xuất JSON**:
   - Trên Máy A: lưu tên `Machine-A-Vinyl-FIX4.json`.
   - Trên Máy B: lưu tên `Machine-B-Vinyl-FIX4.json`.

### Kịch bản 2: Đo Tốc độ Chuyển bài Remote HTTPS
1. Kết nối Máy B với Máy A qua **Chỉ Remote (Remote Only)**.
2. Trên Máy B, vào **Cài đặt → Chẩn đoán phát nhạc**, chọn **Tổng hợp** hoặc **Chuyển bài & Mạng**, bấm **Bắt đầu ghi**.
3. Chuyển liên tiếp **10 bài** (bao gồm FLAC, Hi-Res FLAC, ALAC, WAV; cả bấm chọn trực tiếp lẫn để gần cuối bài `<= 18s` cho bài kế tự chuẩn bị). Nếu thấy bài nào chuyển chậm hoặc khựng, bấm **Đánh dấu sự cố**.
4. Bấm **Dừng ghi** → **Xuất JSON** trên Máy B (và xuất thêm trên Máy A nếu muốn ghép cặp `correlationId`).
