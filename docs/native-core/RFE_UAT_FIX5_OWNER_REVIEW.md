# NRC-14 — RFE-UAT-FIX5 Consolidated Owner Review Gate

**Trạng thái:** `RFE_UAT_FIX5_COMPLETE_PHYSICAL_UAT_REQUIRED` · `RFE_UAT_FIX4_PRODUCT_OWNER_PASS_WITH_OPEN_ITEMS` (22/22) · `D13_AMENDMENT_ANALYZER_EXPERIMENTAL_INTEGRATION_APPROVED` · `CONVERTER_PRODUCTION_INTEGRATION_DEFERRED` · `RUNTIME_MIGRATION_DECISION_PENDING` · `NRC_14M_NOT_STARTED` · `NRC_15_NOT_STARTED` · `HARDWARE_BIT_PERFECT_NOT_VERIFIED` · `NRC_12_PHYSICAL_UAT_PENDING` · `ANDROID_PAUSED`  
**Chế độ thực thi:** Antigravity Standalone Autonomous Execution (không sử dụng Codex)  
**Nhánh:** `feature/nrc-windows-native-core` (`ef3d4b30378fdcd8bde88a74fa2a94ea3958b1ba`)  
**Binary đóng gói cô lập:** `qa/packaged/nrc14-tauri-uat-fix5/NOT NRC-14 Tauri UAT FIX5 Experimental.exe` (`SHA-256: DEEF62AE5B3ADF541549D115F5A8C09088A929C7352CE755C18C2A97EED51208`)

---

## A. Executive Summary
- **Bối cảnh:** Product Owner nghiệm thu FIX4 đạt **`22 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN`**, đồng thời báo lỗi không thể xóa bài khỏi Library (kể cả khi xóa file gốc trên máy rồi quét lại) và yêu cầu bổ sung: (1) hoàn thiện thông tin chi tiết bài hát (dung lượng file & vị trí file), (2) tích hợp chế độ kiểm tra phổ âm thanh dựa trên Rust Native Analyzer từ NRC-13 (`D13_AMENDMENT_ANALYZER_EXPERIMENTAL_INTEGRATION_APPROVED`).
- **Workstream A — LM (Library Management):**
  - **Nguyên nhân gốc:** `tauri-preload-shim.ts` trả về `{ removedCount, excludedCount: 0 }` thiếu `removedTrackIds: string[]`, khiến `libraryStore.removeTracks` (`library-store.ts:240`) và `LibraryPage.tsx:511` crash `TypeError: Cannot read properties of undefined (reading 'length')`. Ngoài ra, `seed_from_fix2_readonly` trước đó không có cờ `seed_completed` nên tự nạp lại bài khi DB về `0` bài.
  - **Khắc phục:** Trả đúng `RemoveTracksResult` (`removedTrackIds`, `excludedCount`, `notFoundIds`) trong `library.rs` + `lib.rs` + `tauri-preload-shim.ts`; xóa hoàn toàn trong SQLite transaction không cần `File::open` (xóa được cả bài đã mất file gốc); thêm bảng `exclusions` & `app_meta(seed_completed = '1')` chống hồi sinh bài đã xóa.
- **Workstream B — TDI (Track Detail Information):**
  - **Nguyên nhân gốc:** `seed_from_fix2_readonly` bỏ sót `file_size_bytes` và `modified_at_ms`; `Track::read` gán `bitrate_bps: None`; `TrackMetadataModal.tsx` hiển thị đường dẫn dạng cắt ngắn và `showTrackInFolder` là stub.
  - **Khắc phục:** Bổ sung `file_size_bytes` / `modified_at_ms` khi seed, tính `bitrate_bps` ước tính, thêm `library_get_track_details` (stat file gốc trực tiếp, không lấy dung lượng `alac-pcm-cache`) & `library_show_in_folder` (`explorer.exe /select,<path>`), nâng cấp `TrackMetadataModal.tsx` hiển thị **Dung lượng gốc** (MiB + exact bytes), **Vị trí file gốc** đầy đủ, trạng thái nguồn, nút **Sao chép đường dẫn**, **Mở thư mục chứa file**, và **Phân tích âm thanh** (capability-gated).
- **Workstream C — ASA (Audio Spectrum Analyzer):**
  - Tái sử dụng `not_audio::acra::analyze_file` (NRC-13) trong `analyzer_bridge.rs` trên file gốc đăng ký (zero playback interruption, zero source mutation), kết hợp STFT `256 × 128` Spectrogram, Spectrum FFT (`1024/2048/4096/8192`), kênh `Combined`/`Left`/`Right`, `Waveform`, progress `audio:analyze-progress`, `AtomicBool` cancel, và cache đĩa giới hạn `64 MiB` (`analysis-cache/`).
  - Tạo `AudioSpectrumAnalyzerModal.tsx` tương thích Glass UI với 3 tab (`Spectrogram`, `Frequency Spectrum`, `Waveform`), Zoom/Pan, Linear/Log Hz, hover readout, metrics (Sample Peak, True Peak 4x, LUFS, LRA, Crest Factor, Clipped Samples) và ghi chú trung thực `Source provenance: Unverified` (không gán nhãn fake lossless).
- **Giới hạn còn lại:** Chưa có nút UI click-to-analyze tự động bằng chuột trong CDP (đã test API qua CDP trên WebView2 đóng gói); chưa có file `.wav` sẵn trong DB seed để chạy CDP WAV (đã test WAV trong Rust unit test `analyzer_runs_on_registered_wav_and_respects_cancellation`); Converter vẫn `DEFERRED`.

---

## B. FIX4 Owner Evidence
- **22 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN** (`RFE_UAT_FIX4_PRODUCT_OWNER_PASS_WITH_OPEN_ITEMS`).

---

## C. Library Management, Track Details & Analyzer Summary

| Workstream | Scenario | Result | Evidence |
|---|---|---|---|
| **LM** | Xóa 1 / nhiều bài, xóa bài mất file gốc, `addExclusion`, chống hồi sinh | PASS | `library.rs` (`persistent_import_...`), `e2e-fix5-webview2.mjs` (`removeInvalidCheck`) |
| **TDI** | `fileSizeBytes: 22731550`, `originalPath`, `Copy Path`, `showTrackInFolder` | PASS | `e2e-fix5-webview2.mjs` (`trackDetails`), `TrackMetadataModal.tsx` |
| **ASA** | `not_audio::acra` + `256x128` Spectrogram + FFT 10kHz/1kHz + FLAC/ALAC + Cache hit | PASS | `analyzer_bridge::tests` (`2/2`), `e2e-fix5-webview2.mjs` (`flacAnalysis`, `alacAnalysis`, `cached: true`) |
| **FIX4 Protect** | Phát FLAC (`16/44.1`) & ALAC (`24/48`) trong FIX5 WebView2 | PASS | `e2e-fix5-webview2.mjs` (`playbackFlac`, `playbackAlac`, `err: null`) |

---

## D. Regression Baseline

| Suite | PASS | FAIL | SKIP |
|---|---:|---:|---:|
| Tauri FIX5 Rust (`nrc14-tauri`) | 10 | 0 | 0 |
| Native Rust (`native/`, `--include-ignored`) | 34 | 0 | 0 |
| FIX1–FIX5 Targeted Tests | 9 | 0 | 0 |
| Packaged WebView2 CDP E2E (`e2e-fix5-webview2.mjs`) | PASS | 0 | 0 |
| `lint` + `build` + `docs:sync` + `codecs:verify` + `smoke-electron` | 5 | 0 | 0 |
| Node Full Suite (FFmpeg 9.1, concurrency=4) | 374 | 0 | 11 |
| Electron Full Suite (FFmpeg 9.1) | 374 | 0 | 11 |
| Electron DB + NRC-09 | 7 | 0 | 0 |
| Protected SHA-256 Artifacts (15 prior + FIX5) | 16 | 0 | 0 |

---

## E. Artifact & Physical Retest
- **Executable:** `qa/packaged/nrc14-tauri-uat-fix5/NOT NRC-14 Tauri UAT FIX5 Experimental.exe`
- **SHA-256:** `DEEF62AE5B3ADF541549D115F5A8C09088A929C7352CE755C18C2A97EED51208`
- **Launch Command:** `& "g:\Source code DoReMi\qa\packaged\nrc14-tauri-uat-fix5\NOT NRC-14 Tauri UAT FIX5 Experimental.exe"`
- **Physical UAT Guide:** [`RFE_UAT_FIX5_PHYSICAL_UAT_GUIDE.md`](./RFE_UAT_FIX5_PHYSICAL_UAT_GUIDE.md) (`12` kịch bản).
- **Runtime Recommendation:** Giữ **Option B — Hybrid Cross-Platform (`RECOMMEND_HYBRID_CROSS_PLATFORM`)**, chờ Product Owner nghiệm thu FIX5 và chốt quyết định runtime.
