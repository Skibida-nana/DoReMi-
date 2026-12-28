# NỐT 2.0 — M05-HOTFIX-01 Regression Matrix

| Group | Suite / Test | Result | Evidence |
|---|---|---|---|
| **A. Certificate Lifecycle** | `group_a_stale_ip_san_auto_renews_preserving_spki_and_host_id`, `group_a_corrupt_key_fails_closed_and_near_expiry_triggers_renewal` | **PASS** | `cargo test -p not-connect` |
| **B. Host Identity** | `group_b_c_d_qr_doremi_pair_v1_mdns_txt_and_no_duplicate_devices`, `NET-05`, `NET-14` | **PASS** | `not-connect` + Emulator E2E |
| **C. Reconnection** | `NET-03`, `NET-04`, `NET-06`, `NET-09`, `NET-13` (20×), `android_targeted_ts_tests` (`13/13`) | **PASS** | Emulator E2E + Android TS |
| **D. Security** | Strict SPKI/SAN verifier, `403 DEVICE_REVOKED`, `403 WAN_ACCESS_FROZEN`, Windows SDDL ACL, `exit 91` guard, zero Electron/Node/FFmpeg | **PASS** | `not-connect` + Benchmark Audit |
| **E. Playback & R12** | FLAC/ALAC + Range seek (`m05_host_integration` `2/2`), `tauri-m04` (`9/9`), `fix1-protected-parity` (`4/4`), `m05-hotfix01-alac-and-connect-parity` (`4/4`), `capture-visual-and-alac` (`6/6 ready: true`, `route: server` verified), Android Gradle `testDebugUnitTest` | **PASS** | Cargo + TS + Gradle + WebView2 |
