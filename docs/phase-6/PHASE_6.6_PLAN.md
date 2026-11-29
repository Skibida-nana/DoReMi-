# KẾ HOẠCH TRIỂN KHAI CHÍNH THỨC — DOREMI PHASE 6.6
## `Phase 6.6 — Intelligent Playback Buffering`

- **Trạng thái kế hoạch**: `PHASE_6_6_PLAN_READY` · `IMPLEMENTATION_NOT_STARTED` · **`AWAITING_USER_APPROVAL`**
- **Quy tắc bất biến**: **KHÔNG triển khai bất kỳ thay đổi mã nguồn production, database migration hay dependency mới nào cho đến khi người dùng phê duyệt kế hoạch này.**
- **Nguồn định nghĩa chính thức**: [`.ai-context/ROADMAP.md`](../../.ai-context/ROADMAP.md) (§2), [`AI_HANDOFF.md`](../../AI_HANDOFF.md) (§17.2), [`.ai-context/ARCHITECTURE_MAP.md`](../../.ai-context/ARCHITECTURE_MAP.md), [`PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md`](./PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md) (`STAB-P63-02`), [`PHASE_6.5_REPORT.md`](./PHASE_6.5_REPORT.md) (§46.3).

---

### 1. Official Phase 6.6 Name
**Phase 6.6 — Intelligent Playback Buffering** *(Bộ đệm đọc trước thông minh cho phát nhạc từ xa, giữ nguyên luồng byte lossless gốc — không chuyển mã).*

### 2. Objective (Mục tiêu kỹ thuật)
Xây dựng cơ chế đọc trước và quản lý cửa sổ đệm byte-range thích ứng theo đường truyền (`LAN Direct` vs `Remote HTTPS / Tailscale Funnel`) trên phía Client của DoReMi Connect, giúp giảm thiểu hiện tượng khựng/chờ nạp đệm (`rebuffering`) khi nghe nhạc Lossless & Hi-Res qua relay Tailscale Funnel hoặc sóng di động 4G/5G biến động, đồng thời giữ trần RAM nghiêm ngặt cho laptop dòng U (`8 GB RAM`), tiết kiệm dữ liệu di động và bảo toàn tuyệt đối `0` chi phí nền khi nghe nhạc cục bộ offline.

### 3. User-Facing Value (Giá trị mang lại cho người dùng)
- Phát các tệp FLAC / Hi-Res FLAC / ALAC / WAV từ xa qua 4G/5G hoặc Wi-Fi công cộng mượt hơn, ít bị ngắt tiếng khi băng thông relay Funnel dao động ngắn hạn.
- Chuyển sang bài kế tiếp trong Hàng đợi (Queue) phản hồi nhanh hơn nhờ nạp mồi có kiểm soát phần đầu bài kế tiếp khi bài hiện tại sắp kết thúc, mà không tải tràn lan làm hao hụt dung lượng 4G/5G.
- Chuyển đổi mạng `LAN ↔ Remote` (`SmartConnectionManager`) tận dụng được dữ liệu đã đệm hợp lệ cùng `X-DoReMi-Source-Revision` thay vì phải tải lại từ đầu vùng byte liền kề.

### 4. Existing Functionality to Preserve (Chức năng bắt buộc bảo toàn 100%)
- Toàn bộ đường phát nhạc cục bộ Offline (`lossless-media://track/<id>`, `AudioEngine`, `AudioDspGraph`, EQ, ReplayGain, Fade, Smart Shuffle, Auto Continue).
- Ghép nối bảo mật QR/Payload (`doremi-pair` v1 `<= 2048 B`), ghim TLS SPKI SHA-256 trên LAN, CA công cộng + `RemoteEndpointDescriptorV1` + `POST /remote/verify-host` trên Remote HTTPS, tách token `r1.*` vs LAN.
- Định tuyến Tailscale Funnel `strip-prefix`, kiểm chứng sẵn sàng qua DNS công cộng, dọn tuyến sở hữu fail-closed.
- `SmartConnectionManager` (`Automatic` ưu tiên LAN, `LAN Only`, `Remote Only`, handover hai chiều giữ trạng thái Play/Pause).
- `ScopedHttpsAgentPool`, gom nhịp ghi SQLite `30s`, `HostPowerManager` (`follow-system`, `keep-awake-streaming`, `keep-awake-host-on`), và dọn sạch socket/handle khi dừng.

### 5. In-Scope Features (Phạm vi triển khai của Phase 6.6)
1. **Cửa sổ đệm đọc trước theo đoạn (`Bounded Sliding Range Read-Ahead`) cho bài đang phát từ xa**:
   - Đọc trước theo khối cố định (ví dụ `256 KB – 1 MB`) phía trước con trỏ đọc hiện tại của `<audio>` / `RemoteAlacStreamManager`, điều chỉnh kích thước cửa sổ theo loại transport (`LAN Direct` nhỏ, độ trễ thấp vs `Remote HTTPS` sâu hơn có kiểm soát để hấp thụ jitter relay).
2. **Ưu tiên tuyệt đối luồng đang phát & Hủy tức thì khi Tua (`Seek Preemption`)**:
   - Mọi yêu cầu `HTTP 206` trực tiếp tại vị trí tua mới của người dùng được ưu tiên ngay lập tức; các yêu cầu đọc trước xa vị trí mới bị hủy sạch bằng `AbortController` để không tranh chấp băng thông Funnel hay slot `MAX_CONCURRENT_STREAMS_PER_DEVICE`.
3. **Nạp mồi có điều kiện cho bài kế tiếp (`Conditional Next-Track Head Warmup` — *Proposed Optional Scope, chờ người dùng xác nhận riêng*)**:
   - Chỉ nạp trước phần header + vài giây đầu (ví dụ `<= 512 KB – 1 MB`, hoặc `moov` + cửa sổ đầu cho ALAC) của **duy nhất 1 bài kế tiếp** trong Queue khi bài hiện tại còn ít thời gian (`<= 15–20 giây`) và đường truyền hiện tại đang rảnh, tôn trọng chế độ tiết kiệm dữ liệu trên `Remote HTTPS`.
4. **Kiểm tra nhất quán nguồn (`Source Revision Validation`)**:
   - Mọi khối đệm trong RAM gắn chặt với khóa `(hostId, trackId, sourceRevision / ETag)`; tự động vô hiệu hóa ngay nếu tệp gốc trên Host thay đổi hoặc quyền thiết bị bị thu hồi.
5. **Chẩn đoán bộ đệm đã làm sạch (`Sanitized Buffer Diagnostics`)**:
   - Bổ sung chỉ số nhẹ (byte đang đệm, tỉ lệ cache hit/miss, số lượt hủy khi seek, trạng thái warmup) vào snapshot chẩn đoán Client hiện có mà không làm lại giao diện `ServerPage`.

### 6. Out-of-Scope Features (Ngoài phạm vi — Cấm làm trong Phase 6.6)
- **Không** transcode, nén lossy, hạ sample rate hay hạ bit depth trên Host hoặc Client (`P1 Audio Quality`).
- **Không** lưu bản sao vĩnh viễn tệp nhạc từ xa xuống ổ cứng hoặc chép vào `library.db` cục bộ (Offline caching xuống đĩa / đồng bộ thư viện không thuộc Phase 6.6).
- **Không** triển khai ứng dụng Android hay Phase 6.7 / Phase 6.8 (`UNCONFIRMED`).
- **Không** triển khai sớm bất kỳ mục nào trong `UI-BACKLOG-01..05` (Phase 7.2–7.4) và không thiết kế lại giao diện `ServerPage` / `NowPlayingPage`.

### 7. Dependencies on Phase 6.1–6.5
- Tái sử dụng `ScopedHttpsAgentPool` (Phase 6.5) để các yêu cầu đọc trước đi trên kết nối Keep-Alive sẵn có mà không phát sinh bắt tay TLS mới.
- Tái sử dụng header `ETag` và `X-DoReMi-Source-Revision` (`<size>:<mtimeMs>`) từ `audio-streaming-service.ts` (Phase 6.4).
- Phối hợp với giới hạn `MAX_CONCURRENT_STREAMS_PER_DEVICE = 4` (cơ chế tự trục xuất luồng cũ nhất khi chạm trần trong `resource-budget.ts`, Phase 6.3): chỉ khởi chạy tối đa `1` yêu cầu đọc trước khi số luồng phát chính đang mở của thiết bị `<= 1` (tổng đồng thời `<= 2`, cách xa ngưỡng `4`), tuyệt đối không bao giờ kích hoạt cơ chế trục xuất luồng `<audio>` đang phát.
- Phối hợp với `HostPowerManager` (`keep-awake-streaming`, Phase 6.5): ngay khi người dùng bấm **Pause** hoặc **Stop**, mọi yêu cầu mạng đọc trước đang chạy hoặc đang xếp hàng bị **dừng/hủy ngay lập tức** (không tiếp tục tải nốt cửa sổ), bảo đảm không phát sinh lưu lượng mạng giữ khóa chống ngủ của Host quá cửa sổ đệm `45s`.

### 8. Architecture Impact
- Bổ sung mô-đun cô lập `src/main/services/connect/remote-playback-buffer.ts` (tên dự kiến) nằm gọn bên trong tầng Main `connect/`, đứng giữa `ConnectClientService.resolveRemoteTrackMediaResponse` / `RemoteAlacStreamManager` và mạng HTTP Range.
- `AudioEngine` trong Renderer vẫn đọc URL `lossless-media://remote-track/...` chuẩn như cũ; chỉ cần một tín hiệu IPC một chiều siêu nhẹ thông báo `nextTrackHint` (hoặc trạng thái Pause/Stop) nếu bật tính năng nạp mồi bài kế tiếp.
- Khi không kết nối Host hoặc đang phát nhạc cục bộ: mô-đun buffer giữ `0` byte RAM, `0` socket, `0` timer.

### 9. Data Model Impact
- **SQLite Schema**: Giữ nguyên **`SQLite schema v10`** (`0` migration mới). Nếu có tùy chọn cấu hình chế độ đệm (ví dụ `Tự động` / `Tiết kiệm dữ liệu Remote`), lưu dưới dạng khóa đơn giản trong bảng `app_preferences` sẵn có.

### 10. IPC and Shared Contract Impact
- Mở rộng tối thiểu `ClientDiagnosticsSnapshot` trong `src/shared/types/connect.ts` với thống kê bộ đệm chỉ-đọc (`RemoteBufferDiagnostics`).
- *(Proposed Optional Scope nếu bật Next-Track Warmup)*: Thêm tối đa 1 kênh IPC nhẹ thông báo ngữ cảnh phát từ xa (`activeTrackId`, `nextTrackId`, `isPaused`) từ Renderer xuống `ConnectClientService` với trình kiểm tra đầu vào chặt chẽ trong `validators.ts` / `register-ipc.ts`. Không thay đổi bất kỳ hợp đồng HTTP `/api/v1/*` nào trên Host hay `RemoteEndpointDescriptorV1`.

### 11. Renderer / UI Impact
- Giữ tối thiểu tuyệt đối (tuân thủ `UI-BACKLOG-04` hoãn sang Phase 7.4): chỉ hiển thị dòng thông số chẩn đoán bộ đệm trong khu vực Chẩn đoán sẵn có của `ServerPage.tsx` (và tối đa 1 lựa chọn nhỏ nếu thật sự cần thiết). **Không chạm** `HomePage.tsx`, `NowPlayingPage.tsx`, `MiniPlayer.tsx`, `LibraryPage.tsx`.

### 12. Security Impact
- Mọi yêu cầu đọc trước bắt buộc đi qua đúng `ConnectClientService` với đầy đủ kiểm tra SPKI SHA-256 (LAN) hoặc CA công cộng + `RemoteEndpointDescriptorV1` + `verify-host` + token `r1.*` (Remote HTTPS).
- Ngay khi `disconnect()`, đổi Host, xoay token hoặc nhận lỗi `401`/`403` thu hồi quyền: **xóa trắng tức thì toàn bộ các khối PCM/audio đang giữ trong RAM** (`zero-retention after revocation`).
- Chặn mọi phản hồi `status >= 400` hoặc `Content-Type` không phải âm thanh trước khi ghi vào bộ đệm để chống lỗi `JSON-to-Audio poisoning`.

### 13. Resource and Performance Impact
- Áp trần bộ nhớ cứng trên toàn Client (ví dụ tổng dung lượng các khối đệm thô trong RAM **không vượt quá `16 MB – 24 MB`**, kết hợp trần `6 MB` sẵn có của `RemoteAlacStreamManager`), tự thu hồi theo LRU và tự giải phóng về `0 MB` sau `30–60 giây` không phát từ xa hoặc khi chuyển về phát nhạc cục bộ.
- Giới hạn tối đa **1 yêu cầu đọc trước bay song song (`maxInflightPrefetch = 1`)** để không bao giờ gây nghẽn mạng hay chiếm quá 2/4 slot stream của thiết bị trên Host.

### 14. Backward Compatibility
- Tương thích ngược 100% với Host `v1.0.0-rc.9` (`RC9 UAT-fix`), thư viện `library.db` (`v10`), danh sách thiết bị đã ghép nối, chứng chỉ Host và cấu hình nguồn điện hiện có.

### 15. Targeted Source Files (Dự kiến khi được duyệt triển khai)
- Tạo mới: `src/main/services/connect/remote-playback-buffer.ts`, `tests/phase66-intelligent-buffering.test.ts`, `scripts/benchmark-phase66.ts`.
- Cập nhật có kiểm soát: `src/main/services/connect/connect-client.ts`, `src/main/services/connect/remote-alac-decoder.ts`, `src/shared/types/connect.ts`, `src/shared/contracts/channels.ts` (nếu thêm hint IPC), `src/main/ipc/register-ipc.ts`, `src/preload/index.ts`, `src/renderer/src/stores/connect-store-core.ts`, `src/renderer/src/pages/ServerPage.tsx` (chỉ phần Diagnostics).

### 16. Protected Files (Ràng buộc bảo vệ)
- **Không sửa**: `migrations.ts`, `audio-dsp.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`, `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `ui-store.ts`.
- Nếu cần đọc trạng thái thời gian còn lại để gợi ý `nextTrackId`, ưu tiên lắng nghe bên ngoài từ store thay vì can thiệp sâu vào `audio-engine.ts` / `player-store.ts` (nếu buộc phải chạm 1 hook nhỏ ở `audio-engine.ts`, phải nêu rõ và chạy đủ toàn bộ bài test Playback/DSP/Handover).

### 17. Implementation Stages (Các bước thực hiện khi được phê duyệt)
1. **Stage 6.6-A — Thiết kế chi tiết & Đơn vị lõi `RemotePlaybackBuffer`**: Xây dựng cửa sổ trượt theo đoạn, khóa `sourceRevision`, trần RAM cứng, ưu tiên seek/abort, và kiểm thử đơn vị độc lập.
2. **Stage 6.6-B — Tích hợp `ConnectClientService` & `RemoteAlacStreamManager`**: Nối vào luồng `HTTP 206` cho FLAC/WAV/AAC/OGG/Opus và luồng đọc `mdat` của ALAC, đảm bảo tương thích với `SmartConnectionManager` handover và `HostPowerManager` pause-release.
3. **Stage 6.6-C — Conditional Next-Track Head Warmup & Diagnostics**: Nạp mồi có điều kiện bài kế tiếp + hiển thị chỉ số chẩn đoán nhẹ.
4. **Stage 6.6-D — Regression Suite, Resource Benchmark & Codex `deep` Review**: Chạy toàn bộ test Electron + đo mô phỏng đường truyền trễ cao / băng thông hẹp + kiểm toán độc lập với Codex CLI.

### 18. Regression Test Requirements
- **Đối chiếu toàn vẹn theo đúng biểu diễn tầng transport/decoder hiện có**: khớp tuyệt đối mã băm **SHA-256 từng byte đường truyền** đối với các luồng passthrough nguyên bản (`WAV`, `AAC`, `FLAC` chuẩn không cần chuẩn hóa header), khớp tuyệt đối luồng đầu ra của `FlacByteSource` đối với tệp `FLAC` có `ID3v2`/metadata cần ánh xạ ảo, và khớp tuyệt đối **SHA-256 từng mẫu PCM giải mã** qua `RemoteAlacStreamManager` đối với `ALAC 16/44.1 & 24/96 + EOF moov` kể cả khi kéo tua ngẫu nhiên 30 lần liên tiếp.
- Mô phỏng đường truyền có độ trễ/jitter cao và giới hạn băng thông kiểu Funnel relay: chứng minh giảm số lần chờ đọc so với không đệm.
- Kiểm chứng thu hồi quyền (`401`/`403`), đổi tệp trên Host (`sourceRevision` đổi), Pause `> 45s` (không giữ khóa chống ngủ vĩnh viễn trên Host), handover `LAN ↔ Remote` giữa luồng, và giải phóng RAM về `0 MB` khi dừng.

### 19. Physical UAT Requirements
- Kiểm thử trên 2 máy Windows vật lý (Máy A Host bật Tailscale Funnel, Máy B Client qua Hotspot 4G/5G tắt Tailscale): phát tệp FLAC / Hi-Res FLAC và ALAC dung lượng lớn, kéo tua nhanh, chuyển bài kế tiếp, tạm dừng `> 60s` rồi phát tiếp, và chuyển mạng `4G/5G ↔ Wi-Fi LAN`.

### 20. Acceptance Criteria
- `0` lỗi TypeScript, `0` lỗ hổng `npm audit --omit=dev`, `100%` bộ test Electron PASS (`0` FAIL, `0` SKIP).
- Bộ nhớ đệm không bao giờ vượt trần cấu hình, `openFileHandlesDelta === 0`, `activeStreams` không vượt ngân sách thiết bị, `0` tác động lên phát nhạc cục bộ.
- Hoàn tất Codex `read-only` review (`deep`) không còn blocker và vượt qua Physical UAT của người dùng.

### 21. Risks and Mitigations
- **Rủi ro 1 — Nghẽn tuyến khi người dùng tua liên tục**: Giải quyết bằng `maxInflightPrefetch = 1` và hủy tức thì yêu cầu đọc trước cũ trước khi gửi yêu cầu `206` tại vị trí tua mới.
- **Rủi ro 2 — Hao tốn dữ liệu 4G/5G khi người dùng chỉ nghe vài giây đầu bài**: Áp dụng khởi động cửa sổ nhỏ (tăng dần theo nhu cầu đọc thực tế) và tắt đọc trước ngay khi đang `Pause`.
- **Rủi ro 3 — Ngăn Host nhả khóa chống ngủ khi Client Pause**: Dừng hoàn toàn mọi yêu cầu mạng đọc trước ngay khi bài hát ở trạng thái `Paused`, đảm bảo sau `45s` không còn hoạt động mạng nào giữ `keep-awake-streaming`.

### 22. Codex Review Checkpoints
- **Round 1 (Design & Core Implementation Review — tier `deep`)**: Kiểm toán thiết kế giới hạn bộ nhớ, điều kiện đua khi seek/handover/revoke và bảo toàn toàn vẹn byte gốc.
- **Round 2 (Final Diff & Benchmark Review — tier `deep`)**: Kiểm toán toàn bộ `git diff`, bộ kiểm thử hồi quy mới và kết quả đo tài nguyên trước khi bàn giao UAT.

### 23. Documentation Update Requirements
- Cập nhật `.ai-context/{CURRENT_STATE,NEXT_TASK,FEATURE_STATUS,FILE_INDEX,DECISIONS,TEST_MATRIX,KNOWN_ISSUES,ROADMAP}.md`, `CHANGELOG.md`, `docs/phase-6/PHASE_6.6_REPORT.md` và `PHASE_6.6_WINDOWS_UAT.md` (kèm `docs:sync` nếu cập nhật Chương 13 User Guide).

### 24. Definition of Done
Phase 6.6 chỉ được coi là hoàn tất khi: **(1)** Toàn bộ tiêu chí ở Mục 18 & 20 đạt 100% kèm bằng chứng log thực tế; **(2)** Codex `deep` review không còn blocker; **(3)** Đóng gói bản thử nghiệm tách biệt kèm `SHA256SUMS.txt` mà không ghi đè các bản cũ; **(4)** Người dùng xác nhận Physical UAT thành công trên hai máy thật; và **(5)** Đồng bộ đầy đủ bộ nhớ dự án `.ai-context/*`.
