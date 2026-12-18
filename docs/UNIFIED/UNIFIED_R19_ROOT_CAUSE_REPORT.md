# UNIFIED R19 — Root Cause Report (R19-01)

## 1. Triệu chứng báo cáo
Trong bản kiểm thử `UAT-R18`, Product Owner báo cáo các nút điều khiển phát nhạc phụ trợ (`Playback Options`, `Quick EQ`, `Playback Queue`, `Spectrum Toggle`) bị mất tương tác hoặc không phản hồi trên cả 3 chế độ (`Now Playing`, `Focus Vinyl`, `Orbital`).

## 2. Nguyên nhân gốc rễ đã xác minh trên Electron Runtime
1. **Stacking Context Trap trong `OverlayHostProvider` (`src/renderer/src/components/OverlayLayer.tsx`)**:
   - `div[data-testid="doremi-overlay-host"]` dùng `position: fixed; inset: 0` với `z-index: auto`. Trên Chromium, phần tử `fixed` tạo tầng vẽ ngang mức `0`, nằm **dưới** các vùng nội dung có `z-index: 10` và `NowPlayingPage` (`zIndex: 20` / `25`).
   - Kết quả: `PlaybackOptionsPopover` dù portaled vào `OverlayPortal` (`zIndex: 60`) vẫn bị `lyrics-empty-state`, `now-playing-screen` và `vinyl-platter` chặn hit-test (`elementsFromPoint` xác nhận `playback-repeat-option-one` nằm sau `vinyl-platter` / `lyrics-empty-state`).
   - **Khắc phục**: Gán `style={{ zIndex: OVERLAY_Z_INDEX.popover }}` (`60`) cho `doremi-overlay-host`.

2. **Rò rỉ phím `Escape` thoát nhầm chế độ Focus / Orbital (`OverlayLayer.tsx` & `NowPlayingPage.tsx`)**:
   - `AnchoredPopover` bắt `Escape` trên `window` (capture) chỉ gọi `stopPropagation()`, không chặn các listener khác trên cùng `window` (`stopImmediatePropagation()`), đồng thời `NowPlayingPage` không kiểm tra `event.defaultPrevented`.
   - Khi người dùng nhấn `Escape` để đóng popover trong `Focus` hoặc `Orbital`, `NowPlayingPage` nhận cùng sự kiện `Escape` và thoát ngược về `standard`, khiến giao diện đổi chế độ và `now-playing-hero-artwork` che lên `focus-queue-btn` / `focus-spectrum-btn`.
   - **Khắc phục**: Thêm `event.stopImmediatePropagation()` trong `AnchoredPopover`, kiểm tra `if (event.defaultPrevented) return;` và `[data-anchored-popover="true"]` trong `NowPlayingPage`.

3. **Lớp Standard Layout vẫn hiển thị hit-test ngầm & `CustomSelect` đóng sớm popover cha**:
   - `now-playing-standard-layout` trước đây chỉ đặt `opacity: 0` khi `!isStandardMode` mà thiếu `visibility: hidden` và `zIndex: 0`. Đã bổ sung `visibility: isStandardMode ? 'visible' : 'hidden'` và `zIndex: isStandardMode ? 25 : 0`.
   - `AnchoredPopover` bỏ qua click bên trong `[role="listbox"]` để dropdown `CustomSelect` lồng nhau không tự đóng popover cha.
   - Đồng bộ `toggleQueueFromButton(event)` (gán `queueBtnRef.current = event.currentTarget`), bỏ `pointer-events-none opacity-0` trên `focus-secondary-controls` (dùng `opacity-65 hover:opacity-100`), và bổ sung `orbital-spectrum-toggle` ở chế độ Orbital.

## 3. Xác minh tương tác sau sửa lỗi (`scripts/unified/r19-verify-all.cjs`)
Kiểm thử tương tác thực tế trên Electron (`standard`, `focus`, `orbital`):
- Cả 3 chế độ đều mở được `Playback Options` (`optionsOpen: true`), click `playback-repeat-option-one` (`covered: false`), cập nhật `repeatUpdated: "one"`.
- Cả 3 chế độ đều mở được `Quick EQ` (`quickEqOpen: true`), bật/tắt DSP (`quickEqToggled: true`).
- Cả 3 chế độ đều mở được `Queue` (`queueOpen: true`, `covered: false`) và bật/tắt `Spectrum` (`specToggled: true`, `covered: false`).
