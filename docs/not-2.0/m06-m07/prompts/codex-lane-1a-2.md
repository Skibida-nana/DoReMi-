You are the Core Engineering Lead (Codex) working in ANTIGRAVITY_CODEX_COLLABORATIVE mode on NOT 2.0 M06 Final Stabilization (Android P0 Touch Freeze & Playback Position Rewind).

STRICT FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\AndroidPlaybackCoordinator.kt
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\MainActivity.kt
- G:\NOT-Android-Phone\src\renderer\src\stores\player-store.ts
- G:\NOT-Android-Phone\src\renderer\src\utils\android-diagnostics.ts (create)
- G:\NOT-Android-Phone\tests\android-playback-authority-ux04.test.ts (create)
- G:\NOT-Android-Phone\android\app\src\test\java\com\losslessplayer\android\AndroidPlaybackAuthorityTest.kt (create)

DO NOT touch UI `.tsx` pages/components (Antigravity owns those and will consume your diagnostics/guards via handoff).

TASKS:
1. UX-04 — Playback Position Rewind on UI Interaction (P0):
   - Audit `AndroidPlaybackCoordinator.kt` and `player-store.ts`.
   - Enforce Single Playback Authority + monotonic ordering:
     - In `AndroidPlaybackCoordinator.kt`: add monotonic `stateSeq: Long`, `trackGeneration: Long` (increment on `loadAndPlayIndex` / `playQueue` / track change), and `seekEpoch: Long` (increment on explicit `seekTo` and previous<3s restart), plus `lastEventReason: String` in emitted JSON (`notifyState`).
     - Ensure `saveSessionRestore`, `restoreSessionPausedIfEmpty`, `setSpectrumActive`, and `appLifecycle` NEVER rewind or re-seek an active player.
   - In `player-store.ts`:
     - Update `acceptAndroidPlaybackState` to reject stale out-of-order snapshots (`stateSeq < lastAcceptedStateSeq`, `trackGeneration < activeTrackGeneration`, `seekEpoch < activeSeekEpoch`).
     - Track explicit `seek()` pending window (`pendingSeekEpoch` / timestamp): do NOT allow passive telemetry ticks from before the seek to overwrite `currentTimeSeconds` back to the old position!
     - Ensure no UI read/subscription path can trigger unintended `seek()` or `restoreSession()`.

2. UX-03 — Intermittent Touch Freeze Instrumentation & Bridge Hygiene (P0):
   - Audit `MainActivity.kt` WebView touch/back/bridge dispatch and `postHostEvent` for main-thread blocking, listener leaks, or bridge congestion. Fix any real root cause found in `MainActivity.kt` / `AndroidPlaybackCoordinator.kt`.
   - Create `src/renderer/src/utils/android-diagnostics.ts` with a bounded ring-buffer (`recordTouchDiag`, `recordBridgeDiag`, `recordLongTaskDiag`, `getAndroidDiagnosticsSnapshot`, max 200 entries, zero tokens/secrets) so UI gesture/sheet layers can trace touch start/move/end/cancel, gesture owner, modal state, playback stateSeq, and long tasks > 50ms.

3. Automated Tests:
   - Create `tests/android-playback-authority-ux04.test.ts` testing monotonic `stateSeq` / `trackGeneration` / `seekEpoch` rejection of stale snapshots and pre-seek rewind protection (using pure exported helper/filter functions so Node `tsx --test` runs cleanly without `Audio` or `window` errors!).
   - Create `android/app/src/test/java/com/losslessplayer/android/AndroidPlaybackAuthorityTest.kt` testing coordinator sequence/generation invariants.

Run `npx tsx --test tests/android-playback-authority-ux04.test.ts` and `npm run typecheck` in `G:\NOT-Android-Phone`, and `.\gradlew.bat testDebugUnitTest` in `G:\NOT-Android-Phone\android` (if Gradle runs cleanly). Report exact findings, root causes, and test results.
