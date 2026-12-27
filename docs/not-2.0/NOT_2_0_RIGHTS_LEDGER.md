# NỐT 2.0 — RIGHTS & THIRD-PARTY DEPENDENCY LEDGER (M00)

- **Ngày kiểm kê:** 2026-12-26
- **Trạng thái phân loại:** `VERIFIED` · `NOTICE_REQUIRED` · `REVIEW_REQUIRED` · `DISTRIBUTION_BLOCKED` · `UNKNOWN`

| Nhóm / Thư viện | Phiên bản / Đường dẫn | Giấy phép | Đóng gói hiện tại | Trạng thái | Hành động bắt buộc trước Release |
|---|---|---|---|---|---|
| Electron & Chromium | `45.4.1` | MIT + BSD-3-Clause/LGPL/MPL | `release/v1.2.0/` | `VERIFIED` (v1.2) / `REMOVED_IN_2_0` | Loại bỏ hoàn toàn khỏi NỐT 2.0 (Tauri 2 dùng WebView2 hệ thống) |
| **Symphonia suite (9 crates)** | `0.5.5` (`Cargo.lock`) | **MPL-2.0** | `addon.node` & `libnot_core.so` | `NOTICE_REQUIRED` | Bắt buộc ghi thông báo MPL-2.0 & hướng dẫn lấy mã nguồn `symphonia` trong `THIRD_PARTY_NOTICES.md` & gói cài |
| `encoding_rs` | `0.8.44` (`Cargo.lock`) | `(Apache-2.0 OR MIT) AND BSD-3-Clause` | `addon.node` & `libnot_core.so` | `NOTICE_REQUIRED` | Bổ sung attribution BSD-3-Clause |
| Rust crates khác (`napi`, `windows`, `tokio`/Tauri tương lai) | `Cargo.lock` (`81` crates tổng) | MIT / Apache-2.0 / ISC / Zlib | `addon.node` / tương lai `NOT.exe` | `NOTICE_REQUIRED` | Sinh SBOM Cargo (`cargo-about`/`cargo-license`) vào `THIRD_PARTY_NOTICES.md` ở M09 |
| Crate nội bộ (`not-audio`, `not-core`, `not-windows`) | `0.1.0` | `UNSPECIFIED` trong `Cargo.toml` | Internal | `REVIEW_REQUIRED` | Thêm trường `license` rõ ràng trong workspace `Cargo.toml` |
| `@mgz-dev/alac` | `0.1.1` | MIT + `NOTICE` (`alicebob/alac`, `David Hammerton 2005`) | `app.asar` | `NOTICE_REQUIRED` | `electron-builder.yml` mới copy `LICENSE`, thiếu `NOTICE` (hoặc loại bỏ nếu Tauri dùng Symphonia ALAC thuần Rust) |
| `electron-updater` | `6.8.11` | MIT | `app.asar` | `NOTICE_REQUIRED` (v1.2) / `REPLACED_IN_2_0` | Thay bằng Tauri updater ở NỐT 2.0 |
| NPM prod deps khác (`react`, `lucide-react`, `@fontsource/poppins`, `jsqr`, `qrcode`, `better-sqlite3`, `music-metadata`) | `package-lock.json` | MIT / ISC / OFL-1.1 / Apache-2.0 | Renderer / ASAR | `VERIFIED` / `NOTICE_REQUIRED` | Giữ `OFL-1.1` cho `@fontsource/poppins`; kiểm tra `Python-2.0`/`BlueOak-1.0.0` trong Android NPM tree |
| AndroidX & Media3 & ZXing | `core-ktx:1.15.0`, `media3:1.5.1`, `zxing:3.5.3` | Apache-2.0 | Android APK | `NOTICE_REQUIRED` | Thay `G:\NOT-Android-Phone\THIRD_PARTY_NOTICES.md` (hiện đang là bản sao cũ của Windows `1.0.0-rc.9`) |
| `resources/codecs/manifest.json` | `2026.03.13` | Metadata only | `manifest.json` | `VERIFIED` | 0 file `.exe` nhúng; giữ chính sách không nhúng binary GPL |
| FFmpeg máy dev (`D:\ffmpeg-...-full_build`) | `9.1` (`GPL-3.0`) | **GPL-3.0** | Không đóng gói | `DISTRIBUTION_BLOCKED` (nếu nhúng) | Tuyệt đối không đóng gói; nhánh sạch `990af83` không hardcode đường dẫn này |
| **`public/assets/aistudio/`** (5 file) | `image_5b9390c8.png`, `image_79333423.png`, 3 file `Paste_November_23_*` | `UNKNOWN` | Không đóng gói (`Vite root = src/renderer`) | `REVIEW_REQUIRED` | Chưa xóa trong M00; xin PO duyệt cách ly/xóa sạch khỏi repo |
| Nhạc cá nhân / `library.db` / `keystore.properties` | Ngoài repo / ignored | Tài sản riêng | Không đóng gói | `DISTRIBUTION_BLOCKED` | Không dùng làm fixture CI; giữ ngoài Git |

---

## M01 Compliance Update (2026-12-26)
- **Windows `THIRD_PARTY_NOTICES.md` & `electron-builder.yml` (`db76bf4`)**: Added `symphonia` (`MPL-2.0`), `encoding_rs` (`Apache-2.0 OR MIT`), `electron-updater` (`MIT`), and `@mgz-dev/alac/NOTICE` (`ALAC_NOTICE_PACKAGED=True` in `win-unpacked/resources/licenses/@mgz-dev/alac/NOTICE`).
- **Android `THIRD_PARTY_NOTICES.md` (`c77bc5c`)**: Added AndroidX, Media3 (`Apache-2.0`), ZXing (`Apache-2.0`), and Rust JNI (`symphonia` MPL-2.0, `encoding_rs`, `jni`) notices.
- **`public/assets/aistudio/`**: Untouched (`REVIEW_REQUIRED` quarantine before any public distribution).

---

## M03 Compliance Update (2026-12-27 · `feature/not-2.0-m03-native-runtime`)
- **`rusty-opus` (`1.2.3`)**: Pure-Rust Opus decoder added to `not-audio` under **`BSD-3-Clause`** (`zero` C/FFmpeg dependency); must be included in `THIRD_PARTY_NOTICES.md` at M09 release packaging.
- **Symphonia Lossy Decoders (`0.5.5`)**: Enabled `mp3`, `mpa`, `aac`, `ogg`, `vorbis`, `mkv` alongside `flac`, `alac`, `wav`, `aiff`, `isomp4`, `pcm`, `adpcm` (`MPL-2.0`, `NOTICE_REQUIRED`).
- **Tauri 2.13.1 & `windows` (`0.58.0`)**: MIT / Apache-2.0 (`NOTICE_REQUIRED` via Cargo SBOM at M09). Zero Electron, Node.js, or FFmpeg runtime binaries packaged in `qa/packaged/not-2.0-m03-native-reference/`.

- **M04 Pure-Rust Storage Crates (`native/crates/not-storage`)**:
  - `rusqlite 0.32.1` (`bundled+backup`, `libsqlite3-sys 0.30.1`): MIT (SQLite Public Domain).
  - `lofty 0.22.4`: MIT / Apache-2.0.
  - `unicode-normalization 0.1.26`: MIT / Apache-2.0.
  - `walkdir 2.x`: Unlicense / MIT.
  - `uuid 1.x`: MIT / Apache-2.0.
  - `sha2 0.10.9` & `thiserror 2.0.24`: MIT / Apache-2.0.
  - Zero `better-sqlite3`, Node.js, or Electron dependencies packaged in `qa/packaged/not-2.0-m04-library-reference/`.


## M05 Update — `not-connect` Crate Dependencies (2026-12-27)
  - `axum 0.8.9`, `hyper 1.13.1`, `hyper-util 0.1.22`, `tower 0.5.3`: MIT.
  - `tokio-rustls 0.26.6`, `rustls 0.23.49`, `rcgen 0.13.2`: Apache-2.0 / ISC / MIT.
  - `mdns-sd 0.13.11`, `local-ip-address 0.6.15`: MIT / Apache-2.0.
  - Zero Node.js sidecar, zero `better-sqlite3`, zero N-API in `not-2-m05-ecosystem.exe`.
