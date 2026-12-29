# NỐT 2.0 — M05–M06 Stress & End-to-End Report (R19)

- **Harness:** `scripts/m05-m06/run-m05-m06-android-e2e-and-visual.mjs`
- **Artifacts Tested:** Final `not-2-m05-m06-integrated.exe` + `not-android-m05-m06-integrated-debug.apk` on `NOT_Phone_QA` Android Emulator.

| Scenario | Scope | Result | Evidence |
|---|---|---|---|
| Pairing (`doremi-pair`) | Emulator → Rust Host (`127.0.0.1:48627`) | **PASS** | `status: "connected"` |
| Catalog Load | FLAC + ALAC fixture discovery | **PASS** | `total: 6`, `flacId: m05-fixture-3`, `alacId: m05-fixture-1` |
| `20×` Disconnect / Reconnect Stress | 20 consecutive cycles + simulated `online` bounce after explicit disconnect | **PASS** | `cycles: 20`, `zeroAutoReconnectAfterDisconnect: true`, `pairedDeviceCount: 1` (0 duplicates) |
| FLAC & ALAC Streaming + Range Seek | Media3 playback + seek (`1200ms`) + track switch | **PASS** | `flacPosMs: 1355`, `alacPosMs: 1257` |
| Live SAN Refresh | `REFRESH_NET:192.168.0.188` while connected & playing | **PASS** | `certSanIps: ["127.0.0.1", "10.0.2.2", "192.168.0.188"]` |
| `100×` Playback Ops Stress | 25 × (`seekTo`, `nextTrack`, `prevTrack`, `getPlaybackState`) | **PASS** | `ops: 100`, 0 crashes / ANRs |
| Focus Vinyl Lyrics/Visualizer Decoupling | Toggle lyrics ON during playback | **PASS** | `discW: 828 → 828`, `discTop: -210 → -210`, `specMounted: true → true`, `lyricsTop: 608` |
| Revoke During Active Session | `REVOKE:<deviceId>` via `host-control.cmd` | **PASS** | `status: "disconnected"`, `lastErrorCode: "AUTH_REVOKED"` |
| `NET-12` 24h Real Reconnect / 2h Soak / 30× Physical Lock/Unlock | Physical Honor X9e Pro + real LAN router | **NOT_RUN** (`PHYSICAL_PENDING`) | No physical phone / 24h window in automated session |
