# NRC-15B-FIX1 — Final Owner Review & Windows Stable Release Approval Gate

**Verdict:** `FINAL_WINDOWS_STABLE_RELEASE_APPROVAL_GATE`  
**Product Owner UAT:** `NRC15B_PRODUCT_OWNER_UAT_PASS` (**54 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN**, dated `2026-12-07`)  
**Owner Memory Observation:** `PRODUCT_OWNER_OBSERVED_MINIMIZED_MEMORY_APPROX_176_MB`  
**Architecture & Scope Tags:** `RUNTIME_OPTION_B_APPROVED`, `WINDOWS_RUNTIME_ELECTRON`, `RUST_NATIVE_CORE_RETAINED`, `NRC_14M_NOT_REQUIRED`, `ANDROID_PAUSED`, `CONVERTER_PRODUCTION_INTEGRATION_DEFERRED`, `HARDWARE_BIT_PERFECT_NOT_VERIFIED`

---

## A. Executive Summary
1. **Official Physical UAT Recorded:** Recorded in [NRC15B_PRODUCT_OWNER_UAT.md](./NRC15B_PRODUCT_OWNER_UAT.md) (`54/54 PASS`, ~176 MB minimized RAM observed by Product Owner).
2. **FFmpeg 9.1 & Full Regression Closure:** Recovered FFmpeg 9.1 (`DOREMI_REAL_FFMPEG_DIR`) and verified natural process exit across all suites:
   - Targeted FFmpeg & NRC-15B Electron tests (`phase667-fix4-transition-and-warmup.test.ts`, `nrc15b-analyzer-and-aro.test.ts`, `phase7-m4a-alac.test.ts`): **12 PASS / 0 FAIL / 0 SKIP** (`4.14s`).
   - Full Node Test Suite (`npm test`): **388 PASS / 0 FAIL / 11 SKIP** (`28.81s`, natural exit).
   - Full Electron Test Suite (`npm run test:electron`): **388 PASS / 0 FAIL / 11 SKIP** (`22.73s`, natural exit).
   - Native Rust (`cargo fmt --check`, `cargo test --offline --locked`): **32 PASS / 0 FAIL / 3 ignored** (3 historical fixture-dependent ignores in `source_eval.rs` and `decode.rs`).
   - `npm run lint`, `npm run build`, `npm run docs:sync -- --check`, `npm run codecs:verify`, `npm run smoke:electron`: **PASS**.
3. **Source / Addon / Packaged Consistency:** Verified `native/target/nrc04/addon.node` and packaged `addon.node` share identical SHA-256 (`19457C867FCD2C2DE1D0763F6C81AFA93CF6EF61D11247454E9A336A548BC83D`).
4. **Performance Workloads (`W01`–`W10`) Measured:** Verified on both `NOT NRC-15B Final Windows RC.exe --nrc15b` (`qa/logs/nrc15b-fix1/fix1-workloads.json`) and Stable Candidate `NỐT.exe` (`qa/logs/nrc15b-fix1/stable-candidate-smoke.json`):
   - **Stable Candidate (`NỐT.exe`, default launch without `--nrc15b`):**
     - Cold TTI: `579 ms` (`310 ms` on `nrc15b-final-rc`)
     - Idle (`W01`): `4` processes (`0` NodeService), `283.22 MiB` Private / `407.88 MiB` WS
     - Minimized Idle (`W02`): `4` processes, `279.66 MiB` Private (`+0.062s` CPU)
     - Existing Playback (`W03`): `5` processes, `308.90 MiB` Private (`paused: false`, `err: null`)
     - Minimized Playback (`W04`): `5` processes, `306.14 MiB` Private (`+0.016s` CPU)
     - Native Active (`W05`): `6` processes (`1` NodeService), `303.76 MiB` Private (`listDevicesOk: true`)
     - Analyzer Active (`W06`): `7` processes (`2` NodeService), `367.73 MiB` Private (`-6.02 dBFS`)
     - Post-Analyzer 16.5s Idle (`W07`): `6` processes, `290.10 MiB` Private (Analyzer worker retired cleanly)
     - Connect Host `STOPPED` (`W08`) -> `STANDBY` (`W09`) -> `STOPPED` (`W10`): `289.36 -> 292.45 -> 293.00 MiB` Private
     - Shutdown: `gracefulExit: true`, `residualProcessCount: 0`
5. **Security & Data Integrity:** Verified `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false` in `src/main/windows/main-window.ts`, and SQLite pre-migration backup + `v10` migration tests (`tests/database.test.ts` PASS).

---

## B. Windows Stable Candidate Artifacts (`v1.1.0`)
Packaged at `qa/packaged/nrc15b-fix1-stable-candidate/` (excludes Tauri, CCA Sidecar, and forced `--diagnostic-profile`):
- `NOT-1.1.0-x64-setup.exe` (`SHA-256: E270524063D520E1913B5C64DF8F2430D3DD62CCC7A5CD4AFCE8855FC33133D1`)
- `NOT-1.1.0-x64-portable.exe` (`SHA-256: 511A744EBC5237887DE848B71B4A0641A13B516A65318FA42E244D5A99230B00`)
- `NOT-1.1.0-x64-portable.zip` (`SHA-256: 88E22DD6AEDE153331D9B14CFDE3FFF8947DE584A6FB337F61363477265968F2`)
- `win-unpacked/NỐT.exe` (`SHA-256: 836FB13115F13CF775D093056BBD52C673D29846F0DF7FCB04F9C19FFD0FA844`)
- `win-unpacked/resources/nrc04/addon.node` (`SHA-256: 19457C867FCD2C2DE1D0763F6C81AFA93CF6EF61D11247454E9A336A548BC83D`)

**Protected Baseline Artifacts Preserved Unchanged:**
- `release/v1.0.0/` untouched
- `nrc15b-final-rc`: `E7E873B6489D74021EBB3BCAFB26F7AAB48E27AD0DF070E463145384A0651565`
- `nrc15a`: `7B898FF2A53CDF0E228D4B21D90F3DB47E00458BD4667D2ECBF52F1FC6425654`
- `cca`: `7A31E2BFEFD80D28A80FF153D005E59FD8A3F88C3F567A7ECAD5A4ACFFA68F05`
- `fix5-r2`: `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8`

---

## C. Technical Debt & Known Non-Blocking Items
| Item | Status | Notes |
|---|---|---|
| Hardware Bit-Perfect DAC verification | `HARDWARE_BIT_PERFECT_NOT_VERIFIED` | Preserved honestly until hardware instrumentation |
| Public Authenticode Code Signing | `NOT_SIGNED` / `PUBLIC_SIGNING_PENDING` | Unsigned private/local candidate; see `NOT_CODE_SIGNING_GUIDE.md` |
| 11 skipped Node/Electron tests | `EXPECTED_SKIP` | 8 optional proprietary foobar2000/QAAC + 3 unrelated skips |
| 3 ignored Rust tests | `EXPECTED_IGNORE` | External 4-second NRC-01/NRC-03 fixtures |
| Converter Production Integration | `CONVERTER_PRODUCTION_INTEGRATION_DEFERRED` | `D13` preserved |
| Android Client | `ANDROID_PAUSED` | Portable Rust crates remain cleanly decoupled |

---

## D. Upgrade & Rollback Guide (`v1.0.0` ↔ `v1.1.0`)
- **Upgrade (`v1.0.0` → `v1.1.0`):** Uses the same `appId` (`com.losslessplayer.desktop`) and `%APPDATA%\Lossless Player` SQLite `v10` database with automatic pre-migration backup on schema upgrades.
- **Rollback (`v1.1.0` → `v1.0.0`):** Because SQLite schema version remains `v10`, uninstalling `v1.1.0` (or replacing portable EXE) and restoring `release/v1.0.0/` (`NOT-1.0.0-x64-setup.exe` / `NOT-1.0.0-x64-portable.exe`) preserves existing library, playlists, lyrics, and profile preferences.

---

## E. Final Decision Gate
**STOPPED AT `FINAL_WINDOWS_STABLE_RELEASE_APPROVAL_GATE`.**  
Awaiting Product Owner approval to promote `qa/packaged/nrc15b-fix1-stable-candidate/` to `release/v1.1.0/`, bump `package.json` version, and publish/tag.
