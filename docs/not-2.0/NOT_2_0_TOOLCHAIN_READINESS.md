# NỐT 2.0 — TOOLCHAIN & ENVIRONMENT READINESS (M00)

- **Ngày kiểm kê:** 2026-12-26
- **Máy kiểm thử:** Intel Core i5-14600K (14C/20T), 31.65 GB RAM, Windows 11 Pro Build 26300, Power Plan: Balanced (`381b4222-f694-41f0-9685-ff5bb260df2e`), GPU: `skyPC Indirect Display Driver`.
- **Dung lượng ổ đĩa:** `C:` trống `50.56 GB` (dùng `169.41 GB`) · `D:` trống `350.05 GB` (dùng `382.37 GB`) · `G:` trống `304.15 GB` (dùng `605.27 GB`).

## 1. Bảng kiểm kê Toolchain thực tế

| Công cụ / SDK | Phiên bản thực tế | Trạng thái | Ghi chú cho NỐT 2.0 |
|---|---|---|---|
| Node.js / npm | `v26.13.1` / `11.20.0` | `READY` | Chỉ dùng ở build/test; loại khỏi runtime Windows Tauri 2 |
| TypeScript / Vite | `7.0.2` / `8.3.8` | `READY` | Dùng chung cho frontend React 19 |
| Electron | `45.4.1` (Node `24.22.3`, ABI `150`) | `READY (Legacy)` | Runtime Windows v1.2.0 hiện tại |
| Rust / Cargo | `1.100.1` (`20ddd0171` / `3acc79c0c`) | `READY` | Default `stable-x86_64-pc-windows-msvc` + targets `aarch64/armv7/x86_64-linux-android` |
| Visual Studio / MSVC | VS Community 2026 (`18.13.12514.329`) | `READY` | Đáp ứng build Rust MSVC & Tauri 2 |
| Windows SDK | `10.0.26100.0` | `READY` | Đáp ứng WASAPI & Win32 APIs |
| WebView2 Runtime | `159.0.4402.78` | `READY` | Đã cài sẵn trên máy Windows |
| Tauri CLI (`cargo-tauri`) | **Chưa cài** (`cargo-tauri NOT INSTALLED`) | `MISSING_FOR_M02` | Sẽ cài ở **M02** (hoặc qua `@tauri-apps/cli` trong devDependencies của worktree Tauri) |
| Java / Gradle | OpenJDK Temurin `17.0.21.1` / Gradle `8.13` | `READY` | `gradlew.bat` build APK Android thành công |
| Android SDK / Build-Tools / NDK | `D:\DEV_STORAGE\Android\SDK` (`android-31`, `android-35`, `34.0.0`, `35.0.0`, NDK `27.2.12479018`) | `READY` | `ANDROID_HOME` đã đặt; `ANDROID_SDK_ROOT` rỗng |
| ADB / AVDs | ADB `1.0.41` · AVD `NOT_Phone_QA`, `not_tv_api36` | `READY (Emulator)` | **0 thiết bị vật lý** (Honor X9e Pro chưa cắm USB) |
| Android Studio | Không thấy ở đường dẫn mặc định (`C:\`/`D:\`) | `NOT_FOUND` | Build/test/ADB chạy qua CLI bình thường |
| FFmpeg (máy dev) | `2026-11-23-git-05c674c913-full_build` (`9.1`, `D:\ffmpeg-...`) | `EXTERNAL_DEV_ONLY` | Không đóng gói (GPL-3.0); chỉ dùng khi đặt `DOREMI_REAL_FFMPEG_DIR` |
| Design Skills | `unslop` (CC-BY-4.0), `design-taste-frontend` (2.6), `taste-copywriting` | `READY` | Đã xác minh đọc `SKILL.md` thực tế |

## 2. Blocker & Điều kiện cần trước M02

1. **Tauri 2 CLI (`cargo-tauri` / `@tauri-apps/cli`):** Cần cài ở M02 trong worktree tách biệt để scaffold Tauri 2.
2. **Thiết bị vật lý:** Honor X9e Pro & USB DAC ngoài chưa kết nối trong M00 (`NOT_RUN / BLOCKED` cho các ca vật lý).
3. **Khả năng build hiện tại:** Windows (`npm run build` + `cargo test`) và Android (`build:android:assets` + `gradlew assembleDebug`) đều build sạch trên toolchain hiện tại mà không cần nâng cấp hàng loạt.
