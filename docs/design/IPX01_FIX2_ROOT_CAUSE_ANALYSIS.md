# IPX-01 FIX2 — Root-Cause Analysis

## FIX2-01 — Rotation Speed (`84s/rev` quá chậm)
1. **Hiện tượng**: Đĩa gần như đứng yên, mất cảm giác đĩa than vật lý đang quay.
2. **Điều kiện tái hiện**: Mở Focus Vinyl hoặc Orbital khi đang phát nhạc trên `1.3.0-dev.2`.
3. **Component/State**: `src/renderer/src/styles/index.css` (`.lp-vinyl-rotor`), `src/renderer/src/utils/adaptive-rotation.ts`.
4. **Nguyên nhân gốc**: FIX1 đặt `animation-duration: 84s` và `resolveAdaptiveSpinDurationSec()` trả `52–115s/vòng`.
5. **Giải pháp**: Khôi phục tốc độ vật lý **33⅓ RPM (`1.8s/vòng`)** làm mặc định cho cả Focus Vinyl và Orbital; giữ nguyên cơ chế `animationPlayState` để Pause/Resume không reset góc quay và tôn trọng `Reduced Motion`.
6. **Ảnh hưởng**: Không ảnh hưởng audio engine; giảm chóng mặt nhờ giữ `76%` artwork + 2 vùng rãnh mờ + giảm độ chói reflection.
7. **Kiểm thử**: Unit test `PHYSICAL_33_RPM_DURATION_SEC === 1.8` + CSS assertion + runtime `getAnimations()` check.

## FIX2-02 — Missing Tonearm (Mất hoặc chỉ thấy đầu kim)
1. **Hiện tượng**: Cần kim biến mất hoặc chỉ ló phần đầu kim ở mép trên màn hình Focus Vinyl.
2. **Điều kiện tái hiện**: Mở Focus Vinyl trên `1.3.0-dev.2` (bố cục Eclipse trên-phải).
3. **Component/State**: `src/renderer/src/utils/vinyl-geometry.ts`, `src/renderer/src/components/VinylTurntable.tsx`.
4. **Nguyên nhân gốc**: `TONEARM_PIVOT_X = 768, TONEARM_PIVOT_Y = 24` được thiết kế cho đĩa căn trái/giữa. Khi đĩa dịch lên góc trên-phải (`centerX ~ 0.82*vw, centerY ~ 0.25*vh`), tọa độ `(768, 24)` bị đẩy ra ngoài cạnh trên và cạnh phải viewport (`y_screen < 0`, `x_screen > vw`).
5. **Giải pháp**: Bổ sung hình học cần kim độc lập cho Eclipse (`computeEclipseTonearmGeometry`) với pivot nằm trong góc dưới-phải nhìn thấy (`(645, 905)` trong viewBox), thân kim vươn lên-trái đặt mũi kim đúng vùng rãnh `[182, 392]`, giữ nguyên `(768, 24)` cho Standard Now Playing và ẩn hoàn toàn trong Orbital.
6. **Kiểm thử**: Unit test kiểm tra `pivot` và `needle` nằm trong viewport nhìn thấy ở Focus Eclipse + `isNeedleOnGrooves === true` khi phát + Visual QA.

## FIX2-03 & FIX2-04 — Unbalanced Composition & Overlapping Content
1. **Hiện tượng**: Tên bài hát/controls nằm quá cao ở góc trên-trái, tách rời đĩa; có nguy cơ chồng lên phổ âm 360° hoặc đĩa trên màn hình nhỏ.
2. **Nguyên nhân gốc**: `adaptive-geometry.ts` đặt `groupATop = 0.15*vh` (quá cao, bỏ trống vùng dưới-trái) và chỉ tính khe hở theo `focusArcRadiusPx` thay vì tính cả biên ngoài của phổ âm 360° (`discRadius + spectrumLane`).
3. **Giải pháp**: Tách rõ `Artistic Region` (đĩa + phổ âm 360°, cho phép tràn trên/phải) và `Interaction-Safe Region` (Title, Artist, Controls, Lyrics ở vùng trái/dưới-trái, hạ trọng tâm xuống `0.24–0.46*vh` tùy trạng thái Lyrics và trừ đủ biên ngoài của phổ âm 360°).

## FIX2-05 & FIX2-06 — Incomplete Spectrum (Phổ âm chỉ chạy một cung)
1. **Hiện tượng**: Phổ âm Focus Vinyl chỉ vẽ trên một cung nhỏ (`0.54π..1.04π`).
2. **Nguyên nhân gốc**: `NveSpectrumCanvas.tsx` & `computeSpectrumRingGeometry('arc')` giới hạn `startAngle..endAngle` thành cung bán phần thay vì `360°`.
3. **Giải pháp**: Đổi `variant="arc"` trong Focus Vinyl sang vẽ **đủ 360° (`-π/2` đến `+3π/2`)** theo hệ tọa độ tâm đĩa với gập đối xứng 12 giờ không khe nối, để viewport tự crop tự nhiên mà không thu nhỏ đĩa.

## FIX2-07 — Sidebar Obstruction (Sidebar che Back/Title/Artist/Controls)
1. **Hiện tượng**: Khi vào Now Playing/Focus/Orbital hoặc rê chuột sát cạnh trái, Sidebar `76px` trượt ra đè lên nút `Quay lại`, tên bài hát, nghệ sĩ và controls.
2. **Nguyên nhân gốc**: `Sidebar.tsx` gắn `<div data-testid="focus-sidebar-edge-trigger" className="fixed inset-y-0 left-0 z-35 w-[10px]" onMouseEnter={... setRevealedSynced(true)} />`. Mọi thao tác chuột vô tình chạm cạnh trái `10px` đều kích hoạt Sidebar overlay đè lên nội dung.
3. **Giải pháp**: Gỡ bỏ `focus-sidebar-edge-trigger` hover tự động; giữ Sidebar ẩn hoàn toàn trong `route === 'now-playing'` (cả 3 chế độ), chỉ cho phép mở chủ động bằng phím `Alt+M`, và tự động khôi phục trạng thái Sidebar khi thoát Now Playing.

## FIX2-08 — Orbital Refinement
1. **Hiện tượng**: Cần tinh chỉnh kích thước đĩa, khoảng cách phổ âm, tốc độ quay 33⅓ RPM và cường độ ánh sáng/phổ âm.
2. **Giải pháp**: Khôi phục 33⅓ RPM (`1.8s/vòng`), giữ đĩa trung tâm lớn (`0.66*vw` / `0.80*vh`), khoảng cách phổ 360° gọn (`discRadius * 1.05 + 6`), và tiết chế glow/intensity để tránh chói.
