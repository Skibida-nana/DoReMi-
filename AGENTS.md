# AGENTS.md — DoReMi AI Coding Agent Entry Point

DoReMi là trình phát nhạc cá nhân offline trên Windows (**Music Player First**), ưu tiên chất lượng âm thanh nguyên bản, độ ổn định phát nhạc, cá nhân hóa thẩm mỹ và tối ưu laptop phổ thông (dòng U, 8GB RAM, iGPU). Công cụ Codec/Converter/Analyzer chỉ là công cụ phụ trợ tùy chọn.

> **Không giả định mọi AI Coding Agent tự động đọc file này.** Xem hướng dẫn kích hoạt nhanh ở cuối [`README.md`](./README.md).

## 1. Thứ tự ưu tiên bất biến (Priority Hierarchy)
1. **Priority 0 — Playback Stability**: Không giật, không treo, không crash, không phụ thuộc Codec Pack hay Server.
2. **Priority 1 — Audio Quality**: Giữ nguyên bit depth / sample rate / số kênh nguồn; không gắn nhãn `Bit-Perfect` hay `verified-lossless` giả.
3. **Priority 2 — Personalization & UI**: Giữ nguyên bản sắc Home, Editorial Gallery 7 thẻ (2 chiều + Giant Typography), Mini Player, Now Playing, Themes, Custom Fonts/Background, Profile.
4. **Priority 3–4 — Library & Local First**: SQLite cục bộ offline; Server Connection (Phase 06) là tùy chọn bổ sung sau bản cá nhân.
5. **Priority 5–6 — Codec Engine & Audio Tools**: Lazy-init, `concurrency = 1` mặc định (`Power Saving`), cô lập lỗi tuyệt đối.

Chi tiết hiến pháp phát triển: [`DOREMI_CORE_PRINCIPLES.md`](./DOREMI_CORE_PRINCIPLES.md).

## 2. Context Loading Protocol (Đọc có chọn lọc)
1. **Level 1 (Bắt buộc mỗi tác vụ)**: Chỉ đọc `AGENTS.md` → [`.ai-context/CURRENT_STATE.md`](./.ai-context/CURRENT_STATE.md) → [`.ai-context/NEXT_TASK.md`](./.ai-context/NEXT_TASK.md).
2. **Level 2 (Tra cứu theo tác vụ)**: Chỉ đọc phần liên quan trong [`.ai-context/FILE_INDEX.md`](./.ai-context/FILE_INDEX.md), [`ARCHITECTURE_MAP.md`](./.ai-context/ARCHITECTURE_MAP.md), [`FEATURE_STATUS.md`](./.ai-context/FEATURE_STATUS.md), [`KNOWN_ISSUES.md`](./.ai-context/KNOWN_ISSUES.md), [`DECISIONS.md`](./.ai-context/DECISIONS.md), [`TEST_MATRIX.md`](./.ai-context/TEST_MATRIX.md). Đọc [PROJECT_CONTEXT.md](./.ai-context/PROJECT_CONTEXT.md) khi mới tiếp nhận dự án hoặc thiếu ngữ cảnh tổng quan; đọc [ROADMAP.md](./.ai-context/ROADMAP.md) khi lập kế hoạch, đổi phase hoặc cần khôi phục định hướng dài hạn. Không đọc toàn bộ repo hay báo cáo lịch sử nếu không cần. Tìm symbol và caller, mở đúng vùng file liên quan trước; mở rộng theo Level 4 nếu cần.
3. **Level 3 (Source of Truth)**: Đọc source code thực tế, shared types, IPC/Preload contracts, callers và test liên quan. **Nếu tài liệu mâu thuẫn source code, source code là chân lý — sửa tài liệu trước rồi mới tiếp tục.**
4. **Level 4 (Mở rộng)**: Chỉ đọc rộng hơn khi chưa rõ nguyên nhân lỗi, lỗi build, bảo mật, hoặc thay đổi ảnh hưởng nhiều module.

## 3. Quy trình thực hiện chuẩn (8 bước)
1. Đọc Level 1 -> 2. Xác định phạm vi & Protected Areas -> 3. Tra cứu `FILE_INDEX.md` -> 4. Đọc source code liên quan -> 5. Xác định dependency & caller -> 6. Sửa tối thiểu đúng phạm vi -> 7. Chạy test theo `TEST_MATRIX.md` -> 8. Cập nhật `.ai-context/*` bị ảnh hưởng.

## 4. Protected Areas (Chỉ sửa khi có yêu cầu rõ ràng + test hồi quy)
- **Playback**: `audio-engine.ts`, `audio-dsp.ts`, `player-store.ts`, `audio-protocol.ts`, `audio-stream-handler.ts`, `alac-decoder.ts`.
- **Connect Buffering**: Giữ xác thực và revision trong đường đọc managed cache. Nếu mở tải trước trong tương lai, hủy network speculative ngay khi Pause hoặc Stop và chứng minh ưu tiên foreground trước khi bật. [Phase 6.6](./docs/phase-6/PHASE_6.6_REPORT.md).
- **UI & Personalization**: `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `gallery-motion.ts`, `HomeEditorialTypography.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `theme-presets.ts`, `ui-store.ts`, `FocusMinimalLyrics.tsx`, `VinylTurntable.tsx`, `focus-radial-layout.ts`, `vinyl-geometry.ts`.
  - **Focus Vinyl UI Preservation Policy**: Các bản sửa chức năng UI bắt buộc giữ nguyên ngôn ngữ thiết kế hiện có. Focus Vinyl sử dụng bố cục ôm theo đường vòng cung (`arc-following layout`) có chủ đích: độ cong căn chỉnh theo từng nhóm, thứ bậc typography, gradient độ mờ (`opacity gradient`), vị trí thành phần và phong cách chuyển động đều được bảo vệ. Không được làm phẳng thành cột thẳng, đơn giản hóa, dịch ngang toàn cục hoặc thiết kế lại bố cục này khi chưa có phê duyệt tường minh từ chủ dự án. Xử lý lỗi chồng dòng nhiều hàng bằng phép đo hình học thực tế nhưng giữ nguyên thuật toán vòng cung gốc ([`TASK_1_FOCUS_VINYL_BASELINE.md`](./docs/phase-6/TASK_1_FOCUS_VINYL_BASELINE.md)). Ảnh tham chiếu được chủ dự án phê duyệt ưu tiên cao hơn lựa chọn bố cục tự sinh của agent.
- **Data**: `migrations.ts`, repositories trong `src/main/database/*`, `library-service.ts`, `profile-service.ts`, `statistics-service.ts`.

## 5. Bảo mật, Khôi phục & Chống lỗi thời
- **Bảo mật**: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `shell: false` khi `spawn`, `fs.realpath` chống path traversal/symlink escape, Trust Policy trước khi chạy binary, chống SSRF/DNS rebinding. **Cấm lưu secret, đường dẫn cá nhân, dữ liệu nhạc thật trong `.ai-context/`.**
- **Khôi phục sau Cancelled / Quota Exceeded**: Ghi Task ID, phạm vi, file dự kiến sửa và `IN_PROGRESS` vào `NEXT_TASK.md` trước khi làm; lưu checkpoint vào `CURRENT_STATE.md` & `NEXT_TASK.md` sau mỗi bước nhất quán. Khi tiếp tục: đọc Level 1, kiểm tra file thực tế trên đĩa, không làm lại phần đã xong, **không tự chạy `git reset --hard` hay `git clean`**.
- **Incremental Memory Update**: Chỉ cập nhật các file `.ai-context/*` thực sự thay đổi; cập nhật FILE_INDEX khi đường dẫn/trách nhiệm module đổi, PROJECT_CONTEXT khi kiến trúc tổng quan đổi, ROADMAP khi chủ dự án phê duyệt thay đổi kế hoạch; giữ các mục UNCONFIRMED cho đến khi có xác nhận; không nhân bản tài liệu trùng lặp; không tuyên bố `Passed` hoặc giảm token khi chưa đo/chạy thực tế.

## 6. UI Fix Backlog
- **`UI-BACKLOG-01` (6.6.7 FIX4 và Phase 7.3 — Client/Machine-B Vinyl Rotation Bug)**: UAT FIX3 xác nhận Máy A quay đúng nhưng Máy B đứng cả ở Local/LAN/Remote. FIX4 sửa lỗi kẹt `data-app-hidden="true"` khi khởi tạo `BrowserWindow({ show: false })` trong `animation-policy.ts` và gắn chẩn đoán 9 tầng Web Animations API trong **Cài đặt → Chẩn đoán phát nhạc**; chờ kiểm tra lại trên Máy B vật lý.
- **`UI-BACKLOG-02` (Target Phase 7.2 — Source-Aware Main Library Integration)**: Tích hợp duyệt Remote Music Library từ mục Server vào giao diện **Thư viện (Library)** chính theo bộ lọc nguồn thống nhất: **All Sources / Local Sources / Remote Server Sources**, chia sẻ tìm kiếm/Album/Nghệ sĩ/Playlist/Queue (không sao chép file remote vào thư viện SQLite cục bộ).
- **`UI-BACKLOG-03` (Target Phase 7.4 — Lightweight Real Host Resource Gauges)**: Hiển thị chỉ số tài nguyên Host thực tế nhẹ (CPU, RAM, tốc độ upload, số Client đang kết nối, tách bạch rõ phạm vi local/LAN/Remote).
- **`UI-BACKLOG-04` (Target Phase 7.4 — Minimalist Server UI Redesign)**: Thiết kế lại giao diện Server theo hướng tối giản hơn, đưa các chi tiết kỹ thuật/bảo mật/mạng chuyên sâu vào mục Nâng cao (Advanced).
- **`UI-BACKLOG-05` (6.6.7 và Phase 7.3 — Lyrics Compatibility & Synchronization Investigation)**: UAT FIX3 xác nhận đồng bộ tốt; còn theo dõi `Love Option`, `DNA` và bản instrumental nếu phát sinh trên tệp thực. Thứ tự ưu tiên Custom > External LRC > Embedded.
- **`UI-BACKLOG-06` (6.6.7 FIX3 — Vinyl Lyrics Rendering & `UI-REGRESSION-01` Focus Vinyl Arc Restoration · `USER_CONFIRMED_PASS`)**: UAT vật lý FIX3 xác nhận `5/5 PASS` cho vòng cung Focus Vinyl gốc (`XOAY VÒNG`) và Lyrics đa dòng (`Em Vẫn Cần Anh`). FIX3 trở thành **Official Accepted Visual Baseline** bắt buộc bảo toàn 100%.
- Chi tiết theo dõi toàn bộ backlog tại [`.ai-context/KNOWN_ISSUES.md`](./.ai-context/KNOWN_ISSUES.md) & [`.ai-context/NEXT_TASK.md`](./.ai-context/NEXT_TASK.md).

## 7. Codex Only (kèm ngoại lệ Hybrid có phê duyệt)

- **Chủ sở hữu mặc định**: Codex phụ trách kiến trúc, backend, frontend, UI/UX, phát nhạc, bảo mật, kiểm thử, đóng gói, Git và tài liệu. Codex duy trì bộ nhớ gốc trong `AGENTS.md` và `.ai-context/*`. Antigravity chỉ được dùng khi chủ dự án phê duyệt rõ (ngoại lệ đang hiệu lực: `PHASE-6.6.7-UAT-FIX3` / `PHASE-6.6.7-UAT-FIX4` cho Task 1 và Task 3 tương lai theo chế độ Hybrid Single-Writer qua [`.ai-context/TASK_1_COORDINATION.md`](./.ai-context/TASK_1_COORDINATION.md)).
- **Quy trình**: Triển khai → kiểm thử mục tiêu → tự review có cấu trúc → kiểm tra diff cuối → nghiệm thu. Khi thật sự cần review bảo mật độc lập, có thể dùng thêm một phiên Codex `read-only --ephemeral` qua [wrapper lịch sử](./scripts/codex/run-codex-review.ps1), với tóm tắt phạm vi và diff liên quan. Ghi đúng phương pháp review.
- **Giới hạn**: Tối đa hai vòng sửa–review tự động theo mặc định. Dừng sớm khi đủ tiêu chí. Ghi blocker còn lại và chờ quyết định nếu hết vòng. Tác vụ có ngoại lệ cần được chủ dự án phê duyệt riêng.
- **Bảo mật và Git**: Cấm tự động commit, push hoặc merge. Không vượt sandbox/phê duyệt, gửi secret hoặc quét repository ngoài phạm vi. Giữ log review lịch sử. Xem [quy chuẩn code](./.ai-context/CODE_CONVENTIONS.md) và [hệ thống giao diện](./.ai-context/UI_DESIGN_SYSTEM.md).
