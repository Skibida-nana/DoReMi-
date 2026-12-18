# NỐT Desktop (Windows) — Lossless & Hi-Res Audio Player

**Designed & Developed by `kamisamao`** · **Target Version**: `v1.2.0` (`WINDOWS_V1_2_0_FINAL_CANDIDATE` · `UNSIGNED_BUILD`)  
**Previous Stable Releases (Protected)**: `release/v1.0.0/`, `release/v1.1.0-not-uxr-fix1-stable-candidate/`

Ứng dụng nghe nhạc Lossless & Hi-Res dành cho Windows PC, xây dựng bằng **Electron + React + TypeScript + Rust Native Core (`nrc04`/`not-windows`) + SQLite (`better-sqlite3`) + `@mgz-dev/alac` + `music-metadata` + `electron-updater`**.

- **Local First & Non-Destructive**: Toàn bộ thư viện cục bộ, playlist, lyrics tùy chỉnh, metadata overrides, lịch sử nghe và NỐT Recap lưu an toàn trong SQLite WAL tại `%APPDATA%\Lossless Player\library.db`. Không chỉnh sửa hay xóa file nhạc gốc trừ khi người dùng chủ động xác nhận.
- **Audio Integrity First**: Hỗ trợ FLAC, ALAC (`.m4a`), WAV PCM, AAC, MP3; giữ nguyên bit depth / sample rate / số kênh nguồn; hỗ trợ WASAPI Shared/Exclusive, Pure Audio bypass, Audio Lab (FFT/Spectrogram) và Quick EQ.
- **Trải nghiệm nghe nhạc R19**: Now Playing 3 vùng cân đối, Focus Vinyl (phổ âm 260 thanh), Orbital (vòng phổ 360° Fluid Wave), Floating Player & NỐT Mini (Static Waveform 72 thanh), đồng bộ Windows System Theme đa cửa sổ, Google Drive Integration, NỐT Connect (LAN + Remote HTTPS) và NỐT Recap.

> **Tài liệu chính thức**:
> - **Hướng dẫn sử dụng (16 chương)**: [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md) (hoặc **Cài đặt → Về NỐT → Hướng dẫn sử dụng**).
> - **Thông tin phát hành & giới hạn**: [`docs/release/NOT_V1.2.0_RELEASE_NOTES.md`](./docs/release/NOT_V1.2.0_RELEASE_NOTES.md) · [`docs/release/NOT_V1.2.0_KNOWN_LIMITATIONS.md`](./docs/release/NOT_V1.2.0_KNOWN_LIMITATIONS.md).
> - **Hợp đồng phát hành & Android Handoff**: [`docs/release/NOT_FUTURE_RELEASE_CONTRACT.md`](./docs/release/NOT_FUTURE_RELEASE_CONTRACT.md) · [`docs/release/NOT_V1.2.0_ANDROID_HANDOFF.md`](./docs/release/NOT_V1.2.0_ANDROID_HANDOFF.md).

---

## 1. Cài đặt & Cập nhật trực tiếp (GitHub Releases + Delta Update)

### Các định dạng phân phối Windows
1. **NSIS Installer (`NOT-1.2.0-x64-setup.exe`) — Khuyến nghị:** Cài đặt đầy đủ, hỗ trợ **cập nhật vi sai (Differential / Delta Update)** trực tiếp trong ứng dụng qua GitHub Releases.
2. **Portable EXE (`NOT-1.2.0-x64-portable.exe`) & Portable ZIP (`NOT-1.2.0-x64-portable.zip`):** Chạy trực tiếp không cần cài đặt; không hỗ trợ tự cập nhật NSIS tại chỗ (khi có bản mới, tải bản Portable mới về thay thế — dữ liệu tại `%APPDATA%\Lossless Player` vẫn được giữ nguyên).

### Cơ chế cập nhật trong NỐT
- **Bootstrap một lần:** Nếu đang dùng bản cũ chưa có `electron-updater` (`v1.0.0` / `v1.1.0`), cần cài đặt bản `v1.2.0` NSIS Installer một lần; từ các phiên bản sau, NỐT tự động kiểm tra và ưu tiên tải phần dữ liệu thay đổi (`.blockmap` + HTTP Range `206`).
- **Kiểm soát & Kênh cập nhật:** Mặc định dùng kênh `Stable` (tùy chọn `Beta` hoặc `Dev / Internal` trong **Cài đặt → Cập nhật**). Không tự động hạ cấp, không tự chuyển kênh, không tự khởi động lại khi đang phát nhạc.
- **Full Update Confirmation:** Nếu thiếu `installer.exe` cache, thiếu `.blockmap`, hoặc thay đổi runtime lớn, NỐT thông báo rõ và chỉ tải bản đầy đủ khi bạn xác nhận. Dung lượng tải phụ thuộc phần thay đổi thực tế (không cố định một mức dung lượng).
- **Có gì mới:** Ở lần mở đầu tiên sau khi nâng cấp thành công, NỐT hiển thị hộp thoại tóm tắt thay đổi và cho phép mở lại tại **Cài đặt → Cập nhật → Có gì mới**.
- **Lưu ý bảo mật & khôi phục:** Bộ cài hiện tại là **Unsigned Build** (`UNSIGNED_BUILD`); toàn vẹn bản cập nhật được xác minh qua HTTPS + SHA-512 (không thay thế chữ ký Authenticode). Khi mất mạng giữa lúc tải, dùng **Thử tải lại** (restart + retry). Tuyệt đối không tắt Windows Security/SmartScreen.

---

## 2. Lệnh phát triển, Kiểm thử & Đóng gói (Developer)

- **Yêu cầu:** Windows 10/11 (x64), Node.js `>= 22.12.0` (Node 22 LTS khuyến nghị), Rust toolchain (nếu build lại `native/`).

| Lệnh | Mục đích |
|---|---|
| `npm ci --include=optional` | Cài dependencies theo `package-lock.json` |
| `npm run doctor` | Kiểm tra Node, Electron, `better-sqlite3` & runtime |
| `npm run lint` | Kiểm tra TypeScript (`tsc --noEmit`) |
| `npm run build` | Build Main, `nrc04` workers, Preload, Renderer vào `out/` & verify |
| `npm run test:electron` | Chạy bộ kiểm thử tự động trên runtime Electron (khớp ABI SQLite) |
| `npm run docs:sync` | Đồng bộ [`docs/USER_GUIDE.md`](./docs/USER_GUIDE.md) (`-- --check` để kiểm tra) |
| `npm run codecs:verify` | Kiểm tra `resources/codecs/manifest.json` |
| `npm run smoke:electron` | Chạy Electron startup smoke test (`-- --exe <path>` cho bản đóng gói) |
| `npm run release:preflight` | Xác minh đầy đủ `.exe`, `.blockmap`, `.yml`, `addon.node`, `app.asar` & provenance |
| `npm run dist:nsis` / `dist:portable` | Đóng gói NSIS Installer, Portable EXE & Portable ZIP |
