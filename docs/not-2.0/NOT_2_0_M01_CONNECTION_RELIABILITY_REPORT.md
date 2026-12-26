# NỐT 2.0 — M01 Connection Reliability & Reconnect Report

**Workstream:** `M01-R02` (`STG0-03`, `STG0-04`, `STG0-07`, `STG0-10`, `STG0-11`)  
**Windows Commit:** `f0cbfea` (`fix/not-2.0-m01-stabilization`)  
**Android Commit:** `b964f6b` (`fix/not-2.0-m01-android-stabilization`)

## 1. Root Causes Resolved
1. **Stale Queue Stream URLs (`STG0-03`)**: `player-store.ts` and `NotPlaybackService.kt` baked/opened static `https://<old-ip>/api/v1/stream/...` URLs without re-resolving the Host's current active transport/IP at playback open time.
2. **Stale Windows LAN Address Cache (`STG0-04`)**: `LanDirectProvider` cached `listenAddresses` only at `start()`; `HostService.reconcileOnSystemResumeInternal` did not refresh `listenAddresses` before mDNS re-advertisement, and `NotConnectClient.parseDoremiMdnsResponse` preferred `txtMap["addr"]` over the live UDP `senderIp`.
3. **Reconnect, Disconnect & Status Badge Latch (`STG0-07`, `STG0-10`, `STG0-11`)**:
   - `disconnectHost()` only called `host.baseUrl` (ignoring `remoteBaseUrl`/`remoteToken`).
   - `executeWithFailover()` threw `REMOTE_NOT_AUTHORIZED_OR_DISABLED` on LAN failure even in `auto` / `lan-direct` mode instead of `HOST_UNREACHABLE`.
   - `lanBack` probe used 5000ms timeout instead of `<=1000ms`.
   - `android-api-shim.ts` kept `activeConnectHostId` on `401`/`403` revocation, and `MobileConnectClientView.tsx` could latch `connected` state when `isConnected` became false.

## 2. Changes Implemented
- **Windows (`src/main/services/connect/lan-direct-provider.ts`, `host-service.ts`)**: Added `refreshListenAddresses(bindAddress)` to `LanDirectProvider` and wired it into `reconcileOnSystemResumeInternal()` prior to mDNS re-advertising.
- **Android (`NotConnectClient.kt`, `NotPlaybackService.kt`, `connect-store.ts`, `android-api-shim.ts`, `MobileConnectClientView.tsx`)**:
  - Added `NotConnectClient.resolveActiveStreamTarget(hostId, trackId)` and updated `NotPlaybackService.ConnectAwareDataSource.open` to dynamically resolve both `doremi-connect://` and existing `https://.../api/v1/stream/...` URIs at playback time.
  - Preserved `doremi-connect://` fallback in `connect-store.ts`.
  - Updated `disconnectHost()` to try active transport first (`1500ms` timeout) + fallback transport.
  - Bounded LAN return probe to `timeoutMs = 1000` and separated `HOST_UNREACHABLE` from `REMOTE_NOT_AUTHORIZED_OR_DISABLED`.
  - Preferred valid private `senderIp` in `parseDoremiMdnsResponse`.
  - Cleared `activeConnectHostId` on `401`/`403`/`REVOKED` with explicit `lastErrorCode`, and fixed `MobileConnectClientView.tsx` badge unlatching.

## 3. Verification & Residual Physical Scope
- Windows `tests/windows-host-v2-cross-platform.test.ts`: **PASS (3/3)**.
- Android `tests/m01-connect-reliability.test.ts`: **PASS (4/4)**; `gradlew.bat testDebugUnitTest`: **PASS**.
- **Physical Owner UAT Still Required**: Real router DHCP IP change, physical Honor X9e Pro QR camera scan, Wi-Fi <-> 4G/5G network switch, and true 24-hour reconnect stability.
