# NỐT 2.0 — M01 Full Integrated Regression Matrix

**Run ID:** `M01-R08` / `M01-R09` / `M01-R10`  
**Windows Ref:** `fix/not-2.0-m01-stabilization` (`db76bf4`)  
**Android Ref:** `fix/not-2.0-m01-android-stabilization` (`d7cbdf4`)  
**Logs Directory:** `docs/not-2.0/logs/m01/`

## 1. Windows Regression Results
| Check | Command | Exit | Result | Log Path |
|---|---|---:|---|---|
| TypeScript Lint | `npm run lint` (`tsc --noEmit`) | 0 | `PASS` | `docs/not-2.0/logs/m01/win-lint.log` |
| Electron SQLite Check | `npm run verify:sqlite` | 0 | `PASS` (`BETTER_SQLITE3_ELECTRON_OK`) | `docs/not-2.0/logs/m01/win-verify-sqlite.log` |
| Codec Verification | `npm run codecs:verify` | 0 | `PASS` (`manifest.json` only) | `docs/not-2.0/logs/m01/win-codecs-verify.log` |
| Docs Sync | `npm run docs:sync` | 0 | `PASS` | `docs/not-2.0/logs/m01/win-docs-sync.log` |
| Rust Native Workspace | `cargo test --manifest-path native/Cargo.toml --locked --workspace` | 0 | `PASS` | `docs/not-2.0/logs/m01/win-cargo-test.log` |
| Production Build | `npm run build` | 0 | `PASS` | `docs/not-2.0/logs/m01/win-build.log` |
| Electron Smoke (Dev) | `npm run smoke:electron` | 0 | `PASS` (`packaged=false, electron=45.4.1`) | `docs/not-2.0/logs/m01/win-smoke-electron.log` |
| Full Node Suite (`DOREMI_REAL_FFMPEG_DIR`) | `npm test` | 0 | `PASS` (`507 tests: 496 pass, 0 fail, 11 skipped`) | `docs/not-2.0/logs/m01/win-npm-test.log` |
| Full Electron Suite (`DOREMI_REAL_FFMPEG_DIR`) | `npm run test:electron` | 0 | `PASS` (`507 tests: 496 pass, 0 fail, 11 skipped`) | `docs/not-2.0/logs/m01/win-test-electron.log` |
| Packaged Smoke (`win-unpacked\NOT.exe`) | `node scripts/smoke-electron.mjs --exe qa/packaged/not-2.0-m01-reference/windows/win-unpacked/NOT.exe` | 0 | `PASS` (`packaged=true, electron=45.4.1`) | `task-616` |

## 2. Android Regression Results
| Check | Command | Exit | Result | Log Path |
|---|---|---:|---|---|
| TypeScript Check | `npx tsc --noEmit` | 0 | `PASS` | `docs/not-2.0/logs/m01/android-tsc.log` |
| Android Assets Build | `npm run build:android:assets` | 0 | `PASS` (456ms) | `docs/not-2.0/logs/m01/android-assets-build.log` |
| Android + M01 TS Suites | `node --import tsx --test tests/android-*.test.ts tests/m01-*.test.ts` | 0 | `PASS` (`88/88 pass, 0 fail`) | `docs/not-2.0/logs/m01/android-ts-all.log` |
| Gradle Unit Tests + Debug APK | `.\gradlew.bat testDebugUnitTest assembleDebug --no-daemon` | 0 | `PASS` (`BUILD SUCCESSFUL in 16s`) | `docs/not-2.0/logs/m01/android-gradle-assemble.log` |
| Emulator Cold Start + Mem/Gfx (`NOT_Phone_QA`) | `adb -s emulator-5554 shell am start -S -W` + `dumpsys` | 0 | `PASS` (`median 811ms, PSS 121,384 KB`) | `docs/not-2.0/logs/m01/m01-android-{meminfo,gfxinfo}.txt` |
| Physical Honor X9e Pro / USB DAC / 24h Reconnect | `adb devices -l` | — | `NOT_RUN / BLOCKED` (0 physical devices attached) | — |
