# ECU_CHANGELOG.md — NỐT v1.2.0 ECU Changelog

## [UAT-01: ECU-02-FIX1 + ECU-03 + ECU-04] — 2026-12-16
- Fixed `Cannot find module 'dijkstrajs'` in packaged QA builds by replacing junction-affected packaging with clean `npm ci --omit=dev` staging (`scripts/ecu/package-ecu-qa.mjs`), verified `app.asar` closure (51 packages) and isolated packaged smoke (`packaged=true`).
- Updated `backup-safety.ts` (`v10` & `v11`), `bia01-brand-icon-standardization.test.ts`, `phase65-power-management.test.ts`, `uxr-stage2-unified-library.test.ts`, and `phase710-brand-glass-rc5.test.ts`.
- Implemented ECU-03 Motion Foundation (`motion-tokens.ts`, `motion-tokens.css`, 5-mode `animation-policy.ts` + ADPO precedence, `ProfilePage.tsx` selector) and ECU-04 tokenized micro-interactions (`index.css`, `ToggleSwitch.tsx`, `MiniPlayer.tsx`, `HomePage.tsx`).
- Packaged combined QA build `qa/packaged/ecu04-uat01/win-unpacked/NOT-ECU-QA.exe`.

## [ECU-02] — 2026-12-16 (Listening History Foundation)
- Added Windows case-insensitive, nested-child, and realpath AppData isolation (`NOT-ECU-Dev`, `NOT-ECU-QA`, `NOT_ECU_USER_DATA`) in `user-data-path.ts` & `main/index.ts`.
- Upgraded pre-migration SQLite backup to synchronous `VACUUM INTO` verified snapshots (`integrity.ts`, `connection.ts`) with automatic rollback restore on migration or post-migration integrity failure.
- Added SQLite `v10 → v11` additive migration (`listening_events`, `listening_event_daily_buckets`, `recap_archives`) with non-destructive `legacy-v3-backfill`.
- Implemented `ListeningHistoryService` (`listening-history-service.ts`), bounded IPC (`register-ipc.ts`), `AudioEngine` WebAudio/Native/Remote/LAN instrumentation (`audio-engine.ts`, `connect-store.ts`), unified Private Listening enforcement, and QA diagnostics UI (`SettingsPage.tsx`).
- Packaged isolated QA build `qa/packaged/ecu02-qa/win-unpacked/NOT-ECU-QA.exe`.

## [ECU-01] — 2026-12-16 (Research, Architecture & Planning)
- Established isolated Git worktree `G:\NOT_WINDOWS_V1.2.0_ECU` on branch `feature/not-v1.2.0-ecu` from `ab1f5fb`.
- Audited Windows `v1.1.0` Stable baseline, Android workspace (`G:\NOT-Android`), SQLite `v10`, `AudioEngine`, `StatisticsService`, `animation-policy.ts`, and `not-audio`/`not-core`/`not-windows` crates.
- Authored complete ECU-01 specification and architecture documentation suite in `docs/ECU/`.
