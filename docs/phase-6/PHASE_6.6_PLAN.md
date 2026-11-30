# KẾ HOẠCH TRIỂN KHAI CHÍNH THỨC — DOREMI PHASE 6.6
## `Phase 6.6 — Intelligent Playback Buffering`

- **Trạng thái kế hoạch**: `6.6.1–6.6.6 COMPLETED` trong phạm vi Codex · gate RC9 UAT-fix.3 đã xác nhận · ứng viên Phase 6.6 đang chờ UAT máy thật. [Báo cáo](./PHASE_6.6_REPORT.md).
- **Quy tắc bất biến**: **KHÔNG triển khai bất kỳ thay đổi mã nguồn production, database migration hay dependency mới nào cho đến khi người dùng phê duyệt kế hoạch này.**
- **Nguồn định nghĩa chính thức**: [`.ai-context/ROADMAP.md`](../../.ai-context/ROADMAP.md) (§2), [`AI_HANDOFF.md`](../../AI_HANDOFF.md) (§17.2), [`.ai-context/ARCHITECTURE_MAP.md`](../../.ai-context/ARCHITECTURE_MAP.md), [`PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md`](./PHASE_6.3_TO_6.5_STABILIZATION_BACKLOG.md) (`STAB-P63-02`), [`PHASE_6.5_REPORT.md`](./PHASE_6.5_REPORT.md) (§46.3).

---

### 1. Official Phase 6.6 Name
**Phase 6.6 — Intelligent Playback Buffering** *(Bộ đệm đọc trước thông minh cho phát nhạc từ xa, giữ nguyên luồng byte lossless gốc — không chuyển mã).*

### 2. Objective (Mục tiêu kỹ thuật)
Xây dựng cơ chế đọc trước và quản lý cửa sổ đệm byte-range thích ứng theo đường truyền (`LAN Direct` vs `Remote HTTPS / Tailscale Funnel`) trên phía Client của DoReMi Connect, giúp giảm thiểu hiện tượng khựng/chờ nạp đệm (`rebuffering`) khi nghe nhạc Lossless & Hi-Res qua relay Tailscale Funnel hoặc sóng di động 4G/5G biến động, đồng thời giữ trần RAM nghiêm ngặt cho laptop dòng U (`8 GB RAM`), tiết kiệm dữ liệu di động và bảo toàn tuyệt đối `0` chi phí nền khi nghe nhạc cục bộ offline.

### 3. User-Facing Value (Giá trị mang lại cho người dùng)
- Phát các tệp FLAC / Hi-Res FLAC / ALAC / WAV từ xa qua 4G/5G hoặc Wi-Fi công cộng mượt hơn, ít bị ngắt tiếng khi băng thông relay Funnel dao động ngắn hạn.
- Nếu warmup được duyệt riêng, thử giảm độ trễ chuyển sang bài kế tiếp trong Hàng đợi bằng cách nạp mồi có kiểm soát phần đầu bài kế tiếp khi bài hiện tại sắp kết thúc, mà không tải tràn lan làm hao hụt dung lượng 4G/5G.
- Chuyển đổi mạng `LAN ↔ Remote` (`SmartConnectionManager`) tận dụng được dữ liệu đã đệm hợp lệ cùng `X-DoReMi-Source-Revision` thay vì phải tải lại từ đầu vùng byte liền kề.

### 4. Existing Functionality to Preserve (Chức năng bắt buộc bảo toàn 100%)
- Toàn bộ đường phát nhạc cục bộ Offline (`lossless-media://track/<id>`, `AudioEngine`, `AudioDspGraph`, EQ, ReplayGain, Fade, Smart Shuffle, Auto Continue).
- Ghép nối bảo mật QR/Payload (`doremi-pair` v1 `<= 2048 B`), ghim TLS SPKI SHA-256 trên LAN, CA công cộng + `RemoteEndpointDescriptorV1` + `POST /remote/verify-host` trên Remote HTTPS, tách token `r1.*` vs LAN.
- Định tuyến Tailscale Funnel `strip-prefix`, kiểm chứng sẵn sàng qua DNS công cộng, dọn tuyến sở hữu fail-closed.
- `SmartConnectionManager` (`Automatic` ưu tiên LAN, `LAN Only`, `Remote Only`, handover hai chiều giữ trạng thái Play/Pause).
- `ScopedHttpsAgentPool`, gom nhịp ghi SQLite `30s`, `HostPowerManager` (`follow-system`, `keep-awake-streaming`, `keep-awake-host-on`), và dọn sạch socket/handle khi dừng.

### 5. In-Scope Features (Phạm vi triển khai của Phase 6.6)
1. Thử nghiệm đọc theo demand trước. Bật đọc trước bài hiện tại sau khi đo chứng minh Chromium hoặc Remote ALAC thực sự tái sử dụng range, với foreground admission ở §7.
2. Hủy đọc trước ngay khi Pause/Stop, seek, đổi track, đổi quyền, đổi Host hoặc generation. Seek mới ưu tiên hơn mọi speculative work.
3. Nạp mồi bài kế tiếp là `PROPOSED_OPTIONAL_SCOPE`, cần phê duyệt riêng. Chỉ thử 512 KiB–1 MiB cho một bài dự đoán chắc chắn. Đánh giá Smart Shuffle, Repeat One/All, Auto Continue, Next/Previous và ALAC `moov`; bỏ phương án nếu pipeline phải tải lại dữ liệu.
4. Chẩn đoán nhẹ qua snapshot Connect hiện có. Đo bytes, reservations, range hit, duplicate bytes và cancel reason theo session. Giữ giao diện hiện tại.

### 6. Out-of-Scope Features (Ngoài phạm vi — Cấm làm trong Phase 6.6)
- **Không** transcode, nén lossy, hạ sample rate hay hạ bit depth trên Host hoặc Client (`P1 Audio Quality`).
- **Không** lưu bản sao vĩnh viễn tệp nhạc từ xa xuống ổ cứng hoặc chép vào `library.db` cục bộ (Offline caching xuống đĩa / đồng bộ thư viện không thuộc Phase 6.6).
- **Không** triển khai ứng dụng Android hay Phase 6.7 / Phase 6.8 (`UNCONFIRMED`).
- **Không** triển khai sớm bất kỳ mục nào trong `UI-BACKLOG-01..05` (Phase 7.2–7.4) và không thiết kế lại giao diện `ServerPage` / `NowPlayingPage`.

### 7. Dependencies on Phase 6.1–6.5
- Giữ LAN SPKI, Remote TLS/Host proof, tokens và pools cách ly theo transport. Host gửi `X-DoReMi-Source-Revision` dạng `<size>:<mtimeMs>` từ `audio-streaming-service.ts`.
- Host hiện có 4 slot mỗi thiết bị và đuổi stream cũ nhất khi đạt trần. Một prefetch không đủ để đảm bảo an toàn. Chỉ thí nghiệm khi cùng bộ admission đếm tất cả request range, ALAC index, handover và request đang drain. Ưu tiên playback → seek → recovery → read-ahead → warmup. Khi không chứng minh còn slot, tắt speculative network. Thay Host admission/HTTP contract cần phê duyệt riêng.
- Pause/Stop hủy speculative request đang chạy và đang xếp hàng ngay. Đo Host nhả blocker quanh cửa sổ 45 giây theo chính sách hiện có; không suy ra từ việc hủy request.

### 8. Architecture Impact
```text
Chromium <audio> + Web Audio (native buffered time ranges)
  → lossless-media://remote-track → Main audio protocol → ConnectClientService
     → ALAC: pinned range → compressed atoms/index → WASM → PCM window → WAV media
     → FLAC: range → FlacByteSource metadata mapping (khi cần) → transport output
     → format khác: pinned HTTPS Range passthrough
  → LAN SPKI hoặc Remote TLS + signed Host proof → Host auth → stream budget → file
```
- `HTMLMediaElement.buffered` mô tả các khoảng thời gian media trình duyệt đã đệm. Nó không cung cấp offset gốc, bytes sở hữu hoặc TTL quyền. `AudioEngine` theo dõi `timeupdate`, `waiting`, `playing` và lỗi của media; harness đo thêm `seeked` và đọc `buffered` trực tiếp. Handover có thể gắn lại nguồn, chờ metadata, seek rồi resume theo intent. Native buffer có thể mất khi gắn lại nguồn.
- Buffer hiện có gồm native Chromium, Node streams/TLS backpressure, metadata/lyrics caches, FLAC header-plan cache và ALAC index/window. FLAC giữ ánh xạ `normalizedHeader + original frame bytes`. ALAC có tối đa 3 index và 6 MiB settled PCM; probe `moov` tối đa 16 MiB mỗi phép đọc ngoài PCM. Hai representation có offset riêng. Giữ nguyên local protocol.
- **A · Native awareness**: ít RAM/CPU, thuận lợi Android ở tầng chính sách, tận dụng native buffering và telemetry, giới hạn kiểm soát range reuse. Là cấu hình so sánh bắt buộc.
- **B · Bounded demand cache**: chỉ áp dụng ở tầng Connect Main trên representation đã xác minh. Có thể reuse qua custom protocol nếu mọi read đi qua cùng range source. Tốn RAM, cần chặn stale auth/revision, nhưng kiểm thử được và dễ tách khỏi UI. Chọn B cho Stage A với đường passthrough hiện có làm fallback và ALAC raw integration hoãn đến khi parity đạt.
- **C · Hybrid read-ahead**: thêm speculative reads vào B, có thể giúp jitter ngắn nhưng có nguy cơ tải trùng và tốn dữ liệu, CPU, RAM. Chỉ mở ở Stage B sau A/B test demand reuse và admission; tính linh động Android ở thiết kế estimator/byte cache, không dựa Chromium API phía Main.
- **Estimator thụ động**: lấy bytes/elapsed, TTFB, demand/bitrate, thông tin `waiting` và `buffered` nếu có signal theo generation. EWMA theo request, khởi tạo lạnh bằng cửa sổ nhỏ. Đề xuất `α=0.25`, tối thiểu 4 mẫu theo transport generation, tăng sau 2 cửa sổ ổn định với throughput/bitrate >1.5, hạ khi <1.1 hoặc đang stall. Giãn 5 giây giữa các lần tăng, hạ/hủy ngay khi foreground cần. Các giá trị là điểm thử QA, không phải kết quả đo. Không ping, speedtest hay timer khi idle. Nếu throughput dưới bitrate kéo dài, giữ chất lượng âm thanh và ưu tiên demand.

### 9. Data Model Impact
- **SQLite Schema**: Giữ nguyên **`SQLite schema v10`** (`0` migration mới). Nếu có tùy chọn cấu hình chế độ đệm (ví dụ `Tự động` / `Tiết kiệm dữ liệu Remote`), lưu dưới dạng khóa đơn giản trong bảng `app_preferences` sẵn có.

### 10. IPC and Shared Contract Impact
- Snapshot chẩn đoán có thể bổ sung counters nhẹ trong `src/shared/types/connect.ts`. Không thay public HTTP API hay descriptor.
- Phase 6.6 dùng tín hiệu lifecycle từ ConnectStore/player qua IPC mang host, track, generation và state, có validation ở main. Pause/Stop phải hủy network speculative ngay nếu bật đọc trước trong tương lai. Warmup bài kế tiếp cần duyệt riêng.
- Điểm protected nếu cần: `AudioEngine.getPlaybackState()`/subscription hoặc nơi phát sự kiện Pause/Stop trong `audio-engine.ts`. Ưu tiên đọc bên ngoài. Nếu đường tín hiệu bắt buộc cần diff nhỏ trong protected file, trình lý do và xin phê duyệt rõ trước; chạy Playback/DSP/seek/user-intent/handover.

### 11. Renderer / UI Impact
- Giữ tối thiểu tuyệt đối (tuân thủ `UI-BACKLOG-04` hoãn sang Phase 7.4): chỉ hiển thị dòng thông số chẩn đoán bộ đệm trong khu vực Chẩn đoán sẵn có của `ServerPage.tsx` (và tối đa 1 lựa chọn nhỏ nếu thật sự cần thiết). **Không chạm** `HomePage.tsx`, `NowPlayingPage.tsx`, `MiniPlayer.tsx`, `LibraryPage.tsx`.

### 12. Security Impact
- Key theo trusted Host fingerprint, authorization epoch, track ID, revision và representation. Generation chốt khi reserve và khi commit; không dùng token làm key/log. Native time ranges không chứng minh tương đương byte.
- Validate 206, `Content-Range`, interval/total và length, `Content-Type` theo thực tế, revision và trạng thái hủy. Không lưu JSON lỗi, 200 thay cho partial, chunk ngắn, revision thiếu hoặc representation không rõ. Fallback đọc network hiện có.
- Cache chỉ phục vụ trong kết nối đã xác thực và auth epoch hiện hành. Khi gặp 401/403, disconnect, đổi Host, token/revision/generation không tương thích thì hủy và xóa cache. Không bật phát offline từ cache khi mất mạng. Client không thể biết revocation tức thời khi không liên lạc được Host.
- Handover có thể reuse sau khi transport mới hoàn tất TLS/Host proof/auth và xác minh revision/representation tương đương. Nếu thiếu bằng chứng, đọc lại. Không chia sẻ TLS session hay credential giữa transports.

### 13. Resource and Performance Impact
- Dùng **MiB = 1.048.576 bytes**. Trần audio do Phase 6.6 kiểm soát thông qua managed buffer **24 MiB**: tối đa **16 MiB dữ liệu thô đã settle + 2 MiB** reservations, bản sao tạm, bookkeeping và hàng chờ **+ 6 MiB PCM** hiện có. 2 MiB là ngân sách chung, không được cộng thêm ngoài trần và phải tính các view giữ nguyên backing buffer. Mặc định thử 4 MiB raw, tối đa cấu hình 16 MiB, block 256 KiB và tối đa 1 request speculative. Reserve trước allocation; khi hết budget dùng passthrough, hủy prefetch hoặc trả partial phù hợp với contract hiện có.
- Chromium native, TLS/kernel buffers, FLAC header-plan cache (8 MiB settled hiện có) và ALAC metadata/index/WASM scratch hiện có đo riêng, không suy luận từ trần PCM. Nếu Stage A/B muốn đưa probe ALAC vào managed path, phải budget riêng các allocation `moov` và WASM trong test trước khi bật. Không mở rộng caps cũ để đạt feature.
- 0 managed remote audio bytes, reservations và prefetch timers khi không có session Remote hay chuyển về local. Stop, disconnect, đổi Host, revoke và quit xóa ngay; Pause hủy network ngay, data thụ động chỉ giữ trong phiên hợp lệ theo TTL và xóa khi idle được chọn. Không đồng nhất managed bytes với process RSS.

### 14. Backward Compatibility
- Tương thích ngược 100% với Host `v1.0.0-rc.9` (`RC9 UAT-fix`), thư viện `library.db` (`v10`), danh sách thiết bị đã ghép nối, chứng chỉ Host và cấu hình nguồn điện hiện có.

### 15. Targeted Source Files (Dự kiến khi được duyệt triển khai)
- Tạo mới: `src/main/services/connect/remote-playback-buffer.ts`, `tests/phase66-intelligent-buffering.test.ts`, `scripts/benchmark-phase66.ts`.
- Cập nhật có kiểm soát: `src/main/services/connect/connect-client.ts`, `src/main/services/connect/remote-alac-decoder.ts`, `src/shared/types/connect.ts`, `src/shared/contracts/channels.ts` (nếu thêm hint IPC), `src/main/ipc/register-ipc.ts`, `src/preload/index.ts`, `src/renderer/src/stores/connect-store-core.ts`, `src/renderer/src/pages/ServerPage.tsx` (chỉ phần Diagnostics).

### 16. Protected Files (Ràng buộc bảo vệ)
- **Không sửa**: `migrations.ts`, `audio-dsp.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`, `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `ui-store.ts`.
- Nếu cần đọc trạng thái thời gian còn lại để gợi ý `nextTrackId`, ưu tiên lắng nghe bên ngoài từ store thay vì can thiệp sâu vào `audio-engine.ts` / `player-store.ts` (nếu buộc phải chạm 1 hook nhỏ ở `audio-engine.ts`, phải nêu rõ và chạy đủ toàn bộ bài test Playback/DSP/Handover).

### 17. Implementation Stages (Các bước thực hiện khi được phê duyệt)
Triển khai Phase 6.6.2–6.6.6 trong **một nhiệm vụ** sau khi người dùng duyệt. UAT vật lý của bản ổn định mới là acceptance gate trước production implementation.

| Stage / phạm vi | Tệp & thứ tự | Acceptance, test và checkpoint | Rollback & bất biến |
|---|---|---|---|
| A · 6.6.2 Adaptive Buffer Core | Session generation từ `connect-client.ts`; module range cache cô lập, estimator và reservation trước khi cấp phát; sau đó nối demand passthrough. | Test cache key, malformed partial/length/revision, auth và concurrent reservation; đo B so với A cùng fixture. Lưu evidence và next stage. | Flag nội bộ off/passthrough. 24 MiB, 0 khi idle và 0 speculative ở A. |
| B · 6.6.3 Intelligent Prefetch | Chứng minh range reuse ở `connect-client.ts`, FLAC/ALAC fetcher; chỉ thêm admission và hủy nếu chứng minh tránh slot eviction. | Đo duplicate byte và request counts với Chromium, coalescing và rapid seek. Lưu số đo và trạng thái từng format. | Tắt speculative; tối đa 1. Warmup cần phê duyệt riêng. |
| C · 6.6.4 Recovery & Handover | Nối seek/pause và generation ở `connect-store-core.ts`, `smart-connection-manager.ts`. IPC đã duyệt nếu cần. | LAN ↔ Remote hai chiều, giữ intent Pause/Play, invalidation trước callback muộn, refetch khi mismatch. Lưu latency và byte parity. | Tắt cross-transport reuse, giữ handover runtime hiện tại. |
| D · 6.6.5 Resource & Security | Rà budgets/teardown, auth epoch, Host power và diagnostics; UI giữ design tokens và component hiện có. | Test revoke, transient allocations, 0 managed bytes/timers khi idle, Pause >60 giây và Host nhả blocker. Lưu bảng invariants. | Tắt từng đường optional; không sửa Host API hoặc protected UI. |
| E · 6.6.6 QA & Packaging | Chạy full tests, QoS before/after, range/PCM parity, packaging và smoke, user UAT checklist và memory. | So với §20, hash đúng artifacts, structured review, UAT vật lý trước đóng phase. | Dùng ứng viên trước qua thư mục riêng; phiên bản và DB schema theo phê duyệt. |

### 18. Regression Test Requirements
- **Đối chiếu toàn vẹn theo đúng biểu diễn tầng transport/decoder hiện có**: khớp tuyệt đối mã băm **SHA-256 từng byte đường truyền** đối với các luồng passthrough nguyên bản (`WAV`, `AAC`, `FLAC` chuẩn không cần chuẩn hóa header), khớp tuyệt đối luồng đầu ra của `FlacByteSource` đối với tệp `FLAC` có `ID3v2`/metadata cần ánh xạ ảo, và khớp tuyệt đối **SHA-256 từng mẫu PCM giải mã** qua `RemoteAlacStreamManager` đối với `ALAC 16/44.1 & 24/96 + EOF moov` kể cả khi kéo tua ngẫu nhiên 30 lần liên tiếp.
- Mô phỏng đường truyền có độ trễ/jitter cao và giới hạn băng thông kiểu Funnel relay: chứng minh giảm số lần chờ đọc so với không đệm.
- Kiểm chứng thu hồi quyền (`401`/`403`), đổi tệp trên Host (`sourceRevision` đổi), Pause `> 45s` (không giữ khóa chống ngủ vĩnh viễn trên Host), handover `LAN ↔ Remote` giữa luồng, và giải phóng RAM về `0 MB` khi dừng.

### 19. Physical UAT Requirements
- Kiểm thử trên 2 máy Windows vật lý (Máy A Host bật Tailscale Funnel, Máy B Client qua Hotspot 4G/5G tắt Tailscale): phát tệp FLAC / Hi-Res FLAC và ALAC dung lượng lớn, kéo tua nhanh, chuyển bài kế tiếp, tạm dừng `> 60s` rồi phát tiếp, và chuyển mạng `4G/5G ↔ Wi-Fi LAN`.

### 20. Acceptance Criteria
- Lint/build, audit và full Electron đạt 0 fail/0 skip. SHA-256 byte/PCM parity theo §18, 0 tác động tăng managed footprint ở Local, không trục xuất foreground, 0 byte stale được phục vụ.
- Cùng harness và fixture baseline, chạy ít nhất 5 lượt. Ở profile có đủ bandwidth lâu dài, so median/p95 startup, seek và handover với khoảng đo baseline và báo biến thiên. Stable LAN/Remote giữ 0 rebuffer trong fixture sau khi phát. Nếu baseline có rebuffer ở jitter/outage, C chỉ lên default khi giảm tổng thời gian rebuffer và không tăng bytes trùng. Nếu baseline không có stall, kéo dài fixture/đổi profile có kiểm soát trước khi kết luận tăng hiệu năng.
- Ngưỡng QA sơ bộ cho cùng máy và fixture: p95 Remote ổn định tới `playing` ≤100 ms (baseline 6–38 ms), seek trong vùng đệm ≤100 ms (0–3 ms), LAN → Remote ≤1.500 ms (1.254–1.269 ms), Remote → LAN ≤250 ms (135–166 ms). Hiệu chỉnh bằng nhiều lượt baseline trước khi áp làm hard gate. Giá trị này dành cho loopback, không suy rộng sang Internet.
- Below-bitrate là phép thử fail-safe: giữ byte/PCM và không tăng speculative network khi unsafe. Không bắt buộc xóa stall trên đường truyền dưới bitrate. Định lượng startup/latency bằng số liệu trong [baseline](./PHASE_6.6_BASELINE_REPORT.md), so theo cùng cách đo.
- Cap ở §13, 0 extra active handles sau cleanup theo baseline, không phát thêm request khi Pause/Stop/idle. Codex structured review và UAT vật lý tách riêng.

### 21. Risks and Mitigations
- Rủi ro tải trùng: đóng speculative default nếu profiler không chứng minh buffer hit từng representation.
- Rủi ro eviction và power: yêu cầu admission thực tế, hủy khi Pause/Seek và đo Host, dùng fallback demand nếu chưa có tín hiệu đáng tin.
- Rủi ro sai nguồn: revision, generation và auth epoch cùng phải hợp lệ. Nội dung FLAC đã chuẩn hóa và PCM ALAC có offset riêng. Không trộn chúng với transport raw.
- Rủi ro baseline loopback đánh giá thấp mạng di động: tái đo trên 2 máy và qua hotspot khi UAT.

### 22. Codex Review Checkpoints
- Codex thực hiện targeted testing, tự review có cấu trúc và kiểm tra diff cuối. Có thể dùng phiên Codex read-only riêng khi thực sự cần. Phân loại blocker và ghi bằng chứng theo `AGENTS.md` §7.

### 23. Documentation Update Requirements
- Cập nhật `.ai-context/{CURRENT_STATE,NEXT_TASK,FEATURE_STATUS,FILE_INDEX,DECISIONS,TEST_MATRIX,KNOWN_ISSUES,ROADMAP}.md`, `CHANGELOG.md`, `docs/phase-6/PHASE_6.6_REPORT.md` và `PHASE_6.6_WINDOWS_UAT.md` (kèm `docs:sync` nếu cập nhật Chương 13 User Guide).

### 24. Definition of Done
Phase 6.6.1 đã có kiến trúc và baseline. Sau xác nhận RC9 UAT-fix.3, production chọn Option B cho range direct-original đã xác thực. Option C giữ tắt do thiếu admission an toàn. Nghiệm thu cuối Phase 6.6 yêu cầu các gate QA, review, binary riêng có hash, project memory và UAT thật của ứng viên Phase 6.6. [Checklist Windows](./PHASE_6.6_WINDOWS_UAT.md).
