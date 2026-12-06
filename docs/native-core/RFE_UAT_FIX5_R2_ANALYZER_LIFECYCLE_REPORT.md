# RFE-UAT-FIX5-R2 — Analyzer Lifecycle Report (`ALC`)

## 1. Boundary Audit

| Boundary | Before (FIX5-R1) | After (FIX5-R2) | Evidence |
|---|---|---|---|
| `OverlayPortal` layer | `popover` (`z-index: 60`) | `layer="modal"` (`z-index: 80`) | `AudioSpectrumAnalyzerModal.tsx` |
| Backdrop pointer-events | Inherited `pointer-events: none` | Explicit `pointer-events-auto` | `repro-close-failure.json` vs `fix5-r2-ui-e2e.json` |
| Close `X` button | Blocked by `pointer-events: none` | `pointer-events-auto`, immediate `handleClose()`, never awaits cancel | `closedByX: true` (real CDP mouse click) |
| `Escape` key | Unhandled | Capture-phase `Escape` + `stopImmediatePropagation`, closes only Analyzer | `closedByEscape: true`, `returnedToTrackDetails: true` |
| Backdrop click | Unhandled | `e.target === e.currentTarget && handleClose()` | `AudioSpectrumAnalyzerModal.tsx` |
| Focus trap & restore | None | Traps `Tab`/`Shift+Tab`, restores `previousFocusRef` on close | `AudioSpectrumAnalyzerModal.tsx` |
| Cancellation & State | Implicit `loading` boolean | Explicit `AnalyzerJobState` + `cancelledRef` + Rust `AtomicBool` | `analyzer_bridge.rs` test + UI E2E |
| Repeated open/close | Untested | 20 consecutive cycles | `after20CyclesClosed: true`, `0` exceptions |

## 2. Entry Point Matrix

| Entry Point | Close `X` | `Escape` | Return Target |
|---|---|---|---|
| Library Context Menu (`Phân tích phổ âm`) | Verified | Verified | `LibraryPage` |
| Track Details (`Phân tích âm thanh`) | Verified (`returnedToTrackDetails: true`) | Verified | `TrackMetadataModal` |
| Audio Lab (`Phân tích phổ âm thanh`) | Verified (`closedByX: true`) | Verified (`closedByEscape: true`) | `AudioLabPage` |
