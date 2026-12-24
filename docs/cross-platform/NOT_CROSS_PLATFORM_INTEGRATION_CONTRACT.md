# NỐT Cross-Platform Integration Contract (`v2.0`)

- **Status:** Frozen for Windows Host Candidate & Android Client RC13 (`1.0.0-rc.13` / `10113`)
- **Backward Compatibility:** Strictly additive on top of Windows Stable `v1.2.0` (`apiVersion: 1`)

## 1. Capability Discovery (`GET /api/v1/capabilities`)
Windows Host `v1.2.0` returns `{ hostId, hostDisplayName, protocolVersion: 1 }`.
Contract `v2.0` adds optional fields:
```json
{
  "hostId": "uuid",
  "hostDisplayName": "string",
  "protocolVersion": 1,
  "apiVersion": 2,
  "features": {
    "hostShuffle": true,
    "hostRecommendation": true,
    "persistentDeviceIdentity": true,
    "remoteAccess": true
  }
}
```
Android Client treats missing `apiVersion` / `features` as `apiVersion = 1` (`v1.2.0`) with all `features = false`, using client-side fallback without errors.

## 2. Persistent Device Identity & Idempotent Enrollment (`POST /api/v1/enrollment/requests`)
- **Client Identity:** Android generates one UUID v4 `clientInstallationId` on first run and persists it in `filesDir/connect_install_id`. It never changes across app restarts, disconnects, IP changes, LAN↔Remote transitions, or APK upgrades.
- **Request:**
```json
{
  "inviteCode": "XXXX-XXXX-XXXX",
  "deviceName": "NỐT Android Phone",
  "platform": "android",
  "clientNonce": "32-hex-chars",
  "clientInstallationId": "uuid-v4"
}
```
- **Host Registry Contract (Codex):** Host keys Android installations by `(clientInstallationId, deviceToken)` (updating `lastSeen`, `remoteAddress`, `onlineStatus`, and revoking superseded tokens for the same `clientInstallationId` rather than creating duplicate device rows). `v1.2.0` Hosts ignore unknown `clientInstallationId` safely.

## 3. Connection Lifecycle & Endpoint Selection (`NET-01`, `NET-02`)
- **Pair:** First-time enrollment with invite code.
- **Connect / Reconnect:** Restores saved `PairedHost` + Bearer token from Keystore AES-256-GCM (`connect_hosts.enc`) + session KV (`not_connect_session_v1`) without re-enrolling or requiring a new invite code.
- **Disconnect:** Calls `POST /api/v1/auth/disconnect`, marks `explicitlyDisconnected = true`, and **preserves** saved host credentials & `clientInstallationId` for 1-tap Reconnect.
- **Forget Server:** Calls `connectRemoveHost(hostId)` and deletes saved credentials.
- **LAN vs Remote Endpoint Selection:**
  - LAN (`https://<lan-ip>:<port>`, SPKI-pinned) is always independent of Remote (`POST /api/v1/remote/provision` runs asynchronously).
  - Remote HTTPS (`https://*.ts.net`, system CA TLS + `remoteToken`) is used only when `remoteAccessEnabled == true` and either user selects `remote-https` or LAN probe fails in `auto` mode.
  - When `activeTransport == "remote-https"` in `auto` mode, a fast `1000ms` LAN probe restores `lan-direct` automatically once back on home Wi-Fi.

## 4. Host-Side Shuffle (`POST /api/v1/playback/shuffle`)
- **Request:** `{ requestId?, scope: "library"|"album"|"artist"|"playlist"|"genre"|"search"|"favorites", contextId?, seedTrackId?, recentTrackIds?: string[], excludeTrackIds?: string[], idFormat?: "raw"|"composite", limit: number }` (`requestId` defaults to a server-generated UUID if omitted; non-UUID local IDs in `recentTrackIds`/`excludeTrackIds` are safely ignored).
- **Response (`200`):** `{ requestId, sourceId, trackIds: string[], rawTrackIds: string[], items?: TrackRecord[], apiVersion: 2 }` (`trackIds` returns `remote::<hostId>::<uuid>` for `android` or `remote::`-prefixed callers unless `idFormat: "raw"`, while `rawTrackIds` always carries canonical Host UUIDs).
- **Client Isolation:** Strictly read-only proposal for the requesting client; never mutates Host local playback or other clients' queues.
- **Fallback:** HTTP `404`/`405`/`501` or timeout returns `UNSUPPORTED_CAPABILITY` -> Android falls back to `smartShuffleItems` on cached catalog.

## 5. Host-Side Recommendation (`POST /api/v1/playback/recommendations`)
- **Request:** `{ requestId?, seedTrackId, scope, contextId?, recentTrackIds?: string[], excludeTrackIds?: string[], shuffleEnabled?: boolean, idFormat?: "raw"|"composite", limit: number }`
- **Response (`200`):** `{ requestId, sourceId, trackIds: string[], rawTrackIds: string[], items?: TrackRecord[], apiVersion: 2 }`
- **Stale Guard & Queue Ownership:** Client tags every request with `playRequestGeneration` and discards stale responses. User-queued tracks always take priority over recommendations.
- **Fallback:** On `v1.2.0` Hosts or error, Android calls `resolveAutoContinuePlan()` scoped strictly to the same Server `sourceId` (never mixing Local tracks).
