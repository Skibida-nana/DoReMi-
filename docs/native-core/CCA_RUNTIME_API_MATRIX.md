# CCA-01 — Connect Runtime API Matrix

**Scope:** All 49 renderer-facing Connect APIs in `src/preload/index.ts` (`47` invoke methods + `2` event subscriptions).  
**Status Legend:** `IMPLEMENTED` | `PARTIAL` | `STUB` | `UNSUPPORTED` | `NOT_TESTED` | `BLOCKED`

| API | Electron Implementation | Tauri Current (FIX5-R2) | Backend Dependency | Required Action | Evidence |
|---|---|---|---|---|---|
| `connectGetHostSnapshot` | `ConnectHostService.getSnapshot()` | `STUB` (static `STOPPED` placeholder) | Host state, config, identity, metrics | Wire to real Connect backend | `tauri-preload-shim.ts:409-478` |
| `connectStartHost` | `ConnectHostService.start()` | `UNSUPPORTED` (missing) | TLS server, identity, mDNS, DB | Implement via Connect bridge | `src/preload/index.ts:266` |
| `connectStopHost` | `ConnectHostService.stop()` | `UNSUPPORTED` (missing) | TLS server, mDNS, power blocker | Implement via Connect bridge | `src/preload/index.ts:267` |
| `connectUpdateHostConfig` | `ConnectHostService.updateConfig()` | `UNSUPPORTED` (missing) | `connect_host_config` SQLite | Implement via Connect bridge | `src/preload/index.ts:268` |
| `connectAddSharedSource` | `ConnectHostService.addSharedSource()` | `UNSUPPORTED` (missing) | `connect_shared_sources` + `library_roots` | Implement via Connect bridge | `src/preload/index.ts:270` |
| `connectRemoveSharedSource` | `ConnectHostService.removeSharedSource()` | `UNSUPPORTED` (missing) | `connect_shared_sources` | Implement via Connect bridge | `src/preload/index.ts:272` |
| `connectCreateInvitation` | `ConnectHostService.createInvitation()` | `UNSUPPORTED` (missing) | `DeviceAuthService` + `qrcode` | Implement via Connect bridge | `src/preload/index.ts:274` |
| `connectRevokeInvitation` | `ConnectHostService.revokeInvitation()` | `UNSUPPORTED` (missing) | `DeviceAuthService` | Implement via Connect bridge | `src/preload/index.ts:276` |
| `connectApproveEnrollment` | `ConnectHostService.approveEnrollment()` | `UNSUPPORTED` (missing) | `DeviceAuthService` + SQLite | Implement via Connect bridge | `src/preload/index.ts:277` |
| `connectRejectEnrollment` | `ConnectHostService.rejectEnrollment()` | `UNSUPPORTED` (missing) | `DeviceAuthService` | Implement via Connect bridge | `src/preload/index.ts:279` |
| `connectRenameDevice` | `ConnectHostService.renameDevice()` | `UNSUPPORTED` (missing) | `connect_authorized_devices` | Implement via Connect bridge | `src/preload/index.ts:281` |
| `connectDisconnectDevice` | `ConnectHostService.disconnectDevice()` | `UNSUPPORTED` (missing) | Active session revocation | Implement via Connect bridge | `src/preload/index.ts:283` |
| `connectRevokeDevice` | `ConnectHostService.revokeDevice()` | `UNSUPPORTED` (missing) | `DeviceAuthService` + active streams | Implement via Connect bridge | `src/preload/index.ts:285` |
| `connectRemoveDevice` | `ConnectHostService.removeDevice()` | `UNSUPPORTED` (missing) | `connect_authorized_devices` | Implement via Connect bridge | `src/preload/index.ts:287` |
| `connectSetDeviceRemoteAccess` | `ConnectHostService.setDeviceRemoteAccess()` | `UNSUPPORTED` (missing) | `connect_authorized_devices` | Implement via Connect bridge | `src/preload/index.ts:289` |
| `connectCheckRemoteProvider` | `ConnectHostService.checkRemoteProvider()` | `UNSUPPORTED` (missing) | `TailscaleFunnelProvider` | Implement via Connect bridge | `src/preload/index.ts:291` |
| `connectEnableRemoteAccess` | `ConnectHostService.enableRemoteAccess()` | `UNSUPPORTED` (missing) | `RemoteGatewayService` + Tailscale | Implement via Connect bridge | `src/preload/index.ts:293` |
| `connectDisableRemoteAccess` | `ConnectHostService.disableRemoteAccess()` | `UNSUPPORTED` (missing) | `RemoteGatewayService` + Tailscale | Implement via Connect bridge | `src/preload/index.ts:295` |
| `connectRotateHostIdentity` | `ConnectHostService.rotateIdentity()` | `UNSUPPORTED` (missing) | `HostIdentityService` + `secrets.json` | Implement via Connect bridge | `src/preload/index.ts:297` |
| `connectSetHostPowerPolicy` | `ConnectHostService.setPowerPolicy()` | `UNSUPPORTED` (missing) | `HostPowerManager` + OS adapter | Implement via Connect bridge | `src/preload/index.ts:298` |
| `connectGetHostResourceBreakdown` | `ConnectHostService.getResourceBreakdown()` | `UNSUPPORTED` (missing) | `HostResourceSampler` + OS metrics | Implement via Connect bridge | `src/preload/index.ts:301` |
| `onConnectHostStateChanged` | `ipcRenderer.on(CONNECT_HOST_STATE_CHANGED)` | `STUB` (`noopUnsub`) | Push event from backend | Wire Tauri event emission | `tauri-preload-shim.ts:504` |
| `connectGetClientSnapshot` | `ConnectClientService.getSnapshot()` | `STUB` (static `disconnected`) | Client state, enrollment, hosts | Wire to real Connect backend | `tauri-preload-shim.ts:479-503` |
| `connectDiscoverHosts` | `ConnectClientService.discoverHosts()` | `UNSUPPORTED` (missing) | `LanDiscoveryService` (UDP 5353) | Implement via Connect bridge | `src/preload/index.ts:314` |
| `connectProbeHost` | `ConnectClientService.probeHost()` | `UNSUPPORTED` (missing) | TLS + SPKI probe | Implement via Connect bridge | `src/preload/index.ts:316` |
| `connectEnrollWithHost` | `ConnectClientService.enrollWithHost()` | `UNSUPPORTED` (missing) | TLS + SPKI + Pairing + `secrets.json` | Implement via Connect bridge | `src/preload/index.ts:318` |
| `connectEnrollFromPairingPayload` | `ConnectClientService.enrollFromPairingPayload()` | `UNSUPPORTED` (missing) | QR payload parser + Enroll | Implement via Connect bridge | `src/preload/index.ts:320` |
| `connectToRememberedHost` | `ConnectClientService.connectToRememberedHost()` | `UNSUPPORTED` (missing) | `SmartConnectionManager` + TLS/HTTPS | Implement via Connect bridge | `src/preload/index.ts:322` |
| `connectSyncRemoteAccess` | `ConnectClientService.syncRemoteAccessOverLan()` | `UNSUPPORTED` (missing) | LAN TLS + `RemoteEndpointDescriptorV1` | Implement via Connect bridge | `src/preload/index.ts:335` |
| `connectSetPreferredTransport` | `ConnectClientService.setPreferredTransport()` | `UNSUPPORTED` (missing) | `ConnectRepository` | Implement via Connect bridge | `src/preload/index.ts:337` |
| `connectSetConnectionMode` | `ConnectClientService.setConnectionMode()` | `UNSUPPORTED` (missing) | `SmartConnectionManager` | Implement via Connect bridge | `src/preload/index.ts:339` |
| `connectManualReconnect` | `ConnectClientService.manualReconnect()` | `UNSUPPORTED` (missing) | `SmartConnectionManager` | Implement via Connect bridge | `src/preload/index.ts:343` |
| `connectNotifyNetworkHint` | `ConnectClientService.notifyNetworkHint()` | `UNSUPPORTED` (missing) | `NetworkChangeMonitor` | Implement via Connect bridge | `src/preload/index.ts:344` |
| `connectVerifyTrackSource` | `ConnectClientService.verifyTrackSourceConsistency()` | `UNSUPPORTED` (missing) | Authenticated `HEAD` + revision | Implement via Connect bridge | `src/preload/index.ts:346` |
| `connectRecordHandoverOutcome` | `ConnectClientService.recordHandoverPlaybackOutcome()` | `UNSUPPORTED` (missing) | `SmartConnectionManager` metrics | Implement via Connect bridge | `src/preload/index.ts:348` |
| `connectRotateHostToken` | `ConnectClientService.rotateActiveHostCredential()` | `UNSUPPORTED` (missing) | Token rotation + `secrets.json` | Implement via Connect bridge | `src/preload/index.ts:350` |
| `connectDisconnectClient` | `ConnectClientService.disconnect()` | `UNSUPPORTED` (missing) | Session teardown + buffer clear | Implement via Connect bridge | `src/preload/index.ts:351` |
| `connectRemoveRememberedHost` | `ConnectClientService.removeRememberedHost()` | `UNSUPPORTED` (missing) | `connect_remembered_hosts` + secrets | Implement via Connect bridge | `src/preload/index.ts:352` |
| `connectListRemoteTracks` | `ConnectClientService.listRemoteTracks()` | `UNSUPPORTED` (missing) | Paginated remote query | Implement via Connect bridge | `src/preload/index.ts:354` |
| `connectListRemoteAlbums` | `ConnectClientService.listRemoteAlbums()` | `UNSUPPORTED` (missing) | Paginated remote query | Implement via Connect bridge | `src/preload/index.ts:356` |
| `connectListRemoteArtists` | `ConnectClientService.listRemoteArtists()` | `UNSUPPORTED` (missing) | Paginated remote query | Implement via Connect bridge | `src/preload/index.ts:358` |
| `connectGetRemoteLyrics` | `ConnectClientService.getRemoteLyrics()` | `UNSUPPORTED` (missing) | Remote lyrics endpoint + cache | Implement via Connect bridge | `src/preload/index.ts:360` |
| `connectGetClientDiagnostics` | `ConnectClientService.getClientDiagnosticsSnapshot()` | `UNSUPPORTED` (missing) | Client diagnostics + buffer stats | Implement via Connect bridge | `src/preload/index.ts:362` |
| `connectSetPlaybackContext` | `ConnectClientService.setPlaybackContext()` | `UNSUPPORTED` (missing) | `RemotePlaybackBuffer` + warmup | Implement via Connect bridge | `src/preload/index.ts:364` |
| `onConnectClientStateChanged` | `ipcRenderer.on(CONNECT_CLIENT_STATE_CHANGED)` | `STUB` (`noopUnsub`) | Push event from backend | Wire Tauri event emission | `tauri-preload-shim.ts:505` |
| `lossless-media://remote-track` | `resolveRemoteTrackMediaResponse()` | `UNSUPPORTED` | `RemotePlaybackBuffer` + ALAC WASM + FLAC | Proxy via Tauri custom protocol | `audio-protocol.ts:66` |
| `lossless-media://remote-artwork` | `resolveRemoteArtworkMediaResponse()` | `UNSUPPORTED` | Authenticated remote artwork fetch | Proxy via Tauri custom protocol | `audio-protocol.ts:69` |
