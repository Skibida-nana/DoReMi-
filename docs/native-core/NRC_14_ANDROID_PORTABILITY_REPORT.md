# NRC_14_ANDROID_PORTABILITY_REPORT.md — Future Android Reuse Analysis

**Workstream:** `NRC-14 — RFE`
**Status:** **ANDROID PAUSED — DO NOT MODIFY** (Research analysis only)

| Layer | Reuse Under Windows Electron (Hybrid Strategy) | Reuse Under Windows Tauri | Notes for Phone / Tablet / TV / Car (Android Auto / AAOS) |
| :--- | :--- | :--- | :--- |
| **Rust Core (`not-core`, `not-audio`)** | **100% Portable** (via `uniffi` / JNI on Android, `NAPI-RS` on Windows) | **100% Portable** | Symphonia decoder, RBJ DSP, `ResourcePolicyEngine`, `AdpoPolicyEngine`, `acra` are OS-neutral |
| **Windows Audio (`not-windows`)** | Windows WASAPI only | Windows WASAPI only | Android requires `oboe` / `AAudio` + `AudioFocus` + `MediaSession` |
| **UI (`src/renderer/src/**`)** | Desktop-first; Android Car/TV require native MediaBrowserService / Leanback / Car App Library | Tauri Mobile WebView struggles with Android Auto / AAOS templates & background `ForegroundService` playback | **Tauri is NOT automatically optimal for Android Car/TV**; a native Kotlin shell + shared Rust `not-audio`/`not-core` is stronger |
