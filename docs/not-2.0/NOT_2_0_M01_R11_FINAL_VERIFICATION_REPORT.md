# NỐT 2.0 — M01-R11 Final Verification Report

**Execution Mode:** `ANTIGRAVITY_ONLY`  
**Previous Gate:** `M01_PARTIAL_PHYSICAL_BLOCKERS`  
**R11 Gate Verdict:** **`M01_R11_TECHNICAL_PASS_PHYSICAL_PENDING`**

## 1. Executive Summary of `R11-A` .. `R11-H`
- **`R11-A` (Performance & Memory Audit)**: Fair apples-to-apples benchmarks (`10×` cold start, `5×` warm start, `t=5s/15s/30s` idle RAM) proved **zero RAM/startup regression** on both Windows (`v1.2.0`: `750.65ms`, `458.49/429.29 MiB` vs `990af83`: `863.85ms`, `463.73/441.63 MiB` vs `M01`: `745.5ms`, `466.58/437.45 MiB`) and Android (`9e097bd` Debug: `1184.5ms`, `112,703 KB` PSS vs `M01` Debug: `1148.5ms`, `113,017 KB` PSS, `+0.28%`).
- **`R11-B` (Database Integrity)**: Added `checkLogicalIntegrity()` + `pruneOrphanedLocalPlaylistEntries()` to `NotLibraryDatabase.kt` (`637f740`); verified all 17 real SQLite file scenarios (`3/3 PASS`) + Gradle unit tests (`PASS`).
- **`R11-C` (Real Host–Client Integration)**: Verified real packaged Windows `NOT.exe --host-v2-uat` ↔ real Android `not-android-m01-reference-debug.apk` on `NOT_Phone_QA` (TLS/SPKI pairing, 1 device entry, silent reconnect after dual restarts, offline badge unlatch, recovery, explicit disconnect, and device revocation).
- **`R11-D` (Actual Playback UI)**: With `-gpu host`, indexed 3 synthetic 15s tagged fixtures (`WAV`, `FLAC`, `ALAC`) and captured **12 genuine active-playback screenshots** (`R11 Synthetic FLAC` playing, `empty: false`, `modeDom: true` across all 12 PNGs) + `mini-player-live-waveform: true`.
- **`R11-E` (Packaged Runtime & Feature Gates)**: Verified Windows `NOT.exe` passes smoke with stripped `PATH` (`C:\Windows\System32;C:\Windows`), zero `DOREMI_REAL_FFMPEG_DIR`, and `NOT_CANDIDATE_FEATURE_FREEZE=1`; hardened Android `BuildConfig.CANDIDATE_FEATURE_FREEZE` + `MainActivity` native bridge gates; resolved `M01-R11-PKG-001` (`r11-temp-990af83` NTFS junction `dijkstrajs` omission) and confirmed `M01 Reference` already packs full `nm_count = 65`.
- **`R11-F` (Baseline Hashes)**: Fresh `Get-FileHash -Algorithm SHA256` confirmed `release/v1.2.0/` and `%APPDATA%\Lossless Player\library.db` (`80F939B3...1BC91`) untouched.
- **`R11-G` (Skipped Tests)**: Audited all 11 skipped tests in `win-npm-test.log` and `win-test-electron.log` (8 optional external encoder pack tests + 3 opt-in native worker/bench harness tests).
- **`R11-H` (Final Android Regression on `637f740`)**: `npx tsc --noEmit` **PASS**, `tests/android-*.test.ts tests/m01-*.test.ts` **90/90 PASS**, `gradlew.bat testDebugUnitTest --no-daemon` **PASS**.
