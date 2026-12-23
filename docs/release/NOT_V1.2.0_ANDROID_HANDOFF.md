# NỐT v1.2.0 — Android Handoff (Honor X9e Pro & Cross-Platform Continuity)

## 1. Mục tiêu giai đoạn tiếp theo
Sau khi Windows v1.2.0 đã được Product Owner nghiệm thu (`PRODUCT_OWNER_FINAL_UAT_PASS`, 39/39) và đồng bộ source lên GitHub, workstream tiếp theo chuyển sang **NỐT Android Phone** (thiết bị ưu tiên: **Honor X9e Pro**), sử dụng mô hình **Option B — Hybrid Cross-Platform**: giữ Electron + Rust Native Core trên Windows, tái sử dụng giao thức Connect, SQLite/library contracts và lõi Rust trên Android.

Thứ tự ưu tiên nền tảng:
1. **Android Phone (Honor X9e Pro)** — ưu tiên ngay.
2. Android Car Screen.
3. Android TV.
4. Android Tablet.
5. iOS (sau khi hoàn thành các nền tảng Android ưu tiên).

- **Quy tắc workspace Android:** Phát triển trong workspace/module Android độc lập (không ép Android dùng Electron, WASAPI hoặc NSIS updater; không sửa source Windows v1.2.0 chỉ để phục vụ Android).
- **Bước khởi đầu tiếp theo:** `NỐT ANDROID PHONE — WINDOWS V1.2.0 BASELINE INHERITANCE & ARCHITECTURE AUDIT`.

## 2. Hợp đồng dùng chung & Module tái sử dụng trực tiếp
- **Shared Contracts (`src/shared/`):**
  - `src/shared/contracts/channels.ts`, `src/shared/types/connect.ts`, `src/shared/types/library.ts`, `src/shared/types/update.ts` (đối chiếu schema JSON qua HTTP/WebSocket cho NỐT Connect).
  - `src/shared/release-notes/v1.2.0-notes.ts` & `src/shared/user-guide/guide-content.ts`: nội dung Release Notes / What's New và User Guide tiếng Việt có thể tái sử dụng trực tiếp.
- **Rust Native Core (`native/crates/not-audio/`):**
  - Decoder FLAC/ALAC/WAV, DSP/EQ/ReplayGain, và ACRA/STFT spectrum analysis (`not_audio::acra`) viết bằng Rust thuần không phụ thuộc Win32/WASAPI — biên dịch được cho `aarch64-linux-android` qua JNI/NDK.
- **NỐT Connect Protocol:**
  - Client Android kết nối tới Windows Host qua LAN HTTP và Tailscale Funnel Remote HTTPS (`lossless-media` range streaming, catalog pagination `limit=200`, token rotation, client exclusions).

## 3. Module đặc thù Windows (Không port trực tiếp sang Android)
- `native/crates/not-windows/` (WASAPI Shared/Exclusive, Win32 audio device enumeration).
- `electron-updater` + NSIS `.blockmap` + `UpdateWhatsNewService` dùng Electron `app.getPath('userData')`.
- `BrowserWindow.setAppDetails`, `AppUserModelID`, `SystemAppearanceService` (`nativeTheme` Windows).

## 4. Khuyến nghị triển khai cho Android (Honor X9e Pro)
1. **Playback & Background Service:** Dùng Android **Media3 (`ExoPlayer` / `MediaSessionService`)** hoặc JNI AudioTrack/AAudio kết hợp `not-audio` cho FLAC/ALAC 24-bit/Hi-Res, hỗ trợ Foreground Service, Notification controls, Bluetooth AVRCP và ngắt tai nghe.
2. **Adaptive UI:** Áp dụng Design System NỐT (Theme Dark/Light/System, Glass UI tiết chế cho GPU di động, Focus Vinyl & Orbital tối ưu màn hình dọc/cử chỉ vuốt trên Honor X9e Pro).
3. **App Update & "Có gì mới":** Trên Android dùng APK/App Bundle versionCode check với JSON metadata trên GitHub Releases (thay cho NSIS blockmap), giữ nguyên trải nghiệm **"Có gì mới"** một lần sau khi nâng cấp `versionCode`.
4. **Google Drive & Offline Cache:** Tái sử dụng OAuth flow an toàn (AppAuth / system browser PKCE, không nhúng client secret cứng vào APK nếu phát hành rộng rãi) và cơ chế cache đọc trước có giới hạn dung lượng.
