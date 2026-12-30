# NỐT 2.0 — M06 & M07 Task Ledger

| ID | Hạng mục | Owner | Phạm vi | Trạng thái | Bằng chứng / Ghi chú |
|---|---|---|---|---|---|
| STG-0 | Checkpoints, Coordination Docs, Baseline Benchmark | Antigravity | Win + Android | `PASS` | Stable v1.2.0 SHA-256 verified; baseline recorded |
| UX-01 | Enhanced LRC Parsing & Unified Normalization | Codex | Win + Android | `PASS (Tech)` | 14/14 Win + 20/20 Android tests PASS |
| UX-02 | Lyrics Layout & Auto-Follow Refinement | Antigravity | Android (Win reg) | `PASS (Tech)` | Focus `ResizeObserver` clearance + Orbital bounds |
| UX-03 | Intermittent Touch Freeze (P0) | Codex + Antigravity | Android | `PASS (Tech)` | Serial worker off WebView UI thread + `recordTouchDiag` |
| UX-04 | Playback Position Rewind on UI Interaction (P0) | Codex | Android | `PASS (Tech)` | Monotonic `stateSeq`/`trackGeneration`/`seekEpoch` + 30/30 Gradle |
| UX-05 | Seamless Mode Transition (0 black flash) | Antigravity | Android | `PASS (Tech)` | Solid-backed crossfade backdrop layers |
| UX-06 | Seamless Dismiss Transition (0 black flash) | Antigravity | Android | `PASS (Tech)` | Persistent background route + eager `NowPlayingPage` overlay |
| UX-07 | Preserve Previous Screen & Navigation State | Antigravity | Android | `PASS (Tech)` | 50x dismiss stress `bgMissing: 0`; LRU 20-entry scroll cache |
| UX-08 | Motion System & Unified Gesture Arbitration | Antigravity | Android | `PASS (Tech)` | `arcPointerIdRef` + edge exclusion + axis lock |
| UX-09 | Android Audio Lab Mobile-First Optimization | Antigravity | Android | `PASS (Tech)` | >=48dp pills/steppers/toggles + `preserveAspectRatio="none"` graph |
| UX-10 | True Artwork Adaptive Theme (B&W neutral fix) | Codex + Antigravity | Win + Android | `PASS (Tech)` | 22/22 Win + 20/20 Android tests + Host artwork CORS |
| UX-11 | Windows Visualizer Continuity on Mode Switch | Codex | Windows | `PASS (Tech)` | `ContinuousSpectrumStateStore` 150ms grace window + `cargo test` PASS |
| G06 | M06 Cross-Review & Stabilization Gate | Both | Win + Android | `PASS (Tech)` | Round 1 fixed; Physical Honor X9e Pro `NOT_RUN` until Owner UAT |
| M07-FLAGS | Full-Stack Feature Gates (`moments_mvp`, `adaptive_library_mvp`) | Codex + Antigravity | Win + Android | `IN_PROGRESS` | — |
| M07-A | NỐT Moments MVP (Domain, DB, Sync, UI) | Codex + Antigravity | Win + Android | `IN_PROGRESS` | — |
| M07-B | Adaptive Library MVP (Identity, Resolver, UI) | Codex + Antigravity | Win + Android | `IN_PROGRESS` | — |
| G07 | M07 Cross-Review, X01–X08 & Value Validation Plan | Both | Win + Android | `PENDING` | — |
| PKG | Integrated Regression, Benchmark & Packaging | Antigravity | Win + Android | `PENDING` | `qa/packaged/not-2.0-m06-final-m07-mvp/` |
