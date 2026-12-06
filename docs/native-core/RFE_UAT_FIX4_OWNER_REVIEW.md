# NRC-14 — RFE-UAT-FIX4 Consolidated Owner Review Gate

**Trạng thái:** `RFE_UAT_FIX4_COMPLETE_PHYSICAL_UAT_REQUIRED` · `RUNTIME_MIGRATION_DECISION_PENDING` · `NRC_14M_NOT_STARTED` · `NRC_15_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `D13_PRESERVED` · `ANDROID_PAUSED`  
**Chế độ thực thi:** Antigravity Standalone Autonomous Execution (không sử dụng Codex)  
**Nhánh:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)  
**Binary đóng gói cô lập:** `qa/packaged/nrc14-tauri-uat-fix4/NOT NRC-14 Tauri UAT FIX4 Experimental.exe` (`13,580,288 B`, `SHA-256: 380A94077C8C7FFEEA3905D16BA1CC706D081A49F417405CA83929DF18712734`)

---

## A. Executive Summary
- **Lỗi thực tế sau FIX3:** Product Owner báo `ERR_MEDIA_FORMAT_UNSUPPORTED` (`stage=runtime-media`, `mediaError.code=4`, bài FLAC 24-bit/44.1kHz `I Didn't Change My Number`) và artwork vẫn chưa hiển thị.
- **Nguyên nhân gốc đã xác nhận bằng CDP trên WebView2 thật:**
  - Trên Windows WebView2, Tauri v2 (`wry`) ánh xạ custom URI scheme `lossless-media` qua virtual host **`http://lossless-media.localhost/...`** (tương ứng document origin `http://tauri.localhost/`), **không** nhận `lossless-media://...` trực tiếp như Electron.
  - Khi FIX3 giữ nguyên `lossless-media://track/<uuid>` (`buildTrackMediaUrl`) và `lossless-media://artwork/<uuid>` (`library.rs`), WebView2 từ chối ngay lập tức (`fetch` → `TypeError: Failed to fetch`, `<audio crossOrigin="anonymous">` → `MediaError.code=4`, `networkState=3`), khiến cả phát nhạc lẫn tải ảnh bìa đều thất bại dù backend Rust & Symphonia hoạt động đúng.
- **Khắc phục đã triển khai trong FIX4:**
  1. **Centralized Runtime-Aware URL (`src/shared/contracts/media-protocol.ts`):** `buildTrackMediaUrl(id)` giữ nguyên `lossless-media://track/<id>` cho Electron/Node và tự trả `http://lossless-media.localhost/track/<id>` khi chạy trong Tauri (`__TAURI_INTERNALS__` in `window`).
  2. **Artwork URLs (`library.rs`):** Phát `http://lossless-media.localhost/artwork/<id>?size=full|thumb&v=<hash>`.
  3. **HTTP Media Delivery (`lib.rs`):** Bổ sung `HEAD` (`200 OK`, 0 allocation), suffix Range (`bytes=-N`), `416` với `Content-Range: bytes */total`, và giới hạn `MAX_UNRANGED_BYTES = 16 MiB` tránh cấp phát RAM không giới hạn cho file lớn.
  4. **Kiểm chứng thực tế trên WebView2 đóng gói (`scripts/nrc14/e2e-fix4-webview2.mjs` & `e2e-fix4-ui-playback.mjs`):** Xác nhận thực tế trên `NOT NRC-14 Tauri UAT FIX4 Experimental.exe` qua CDP rằng `verifyTrack`, ảnh bìa DOM (`11/11` `<img>` `naturalWidth > 0`, `1200x1200`), HTTP `HEAD`/`206`/`416`/`404`, và phát nhạc **FLAC** + **ALAC (24-bit/48kHz)** đều `loaded: true`, `progressed: true`, `seekMoved: true`, `mediaErrCode: null`.
- **Giới hạn còn lại:** Chưa chạy 60-minute continuous soak; `closedGracefully` qua `taskkill /PID` trong script PowerShell vẫn trả `false` dù `residualCount: 0`; `WAV` trong `fix4-library.db` hiện chưa có bản ghi sẵn từ FIX2/FIX3 (đã test WAV ở mức Rust/FFmpeg parity); chưa thao tác chuột vào hộp thoại Windows Explorer thật hoặc nghe loa vật lý (`HARDWARE_BIT_PERFECT_NOT_VERIFIED`).

---

## B. Historical Failure Chain
1. **NRC-14 Original:** CSS Tailwind v4 bị thiếu (`16.2 KB`), Owner UAT `1 PASS / 9 FAIL`.
2. **FIX1:** Khôi phục CSS (`113.93 kB`), giao diện ổn nhưng File Dialog không mở.
3. **FIX2:** Mở được File Dialog & import Library nhưng `verifyTrack` stub gây `ERR_FILE_MISSING` và thiếu artwork.
4. **FIX3:** Sửa `verifyTrack`, thêm metadata/artwork & ALAC→WAV, nhưng `lossless-media://` không được WebView2 định tuyến → `ERR_MEDIA_FORMAT_UNSUPPORTED` (`mediaError.code=4`).
5. **FIX4:** Sửa `http://lossless-media.localhost/` cho audio & artwork, sửa `HEAD`/suffix Range/bounded response, và bổ sung CDP WebView2 E2E thật.

---

## C. Root Cause Evidence (CDP trên WebView2 đóng gói)

| Boundary | FIX3 Actual (`lossless-media://`) | FIX4 Actual (`http://lossless-media.localhost/`) | Evidence |
|---|---|---|---|
| WebView2 `fetch()` (Audio) | `TypeError: Failed to fetch` | `200 OK`, `content-type: audio/wav`, `content-length: 54400048` | `qa/logs/rfe-uat-fix4/probe-fix3-cdp.mjs` |
| WebView2 `fetch()` (Artwork) | `TypeError: Failed to fetch` | `200 OK`, `content-type: image/png`, `content-length: 2674634` | `qa/logs/rfe-uat-fix4/probe-fix3-cdp.mjs` |
| WebView2 `<audio crossOrigin="anonymous">` | `evs: ["loadstart", "error"]`, `errCode: 4`, `ns: 3`, `rs: 0` | `evs: ["loadstart", "loadedmetadata", "canplay", "playing", "seeked", "pause"]`, `errCode: null`, `rs: 4` | `qa/logs/rfe-uat-fix4/fix4-webview2-e2e.json` |
| Rendered Library `<img>` | Broken image | `11/11` ảnh load thành công (`complete && naturalWidth > 0`) | `qa/logs/rfe-uat-fix4/fix4-ui-playback-e2e.json` |

---

## D. Runtime API & Test Coverage Gap Audit
- Xem báo cáo lỗ hổng test tại [`RFE_UAT_FIX4_TEST_COVERAGE_GAP_REPORT.md`](./RFE_UAT_FIX4_TEST_COVERAGE_GAP_REPORT.md) và ma trận API tại [`RFE_UAT_FIX3_RUNTIME_API_MATRIX.md`](./RFE_UAT_FIX3_RUNTIME_API_MATRIX.md).
- Bổ sung lưu log chẩn đoán thật trong `tauri-preload-shim.ts` (`recordDiagnosticLog` / `getDiagnosticLogs`, ring 200 entries).

---

## E. Codec Compatibility, Fidelity & Security
- **FLAC (`16/44.1` đã test trực tiếp trên WebView2 đóng gói):** `loaded: true`, `duration: 215.51s`, `t1: 0.404s -> t2: 0.860s`, `seekMoved: true`, `mediaErrCode: null`.
- **ALAC (`24/48` đã test trực tiếp trên WebView2 đóng gói + FFmpeg PCM parity):** Giải mã lossless sang WAV trong `alac-pcm-cache/` (cap `512 MiB`), `loaded: true`, `duration: 283.33s`, `t1: 0.409s -> t2: 0.860s`, `seekMoved: true`, `mediaErrCode: null`, và `media_probe::tests` xác nhận PCM khớp byte-for-byte với FFmpeg reference.
- **Audio Fidelity Boundary:** Output qua WebView2 Shared Mode nên giữ nguyên **`HARDWARE_BIT_PERFECT_NOT_VERIFIED`**.
- **Security:** Giữ CSP hẹp (`http://lossless-media.localhost` + `lossless-media:`), `"dialog:allow-open"` (không `fs:`/`shell:`), strict 36-char UUID, bảo toàn `fix2-library.db` và `fix3-library.db` (`fix2DbPreserved: true`, `fix3DbPreserved: true`).

---

## F. Regression & Packaged Resource Baseline

| Suite | PASS | FAIL | SKIP |
|---|---:|---:|---:|
| Tauri FIX4 Rust (`nrc14-tauri`) | 8 | 0 | 0 |
| Native Rust (`native/`, `--include-ignored`) | 34 | 0 | 0 |
| FIX1 / FIX2 / FIX3 / FIX4 Targeted Tests | 7 | 0 | 0 |
| Packaged WebView2 CDP E2E (`e2e-fix4-webview2.mjs` + `e2e-fix4-ui-playback.mjs`) | PASS | 0 | 1 (WAV chưa có sẵn trong DB seed) |
| `lint` + `build` + `docs:sync` + `codecs:verify` + `smoke-electron` | 5 | 0 | 0 |
| Node Full Suite (FFmpeg 9.1, concurrency=4) | 372 | 0 | 11 |
| Electron Full Suite (FFmpeg 9.1) | 372 | 0 | 11 |
| Electron DB + NRC-09 | 7 | 0 | 0 |
| Protected SHA-256 Artifacts (14 prior + FIX4) | 15 | 0 | 0 |

- **Packaged Resource (`fix4-packaged-verify.json`):** `268.44 MiB` Private Bytes / `410.40 MiB` Working Set @ 18s (`7` tiến trình, `cpuDelta10sSec: 0.032s`), `residualCount: 0`.

---

## G. Artifact & Runtime Recommendation
- **Executable:** `qa/packaged/nrc14-tauri-uat-fix4/NOT NRC-14 Tauri UAT FIX4 Experimental.exe`
- **SHA-256:** `380A94077C8C7FFEEA3905D16BA1CC706D081A49F417405CA83929DF18712734`
- **Launch Command:** `& "g:\Source code DoReMi\qa\packaged\nrc14-tauri-uat-fix4\NOT NRC-14 Tauri UAT FIX4 Experimental.exe"`
- **Physical Retest:** Xem 17 kịch bản tại [`RFE_UAT_FIX4_PHYSICAL_UAT_GUIDE.md`](./RFE_UAT_FIX4_PHYSICAL_UAT_GUIDE.md).
- **Runtime Recommendation:** Giữ **Option B — Hybrid Cross-Platform (`RECOMMEND_HYBRID_CROSS_PLATFORM`)** vì Electron vẫn là nơi duy nhất có Connect, WASAPI Exclusive, `music-metadata` đầy đủ và NỐT Mini; chờ Product Owner nghiệm thu FIX4 và chốt quyết định cuối cùng.
