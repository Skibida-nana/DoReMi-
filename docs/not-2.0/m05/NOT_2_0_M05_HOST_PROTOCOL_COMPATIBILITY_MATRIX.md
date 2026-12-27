# NỐT 2.0 — M05 Host Protocol Compatibility Matrix

| Route / Capability | Host V2 Legacy | M02 Rust POC | M05 `not-connect` Target | Android M01-R11 Consumer (`NotConnectClient.kt`) | Verification |
|---|---|---|---|---|---|
| `GET /api/v1/capabilities` | Yes | Yes | Yes (`remoteAccess: false`, `manualApproval`) | `probeHost()` | PASS (`m05-emulator-e2e.json`) |
| `POST /api/v1/enrollment/requests` | Yes | OneTime only | `OneTimeInvite` + `ManualApproval` (`202`), `429`, `409`, `410` | `enrollWithHost()` | PASS (`not-connect-tests.log`, `m05-emulator-e2e.json`) |
| `GET /api/v1/enrollment/requests/{id}` | Yes | Missing | Yes (`?pollToken=...`, salted hash check) | Polls every 1200ms up to 45s | PASS (`not-connect-tests.log`) |
| `POST /api/v1/auth/disconnect` | Yes | Yes | Yes | `disconnectHost()` | PASS (`not-connect` compile + route) |
| `POST /api/v1/auth/rotate-token` | Yes | Basic | Yes (60s grace window on previous token) | Token rotation | PASS (`not-connect-tests.log`) |
| `POST /api/v1/remote/provision` | Yes (WAN) | Stub | Frozen (`remoteEnabled: false`, `WAN_FEATURE_FROZEN`) | Fire-and-forget post-pair | PASS (`m05-benchmark-audit.json`) |
| `GET /api/v1/library/summary` | Yes | Fixture | `StorageCatalogProvider` (`not-storage`) | `readHostJson` | PASS (`not-connect-tests.log`) |
| `GET /api/v1/library/tracks` | Yes | Fixture | Paginated `offset`/`limit`/`q` + `fileSizeBytes` + `sourceRevision` | `listRemoteTracks` | PASS (`m05-emulator-e2e.json`) |
| `GET /api/v1/library/tracks/{id}` | Yes | Fixture | Yes | Track lookup | PASS (`not-connect-tests.log`) |
| `GET /api/v1/library/albums` | Yes | Fixture | `query_albums` | `listRemoteAlbums` | PASS (`not-connect` route) |
| `GET /api/v1/library/artists` | Yes | Fixture | `query_artists` | `listRemoteArtists` | PASS (`not-connect` route) |
| `GET /api/v1/library/tracks/{id}/artwork` | Yes | Missing | `not-storage::metadata` + 256-entry LRU | `artwork?size=` | PASS (`not-connect` route) |
| `GET /api/v1/library/tracks/{id}/lyrics` | Yes | Stub | `not-storage::get_track_lyrics` | `lyrics` | PASS (`not-connect` route) |
| `GET /api/v1/library/tracks/{id}/waveform` | Yes | Stub | `not-audio::compute_waveform_peaks(120)` + 256 LRU | `waveform` | PASS (`not-connect-tests.log`) |
| `POST /api/v1/playback/shuffle` & `recommendations` | Yes | Stub | Independent Host Shuffle over `CatalogProvider` | `requestHostShuffle` | PASS (`not-connect-tests.log`, `m05-emulator-e2e.json`) |
| `GET/HEAD /api/v1/stream/{id}` | Yes | Full file read | Chunked 64 KiB `200`/`206`/`416` + active revoke abort | Media3 `HttpsURLConnection` | PASS (`not-connect-tests.log`, `m05-emulator-e2e.json`) |
