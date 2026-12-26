# NỐT 2.0 — M01 Gate G01 Verdict

**Gate:** `G01 — Stable Legacy Reference`  
**Verdict:** **`M01_PARTIAL_PHYSICAL_BLOCKERS`**

## 1. Automated, Packaged & Emulator Criteria
| Criterion | Status | Evidence |
|---|---|---|
| Mandatory Automated Tests (Windows Node + Electron + Rust) | `PASS` | `496 pass, 0 fail, 11 skipped` (`npm test` & `npm run test:electron`); `cargo test` PASS |
| Mandatory Automated Tests (Android TS + Gradle Unit) | `PASS` | `88/88` TS tests PASS; `gradlew.bat testDebugUnitTest assembleDebug` BUILD SUCCESSFUL |
| Database Integrity & Backup Safety | `PASS` | `PRAGMA integrity_check = ok`, `foreign_key_check = 0`, live `library.db` SHA-256 unchanged |
| Feature Freeze Gates (`NOT_CANDIDATE_FEATURE_FREEZE=1`) | `PASS` | `m01-feature-gates.test.ts` PASS (`3/3` Win, `2/2` And) |
| Windows Packaged Reference Smoke | `PASS` | `[smoke-electron] OK (packaged=true, electron=45.4.1)` |
| Android Packaged APK + Emulator `NOT_Phone_QA` | `PASS` | `not-android-m01-reference-debug.apk` installed; `811 ms` median cold start; `121,384 KB` PSS |
| Windows Stable `v1.2.0` Protection | `PASS` | `release/v1.2.0/` & `%APPDATA%\Lossless Player\library.db` untouched |

## 2. Physical Hardware Blockers (Preventing Full `M01_PASS_READY_FOR_M02`)
`adb devices -l` confirmed **0 physical Android devices** and **0 external USB DACs** attached during M01 execution. Therefore, the following physical UAT cases remain `NOT_RUN / BLOCKED` for the Product Owner Physical UAT Checklist:
1. Honor X9e Pro physical installation, QR camera scan, and 12-mode visual confirmation.
2. USB DAC / WASAPI Exclusive bit-perfect playback verification.
3. Real router DHCP IP change + Wi-Fi <-> 4G/5G network switch + true 24-hour reconnect test.
4. 30x physical lock/unlock cycles + 2-hour physical soak test.
5. `public/assets/aistudio/` rights clearance (`REVIEW_REQUIRED` before any public distribution).
