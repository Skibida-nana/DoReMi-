# IPX-01 FIX2 — Implementation, Visual QA & Packaging Report

- **Task ID:** `IPX-01 FIX2`
- **Branch:** `feature/not-immersive-playback-2.0` (từ `release/windows-v1.2.0` `daf090173104ec2b513994eafcfd6d4a78d41f42`)
- **UAT Build:** `NOT-1.3.0-dev.3` (`UNSIGNED_BUILD`) tại `qa/packaged/ipx01-fix2-artistic-immersive-playback-uat/`

## 1. Nguyên nhân gốc & Giải pháp (FIX2-01..08)
Xem phân tích chi tiết tại [`docs/design/IPX01_FIX2_ROOT_CAUSE_ANALYSIS.md`](../design/IPX01_FIX2_ROOT_CAUSE_ANALYSIS.md) và [`docs/design/IPX01_FIX2_VISUAL_DIRECTION.md`](../design/IPX01_FIX2_VISUAL_DIRECTION.md):
1. **FIX2-01 (Tốc độ quay 33⅓ RPM)**: Khôi phục `1.8s/vòng` trong `src/renderer/src/styles/index.css` và `src/renderer/src/utils/adaptive-rotation.ts` (`PHYSICAL_33_RPM_DURATION_SEC = 1.8`), giữ nguyên tính liên tục góc quay khi Pause/Resume/Seek/chuyển mode và tôn trọng `Reduced Motion`.
2. **FIX2-02 (Cần kim biến mất)**: Bổ sung `computeEclipseTonearmGeometry()` (`src/renderer/src/utils/vinyl-geometry.ts`) với pivot góc dưới-phải nhìn thấy `(645, 905)` trong viewBox, thân kim vươn lên-trái đặt đầu kim đúng vùng rãnh playable `[182, 392]` (`VinylTurntable.tsx`). Standard Now Playing giữ nguyên pivot `(768, 24)`; Orbital tiếp tục ẩn cần kim.
3. **FIX2-03 & FIX2-04 (Bố cục & Chống chồng lấn)**: Hạ trọng tâm cụm Title/Artist/Controls/Lyrics xuống vùng trái/dưới-trái hài hòa với đường cong dưới-trái của đĩa Eclipse, và tính giới hạn chiều rộng dựa trên bán kính ngoài của vòng phổ 360° (`adaptive-geometry.ts`).
4. **FIX2-05 & FIX2-06 (Phổ âm 360° Focus Vinyl)**: Nâng cấp `computeSpectrumRingGeometry('arc', ...)` (`audio-telemetry.ts`) và `NveSpectrumCanvas.tsx` để vẽ đủ **360°** quanh tâm đĩa (gập đối xứng 12h không khe nối), để viewport tự crop tự nhiên mà không thu nhỏ đĩa.
5. **FIX2-07 (Sidebar che nội dung)**: Gỡ bỏ `focus-sidebar-edge-trigger` (`w-[10px]`) trong `Sidebar.tsx` để rê chuột sát cạnh trái không bao giờ bật Sidebar đè lên nút Quay lại/Title/Artist/Controls; giữ `Alt+M` cho truy cập chủ động và tự khôi phục Sidebar khi thoát Now Playing.
6. **FIX2-08 (Orbital 2.2)**: Giữ đĩa trung tâm lớn, khôi phục 33⅓ RPM (`1.8s/vòng`), khoảng cách phổ 360° gọn (`discRadius * 1.05 + 6`) và bảo toàn Horizontal Fluid Wave.

## 2. Kết quả Kiểm chứng & Đóng gói
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` lỗi).
- `tests/ipx01-immersive-playback-2.0.test.ts`: **5/5 PASS**.
- Full Electron Regression (`FFmpeg 9.1`): **486 PASS / 0 FAIL / 14 SKIP** (`500` total, `21.99s`; `14 SKIP` là suite Tauri experimental).
- Visual QA (`qa/logs/ipx01-fix2-visual-qa/`): **13 ảnh** (`Dark/Light`, `Picture/Artistic/Classic`, `Pure View`, `Queue`, `Orbital`, `1366×768`, `2560×1080`), Focus `avgFrameMs = 8.22 ms` (`~121.7 FPS` trên 60 rAF), Focus `670.68 MiB` Private / `539.47 MiB` WS (`4` procs), Orbital `659.92 MiB` Private / `803.52 MiB` WS (`4` procs).
- Release Preflight + Packaged Smoke (`release-preflight.mjs --version 1.3.0-dev.3 --channel dev --smoke`): **PASS (exit 0)**.
  - `NOT-1.3.0-dev.3-x64-setup.exe`: `02813F46F8923F92877270FAE1D834F2D0D43648B46AB6F4DBE1BDB4BE48AAD6`
  - `NOT-1.3.0-dev.3-x64-portable.exe`: `8407E889836B9BD67207DCD8763C36B37981D639E8EA8CD296C15D38B62701C0`
  - `win-unpacked/NOT.exe`: `AAC5EA0DACAAE920F99C7218BC8F0B6F3B534875E404E80126ECA23363B782D4`
