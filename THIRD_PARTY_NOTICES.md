# Third-Party Notices & Licenses — NỐT Desktop (`1.0.0-rc.9`)

DoReMi (designed & developed by **kamisamao**) sử dụng các thư viện mã nguồn mở sau trong bản phân phối desktop Windows x64 (tất cả đều có giấy phép tương thích phân phối miễn phí/thương mại; **không nhúng** bất kỳ thành phần Codec bị hạn chế phân phối lại nào như `qaac`, `CoreAudioToolbox.dll`, `fhgaacenc`, `enc_fhgaac.dll`, `fdkaac`, `takc.exe`).

## 1. Runtime Application Dependencies
| Package | Version | License | Vai trò trong DoReMi |
|---|---|---|---|
| `electron` | `45.4.1` | MIT (+ Chromium BSD-3-Clause) | Desktop runtime (Node + Chromium) |
| `react` | `19.3.1` | MIT | Giao diện người dùng |
| `react-dom` | `19.3.1` | MIT | Renderer DOM |
| `better-sqlite3` | `13.2.0` | MIT (SQLite engine: Public Domain) | Cơ sở dữ liệu thư viện offline (`library.db`) |
| `music-metadata` | `12.8.1` | MIT | Đọc thẻ tag âm thanh chỉ đọc |
| `@mgz-dev/alac` | `0.1.1` | MIT | Giải mã WASM cho M4A ALAC lossless offline |
| `lucide-react` | `0.546.0` | ISC | Bộ biểu tượng vector UI |
| `@fontsource/poppins` | `5.3.0` | OFL-1.1 | Font chữ offline mặc định |
| `jsqr` | `1.4.0` | Apache-2.0 | Đọc QR ghép nối |
| `qrcode` | `1.5.4` | MIT | Tạo QR ghép nối |

Trong gói Windows, văn bản giấy phép của các dependency trực tiếp nằm trong `resources/licenses/`. Electron cung cấp `LICENSE.electron.txt` và `LICENSES.chromium.html` cạnh ứng dụng.

## 2. Optional External Codecs (Không đóng gói kèm DoReMi)
- DoReMi **không** đóng gói nhị phân của `FFmpeg`, `FLAC`, `WavPack`, `LAME`, `Opus`, `Ogg Vorbis`, `refalac`, hay các DLL độc quyền bên ngoài vào bộ cài (`resources/codecs/` chỉ chứa `manifest.json`).
- Lớp Codec Engine tách biệt hoàn toàn (`Isolated`) khỏi luồng phát nhạc mặc định của ứng dụng.

## 3. Native Rust Audio Core & Build/Updater Dependencies (STG0-09 Compliance)
| Package / Crate | License | Vai trò & Ghi chú tuân thủ |
|---|---|---|
| `symphonia` (`symphonia-core`, `symphonia-bundle-*`, `symphonia-format-*`, `symphonia-codec-*`) | `MPL-2.0` | Native Rust audio decoding & probing (`native/`). Nếu phân phối nhị phân có sửa đổi các tệp `MPL-2.0`, mã nguồn tương ứng phải được cung cấp theo điều khoản MPL-2.0. |
| `encoding_rs` | `Apache-2.0 OR MIT` | Giải mã chuỗi ký tự thẻ tag trong Rust core |
| `electron-updater` | `MIT` | Cơ chế cập nhật ứng dụng Electron |
| `@mgz-dev/alac` (`NOTICE`) | `Apache-2.0` / `MIT` | Tệp `NOTICE` đi kèm được đóng gói trong `resources/licenses/` |
