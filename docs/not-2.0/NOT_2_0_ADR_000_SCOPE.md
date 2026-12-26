# NỐT 2.0 — ADR-000: SCOPE, ARCHITECTURE DIRECTION & ISOLATED TOPOLOGY

- **Trạng thái:** `PROPOSED_FOR_M00_GATE` · **Chế độ thực thi:** `ANTIGRAVITY_ONLY` (theo chỉ thị Product Owner: *"ko gọi codex, anti sẽ làm hết"*).

## 1. Quyết định kiến trúc & Phạm vi
- **Windows:** Chuyển từ Electron (`45.4.1`) + Node runtime sang **Tauri 2 + Rust** (`WebView2` hệ thống, `159.0.4402.78` đã sẵn sàng). Giữ nguyên frontend **React 19 / TypeScript / Tailwind v4**.
- **Rust Native Core:** Giữ `not-audio` (`symphonia` FLAC/ALAC/WAV, DSP, PCM ring, ACRA spectrum/analyzer) và `not-core` (ADPO/contracts). Tách WASAPI (`not-windows/src/audio/*`, `analyzer.rs`) khỏi `#[napi]` sang crate thư viện dùng chung (`rlib`) để Tauri gọi trực tiếp.
- **Android Phone:** Giữ **Kotlin + Media3 (`1.5.1`) + `libnot_core.so` JNI**; không ép chuyển sang Tauri Mobile trong đợt này.
- **Feature Freeze & Giá trị cốt lõi:** Hoàn thiện MUST/protected + sửa `STG0-03..14, 16`; thử nghiệm có cờ khóa (`Moments MVP`, `Adaptive Library MVP`) ở M07; giữ WAN, Google Drive, Recap khóa mặc định trên candidate chia sẻ đầu tiên (không làm hỏng Windows Stable `v1.2.0`).

## 2. Cấu trúc Nhánh, Worktree & Profile Cô lập (Đề xuất cho M01–M10)

| Luồng | Nhánh đề xuất | Worktree đề xuất | Profile / UserData riêng |
|---|---|---|---|
| **Stable (Protected)** | `release/windows-v1.2.0` (`daf0901`) | `release/v1.2.0/` | `%APPDATA%\Lossless Player` (**CHỈ ĐỌC / KHÔNG ĐỤNG**) |
| **Host Clean & M01** | `fix/windows-host-v2-clean-baseline` (`990af83`) | `G:\Source code DoReMi` | `%APPDATA%\NOT-Host-v2-UAT` (`--host-v2-uat`) |
| **NỐT 2.0 Integration** | `feature/not-2.0-integration` | `G:\NOT_2_0_INTEGRATION` | `%APPDATA%\NOT-2.0-UAT` |
| **Tauri 2 & Rust Core** | `feature/not-2.0-tauri-core` | `G:\NOT_2_0_TAURI` | `%APPDATA%\NOT-2.0-Tauri-Dev` |
| **Library & Data** | `feature/not-2.0-data` | `G:\NOT_2_0_DATA` | `%APPDATA%\NOT-2.0-Data-Dev` |
| **Connect & Network** | `feature/not-2.0-connect` | `G:\NOT_2_0_CONNECT` | `%APPDATA%\NOT-2.0-Connect-Dev` |
| **UI/UX 2.0** | `feature/not-2.0-ux` | `G:\NOT_2_0_UX` | `%APPDATA%\NOT-2.0-UX-Dev` |
| **Android Phone** | `feat/android-phone-v1.0.0` (`9e097bd`) / `feature/not-2.0-android` | `G:\NOT-Android-Phone` | `com.losslessplayer.android.debug` (emulator `NOT_Phone_QA`) |

- **Artifacts / QA / Backups:** `release/not-2.0-rc.N/`, `docs/not-2.0/qa/`, `backups/m00-consistent-backup-20261226/`.
