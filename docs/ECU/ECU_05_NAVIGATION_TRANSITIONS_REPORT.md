# ECU-05 — Navigation & Transitions Report

- **Phase:** `ECU-05` (Navigation & Transitions)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_02`
- **Verification:** `npm run lint` PASS; `tests/ecu05-navigation-transitions.test.ts` + `ecu03` + `ecu04` (6/6 PASS).

## Summary of Changes

1. **Centralized Navigation & Surface Classes ([motion-tokens.css](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/styles/motion-tokens.css)):**
   - Added GPU-composited (`transform`, `opacity`) keyframes & utility classes: `.not-page-enter`, `.not-overlay-enter`, `.not-modal-backdrop-enter`, `.not-modal-backdrop-exit`, `.not-modal-enter`, `.not-drawer-enter`, `.not-drawer-exit`, `.not-toast-enter`, `.not-search-results-enter`, and `.not-bg-crossfade`.
   - Enforced `lite` fade-only simplification and `reduced` complete animation suppression.
2. **Page, Background & Toast Transitions ([App.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/app/App.tsx)):**
   - Wrapped active route output in `<div key={ui.route} data-testid="app-page-transition" className="not-page-enter ...">` — non-blocking, interruptible, zero duplicate page trees, zero `AudioEngine` / Queue remount.
   - Added `Image()` preloading before swapping `activeCustomBgUrl` (keeps old background on error, avoids white/black flash, skips initial startup animation).
   - Added `.not-toast-enter` to `[data-testid="app-toast"]`.
3. **Menus, Select, Sidebar, Queue Drawer, Search & Modals:**
   - [OverlayLayer.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/OverlayLayer.tsx): `.not-overlay-enter` on `AnchoredPopover`.
   - [CustomSelect.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/CustomSelect.tsx): `.not-overlay-enter` with `transformOrigin: 'top center'`.
   - [QueueDrawer.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/QueueDrawer.tsx): interruptible enter/exit with `pointer-events-none` on exit so no invisible input blocker remains.
   - [Sidebar.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/Sidebar.tsx): replaced hardcoded `duration-200` with `.not-icon-btn` and `.not-interactive`.
   - [SearchPage.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/pages/SearchPage.tsx): `.not-search-results-enter` on result/empty container (no per-keystroke or per-row flicker).
   - Modals ([PlaylistPickerModal.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/PlaylistPickerModal.tsx), [TrackMetadataModal.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/TrackMetadataModal.tsx), [LibrarySourcesAndMissingModal.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/LibrarySourcesAndMissingModal.tsx), [AudioSpectrumAnalyzerModal.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/AudioSpectrumAnalyzerModal.tsx)): `.not-modal-backdrop-enter` and `.not-modal-enter`.
