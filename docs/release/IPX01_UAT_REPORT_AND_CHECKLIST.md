# NỐT Windows — IPX-01 Immersive Playback 2.0 UAT Report & Checklist

- **Task ID:** `IPX-01`
- **Base Provenance:** `release/windows-v1.2.0` (`daf090173104ec2b513994eafcfd6d4a78d41f42`)
- **Feature Branch:** `feature/not-immersive-playback-2.0` (chưa commit/merge vào Stable)
- **UAT Build:** `NOT-1.3.0-dev.1` (`UNSIGNED_BUILD`) tại `qa/packaged/ipx01-immersive-playback-2.0-uat/`

## 1. Implementation Summary
1. **Adaptive Geometry Engine (`src/renderer/src/utils/adaptive-geometry.ts`)**:
   - Hợp nhất `UnifiedVinylPlacement`, `FocusRadialLayout`, `OrbitalLyricsRegionLayout`, `computeAdaptiveFocusArcGeometry`, `computeSpectrumRingGeometry`, và `computeVinylTonearmGeometry` vào một nguồn dữ liệu hình học duy nhất (`AdaptiveGeometryModel`).
   - Áp dụng nguyên lý Rim Anchor, hỗ trợ `1366×768` đến `5120×1440` / `3840×2160` (giới hạn chiều rộng sân khấu ở ultrawide 21:9/32:9, chống cắt phổ 360° Orbital, và bảo toàn vùng an toàn cho 5 trạng thái: `immersive`, `lyrics`, `interaction`, `queue`, `pure-view`).
2. **Focus Vinyl 2.0 (`VinylTurntable.tsx`, `NowPlayingPage.tsx`, `radial-waveform.ts`, `use-track-waveform.ts`)**:
   - **Full Surface Artwork**: 3 kiểu bề mặt `Picture Vinyl` (mặc định mới), `Artistic Vinyl`, và `Classic Vinyl` (giữ nguyên tương thích). Ảnh bìa quay cùng rotor, phản chiếu ánh sáng studio cố định không quay sai logic.
   - **Radial Waveform Seekbar**: Nâng cấp cung tiến độ Focus thành thanh waveform vòng cung theo dữ liệu waveform thực (`useTrackWaveform` + `sharedWaveformCache`), hỗ trợ pointer capture, hover preview thời gian, bàn phím (`ArrowLeft`/`ArrowRight`/`Home`/`End`), chống nhảy lùi và fallback mượt khi chưa có dữ liệu waveform. Duy trì một thanh tua chính trong Focus Vinyl.
   - **Dynamic Tonearm & Pure View**: Hỗ trợ bật/tắt cần kim trong menu Focus Vinyl, giữ focus/keyboard khỏi bị auto-hide khi đang tương tác, và thêm nút thoát Pure View (`Hiện điều khiển`).
3. **Orbital 2.0 (`VinylTurntable.tsx`, `NowPlayingPage.tsx`)**:
   - **Full Artwork Circle**: Hiển thị ảnh bìa tròn đầy đủ không cần kim, không buộc chất liệu đĩa than, bỏ vòng tiến độ trang trí dư thừa quanh tâm.
   - **Đồng bộ dịch chuyển**: Tái sử dụng cùng `VinylTurntable` & `<img>` trong `vinyl-shared-wrapper` nên chuyển `Focus ↔ Orbital` không nháy trắng/đen và không reset playback.

## 2. Verification & Regression Results
| Hạng mục | Kết quả | Chi tiết |
|---|---|---|
| TypeScript (`npm run lint`) | **PASS** | `0` lỗi (`tsc --noEmit`) |
| IPX-01 Unit & Parity Tests (`tests/ipx01-immersive-playback-2.0.test.ts`) | **PASS (`5/5`)** | Matrix 8 độ phân giải (`1366×768`..`5120×1440`), Radial Waveform, Keyboard seek, Preferences, Wiring |
| Targeted Vinyl/Lyrics/NVE/Progress (`7` suites) | **PASS (`46/46`)** | Bảo toàn `FIX3` Focus Vinyl Arc & `FIX4-R3` Lyrics layout |
| Full Electron Regression (`FFmpeg 9.1`) | **PASS (`486/486`, `14 SKIP`)** | `0 FAIL`; `14 SKIP` là suite Tauri experimental ngoài phạm vi Windows Electron |
| Build (`electron-vite` + `nrc04` + `verify-build`) | **PASS** | `1816` renderer modules + workers |
| Dev Smoke (`npm run smoke:electron`) | **PASS** | `packaged=false, electron=45.4.1, rootChildren=2` |
| Packaged Smoke (`NOT.exe --smoke`) | **PASS** | `packaged=true, electron=45.4.1, rootChildren=2` |
| Visual QA (`scripts/ipx01/visual-qa.cjs`, `qa/logs/ipx01-visual-qa/`) | **PASS (`11` ảnh)** | Dark/Light, Picture/Artistic/Classic, Pure View, Queue, Orbital Lyrics OFF/ON, 1366×768, Ultrawide |
| Performance Snapshot (`qa/logs/ipx01-visual-qa/manifest.json`) | **MEASURED** | Focus `avgFrameMs = 8.25 ms` (`~121.2 FPS` trên 60 rAF), `4` procs, Focus `746.41 MiB` Private / `550.81 MiB` WS; Orbital `761.00 MiB` Private / `589.19 MiB` WS |
| Physical Multi-monitor / Hardware DAC / Real Music Soak | **PENDING_PHYSICAL_UAT** | Cần Product Owner kiểm tra thực tế trên bản UAT |

## 3. Physical UAT Checklist (Product Owner)
- [ ] Cài đặt hoặc chạy trực tiếp `qa/packaged/ipx01-immersive-playback-2.0-uat/win-unpacked/NOT.exe` (giữ nguyên dữ liệu `%APPDATA%\Lossless Player`).
- [ ] **Focus Vinyl 2.0**: Kiểm tra `Picture Vinyl` (mặc định), chuyển sang `Artistic` và `Classic` trong menu `...`; kiểm tra cần kim bật/tắt; kiểm tra Radial Waveform Seekbar (click, kéo, hover preview, phím mũi tên).
- [ ] **Radial Lyrics 2.0**: Mở bài có lời LRC tiếng Việt/đa dòng, kiểm tra không chồng chữ, click tua theo câu, browse & quay về.
- [ ] **Pure View & Queue**: Bật ẩn điều khiển (`Pure View`), xác nhận nút `Hiện điều khiển` hoạt động; mở Queue trong Focus Vinyl.
- [ ] **Orbital 2.0**: Xác nhận Full Artwork Circle (không cần kim, không vòng trang trí thừa), phổ âm 360° + Horizontal Fluid Wave; bật/tắt Lyrics xác nhận cụm Orbital dịch trái đồng bộ.
- [ ] **Chuyển Mode & Resize**: Chuyển `Standard ↔ Focus ↔ Orbital` khi đang phát nhạc lossless (không reset playback, không nháy màn hình); resize cửa sổ tự do & Light/Dark/System Theme.
- [ ] **Protected Features**: Kiểm tra nhanh Standard Now Playing, Mini Player, Editorial Gallery 7 thẻ, Library/Queue/Audio Lab/Connect.

## 4. Android Handoff Notes
- `AdaptiveGeometryModel` (`src/renderer/src/utils/adaptive-geometry.ts`) và `computeRadialWaveformSegments` (`src/renderer/src/utils/radial-waveform.ts`) được viết bằng TypeScript thuần không phụ thuộc DOM, có thể port trực tiếp sang Kotlin/Compose hoặc chia sẻ công thức hình học cho NỐT Android sau khi Windows UAT được nghiệm thu.
