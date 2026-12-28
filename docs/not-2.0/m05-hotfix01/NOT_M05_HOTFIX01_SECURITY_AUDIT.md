# NỐT 2.0 — M05-HOTFIX-01 Security Audit

1. **TLS & Pinning Integrity:** Zero `TrustAllCertificates`, zero always-true `HostnameVerifier`. Strict ECDSA P-256 SPKI SHA-256 pinning and certificate validity checks enforced on both `NotConnectClient` and `NotPlaybackService` Media3 streaming.
2. **Fail-Closed Key & Revocation Handling:** Corrupt `key_pem` or SPKI mismatch returns `IdentityError::CorruptKey` instead of silently regenerating identity. Revoked devices receive `403 DEVICE_REVOKED`, active streams abort immediately via `ActiveStreamRegistry`, and Android never auto-re-enrolls.
3. **Private Key Protection:** `save_identity()` applies Windows SDDL owner-only ACL (`D:P(A;;FA;;;OW)(A;;FA;;;SY)`) to `host-identity.json` via `SetNamedSecurityInfoW`.
4. **WAN Freeze & LAN Admission:** `lan_only_middleware` (`is_private_or_loopback`) rejects all public WAN IPs (`403 WAN_ACCESS_FROZEN`); `remoteAccess: false` in `/api/v1/capabilities`; `BuildConfig.CANDIDATE_FEATURE_FREEZE` gates Android remote provisioning.
5. **Runtime & DB Isolation:** Packaged `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/` contains `0` Electron, `0` Node.js, `0` `.node` N-API addons, and `0` FFmpeg binaries. Preflight isolation guard (`--data-dir "%APPDATA%\Lossless Player"`) exited with code `91`.
6. **Zero Secret Leakage:** Status DTOs, audit entries, and all M05-HOTFIX-01 logs/reports contain zero private keys, zero Bearer tokens, and zero active invite codes.
