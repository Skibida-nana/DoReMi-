# RFE-UAT-FIX5-R1 — Test Coverage Gap Report

- **Workstream:** NRC-14 — RFE-UAT-FIX5-R1 (`ANTIGRAVITY STANDALONE`)
- **Date:** 2026-12-06
- **Artifact:** `qa/packaged/nrc14-tauri-uat-fix5-r1/NOT NRC-14 Tauri UAT FIX5 R1 Experimental.exe`
- **SHA-256:** `CFB8069744D9E656DF2CC6ABE842167958B9212476A62806C4887E1A77C62BD1`

## 1. Why FIX5 Automated Tests Missed Two React Error Boundary Crashes & Analyzer Discoverability

1. **Direct-page CDP checks skipped unvisited routes:**
   - `scripts/nrc14/e2e-fix5-webview2.mjs` only verified IPC/playback/analysis on the initial view and `Library` IPC calls; it did **not** click through all 11 Sidebar navigation routes.
   - As a result, `Kết nối (NỐT Connect)` (`ServerPage.tsx`) and `Thống kê nghe nhạc` (`StatisticsPage.tsx`) were never mounted in the packaged WebView2 E2E run before release.
2. **Untyped shim return shapes (`tauri-preload-shim.ts`):**
   - `connectGetHostSnapshot()` lacked `config.resourceLimits.maxActiveClients`, `config.updatedAt`, uppercase `HostLifecycleState` (`'STOPPED'`), nested `metrics.hostMetrics`/`appProcessMetrics`/`systemMetrics`, and `diagnostics.recentErrors`/`recentStreamTraces`.
   - `connectGetClientSnapshot()` lacked `enrollment.state`/`targetHostId` matching `ClientEnrollmentSessionState`.
   - `getListeningStatistics()` returned a simplified object (`{ totalPlays, totalListeningSec, topTracks, topArtists, dailyBuckets }`) instead of `StatisticsDashboardData` (`byDay`, `byHour`, `topAlbums`, `deletedGroup`, `hasAnyData`).
3. **Analyzer Entry Point C gap:**
   - `AudioLabPage.tsx` had no entry point for `AudioSpectrumAnalyzerModal`, so users navigating to `Audio Lab` found only EQ/DSP and no way to open the Spectrum/Spectrogram Analyzer from there.

## 2. Permanent Mitigations Added in FIX5-R1

1. **`tests/nrc14-rfe-fix5-r1.test.ts`:**
   - Static/contract assertions verifying `tauri-preload-shim.ts` satisfies `StatisticsDashboardData`, `HostSnapshot` (`config.displayName`, `config.resourceLimits.maxActiveClients`), and `ConnectClientSnapshot`, plus `AudioLabPage.tsx` capability-gated Analyzer entry point.
2. **`scripts/nrc14/e2e-fix5-r1-ui.mjs`:**
   - Packaged WebView2 CDP UI crawl across **all 11 Sidebar routes**, failing immediately on any React Error Boundary text, `Runtime.exceptionThrown`, or `console.error`, plus screenshot capture (`qa/logs/rfe-uat-fix5-r1/screenshots/`), Audio Lab Analyzer canvas pixel check, and Track Details bytes/path/Analyzer verification.
