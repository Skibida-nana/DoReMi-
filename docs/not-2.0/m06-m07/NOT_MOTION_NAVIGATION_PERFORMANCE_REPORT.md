# NOT_MOTION_NAVIGATION_PERFORMANCE_REPORT (UX-05..UX-08)

- **Kiến trúc:** `App.tsx` giữ route nền (`backgroundRoute`) mount liên tục dưới lớp phủ `now-playing-overlay-layer` (`z-40`), import `NowPlayingPage` trực tiếp (không qua `Suspense fallback={null}`).
- **Gesture & Motion:** `now-playing-gesture.ts` thực hiện axis lock, loại trừ mép điều hướng hệ thống, `NowPlayingPage` ghi `transform: translate3d` trực tiếp vào DOM ref khi kéo, và `MobileFocusVinylView` khóa `arcPointerIdRef`.
- **Đo kiểm trên Emulator (`NOT_Phone_QA`):**
  - Cold startup giảm từ `2060 ms` xuống `1366 ms` (`-33.69%`).
  - `TOTAL PSS`: `122,297 KB` → `131,325 KB` (`+7.38%`, trong ngưỡng `<10%`).
  - `gfxinfo` cold p50/p95: `550/2950 ms` → `350/2350 ms`.
  - 50 vòng open/dismiss: `bgMissing: 0`.
