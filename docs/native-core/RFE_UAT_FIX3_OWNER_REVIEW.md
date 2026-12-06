# NRC-14 — RFE-UAT-FIX3 Consolidated Owner Review Gate

**Trạng thái:** `RFE_UAT_FIX3_COMPLETE_PHYSICAL_UAT_REQUIRED` · `RUNTIME_MIGRATION_DECISION_PENDING` · `NRC_14M_NOT_STARTED` · `NRC_15_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `D13_PRESERVED` · `ANDROID_PAUSED`  
**Chế độ thực thi:** Antigravity Standalone Autonomous Execution (không sử dụng Codex)  
**Nhánh:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)  
**Binary đóng gói cô lập:** `qa/packaged/nrc14-tauri-uat-fix3/NOT NRC-14 Tauri UAT FIX3 Experimental.exe` (`13,504,000 B`, `SHA-256: 5F4EA96301ADFAAB696C16A04B9AABB045C0E24A766DBE5E0CFCFD3C3BE40064`)

---

## A. Executive Summary
- **Lỗi thực tế:** Sau FIX2, Owner xác nhận đã thêm được nhạc và thấy bài hát trong Library, nhưng mọi thư mục đều không có artwork và không phát được nhạc, báo `ERR_FILE_MISSING` tại `stage=file-verify`.
- **Nguyên nhân gốc đã xác nhận:**
  1. `verifyTrack(trackId)` trong `tauri-preload-shim.ts` là stub `unsupported('Track verify')` → trả về `{ ok: false }` (`exists: undefined`, `reason: undefined`). `audio-engine.ts:1314` kiểm tra `if (!check.exists)` và ép lỗi thành `ERR_FILE_MISSING` dù file trên ổ đĩa vẫn tồn tại.
  2. `getTrackLyrics` bị đặt sai tên thành `getLyrics` trong `tauri-preload-shim.ts`, cùng nhiều method quản lý thư viện/thống kê/session restore bị lệch tên hoặc stub.
  3. `library.rs` FIX2 chỉ gọi `LocalDecoder` (lấy thông số kỹ thuật) mà không trích xuất tag metadata hay ảnh bìa nhúng (`FLAC PICTURE` / `ALAC covr`), chưa có route `lossless-media://artwork/<uuid>`, và `serve_lossless_media` cắt response `200 OK` tại `1 MiB` khi không có `Range`, đồng thời chưa chuẩn bị PCM WAV lossless cho ALAC/M4A (WebView2 không giải mã ALAC gốc).
- **Khắc phục đã triển khai:** Hoàn thiện `library_verify_track`, `media_probe.rs` (Symphonia tags + ảnh bìa nhúng/folder + cache ảnh deduplicate + giải mã ALAC → PCM WAV lossless giữ nguyên sample rate/bit depth/channels), `lossless-media://artwork/<uuid>` + `206 Partial Content` Range, sửa tên/hợp đồng trong `tauri-preload-shim.ts`, và cô lập profile `com.losslessplayer.nrc14.tauri.fix3` kèm seed chỉ-đọc từ `fix2-library.db`.
- **Giới hạn còn lại:** Audio output trên Tauri vẫn đi qua WebView2 Shared Mode (`HARDWARE_BIT_PERFECT_NOT_VERIFIED`); Connect, WASAPI Exclusive và NỐT Mini giữ trạng thái unsupported trong PoC; kiểm thử tự động chưa thao tác chuột qua Explorer dialog thật hoặc nghe loa vật lý.

---

## B. Product Owner Evidence
- Import works: `RFE_FIX2_OWNER_IMPORT_RECOVERED` (thêm được nhạc, bài hát hiện trong Library).
- Artwork missing: `RFE_FIX2_OWNER_ARTWORK_FAILED` (mọi thư mục đều không có artwork).
- Local playback failed: `RFE_FIX2_OWNER_PLAYBACK_FAILED` (`Code: ERR_FILE_MISSING`, `Stage: file-verify`, `Attempt: pb-2-mxbgk43y`, `Track: xương rồng (intro) [ad52e565-c996-4fd7-8caa-63ad12b6b5f7]`, `Format: ALAC / M4A`).

---

## C. File Verification Root Cause

| Boundary | Expected | Actual Before (FIX2) | Fix (FIX3) | Evidence |
|---|---|---|---|---|
| Frontend (`audio-engine.ts:1310`) | Gọi `verifyTrackFn(track.id)` | Nhận `{ ok: false }` (`exists: undefined`) | Nhận `VerifyTrackResult` | `tests/nrc14-rfe-fix3.test.ts` |
| Runtime Adapter (`tauri-preload-shim.ts`) | Invoke `library_verify_track` | Stub `unsupported('Track verify')` | `tauriInvoke('library_verify_track', { trackId })` | `RFE_UAT_FIX3_RUNTIME_API_MATRIX.md` |
| Rust (`library.rs`) | Kiểm tra `metadata` & `File::open` | Không có command `library_verify_track` | `verify_track` phân biệt `available`/`missing`/`access_error` | `windows_path_unicode_matrix_and_file_verification` PASS |
| SQLite | Lưu `original_path` UTF-8 & cập nhật `status` | Lưu đúng path nhưng không verify khi phát | Cập nhật `status` thực tế theo kết quả kiểm tra đĩa | `library::tests::persistent_import_...` PASS |

---

## D. Runtime API Audit
Xem bảng đối chiếu đầy đủ 17 nhóm API tại [`RFE_UAT_FIX3_RUNTIME_API_MATRIX.md`](./RFE_UAT_FIX3_RUNTIME_API_MATRIX.md).
- **Đã triển khai / sửa tên hợp đồng:** `verifyTrack`, `getTrackLyrics` (đổi từ `getLyrics`), `rescanLibrary`, `removeTracksFromLibrary`, `clearAllImportedMusic`, `listWatchedFolders`, `toggleFavoriteTrack`, `getPlaylistSnapshot`, `sessionRestoreLoad/Save/Clear`, `getListeningStatistics`, `getDiagnosticLogs`, `recordListeningSession` (`{ qualifiedPlay: false }`).
- **Báo cáo trung thực `DISABLED` / `UNSUPPORTED`:** `nativeAudioRequest` (`DISABLED`), Connect Host/Client (`disabled`/`offline`), Custom Artwork/Lyrics override (`canceled: true`).

---

## E. Windows Path Compatibility

| Path Type | File Verification | Import | Playback Prep |
|---|---|---|---|
| ASCII (`test-track.wav`) | PASS | PASS | PASS |
| Spaces (`Track With Spaces.wav`) | PASS | PASS | PASS |
| Vietnamese Unicode + `()` (`xương rồng (intro).m4a`, `Nhạc Việt (2026)`) | PASS | PASS | PASS |
| Special chars (`Bài hát #1 % & +.wav`) | PASS | PASS | PASS |
| Missing file / Invalid UUID | Reject (`exists: false`, `missing`) | Reject / Ignore | `404` |

---

## F. Metadata Capability (`media_probe.rs` — Symphonia + `LocalDecoder`)

| Field | FLAC | ALAC/M4A | WAV | Limitation |
|---|---|---|---|---|
| Title / Artist / Album / AlbumArtist | Parsed (Vorbis Comment) | Parsed (iTunes `ilst`) | Fallback filename nếu thiếu tag | WAV INFO tags hạn chế hơn `music-metadata` |
| Track / Disc / Year / Genre | Parsed | Parsed | Nếu có | Không tự bịa tag |
| Duration / Sample Rate / Bit Depth / Channels | Parsed + `LocalDecoder` | Parsed + `LocalDecoder` | Parsed + `LocalDecoder` | Chính xác theo stream |
| Embedded Artwork | FLAC `PICTURE` (ưu tiên FrontCover) | MP4 `covr` atom | Không hỗ trợ nhúng phổ biến (fallback folder cover) | Tối đa `16 MiB` mỗi ảnh |

---

## G. Artwork Pipeline
- **Extraction & Validation:** Đọc từ FLAC `PICTURE` / ALAC `covr` (ưu tiên `FrontCover`) hoặc `folder.jpg`/`cover.jpg`/`folder.png`/`cover.png`; kiểm tra magic bytes JPEG/PNG/WEBP và giới hạn `<= 16 MiB`.
- **Cache & Persistence:** Lưu theo hash FNV-1a trong `%LOCALAPPDATA%\com.losslessplayer.nrc14.tauri.fix3\artwork-cache\` (chống trùng lặp trên đĩa), lưu `artwork_hash`, `artwork_ext`, `artwork_source` vào SQLite `fix3-library.db`, serialize `artwork_url` & `artwork_thumb_url` dạng `lossless-media://artwork/<uuid>?size=full|thumb&v=<hash>`.
- **Protocol:** `serve_lossless_media` hỗ trợ cả `lossless-media://artwork/<uuid>` và `http://lossless-media.localhost/artwork/<uuid>`, canonicalize trong `artwork-cache/`, trả `Content-Type` chuẩn + `Cache-Control: public, max-age=31536000, immutable`.

---

## H. Playback & Lossless Fidelity

| Codec | Import | File Verify | Metadata | Artwork | Source Protocol | Engine |
|---|---|---|---|---|---|---|
| WAV | PASS | PASS | PASS | Folder fallback | `lossless-media://track/<uuid>` (`audio/wav`, 200 full / 206 Range) | WebView2 WebAudio |
| FLAC | PASS | PASS | PASS | Embedded / Folder | `lossless-media://track/<uuid>` (`audio/flac`, 200 full / 206 Range) | WebView2 WebAudio |
| ALAC/M4A | PASS | PASS | PASS | Embedded / Folder | Giải mã lossless `symphonia` → WAV trong `alac-pcm-cache/` (cap 512 MiB) → `audio/wav` 206 Range | WebView2 WebAudio |

- **Fidelity Boundary:** Giải mã ALAC → PCM WAV giữ nguyên `sample_rate_hz`, `bit_depth` (16/24/32) và `channels`, không nén lossy và không sửa file nguồn. Tuy nhiên output qua WebView2 chịu resampling Shared Mode của Windows → giữ nguyên **`HARDWARE_BIT_PERFECT_NOT_VERIFIED`**.

---

## I. Existing FIX2 Data Recovery
- `fix2-library.db` được giữ nguyên 100% (`fix2DbPreserved: true` xác minh qua SHA-256 trước/sau trong `fix3-packaged-verify.json`).
- `fix3-library.db` chạy ở profile cô lập `com.losslessplayer.nrc14.tauri.fix3`. Khi khởi động lần đầu với DB rỗng, `seed_from_fix2_readonly` mở `fix2-library.db` ở chế độ `SQLITE_OPEN_READ_ONLY`, nạp các track hiện có giữ nguyên UUID và re-probe metadata + artwork.

---

## J. Packaged E2E, Performance & Security
- **Packaged Verification (`qa/logs/rfe-uat-fix3/fix3-packaged-verify.json`):** `exeBytes: 13504000`, `fix3DbCreated: true`, `fix2DbPreserved: true`, sau 18s dùng `265.04 MiB` Private / `408.45 MiB` Working Set (`7` tiến trình, `cpuDelta10sSec: 0`), `residualCount: 0` (`closedGracefully: false` khi đóng qua `CloseMainWindow` từ PowerShell).
- **Ranh giới E2E:** Chưa có thao tác chuột tự động qua native Explorer dialog hoặc nghe loa vật lý; cần Owner kiểm tra 15 kịch bản tại [`RFE_UAT_FIX3_PHYSICAL_UAT_GUIDE.md`](./RFE_UAT_FIX3_PHYSICAL_UAT_GUIDE.md).
- **Security:** Giữ `"dialog:allow-open"` (không `fs:*`, không `shell:*`), strict 36-char UUID cho `track/` & `artwork/`, canonicalized `artwork-cache/`, bounded `512 MiB` `alac-pcm-cache/`, CSP giữ nguyên.

---

## K. Regression Baseline

| Suite | PASS | FAIL | SKIP |
|---|---:|---:|---:|
| Tauri FIX3 Rust (`nrc14-tauri`) | 8 | 0 | 0 |
| Native Rust (`native/`, `--include-ignored`) | 34 | 0 | 0 |
| FIX1 / FIX2 / FIX3 Targeted Tests | 5 | 0 | 0 |
| `lint` + `build` + `docs:sync` + `codecs:verify` + `smoke-electron` | 5 | 0 | 0 |
| Node Full Suite (FFmpeg 9.1, concurrency=4) | 370 | 0 | 11 |
| Electron Full Suite (FFmpeg 9.1) | 370 | 0 | 11 |
| Electron DB + NRC-09 | 7 | 0 | 0 |
| Protected SHA-256 Artifacts (13 prior + FIX3) | 14 | 0 | 0 |

---

## L. Runtime Recommendation
- Vẫn giữ kiến nghị **Option B — Hybrid Cross-Platform (`RECOMMEND_HYBRID_CROSS_PLATFORM`)**: Electron + Rust Core trên Windows (nơi Connect, WASAPI Exclusive, `music-metadata` đầy đủ và NỐT Mini đã hoàn thiện) và giữ `not-core`/`not-audio` portable. Tauri FIX3 chứng minh hoàn toàn khả năng chạy UI kính mờ + import + metadata + artwork + phát WAV/FLAC/ALAC trên WebView2, nhưng vẫn thiếu WASAPI Exclusive, Connect và NỐT Mini nên chưa nên migration production khi chưa có phê duyệt của Owner.
