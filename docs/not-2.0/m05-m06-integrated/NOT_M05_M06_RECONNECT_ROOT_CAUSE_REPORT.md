# NỐT 2.0 — M05–M06 Reconnect Root Cause & Resolution Report (R01)

## 1. Root Cause Analysis
Physical UAT on M05-HOTFIX-01 surfaced a reconnection loop when the user actively disconnected, returned to NỐT Connect, reconnected, played music, and switched screens. Root cause inspection identified five interacting defects:
1. **Missing Epoch Fencing & Single-Flight Coalescing (`android-api-shim.ts`):** `buildClientSnapshot()` had no `sessionEpoch` fence or single-flight coalescing. Concurrent `refreshSnapshots()` calls (from `ConnectPlaybackLifecycle`, `onNetworkChanged`, and screen mount) overlapped with `connectDisconnectClient()` and overwrote the disconnected state with stale `connected` snapshots.
2. **In-Flight `connectManualReconnect()` / Auth-Catch Race (caught by Codex Review):** `connectManualReconnect()` awaited `ensureConnectSessionLoaded()` and `connectListHosts()` before mutating `explicitlyDisconnected = false`, allowing a concurrent `disconnectClient()` to be undone. Similarly, `ensureConnectSessionLoaded()` could apply stale KV state after a disconnect.
3. **Unstable `updatedAt` Fallback (`android-api-shim.ts:214`):** Falling back to `new Date().toISOString()` on every snapshot poll caused `ConnectPlaybackLifecycle` (`connect-store.ts`) to re-trigger `syncUnifiedCatalog` on every refresh.
4. **Unguarded Playback & Lifecycle Refresh (`connect-store-core.ts`, `connect-store.ts`):** `ensureHostReadyForPlayback()` invoked `connectManualReconnect()` without checking `userDisconnected` / `explicitlyDisconnected`, and `ConnectPlaybackLifecycle` subscribed to `onNetworkChanged` / `online` / `offline` / 20s heartbeat even when disconnected.
5. **Noisy `NetworkCallback` (`MainActivity.kt`):** `onCapabilitiesChanged` fired repeatedly on Wi-Fi signal/link fluctuations without signature deduplication.

## 2. Implemented Fixes
- Monotonic `sessionEpoch` fencing + single-flight `inflightSnapshotPromise` + stable `updatedAt` in `g:/NOT-Android-Phone/src/renderer/src/utils/android-api-shim.ts`.
- `userDisconnected` state guard in `connect-store-core.ts` and `connect-store.ts` (`ConnectPlaybackLifecycle` skips all background refreshes when disconnected or `explicitlyDisconnected === true`).
- `lastNotifiedNetworkSignature` (`online/offline:networkHandle:transport`) in `MainActivity.kt` to suppress noisy RSSI-only callbacks while preserving real network handoffs.

## 3. Verification Evidence
- Failing reproduction test `tests/m05-hotfix02-reconnect-loop.test.ts` failed `4/4` before the fix and passed `4/4` after the fix.
- Emulator E2E (`m05-m06-android-e2e-and-stress.json`): `20×` consecutive disconnect/reconnect cycles PASS, `zeroAutoReconnectAfterDisconnect: true` across simulated `online` event, `pairedDeviceCount: 1` (0 duplicate devices).
