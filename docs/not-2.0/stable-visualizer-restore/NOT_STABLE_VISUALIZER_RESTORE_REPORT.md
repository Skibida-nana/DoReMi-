# NỐT 2.0 — Báo cáo Khôi phục Audio Visualization v1.2.0 & Thu nhỏ Tâm đĩa (Windows + Android)

- **Ngày:** 2026-12-30
- **Chế độ thực thi:** `ANTIGRAVITY_ONLY` (Không sử dụng Codex / Codex CLI)
- **Trạng thái:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED` (Chờ Product Owner nghiệm thu thực tế trên Windows & Honor X9e Pro — **chưa** tự đánh dấu Owner UAT PASS)
- **Baseline:** Tiếp nối từ `G:\Source code DoReMi\qa\packaged\not-2.0-minibar-stable-restore\` (giữ nguyên MiniBar v1.2.0 đã PASS)
- **Nguồn tham chiếu Stable:** Tag `v1.2.0`, Branch `release/windows-v1.2.0`, Commit `daf090173104ec2b513994eafcfd6d4a78d41f42`, Artifact `G:\Source code DoReMi\release\v1.2.0\`

---

## 1. Bảng đối chiếu thông số Visualizer: Stable v1.2.0 vs Bản cũ vs Bản mới

| Thông số | Stable `v1.2.0` (WebAudio) | NỐT 2.0 Cũ (M05–M06 Hotfix) | NỐT 2.0 Mới (Windows Rust + Android Kotlin) |
|---|---|---|---|
| **Dải tần (Hz)** | `36 Hz .. 16,000 Hz` (log) | `28/36 Hz .. 18,000 Hz` | `36 Hz .. 16,000 Hz` (log 64 band) |
| **Chuẩn hóa FFT** | W3C `1/N` | `2/N` (lệch `+12 dB` trên Android) | W3C `1/N` đồng nhất Windows & Android |
| **Cửa sổ dBFS** | `-88 .. -8 dBFS` (`80 dB`) | `-54 .. -4 dBFS` (`50 dB` + `pow(1.28)` nén nhẹ) | **`-88 .. -8 dBFS` (`80 dB`, không nén)** |
| **Làm mượt thời gian (Backend)** | `smoothingTimeConstant = 0.8` tuyến tính trước dB | Không có (Windows) / sau dB (Android) | Làm mượt tuyến tính trước dB (`attack 0.65 / release 0.38`) |
| **Tần số phát Telemetry** | 60fps local Analyser | `66 ms` (`15 Hz` Windows) / `33 ms` (Android) | **`33 ms` (`30 Hz` Windows & Android)**, poll `24 ms` |
| **Đường cong Renderer (`audio-telemetry.ts`)** | `pow(scaled/255, 0.8) * intensity * 1.44` + HF `+0.26` | `pow(linear, 1.38)` + HF `+0.14` | `pow(scaled/255, 0.82) * intensity * 1.24` + soft-knee `tanh` chống bệt đỉnh + HF `+0.26` |
| **Sound Wave (`bars`)** | `160/260/360` thanh, attack `0.56..0.68`, release `0.18..0.24`, min `3px` | `180/260/360` thanh, attack `0.74..0.78`, min `1.5px` | Khôi phục **đúng thông số v1.2.0** (`160/260/360`, `0.56..0.68 / 0.18..0.24`, min `3px`) |
| **Sound Fluid (`fluid`)** | Dùng chung `smoothed` với `bars` | Dùng chung `smoothed` với `bars` | **Tách riêng `fluidSmoothedRef`** (attack `0.34..0.38`, release `0.12..0.13`) + **`computeFluidWaveContour`** (3 pass binomial smoothing + `64/48` knots spline hữu cơ, khép kín không vạch nối 12h) |
| **Tâm đĩa (Focus Vinyl & Orbital)** | `h-[15%] w-[15%]` của label | `h-[15%] w-[15%]` của label | **`h-[9%] w-[9%]` (`= 60%` đường kính cũ)** trên cả Windows & Android; giữ nguyên tâm, kích thước đĩa, artwork, cần kim, lyrics |

---

## 2. Bằng chứng kiểm tra đa thể loại & chuyển động

### 2.1 Đối chiếu Telemetry đa thể loại (`verify-dsp-telemetry-parity.mjs`)
| Kịch bản | v1.2.0 Max | Bản mới Max | Bản mới Min | Biên độ biến thiên | Fluid Wave Max |
|---|---:|---:|---:|---:|---:|
| **Silence (Khoảng lặng)** | `0.000` | `0.000` | `0.000` | `0.000` | `0.000` |
| **Quiet Acoustic (`-52..-64 dBFS`)** | `0.599` | `0.511` | `0.391` | `0.120` | `0.504` |
| **Heavy Bass (`-16 dBFS` sub / `-48 dBFS` high)** | `1.000` | `0.872` | `0.565` | `0.307` | `0.861` |
| **Fast Beat / Climax (`-14..-24 dBFS`)** | `1.000` | `0.898` | `0.766` | `0.132` | `0.897` |
| **Quiet-to-Climax Swell (`-54 → -15 dBFS`)** | `1.000` | `0.855` | `0.696` | `0.160` | `0.854` |

### 2.2 Kiểm tra chuyển động, Tâm đĩa 60% & Bảo vệ giao diện (Windows)
- **Tâm đĩa 60% (`15% → 9%`):** Xác nhận trực quan trên ảnh ghép [disc-center-focus-compare.png](./comparison/disc-center-focus-compare.png) (Focus Vinyl) và [disc-center-orbital-compare.png](./comparison/disc-center-orbital-compare.png) (Orbital), kiểm tra ở `1440×900` Dark/Light và `1920×1080` Fullscreen.
- **Chuyển động Sound Wave & Sound Fluid:** Xác nhận trên [motion-focus-soundwave.png](./comparison/motion-focus-soundwave.png) (`f1..f6` @ 220ms) và [motion-orbital-soundfluid.png](./comparison/motion-orbital-soundfluid.png) (`f1..f6` @ 220ms — sóng tròn biến dạng hữu cơ, không vạch nối 12h, không rung giật).
- **MiniBar v1.2.0:** `06-minibar-library-dark-1440x900.png` xác nhận giữ nguyên 100% MiniBar đã nghiệm thu; `MiniPlayer.tsx`, `HybridWaveformSeekBar.tsx`, `waveform-seek.ts` không sửa bất kỳ dòng nào.
- **Hiệu năng Windows:** Cold `2243 ms`, Warm `2245 ms`; Focus Playback (`7` procs): Main `45.45 MB` WS / `14.43 MB` Priv; Orbital Playback (`7` procs): Main `45.34 MB` WS / `13.19 MB` Priv; `--smoke` `exit 0`; Isolation Guard `exit 91`.

---

## 3. Kết quả kiểm thử Windows & Android

| Nền tảng | Bộ kiểm thử | Kết quả |
|---|---|---|
| **Windows** | `npm run lint` (`tsc --noEmit`) | **PASS** (`0` lỗi) |
| **Windows** | `npx tsx --test` (9 file: `stable-visualizer-and-disc-center`, `minibar-v120-stable-restore`, `final-ui-hotfix-contract`, `windows-ui-remediation`, `m05-m06-design-and-theme`, `fix1-protected-parity`, `r19-playback-recovery`, `circular-progress`, `ecu06-player-experience`) | **PASS (`43/43`)** |
| **Windows** | `cargo test --manifest-path native/Cargo.toml -p not-windows-audio --lib` & `cargo test --manifest-path tauri-m04/src-tauri/Cargo.toml` | **PASS** (`0` fail) |
| **Windows** | `npm run tauri:build` + `--smoke` (`exit 0`) + Isolation Guard (`exit 91`) | **PASS** |
| **Android** | `npm run lint` (`tsc --noEmit`) | **PASS** (`0` lỗi) |
| **Android** | `npx tsx --test` (6 file: `android-stable-visualizer-and-disc-center`, `android-final-ui-hotfix`, `android-rc12`, `android-rc13`, `android-rc14`, `android-data-contract-and-queue`) | **PASS (`33/33`)** |
| **Android** | `npm run build:android:assets` + `.\gradlew.bat testDebugUnitTest assembleDebug` (bao gồm `calibratedSpectrumPreservesSilenceAndQuietToLoudDynamics`) | **PASS** |
| **Android Device / Emulator** | `adb devices -l` | `NOT_RUN` (`ADB_NOT_IN_PATH` — chờ kiểm tra trên **Honor X9e Pro** vật lý) |

---

## 4. Đường dẫn đóng gói & SHA-256 (`G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\`)

| Nền tảng | Thành phần | Đường dẫn | SHA-256 |
|---|---|---|---|
| **Windows** | **Setup EXE** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\windows\NOT-2.0.0-m05.ecosystem-stable-visualizer-restore-setup.exe` | `02a83af2b71b3e2b6082a972c1edea45dae8a390a73c71e3aaa14e62f05ea216` |
| **Windows** | **Portable EXE** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\windows\NOT-2.0.0-m05.ecosystem-stable-visualizer-restore-portable.exe` | `ae08c488b219da33331afd500c4c68d05c04ad03cdcd648665035ccaf09bc258` |
| **Windows** | **Portable ZIP** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\windows\NOT-2.0.0-m05.ecosystem-stable-visualizer-restore-portable.zip` | `8c3f2ee593347f1bea160e6c20f97d16e2a3a86c0d15bb2f8a09d476be46e52c` |
| **Windows** | **Unpacked EXE** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\windows\unpacked\not-2-stable-visualizer-restore.exe` | `ae08c488b219da33331afd500c4c68d05c04ad03cdcd648665035ccaf09bc258` |
| **Android** | **Debug APK (Honor X9e Pro)** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\android\not-android-stable-visualizer-restore-debug.apk` | `1c7cb46d27ce33cc48a6f493281713c502c60d3d95739e247939e8f14d468760` |
| **Chung** | **SHA256SUMS.txt** | `G:\Source code DoReMi\qa\packaged\not-2.0-stable-visualizer-restore\SHA256SUMS.txt` | — |

---

## 5. Checklist Nghiệm thu Product Owner (Windows + Honor X9e Pro)

- [ ] **Sound Wave (Standard / Focus / Orbital):** Mở cùng bài nhạc trên `v1.2.0` và bản mới; kiểm tra các dải bass/mid/treble nhảy tách bạch, không dồn thành khối phẳng.
- [ ] **Sound Fluid (Orbital / Focus / Standard):** Kiểm tra chuyển động gợn sóng hữu cơ, mềm mại, liên tục, khác biệt rõ với Sound Wave, không có vạch nối ở đỉnh 12h.
- [ ] **Đa thể loại nhạc:** Thử nhạc nhẹ/acoustic, nhạc nhiều bass, nhạc nhịp nhanh, đoạn chuyển từ nhẹ lên cao trào, và khoảng lặng (phải về 0 sạch).
- [ ] **Tương tác phát nhạc:** Seek, Pause, Resume, Chuyển bài — visualizer phản hồi khớp, tắt gọn khi Pause, không giật hoặc rò rỉ khung hình cũ.
- [ ] **Tâm đĩa 60%:** Kiểm tra trên cả Focus Vinyl & Orbital ở Portrait, Landscape (Android) và Windowed/Fullscreen (Windows) — tâm đĩa nhỏ gọn đúng 60%, nằm chính giữa, không ảnh hưởng kích thước đĩa, artwork, cần kim hay lyrics.
- [ ] **Bảo vệ MiniBar & màn hình khác:** MiniBar giữ nguyên trải nghiệm v1.2.0 đã nghiệm thu; Home, Playlist Gallery, Audio Lab, Connect/Host và chất lượng âm thanh (Pure Audio / EQ) không thay đổi.
