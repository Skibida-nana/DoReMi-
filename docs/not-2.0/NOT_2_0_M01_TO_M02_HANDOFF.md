# NỐT 2.0 — M01 to M02 Handoff

**From:** `M01` (`M01_PARTIAL_PHYSICAL_BLOCKERS`)  
**To:** `M02` (Tauri 2 & Shared Rust Native Core Architecture)

## 1. Clean Legacy Reference Baselines
- **Windows Reference Branch:** `fix/not-2.0-m01-stabilization` (`db76bf4` + M01 docs commit)
- **Windows Reference Artifact:** `qa/packaged/not-2.0-m01-reference/windows/win-unpacked/NOT.exe` (`SHA-256: EA991351E63609E9C176FE4D64DA1B2C6EF03A7B346F2D8E2DD7D7D8507BB25E`)
- **Android Reference Branch:** `fix/not-2.0-m01-android-stabilization` (`d7cbdf4`)
- **Android Reference APK:** `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (`SHA-256: F914A78B7C293C692748D87286E2FD1ACF815CCAD2C1C83119062B315046D359`)
- **Protected Windows Stable `v1.2.0`:** `release/windows-v1.2.0` (`daf0901`) & `%APPDATA%\Lossless Player\library.db` (`80F939B38D0E8DB777CD4B18191B20687726C6A897E5F0321CCFBE6FA0F1BC91`) remain completely isolated and intact.

## 2. Invariants Carried Forward into M02+
1. Preserve `NotLibraryDatabase` v2 schema compatibility (`playlist_tracks` without `tracks(id)` FK + `track_uri` + `schemaVersion = 2` backup/restore).
2. Preserve dynamic stream endpoint resolution (`doremi-connect://<hostId>/<trackId>`) and `LanDirectProvider.refreshListenAddresses()` semantics in Tauri/Rust Host.
3. Preserve `src/shared/contracts/feature-gates.ts` gating contract (`NOT_CANDIDATE_FEATURE_FREEZE=1`) until Product Owner signs off on candidate scope.
4. Keep `native/` Rust core (`not-audio`, `not-core`, `not-windows`) as the shared foundation; decouple N-API bindings in M02/M03 rather than rewriting decoders.
5. Do not distribute `public/assets/aistudio/` until rights review (`STG0-09`) is resolved.

---

## M01-R11 Verification Addendum (2026-12-26)
- **Updated Android Reference (`637f740`)**: `qa/packaged/not-2.0-m01-reference/android/not-android-m01-reference-debug.apk` (`10,746,792 B`, `SHA-256: B6AF6DA76A9028E828D507664F4A095662BB7C83BE4C0FC8F021A341B044F429`), `90/90` TS tests PASS, Gradle unit tests PASS.
- **Performance Baseline Confirmed**: Windows `M01` (`745.5 ms` cold, `466.58 MiB` WS / `437.45 MiB` Priv @ 30s) and Android `M01` (`1148.5 ms` cold, `113,017 KB` PSS @ 30s) show zero regression vs pre-M01 baselines.
- **Gate Verdict**: `M01_R11_TECHNICAL_PASS_PHYSICAL_PENDING` — ready for M02 Tauri 2 POC upon Product Owner approval.
