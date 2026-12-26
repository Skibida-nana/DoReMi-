# NỐT 2.0 — M01 Legacy Fix Ledger

| Issue ID | Severity | Status (M01) | Platform | Commit(s) | Automated Verification | Residual Risk / Physical Blocker |
|---|---|---|---|---|---|---|
| `STG0-01` | Sev0 | `PROTECTED_INTACT` | Windows | `5d62ef2` | `release/v1.2.0` & `library.db` SHA-256 unchanged | None |
| `STG0-02` | Sev0 | `PROTECTED_INTACT` | Android | `9e097bd` | `checkpoint/android-rc14-hotfix2-wave1` intact | None |
| `STG0-03` | Sev1 | `FIXED_AUTOMATED` | Android | `b964f6b` | `m01-connect-reliability.test.ts` (4/4), Gradle PASS | Physical Honor LAN->Remote playback switch |
| `STG0-04` | Sev1 | `FIXED_AUTOMATED` | Win + And | `f0cbfea`, `b964f6b` | `windows-host-v2-cross-platform.test.ts` (3/3), `m01-connect-reliability.test.ts` | Physical router DHCP IP change |
| `STG0-05` | Sev1 | `FIXED_AUTOMATED` | Android | `6409291` | `m01-database-library.test.ts` (2/2), `M01DatabaseAndLibraryTest` PASS | Physical Honor clone upgrade UAT |
| `STG0-06` | Sev2 | `FIXED_AUTOMATED` | Windows | `3d67fcd` | `windows-host-v2-cross-platform.test.ts` (3/3), `test:electron` PASS | None |
| `STG0-07` | Sev1 | `FIXED_AUTOMATED` | Android | `b964f6b`, `d7cbdf4` | `m01-connect-reliability.test.ts` (4/4), `tsc` PASS | Physical 24h reconnect & Wi-Fi toggle |
| `STG0-08` | Sev1 | `FIXED_AUTOMATED` | Android | `9c2d1b0` | `m01-playback-lifecycle.test.ts` (2/2), Gradle PASS | 30x Honor lock/unlock & 2h soak |
| `STG0-09` | Sev2 | `PARTIAL_COMPLIANCE` | Win + And | `db76bf4`, `c77bc5c` | `THIRD_PARTY_NOTICES.md` + `@mgz-dev/alac/NOTICE` packaged (`True`) | `public/assets/aistudio/` remains `REVIEW_REQUIRED` before public release |
| `STG0-10` | Sev1 | `FIXED_AUTOMATED` | Android | `b964f6b` | `m01-connect-reliability.test.ts` (4/4) | Physical Honor LAN discovery + revoke UAT |
| `STG0-11` | Sev1 | `FIXED_AUTOMATED` | Android | `b964f6b` | `m01-connect-reliability.test.ts` (4/4) | Physical 24h reconnect on Honor |
| `STG0-12` | Sev2 | `FIXED_VERIFIED` | Android | `cb9c434` | `android-aph-regression.test.ts` (6/6 PASS, 0 FAIL) | Visual check on physical Honor |
| `STG0-13` | Sev2 | `FIXED_AUTOMATED` | Android | `9c2d1b0`, `6deb75c` | `M01PlaybackAndLifecycleTest` PASS, `tests/android-*.test.ts` (78/78 PASS) | Physical QR camera & 12-mode visual review |
| `STG0-14` | Sev2 | `FIXED_VERIFIED` | Win + And | `db76bf4`, `c77bc5c` | `m01-feature-gates.test.ts` (3/3 Win, 2/2 And) | Owner approval of candidate scope delta vs v1.2.0 |
| `STG0-15` | Sev1 | `FIXED_AUTOMATED` | Win + And | `6409291` | `m01-database-library.test.ts` (2/2), Win DB tests (7/7) | Physical Honor backup/restore |
| `STG0-16` | Sev1 | `PARTIAL_PHYSICAL_BLOCKERS` | Win + And | — | Emulator `NOT_Phone_QA` automated + smoke + benchmarks DONE | Physical Honor X9e Pro & USB DAC not attached (`adb devices -l` empty) |
