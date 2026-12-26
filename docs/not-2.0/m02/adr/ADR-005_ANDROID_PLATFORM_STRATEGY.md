# ADR-005: Android Phone Platform Strategy (Retain Kotlin + Media3 + Rust JNI)

- **Status:** Accepted
- **Date:** 2026-12-26
- **Gate:** G02

## 1. Context
As Windows migrates from Electron to Tauri 2 + Rust, we must confirm whether Android Phone should also switch to Tauri Mobile or remain on its proven **Kotlin + AndroidX Media3 (`1.5.1`) + Rust JNI (`libnot_core.so`) + Shared React UI** architecture (`G:\NOT-Android-Phone`, commit `637f740`).

## 2. Alternatives Considered
1. **Keep Kotlin + Media3 + Rust JNI (`not-android-jni`) + Shared React/TS UI** *(Chosen)* — share `not-audio` & `not-core` Rust crates and shared React/TS UI + Design System tokens with Windows Tauri 2 via platform API adapters.
2. **Migrate Android to Tauri 2 Mobile** — rejected; Tauri Mobile WebView lacks turnkey Media3 `MediaSessionService`, lock-screen notification controls, `WAKE_MODE_NETWORK`, Android Keystore AES-256-GCM SPKI storage, SAF `content://` MediaStore scanning, and custom Kotlin DSP `AudioProcessor` (`NotDspAudioProcessor.kt`). Rewriting those in Tauri Mobile plugins would introduce high regression risk with zero user benefit.

## 3. Evidence
- **M01-R11 Performance Baseline (`637f740`):** Android Debug cold start `1,148.5 ms`, steady `t=30s` PSS `113,017 KB` (zero leak), `90/90` TS tests PASS, Gradle unit tests PASS.
- **M02 Live Rust Host Interop (`m02-r06-android-rust-host-e2e.json`):** Unmodified Android M01-R11 APK (`637f740`) paired over TLS/SPKI, loaded catalog, streamed FLAC & ALAC via Media3 with HTTP `206` Range seek, silently reconnected after Rust Host restart, and failed closed on `403 ACCESS_REVOKED` with **0 lines of Android code changed**.
- **Shared Core Already Active:** `G:\NOT-Android-Phone\native\crates\not-android-jni` already compiles `not-core` + `not-audio` into `libnot_core.so` (`arm64-v8a`, `armeabi-v7a`, `x86_64`).

## 4. Decision
Retain **Kotlin + Media3 + Rust JNI + Shared React UI** for Android Phone. Share (1) Rust domain/audio crates (`not-core`, `not-audio`), (2) typed TypeScript API contracts (`PlatformApi`), (3) `/api/v1` Connect wire protocol, and (4) the M02 Design System tokens across Windows and Android.

## 5. Rationale
Preserves rock-solid Android background playback, lock-screen media controls, and Media3 streaming stability while reaping 100% of cross-platform Rust audio & UI design-system reuse.

## 6. Consequences
- **Positive:** Zero disruption to Android M01-R11 stabilization (`637f740`); faster delivery of M05/M06 UI & Connect improvements.
- **Trade-off:** Maintain two thin platform bridge layers (`tauri-adapter.ts` on Windows vs `android-api-shim.ts` + `MainActivity.kt` on Android), governed by shared TypeScript contract tests.

## 7. Migration Path (M05–M06)
- Sync `not-audio` / `not-core` `Cargo.lock` & ABI provenance across Windows and Android in M05.
- Fix M02-U01 P0 Android UI defects (Light Mode Now Playing contrast/fallback artwork, 6-row Library bloat, landscape Home MiniPlayer overlap, full `useI18n()` wiring, `>=48dp` touch targets) in M06 after Owner selects the Design Concept.

## 8. Risks
- **Contract Drift:** Mitigated by shared TypeScript contract schemas (`contracts.ts`) tested against both Windows Tauri commands and Android JS bridge.
- **Physical Device Pending (`STG0-16`):** Honor X9e Pro physical UAT (QR camera, 30× lock/unlock, real Wi-Fi mDNS/DHCP, 2h soak) remains pending Owner hardware testing.

## 9. Rollback Strategy
Android `fix/not-2.0-m01-android-stabilization` (`637f740`) and `checkpoint/android-rc14-hotfix2-wave1` (`9e097bd`) remain completely untouched.

## 10. Acceptance Criteria (M05–M06)
- Zero regression on Android cold start/PSS, 100% pass on Honor X9e Pro physical checklist, and verified Light/Dark Portrait/Landscape UI parity.
