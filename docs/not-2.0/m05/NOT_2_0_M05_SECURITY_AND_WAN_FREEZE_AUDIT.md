# NỐT 2.0 — M05 Security & WAN Freeze Audit

## 1. Isolation & Database Safety
- Negative test `not-2-m05-ecosystem.exe --data-dir="%APPDATA%\Lossless Player"` exited with code **`91`** (`isolationGuardExit91Pass: true`).
- Production `%APPDATA%\Lossless Player\library.db` SHA-256 verified unchanged: `DEDD2B33B47588B57135AED932D2DAD3A68CF8DD7323182019B1000B9C26CC19`.
- All 8 protected baseline hashes & Android `637f740` HEAD verified unchanged (`m05-benchmark-audit.json`).

## 2. WAN Feature-Freeze Enforcement
- `GET /api/v1/capabilities` returns `"remoteAccess": false`, `"supportedTransports": ["lan-direct"]`.
- `POST /api/v1/remote/provision` returns `"remoteEnabled": false, "reason": "WAN_FEATURE_FROZEN"`.
- `lan_only_middleware` calls `is_private_or_loopback(peer_ip)` and rejects public WAN IPs (`8.8.8.8`, `1.1.1.1`) fail-closed with `403 WAN_ACCESS_FROZEN` (verified in `not-connect-tests.log`).
- No Tailscale Funnel or public tunnel is started.
