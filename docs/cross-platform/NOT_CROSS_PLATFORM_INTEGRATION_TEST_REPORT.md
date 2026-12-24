# NỐT Cross-Platform Integration Test Report (`v2.0`)

- **Date:** 2026-12-24
- **Contract:** [NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md](./NOT_CROSS_PLATFORM_INTEGRATION_CONTRACT.md) (`v2.0`)
- **Overall Gate:** `READY_FOR_PHYSICAL_UAT` / `PENDING_PHYSICAL_UAT` / `PENDING_OWNER_VISUAL_APPROVAL`

## 1. Windows Host v2.0 Candidate (`NOT-Host-v2-UAT.exe`)
- **Checks:** `tsc --noEmit` PASS, `npm run build` PASS, `npm run docs:sync -- --check` PASS, `npm run codecs:verify` PASS, Targeted Connect v2 + DB + Backup **`18/18 PASS`**, Full Node (FFmpeg) **`505 total: 494 PASS / 0 FAIL / 11 SKIP`**.
- **Packaged Smoke & Native:** `smoke-electron.mjs` **PASS** (`packaged=true, electron=45.4.1`), `verify-packaged-host-v2.mjs` **PASS** (`app.asar`, `better-sqlite3` ABI, migration 13->14 legacy preserved, rollback verified, `nrc04/addon.node` Native Analyzer on real `44100 Hz` FLAC).

## 2. Real Packaged Windows <-> Real Android APK Integration (`NOT_Phone_QA`)
Source: `release/windows-host-v2-uat/integration-evidence.json`
- **Combo B (`NOT-Host-v2-UAT.exe` + `RC13` APK):** **PASS** (Pairing `apiVersion: 2`, 6-track catalog, synced lyrics, Media3 FLAC & ALAC playback, Seek, Next, Previous, Host Shuffle `5` tracks, Host Recommendations `5` tracks, Disconnect/Reconnect, `am force-stop`, Host restart + re-enroll keeping exact `1` device & same `deviceId`, Host revoke rejecting client, `0` `AndroidRuntime:E`).
  - **Open Item:** Live UI Autoplay transition (`autoplayAutoAdvancedTrackId: null` in direct `playQueue` CDP test) -> `PENDING_PHYSICAL_UAT`.
- **Combo A (`Stable v1.2.0 NOT.exe` + `RC13` APK):** **PASS** (`apiVersionDetected: 1`, `UNSUPPORTED_CAPABILITY` graceful fallback on `/playback/shuffle` & `/playback/recommendations`).
- **Combo C (`NOT-Host-v2-UAT.exe` + `RC12-HOTFIX-01` -> `RC13` upgrade):** **PASS** (`rc12Hf1PairedAndSynced: true`, `postUpgradeToRc13Status: "connected"`, `postUpgradeHostCount: 1`).

## 3. Remote Internet 4G/5G & Open Limitation
- Remote Gateway `v2` routes verified in `tests/windows-host-v2-cross-platform.test.ts` & `phase63-remote-security.test.ts`.
- Live 4G/5G Tailscale Funnel UAT: `PENDING_PHYSICAL_UAT`. Note: `G:\NOT-Android-Phone\src\renderer\src\stores\connect-store.ts:59` omits `/doremi-connect` mount path in `resolveStreamUrl` for locked `RC13` (`NOT_REMOTE_CONNECTION_VALIDATION_REPORT.md`).
