# NOT_NATIVE_ANALYZER_AUDIT_REPORT

Ngày: 2026-12-24 · Nhánh: `feature/not-immersive-playback-2.0` · Toolchain: Rust 1.100.1, napi 3.16.3 / napi-derive 3.7.2 (backend 8.0.0)

## 1. Root cause thực tế (chung cho cả 11 cảnh báo)

Không phải code chết. `native/crates/not-windows/src/lib.rs` khai báo `mod analyzer;` (private). Macro `#[napi]` đăng ký export bằng `ctor!` có điều kiện `#[cfg(all(not(test), not(target_family = "wasm")))]`
(xem `napi-derive-backend-8.0.0/src/codegen/fn.rs` ~L988). Khi rust-analyzer / `cargo check --all-targets` / `cargo test` build ở cấu hình `cfg(test)`, các đăng ký ctor bị loại ⇒ mọi item `#[napi]` trong module private trông như không được dùng.

- `cargo check` / `cargo build --release` (cấu hình production): **0 cảnh báo**, addon export đủ `analyzeTrackSpectrum`, `cancelTrackSpectrumAnalysis`, `getAnalyzerProgress`.
- `cargo check --all-targets` / `cargo test` / rust-analyzer (cfg(test)): **11 cảnh báo**.

Phân loại: nhóm (6) "Rust Analyzer dùng cấu hình khác production" + (3) "gọi gián tiếp qua N-API mà phân tích tĩnh không thấy". Không có mục nào là (1) code chết hay (5) code cũ.

Cách xử lý: **không dùng `#[allow(dead_code)]`**. Các test unit mới gọi trực tiếp `AnalyzeSpectrumTask`, `to_napi_report`, `analyze_track_spectrum`, `cancel_track_spectrum_analysis`, `get_analyzer_progress` (test thật, kiểm tra hành vi) nên các item đều được dùng ở cfg(test); `analyzer` chuyển thành `pub mod` để API crate tường minh. `.vscode/settings.json` trỏ rust-analyzer vào `native/Cargo.toml`.

## 2. Bảng symbol

| Symbol | Nguyên nhân cảnh báo | Tình trạng sử dụng | Giải pháp | Kết quả test |
|---|---|---|---|---|
| `ANALYZER_CANCEL` | cfg(test) ẩn ctor; nhưng cũng là **bug thật**: cờ hủy toàn cục dùng chung, compute() tự reset `false` nên hủy trước khi chạy bị mất, 2 task đồng thời ghi đè nhau | Dùng (production) | **Xóa**, thay bằng cancel token `Arc<AtomicBool>` theo từng task + registry in-flight | `task_lifecycle…`, `concurrent_tasks…`, JS Audit 4 PASS |
| `ANALYZER_PROGRESS_PCT` | cfg(test) | Dùng, thêm bảo vệ theo `task_id` active | Giữ; chỉ task đang active được ghi tiến trình, reset về 0 khi hủy/lỗi | Rust + JS Audit 2/3/4 PASS |
| `ANALYZER_STAGE` | cfg(test) | Dùng; trước đây mặc định báo `"starting"` khi idle | Giữ; thêm hằng stage, thêm `idle` rõ ràng | `idle→starting→done→idle` PASS |
| `NapiWaveformBin` | cfg(test) | Dùng (waveformBins → HybridWaveformSeekBar, Focus Vinyl, Mini Player) | Giữ | `to_napi_report…`, JS Audit 2 PASS |
| `NapiSpectrumAnalysisReport` | cfg(test) | Dùng (modal, waveform) | Giữ | như trên |
| `NapiAnalyzerProgress` | cfg(test) | Dùng (worker polling 120 ms) | Giữ | Rust + JS PASS |
| `to_napi_report` | cfg(test) | Dùng ở `Task::resolve` | Giữ; dùng `counter()` (an toàn số nguyên JS) cho u64 | unit test chuyển đổi đủ trường PASS |
| `AnalyzeSpectrumTask` | cfg(test) | Dùng qua `AsyncTask` | Thêm `new()` + `Drop` gỡ đăng ký; hủy chính xác theo task | PASS |
| `analyze_track_spectrum` | cfg(test) | Export N-API xác minh bằng addon thật | Giữ | JS integration trên `addon.node` thật PASS |
| `cancel_track_spectrum_analysis` | cfg(test) | Export, worker + IPC gọi | Giữ; hủy toàn bộ task in-flight, reset state | PASS |
| `get_analyzer_progress` | cfg(test) | Export, worker gọi | Giữ | PASS |

## 3. Lỗi thật phát hiện thêm và đã sửa

1. **Cancel/progress toàn cục** (xem `ANALYZER_CANCEL`): hủy-rồi-chạy-lại ngay và 2 phân tích đồng thời tương tác sai. Nay mỗi task có token riêng.
2. **State không reset** khi lỗi/hủy (progress kẹt ở `metrics 5%`): nay `InflightTaskGuard` + `reset_task_on_abort`.
3. **Sàn dB sai** (`spectrum.rs`): `to_db` ngưỡng `1e-12` ⇒ sàn thực tế −240 dB (đo được −215 dB) trong khi hợp đồng UI là −120 dB. Đã clamp −120 dB.
4. **Clip ngắn hơn cửa sổ FFT**: phổ là `-120` toàn bộ. Nay zero-pad có chuẩn hóa theo độ dài thật (đỉnh ~1 kHz đúng).
5. **Đường dẫn rỗng / tệp 0 byte**: lỗi rõ ràng; hủy trả đúng `ANALYSIS_CANCELLED` (trước đây `"Analysis failed: Cancelled"`).
6. **Worker `ANALYZER_BUSY`** (`analyzer-worker.ts`): yêu cầu thứ hai bị từ chối ⇒ khi nhiều consumer cùng gọi (MiniPlayer + SeekBar + Focus Vinyl), waveform rơi về WebAudio/thanh phẳng. Nay yêu cầu mới thay thế yêu cầu cũ (cancel + tuần tự hóa), worker chuẩn hóa `null` cho LUFS/LRA.
7. **IPC `analyzer-ipc.ts`**: gộp (coalesce) các yêu cầu giống hệt (cùng cache key) thay vì hủy nhau; waiters được resolve/reject đồng nhất.

## 4. Integration map

Rust `not_audio::acra::analyze_spectrum_file` → `not-windows::analyzer` (`#[napi]`, cdylib → `native/target/nrc04/addon.node`) → `analyzer-worker.ts` (UtilityProcess, build bởi `electron.vite.nrc04.config.ts` → `out/main/nrc15b-analyzer-worker.js`) → `analyzer-ipc.ts` (`IPC_CHANNELS.AUDIO_ANALYZE_*`, cache đĩa) → `register-ipc.ts` → `preload/index.ts` (`analyzeTrackSpectrum` / `cancelTrackSpectrumAnalysis` / `onAudioAnalyzeProgress`) → `ipc.ts` types → `AudioSpectrumAnalyzerModal`, `HybridWaveformSeekBar`, `use-track-waveform` (Focus Vinyl), `mini-player-bridge`, `TrackMetadataModal`, `AudioLabPage`, `LibraryPage`.

## 5. Liên hệ lỗi waveform/spectrum Android

- Crate `not-windows` **không** nằm trong build Android. Android dùng crate riêng `not-android-jni` (`G:\NOT-Android-Phone\native`), gọi **cùng thuật toán** `not_audio::acra::analyze_spectrum_file` (copy của `not-audio`), qua JNI `nativeAnalyzeAudioFile` → `rustAnalyzeAudio`. Bridge JNI trả mảng `waveformPeaks`/`spectrumBinsDb` (128 bin đầu) và **không** truyền cancel/progress, không có `waveformBins` {min,max,rms}.
- Renderer Android: `android-api-shim.ts` **không** định nghĩa `analyzeTrackSpectrum` ⇒ `HybridWaveformSeekBar`/`use-track-waveform` bỏ qua offline waveform (điều kiện `window.losslessApi?.analyzeTrackSpectrum`) và rơi về `decodeTrackWaveformViaWebAudio` (giới hạn 150 MB, có thể thất bại với `fetch` trên asset origin). Đây là nguyên nhân khả dĩ nhất của waveform thanh phẳng trên Android – **không** do 11 cảnh báo Windows.
- Realtime: Windows dùng WebAudio Analyser / `visualization()` (WASAPI DSP); Android dùng `NotDspAudioProcessor` (FFT 2048 trên PCM Media3, 128 band, `onSpectrumFrame`). Hai đường độc lập, **không** thay thế bằng Track Analyzer.
- Bản sửa `to_db` (−120 dB) và zero-pad nằm ở `not-audio` dùng chung ⇒ Android hưởng lợi khi đồng bộ crate; **chưa sửa Android** (ngoài phạm vi, chưa có bằng chứng cần tái cấu trúc). Khuyến nghị riêng: thêm shim `analyzeTrackSpectrum` Android (map `rustAnalyzeAudio` → `waveformBins`) – chưa làm.

## 6. Số cảnh báo & kết quả build

| Lệnh | Trước | Sau |
|---|---|---|
| `cargo check` (production) | 0 | 0 |
| `cargo check --all-targets` | 11 | **0** |
| `cargo clippy --all-targets -- -D warnings` | 11 + 1 (`type_complexity` ở `spectrum.rs`) | **0** |
| `cargo fmt --check` | – | PASS |
| `cargo test --locked` | 32 pass (3 ignored) | **37 pass** / 0 fail (3 ignored) |
| `cargo build --release -p not-windows` → `addon.node` | OK | OK (đủ 3 export) |
| `npm run lint` (tsc) | PASS | PASS |
| JS integration (addon thật) | – | `not-native-analyzer-audit` 4/4; cùng `nrc15b-analyzer-and-aro`, `unified-fix5/6`, `fix1-protected-parity` = **15/15 PASS** |
| `electron-vite build --config electron.vite.nrc04.config.ts` + `node --check` worker | – | PASS |

Test mới: 3 test Rust trong `analyzer.rs`, 2 trong `spectrum.rs`, `tests/not-native-analyzer-audit.test.ts` (export, wiring guard, hợp đồng waveform/spectrum, kênh L/R + FFT lặp lại, rỗng/không hỗ trợ/thiếu tệp, reset state, tiến trình, hủy tức thời, hủy+chạy lại, đồng thời).

## 7. File đã thay đổi

- `native/crates/not-windows/src/analyzer.rs`, `native/crates/not-windows/src/lib.rs`
- `native/crates/not-audio/src/acra/spectrum.rs`
- `src/main/native/analyzer-worker.ts`, `src/main/native/analyzer-ipc.ts`
- `.vscode/settings.json`
- `tests/not-native-analyzer-audit.test.ts` (mới), báo cáo này.

## 8. Vấn đề chưa giải quyết / lưu ý

- `native/target/nrc04/addon.node` cục bộ đã được build lại (SHA-256 `FA26875E…17EE4`, khác hash baseline `19457C86…` ghi trong ECU_PROTECTED_BASELINE). **Artifact phát hành `release/v1.2.0/`, `release/v1.0.0/`… không bị chạm**. Gói Stable kế tiếp cần cập nhật hash baseline sau UAT.
- **Chưa chạy**: Windows packaged smoke test (`smoke:electron` / `release-preflight --smoke`) và full Electron regression (cần FFmpeg 9.1 + đóng gói); chưa kiểm thử vật lý bản đóng gói. Chưa chạy Android regression (không sửa mã Android/shared Android).
- Ghi chú: `radix2_fft_magnitudes` (public) giữ hành vi cũ cho độ dài lũy thừa 2; đường zero-pad dùng hàm riêng.
- Shim Android `analyzeTrackSpectrum` còn thiếu (xem mục 5).
- Chưa push/merge theo quy tắc dự án; chỉ commit cục bộ.

## 9. Git commit

Xem `git log -1` trên nhánh `feature/not-immersive-playback-2.0` (commit `fix(native-analyzer): …`).
