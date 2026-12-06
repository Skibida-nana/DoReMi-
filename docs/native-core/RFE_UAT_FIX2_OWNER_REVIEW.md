# NRC-14 — RFE-UAT-FIX2 Owner Review Gate

**Trạng thái:** `READY_FOR_OWNER_REVIEW` (Antigravity Standalone Autonomous Execution)  
**Nhánh:** `feature/nrc-windows-native-core`  
**Binary đóng gói cô lập:** `qa/packaged/nrc14-tauri-uat-fix2/NOT NRC-14 Tauri UAT FIX2 Experimental.exe` (`13,182,976 B`, SHA-256 `37B4B5AB8E435A847F0F21687E29F581959F8122CFBAEC36A198E30EFAEE5BD8`)

---

## A. Tóm tắt phản hồi Owner & Nguyên nhân gốc

Owner phản hồi sau RFE-UAT-FIX1: *"Giao diện cũng OK rồi nhưng không thêm được nhạc. Bấm nút nhưng không mở cửa sổ chọn file."*

Phân tích mã nguồn xác nhận 3 nguyên nhân gốc phối hợp:
1. **Stub `importFolder()` trong `tauri-preload-shim.ts`:** Các nút **"Thêm thư mục nhạc"** (`LibraryPage.tsx`) và **"Thêm nhạc"** (`HomePage.tsx`) gọi `libraryStore.importFolder()` → `window.losslessApi.importFolder()`, vốn bị stub trả về `{ ok: false }` nên không mở hộp thoại.
2. **Win32 `GetOpenFileNameW` trên Tokio thread ở FIX1:** Nút **"Thêm file nhạc lẻ"** gọi `library_import_files`, nơi FIX1 gọi `GetOpenFileNameW` với `hwndOwner: 0` từ thread Tokio async, gây kẹt/không hiện modal dialog trên Windows WebView2.
3. **Đứt gãy hợp đồng dữ liệu & lưu trữ tạm:** `getLibrarySnapshot()` trả về rỗng cứng (`{ tracks: [], roots: [] }`); `library.rs` serialize `Track` theo `camelCase` thay vì `snake_case` `TrackRecord` (`original_path`, `duration_ms`, `sample_rate_hz`, `bit_depth`, `file_size_bytes`); `ImportSummary` thiếu các trường đối chiếu (`canceled`, `scannedCount`, `addedCount`, ...); và SQLite chạy `:memory:` nên mất toàn bộ thư viện khi khởi động lại.

---

## B. Quyết định kiến trúc `tauri-plugin-dialog` & Cô lập quyền

- Thêm `tauri-plugin-dialog = "2"` vào `qa/experiments/nrc14-tauri/src-tauri/Cargo.toml` và đăng ký `tauri_plugin_dialog::init()` trong `src/lib.rs`.
- Cấp quyền tối thiểu trong `capabilities/default.json`: chỉ thêm `"dialog:allow-open"`, **không** mở `fs:*` hay `shell:*` cho WebView.
- Cả `library_import_files` và `library_import_folder` dùng `app.dialog().file().set_parent(&window)` với `blocking_pick_files` / `blocking_pick_folder` gắn đúng `WebviewWindow` làm cửa sổ cha.
- Cô lập hoàn toàn định danh FIX2 trong `tauri.conf.json`: `productName = "NOT NRC-14 Tauri UAT FIX2 Experimental"`, `identifier = "com.losslessplayer.nrc14.tauri.fix2"`, không đụng tới FIX1 (`com.losslessplayer.nrc14.tauri.fix1`), bản PoC ban đầu hay Electron.

---

## C. Luồng Import File & Thư mục + SQLite v10 bền vững

- `open_persistent_db` mở `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix2\fix2-library.db` với `PRAGMA journal_mode=WAL`, `PRAGMA foreign_keys=ON`, `PRAGMA user_version=10`.
- `import_local_files` & `import_folder` (quét có giới hạn độ sâu tối đa `8`, tối đa `2,000` file):
  - Chuẩn hóa đường dẫn (`normalized_path`) để chống trùng lặp khi import lại hoặc quét lại.
  - Sinh UUID ổn định cho mỗi track mới; kiểm tra tệp âm thanh thực tế qua `not_audio::LocalDecoder` (WAV/FLAC/ALAC), từ chối file hỏng/không hợp lệ và ghi nhận vào `errors` trong `ImportSummary`.
  - Trả về `Track` theo đúng `snake_case` `TrackRecord` và `LibrarySnapshot` thật qua `library_get_snapshot`.

---

## D. Phát nhạc thực tế & Tính trung thực âm thanh (WAV / FLAC / ALAC)

- `buildTrackMediaUrl` phát URL `lossless-media://track/<uuid>`; `serve_lossless_media` trong `src/lib.rs` kiểm tra chặt `uri.host() == Some("track")`, xác thực UUID 36 ký tự có trong bảng `tracks`, và trả `206 Partial Content` với `Accept-Ranges: bytes` / `Content-Range` cho seek và buffering của WebView2.
- **Tính trung thực:** Đường phát trong Tauri FIX2 đi qua WebView2 (`<audio>` / WebAudio `AudioContext`), do đó chịu resampling theo thiết bị chia sẻ của Windows/WebView2 chứ **không** phải WASAPI Exclusive bit-exact như đường Native Electron + `not-windows`.

---

## E. Lyrics `.lrc` Sidecar & Focus Vinyl

- Đăng ký command `lyrics_get` đọc file `.lrc` sidecar cùng thư mục/tên file nhạc và trả `ResolvedTrackLyrics` (`hasLyrics`, `isSynced`, `source`, `rawContent`, `timedLines`) thông qua `tauri-preload-shim.ts`.
- Focus Vinyl và chuyển động giữ nguyên toàn bộ UI/CSS từ FIX1.

---

## F. Bảo toàn giao diện FIX1

- Build lại frontend Tauri FIX2 (`npx vite build --config qa/experiments/nrc14-tauri/vite.tauri.config.ts`) giữ nguyên gói CSS `113.93 kB` (`index-4_TpuWCL.css`) đầy đủ Tailwind v4 utilities (`backdrop-blur`, `--glass-opacity`, `--accent-primary`, `.flex`, `.grid`, `gap-`).
- `tests/nrc14-rfe-fix1.test.ts` pass sau lần build cuối.

---

## G. Kết quả kiểm thử tự động & Đóng gói

- **Tauri Rust unit tests (`nrc14-tauri`):** `5 passed, 0 failed` (gồm `persistent_import_deduplicates_rejects_corrupt_and_survives_reopen` kiểm tra import WAV tiếng Việt có dấu, loại file FLAC hỏng, chống trùng lặp, và mở lại DB giữ nguyên UUID).
- **Contract & CSS tests (`tests/nrc14-rfe-fix1.test.ts`, `tests/nrc14-rfe-fix2.test.ts`):** `3 passed, 0 failed`.
- **Packaged verification (`scripts/nrc14/verify-fix2-packaged.ps1` → `qa/logs/rfe-uat-fix2/fix2-packaged-verify.json`):**
  - `fix2DbCreated`: `true` tại `C:\Users\Admin\AppData\Local\com.losslessplayer.nrc14.tauri.fix2\fix2-library.db`.
  - Sau 8s: `7` tiến trình (`NOT NRC-14 Tauri UAT FIX2 Experimental` + `6` `msedgewebview2`), `249.12 MiB` Private / `398.84 MiB` Working Set, `2.844s` CPU.
  - Sau 18s: `7` tiến trình, `248.99 MiB` Private / `398.8 MiB` Working Set, `2.844s` CPU (`cpuDelta10sSec = 0`).
  - Thoát tiến trình: `residualCount = 0` (lưu ý `closedGracefully = false` trong script PowerShell do `CloseMainWindow` từ tiến trình nền; cần xác nhận đóng cửa sổ trực tiếp khi Owner UAT).
- **12 SHA-256 bảo vệ trước đó:** toàn vẹn 100% không đổi.
- **Full Regression sau chỉnh sửa cuối:** Native Rust (`fmt --check`, `clippy -D warnings`, `cargo test --offline --locked -- --include-ignored`) `34/34 PASS`; `npm run lint` / `build` / `docs:sync -- --check` / `codecs:verify` / `smoke-electron` PASS; Node Full Suite (FFmpeg 9.1, concurrency=4) `368 PASS / 0 FAIL / 11 SKIP`; Electron Full Suite (FFmpeg 9.1) `368 PASS / 0 FAIL / 11 SKIP`; Electron DB+NRC-09 `7/7 PASS`.

---

## H. Ranh giới trung thực giữa kiểm thử tự động và UAT vật lý của Owner

- Các công cụ tự động trong phiên này **chưa** bấm nút trên giao diện thật và **chưa** thao tác qua hộp thoại native Windows Explorer (`GetOpenFileName` / `IFileOpenDialog`).
- Do đó, việc xác nhận hộp thoại chọn file/thư mục thực sự bật lên trên màn hình, chọn nhiều bài hát/thư mục có dấu tiếng Việt, phát nhạc thực tế ra loa và lưu qua lần khởi động lại **bắt buộc** cần Owner nghiệm thu vật lý theo [`RFE_UAT_FIX2_PHYSICAL_UAT_GUIDE.md`](./RFE_UAT_FIX2_PHYSICAL_UAT_GUIDE.md).
