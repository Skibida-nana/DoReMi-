# NỐT 2.0 — M05 Android Integration Report

## 1. Baseline Preservation
- **Android Repo (`G:\NOT-Android-Phone`):** Unmodified at `637f740299bfe7c158b9f8958e4cd8f22403fc29` (`git diff` clean).
- **Packaged APK:** Unmodified M01-R11 APK (`SHA-256: B6AF6DA76A9028E828D507664F4A095662BB7C83BE4C0FC8F021A341B044F429`) staged in `qa/packaged/not-2.0-m05-ecosystem-reference/android/not-android-m01-reference-debug.apk`.
- **Media3 & Kotlin Shell:** Preserved intact; not rewritten to Tauri Mobile.

## 2. Verification
- **Android Gradle Unit Tests:** `.\gradlew.bat testDebugUnitTest --no-daemon` with JDK 17 (`C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot`) -> `BUILD SUCCESSFUL in 12s` (`docs/not-2.0/m05/evidence/android-unit-tests.log`).
- **Live Emulator E2E (`NOT_Phone_QA`):** Verified real APK pairing, SPKI pinning, catalog, Media3 FLAC/ALAC playback, `206` Range seek, Host-restart silent reconnect, and fail-closed revoke (`m05-emulator-e2e.json`).
- **Physical Honor X9e Pro:** `NOT_RUN / PHYSICAL_PENDING`.
