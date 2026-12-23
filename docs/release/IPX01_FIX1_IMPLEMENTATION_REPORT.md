# IPX-01 FIX1 — Implementation, Visual QA & Packaging Report

- **Task ID:** `IPX-01 FIX1`
- **Branch:** `feature/not-immersive-playback-2.0` (từ `release/windows-v1.2.0` `daf090173104ec2b513994eafcfd6d4a78d41f42`)
- **UAT Build:** `NOT-1.3.0-dev.2` (`UNSIGNED_BUILD`) tại `qa/packaged/ipx01-fix1-cinematic-adaptive-playback-uat/`

## 1. Nghiên cứu & Quyết định thiết kế
- Xem chi tiết tại [`docs/design/IPX01_FIX1_DESIGN_RESEARCH.md`](../design/IPX01_FIX1_DESIGN_RESEARCH.md) và [`docs/design/IPX01_FIX1_VISUAL_DIRECTION.md`](../design/IPX01_FIX1_VISUAL_DIRECTION.md).
- **Phương án chọn**: **Hybrid Eclipse × Turntable** — đẩy đĩa Focus Vinyl lên góc **trên-phải** (`centerX ~ 0.82*vw`, `centerY ~ 0.25*vh`), crop chủ đích cạnh trên/phải, mở không gian editorial bên trái/dưới-trái cho Tên bài hát, Điều khiển và Radial Lyrics.

## 2. Thay đổi kiến trúc & giao diện
1. **Adaptive Geometry Engine 2.1 (`src/renderer/src/utils/adaptive-geometry.ts`, `circular-progress.ts`)**:
   - Tách policy riêng cho Focus Eclipse (upper-right + lower-left visible arc `computeEclipseFocusArcGeometry`), Orbital 2.1 (`+22–25%` expanded disc), và ultrawide bounding (`<= 1.95*vh`).
   - Hỗ trợ kéo/click trên cung dưới-trái (`localCoordsToAdaptiveArcRatio` hỗ trợ cả cung thuận & ngược chiều kim đồng hồ).
2. **Vinyl Surface & Materiality (`src/renderer/src/components/VinylTurntable.tsx`)**:
   - Thu artwork về **76% đường kính đĩa** (`data-artwork-ratio="0.76"`) cho `Picture Vinyl` & `Artistic Vinyl`, lộ **2 vùng rãnh đĩa than đồng tâm** (`76%..88%` và `88%..100%`) màu đen mờ/graphite.
   - Giảm độ gắt phản chiếu studio (`opacity 0.28` Dark / `0.38` Light) và điều chỉnh độ sáng artwork (`brightness 0.86` Dark / `0.95` Light).
3. **Adaptive Vinyl Rotation Engine (`src/renderer/src/utils/adaptive-rotation.ts`, `src/renderer/src/styles/index.css`)**:
   - Giảm tốc độ quay nền từ `1.8s/vòng` xuống **`84s/vòng`** (dải `52s–115s/vòng` theo BPM nếu có; `92s/vòng` ở Orbital), điều chỉnh mượt qua Web Animations API `updatePlaybackRate()` mà không reset góc quay.
4. **Cinematic Lighting System (`src/renderer/src/utils/adaptive-artwork.ts`, `src/renderer/src/pages/NowPlayingPage.tsx`)**:
   - Thêm `computeAdaptiveLightingProfile()` hạ exposure nền `-20%`, thêm vignette chiều sâu và tự động tiết chế độ sáng cho bìa album sáng mà vẫn giữ độ tương phản Light Theme.
5. **Orbital 2.1 (`adaptive-geometry.ts`, `audio-telemetry.ts`, `NveSpectrumCanvas.tsx`)**:
   - Tăng kích thước đĩa trung tâm `+22–25%`, thu hẹp khe hở giữa đĩa và phổ 360° (`discRadiusPx * 1.06 + 8`), giữ Horizontal Fluid Wave và chuyển đổi mượt không nháy/reset.
6. **Release Preflight Fix (`scripts/iur/release-preflight.mjs`)**:
   - Sửa lỗi exit code 1 khi `--channel dev` kiểm tra bản UAT cục bộ (cho phép fallback sang `latest.yml` khi `dev.yml` chưa tách kênh).

## 3. Kết quả kiểm chứng & Đóng gói
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` lỗi).
- `tests/ipx01-immersive-playback-2.0.test.ts`: **5/5 PASS**.
- Full Electron Regression (`FFmpeg 9.1`): **486 PASS / 0 FAIL / 14 SKIP** (`500` total, `21.30s`; `14 SKIP` là suite Tauri experimental).
- `npm run build`: **PASS** (`1817` renderer modules + `nrc04` + `verify-build`).
- Visual QA (`qa/logs/ipx01-fix1-visual-qa/`): **13 ảnh** (`Dark/Light`, `Picture/Artistic/Classic`, `Pure View`, `Queue`, `Orbital`, `1366×768`, `2560×1080`), Focus `avgFrameMs = 8.28 ms` (`~120.7 FPS` trên 60 rAF), Focus `652.74 MiB` Private / `542.32 MiB` WS (`4` procs), Orbital `655.31 MiB` Private / `573.91 MiB` WS (`4` procs).
- Release Preflight + Packaged Smoke (`release-preflight.mjs --version 1.3.0-dev.2 --channel dev --smoke`): **PASS (exit 0)**.
  - `NOT-1.3.0-dev.2-x64-setup.exe`: `DDB4081B039ADCE3A12E9FF14C1A52734DBD7E21C615C42D96F3BABD5551D7D4`
  - `NOT-1.3.0-dev.2-x64-portable.exe`: `9490C69D41E8508306A212D2AA2C60D3BA35964477FFA6B1B1F966036F488C48`
  - `win-unpacked/NOT.exe`: `E4B8C44BA835E956F2473B39E5287DCFF6EC57A92D3BC9C14358CF91D2DE7294`

## 4. Giới hạn & Hạng mục chờ Physical UAT
- `visual-qa.cjs` sử dụng mẫu phát `R19-Verify` (thiếu cover/lyrics thực từ thư viện người dùng); các kiểm thử cảm giác quay, artwork chữ lớn/bìa rất sáng/bìa rất tối, multi-monitor DPI và âm thanh thực tế trên DAC cần Product Owner nghiệm thu theo [`IPX01_FIX1_UAT_CHECKLIST.md`](./IPX01_FIX1_UAT_CHECKLIST.md).
