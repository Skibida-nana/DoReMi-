# NỐT 2.0 — M01 Android Lifecycle & Native Media3 Report

**Workstream:** `M01-R05` (`STG0-08`, `STG0-13`)  
**Android Commit:** `9c2d1b0` (`fix/not-2.0-m01-android-stabilization`)

## 1. Root Causes & Fixes
1. **Network Wakelock (`NotPlaybackService.kt`)**: Added `.setWakeMode(C.WAKE_MODE_NETWORK)` to `ExoPlayer.Builder` so remote Host FLAC/ALAC streams do not drop Wi-Fi/network socket when the screen turns off.
2. **Notification Permission on Android 13+ (`MainActivity.kt`)**: Added `notificationPermissionLauncher` and one-shot `Manifest.permission.POST_NOTIFICATIONS` request on `Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU` in `onResume()` so Media3 playback notification controls are permitted on API 33+.
3. **Playback Position Persistence (`AndroidPlaybackCoordinator.kt`, `MainActivity.kt`)**:
   - Added `lastPeriodicSessionSaveMs` (`>= 5_000L` ms) throttled `saveSessionRestore(paused = false)` inside `tickerRunnable` while actively playing.
   - Added `isPlayingNow()` and invoked `coordinator.saveSessionRestore(paused = !coordinator.isPlayingNow())` in `MainActivity.onPause()` before `coordinator.onBackgrounded()`.

## 2. Verification
- Kotlin unit tests (`M01PlaybackAndLifecycleTest.kt`, `Rc11AudioAndPlaybackTest.kt`, `Rc13IntegrationTest.kt`): **PASS** via `.\gradlew.bat testDebugUnitTest --no-daemon`.
- Contract tests (`tests/m01-playback-lifecycle.test.ts`): **PASS (2/2)**.
- Emulator `NOT_Phone_QA` cold start, `dumpsys meminfo`, and `dumpsys gfxinfo`: **PASS** (`com.losslessplayer.android.debug`, `811 ms` median cold start, `121,384 KB` PSS).
- **Physical Owner UAT Still Required**: 30× physical screen lock/unlock cycles on Honor X9e Pro, Bluetooth/USB DAC route switching, and 2-hour physical soak test.
