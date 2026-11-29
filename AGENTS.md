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
- **UI & Personalization**: `HomePage.tsx`, `EditorialPlaylistGallery.tsx`, `gallery-motion.ts`, `HomeEditorialTypography.tsx`, `MiniPlayer.tsx`, `NowPlayingPage.tsx`, `ProfilePage.tsx`, `theme-presets.ts`, `ui-store.ts`.
- **Data**: `migrations.ts`, repositories trong `src/main/database/*`, `library-service.ts`, `profile-service.ts`, `statistics-service.ts`.

## 5. Bảo mật, Khôi phục & Chống lỗi thời
- **Bảo mật**: `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `shell: false` khi `spawn`, `fs.realpath` chống path traversal/symlink escape, Trust Policy trước khi chạy binary, chống SSRF/DNS rebinding. **Cấm lưu secret, đường dẫn cá nhân, dữ liệu nhạc thật trong `.ai-context/`.**
- **Khôi phục sau Cancelled / Quota Exceeded**: Ghi Task ID, phạm vi, file dự kiến sửa và `IN_PROGRESS` vào `NEXT_TASK.md` trước khi làm; lưu checkpoint vào `CURRENT_STATE.md` & `NEXT_TASK.md` sau mỗi bước nhất quán. Khi tiếp tục: đọc Level 1, kiểm tra file thực tế trên đĩa, không làm lại phần đã xong, **không tự chạy `git reset --hard` hay `git clean`**.
- **Incremental Memory Update**: Chỉ cập nhật các file `.ai-context/*` thực sự thay đổi; cập nhật FILE_INDEX khi đường dẫn/trách nhiệm module đổi, PROJECT_CONTEXT khi kiến trúc tổng quan đổi, ROADMAP khi chủ dự án phê duyệt thay đổi kế hoạch; giữ các mục UNCONFIRMED cho đến khi có xác nhận; không nhân bản tài liệu trùng lặp; không tuyên bố `Passed` hoặc giảm token khi chưa đo/chạy thực tế.

## 6. Deferred UI Fix Backlog *(Không triển khai ngoài phạm vi Phase sửa lỗi Backend/State/Network)*
- **`UI-BACKLOG-01` (Target Phase 7.3 — Now Playing Vinyl Rotation on Remote Playback)**: Sửa chuyển động quay đĩa than trong `NowPlayingPage` / Focus Vinyl khi đang phát nhạc từ xa (Remote Playback, kể cả High Performance Mode) ở pha UI Fix riêng.
- **`UI-BACKLOG-02` (Target Phase 7.2 — Source-Aware Main Library Integration)**: Tích hợp duyệt Remote Music Library từ mục Server vào giao diện **Thư viện (Library)** chính theo bộ lọc nguồn thống nhất: **All Sources / Local Sources / Remote Server Sources**, chia sẻ tìm kiếm/Album/Nghệ sĩ/Playlist/Queue (không sao chép file remote vào thư viện SQLite cục bộ).
- **`UI-BACKLOG-03` (Target Phase 7.4 — Lightweight Real Host Resource Gauges)**: Hiển thị chỉ số tài nguyên Host thực tế nhẹ (CPU, RAM, tốc độ upload, số Client đang kết nối, tách bạch rõ phạm vi local/LAN/Remote).
- **`UI-BACKLOG-04` (Target Phase 7.4 — Minimalist Server UI Redesign)**: Thiết kế lại giao diện Server theo hướng tối giản hơn, đưa các chi tiết kỹ thuật/bảo mật/mạng chuyên sâu vào mục Nâng cao (Advanced).
- **`UI-BACKLOG-05` (Target Phase 7.3 — Lyrics Compatibility & Synchronization Investigation)**: Điều tra lỗi tương thích & đồng bộ lời bài hát thực tế (`Love Option` unsynced trên cả Host & Client so với `DNA` synced và `Love Option Instrumental`), giữ nguyên thứ tự ưu tiên Custom > External LRC > Embedded.
- Chi tiết theo dõi toàn bộ backlog tại [`.ai-context/KNOWN_ISSUES.md`](./.ai-context/KNOWN_ISSUES.md) & [`.ai-context/NEXT_TASK.md`](./.ai-context/NEXT_TASK.md).

## 7. Phối hợp đa-AI & Adaptive Orchestration (Antigravity ↔ Codex CLI)
- **Dùng chung bộ nhớ (SSOT, không nhân bản)**: Cả hai AI cùng đọc `AGENTS.md` và `.ai-context/*`; **không** tạo bản sao tài liệu riêng cho từng AI. **Single-Writer**: khi Antigravity điều phối Codex, chỉ Antigravity ghi cập nhật `.ai-context/*` sau khi kiểm chứng (Codex chỉ đọc và đề xuất cập nhật); khi người dùng gọi Codex độc lập thì Codex cập nhật theo Bước 8.
- **Adaptive Orchestration (không gọi 2 AI cho mọi tác vụ)**:
  - **`Simple`** (sửa nhỏ 1 file ngoài Protected Areas, cập nhật tài liệu/log, tra cứu): **chỉ 1 AI**, `0` lần gọi Codex.
  - **`Medium`** (logic 2–4 file, IPC, test hồi quy ngoài Protected Areas): chỉ gọi Codex `read-only` (tier `light`/`standard`) khi có rủi ro logic hoặc ca biên.
  - **`Complex`** (Protected Areas, bảo mật/mạng/handover/power Connect, migration SQLite, refactor đa module): bắt buộc review chéo Codex `read-only` (tier `deep`).
- **Tối ưu ngữ cảnh & Token**: Ưu tiên `.ai-context/*` (không quét toàn repo); khi review ưu tiên `git diff` + file liên quan trực tiếp; **không truyền toàn bộ lịch sử chat** giữa hai AI — chỉ truyền Compact Brief gồm: mục tiêu, ngữ cảnh cần thiết, danh sách file/diff, và kết quả mong muốn.
- **Giới hạn vòng lặp & Dừng sớm**: Tối đa **2 vòng** review–sửa lỗi tự động; dừng ngay khi đạt tiêu chí nghiệm thu + test xanh. Nếu sau vòng 2 vẫn còn blocker thì dừng và báo người dùng quyết định.
- **Rào chắn an toàn & Telemetry**: Gọi Codex qua [`scripts/codex/run-codex-review.ps1`](./scripts/codex/run-codex-review.ps1) ở chế độ **`-s read-only --ephemeral`**; **cấm** `--dangerously-bypass-approvals-and-sandbox`, **cấm** tự động `git commit`/`push`/`merge`, **cấm** truyền `.env`/secret/đường dẫn cá nhân. Mức sử dụng token thực tế (khi công cụ cung cấp) được ghi nhẹ tại `qa/logs/codex-usage.jsonl`.
