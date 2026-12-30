# NỐT 2.0 — Android Safe-Area & System Bars Contract (HOTFIX-10)

## 1. Centralized `--not-bottom-inset` Architecture
- **`G:\NOT-Android-Phone\src\renderer\src\app\App.tsx`:** Uses a `ResizeObserver` on the active bottom chrome (MiniBar + `MobileBottomNav`) to dynamically compute and publish `--not-bottom-inset` on `document.documentElement` (`197px` measured at runtime on `NOT_Phone_QA` with MiniBar + BottomNav active).
- **`src/renderer/src/styles/mobile.css` & `components/LibraryBackToTopButton.tsx`:** Scroll containers and floating scroll-to-top actions consume `var(--not-bottom-inset)` instead of scattered hardcoded pixel offsets, preventing MiniBar/BottomNav overlap across Library, Albums, Album Detail, and Audio Lab.

## 2. Light Mode System Status Bar Contrast
- **`MainActivity.kt` (`applySystemBarsMode` + `setSystemBarsMode`):** Added `lightSystemBarsActive` state synced with `effectiveThemeMode === 'light'` from `App.tsx` (`android-bridge.ts` & `android-api-shim.ts`), setting `WindowInsetsControllerCompat.isAppearanceLightStatusBars` and `isAppearanceLightNavigationBars` so status bar icons turn dark in Light Mode and light in Dark Mode.
- **Verified:** Android Round 3D (`06-android-audio-lab-light.png`) confirmed legible dark status bar icons over Light Mode Audio Lab; `08-android-album-detail-scrolled-bottom.png` confirmed clean bottom clearance.
