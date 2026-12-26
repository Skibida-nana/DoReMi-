# NỐT 2.0 — M00 BASELINE & ARCHITECTURE READINESS REPORT

- **Ngày:** 2026-12-26 | **Chế độ:** `ANTIGRAVITY_ONLY` | **Verdict:** **`M00_PARTIAL_PHYSICAL_BLOCKERS`**

## 1. Tóm tắt điều hành
M00 đã hoàn tất kiểm kê toàn diện mã nguồn, Git, toolchain, bảo vệ dữ liệu Windows Stable `v1.2.0`, sao lưu SQLite nhất quán + kiểm thử restore bản sao, đánh giá 23 hạng mục migration sang Tauri 2, kiểm kê Rust/Android, thu thập benchmark & ảnh chụp thực tế trên Windows và Android Emulator `NOT_Phone_QA`. Không có thay đổi nào được ghi vào production DB hay code nguồn; toàn bộ nền tảng kỹ thuật sẵn sàng để bước vào **M01** ngay khi Product Owner duyệt cổng G00.

## 2. Xác minh Baseline & Tài liệu tham chiếu
- **Windows Stable `v1.2.0`:** `release/windows-v1.2.0` @ `daf0901`, `release/v1.2.0/` khớp `8/8` SHA-256 (`setup.exe` `a5815cc8...`, `NOT.exe` `e32ce889...`, `win-unpacked/` `408.90 MiB`), `%APPDATA%\Lossless Player\library.db` (`80f939b3...`) nguyên vẹn.
- **Windows Host v2 Clean:** `fix/windows-host-v2-clean-baseline` @ `990af83` (gốc `1f62719` + `2f2b9dd` + `d6fd3fb`), **0 dòng diff `src/renderer/`**, **0 IPX 2.0**.
- **Android Phone:** `G:\NOT-Android-Phone` (`feat/android-phone-v1.0.0` @ `9e097bd`, tag `checkpoint/android-rc14-hotfix2-wave1`, `1.0.0-rc.14-hotfix.2`, `versionCode 10116`, APK `10,130,716 B` `d20e3be2...`). Lưu ý: `origin` vẫn trỏ local `G:\Source code DoReMi` (cảnh báo không push nhầm).
- **Tài liệu không tìm thấy trong workspace:** `NOT_2_0_UAT_CHECKLIST.md`, `NOT_FEATURE_INVENTORY_20261226.md`, `NOT_DEVELOPMENT_PLAN_v0.3.md`, `NOT_TECHNICAL_ACCEPTANCE_APPENDIX_v0.3.md` (đã ghi nhận rõ và đối chiếu bằng `DOREMI_FEATURE_INVENTORY.md`, `STAGE0_ISSUE_LEDGER.md`, `WAVE1_INTEGRATED_REPORT.md` và source thực tế).

## 3. Bảo vệ dữ liệu & Kết quả Regression / Benchmark
- **SQLite Online Backup & Restore Clone:** `backups/m00-consistent-backup-20261226/library.db` (`93eec309...`) → restore sang bản sao độc lập: `integrity_check = ok`, `foreign_key_check = 0`, `882` tracks (`130` albums, `107` artists), `5` playlists (`93` entries, `0` position errors), `3` favorites, `1,129` sessions, `13` migrations.
- **Regression:** Windows `lint` / `verify:sqlite` / `codecs:verify` / `cargo test` (`37/37` passed, `3` ignored) PASS ngay trong M00; Wave 1 cùng ref `990af83` đạt Full Node `488/0/14` và Full Electron `488/0/14`. Android `tsc` PASS ngay trong M00; Wave 1 cùng ref `9e097bd` đạt Gradle `BUILD SUCCESSFUL` và Android TS `77 PASS / 1 FAIL` (`tests/android-aph-regression.test.ts:127`).
- **Benchmark Baseline (`NOT_2_0_BENCHMARK_BASELINE.csv`):**
  - Windows `NOT.exe` (`v1.2.0`): Cold start median **`889.8 ms`** (p95 `903.8 ms`, 5/5 ok); Idle RAM tree (`4` procs) **`403.48 MiB` WS / `269.50 MiB` Private**; Synthetic WAV `<audio> canplay` switch median **`8.2 ms`** (p95 `12.0 ms`, 30 runs).
  - Android `NOT_Phone_QA` (`RC14-hotfix.2`): Cold start median **`1052 ms`** (p95 `1536 ms`, 5 runs); RAM **`90,324 KB` (`88.21 MiB`) PSS / `263,324 KB` RSS**.
  - Physical Hardware (`Honor X9e Pro`, `USB DAC`, `LAN 30x`): **`NOT_RUN / BLOCKED`** (`0` thiết bị ADB, không có DAC gắn ngoài).
