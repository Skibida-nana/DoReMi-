# NỐT 2.0 — M05-HOTFIX-01 TLS Certificate Lifecycle Report

## 1. Startup & Runtime Inspection (`identity.rs`)
- Pure-Rust ASN.1 DER X.509 v3 inspector `inspect_certificate_pem()` extracts `notBefore`, `notAfter`, exact `spki_der`, `dns_sans`, and `ip_sans` (OID `2.5.29.17`).
- `evaluate_certificate_health()` validates:
  1. `key_pem` parses cleanly and matches `fingerprint_sha256` (fail-closed on corruption).
  2. `cert_pem` parses and `cert.spki_der == key_pair.public_key_der()`.
  3. `notBefore <= now < notAfter` and remaining lifetime `>= 30 days`.
  4. Validity span `<= 400 days` (flags legacy `1975..4096` certs for automatic renewal).
  5. DNS SANs include `localhost`, `doremi.local`, and `not-host.local`.
  6. IP SANs include `127.0.0.1`, `10.0.2.2`, and every active eligible LAN IPv4.

## 2. Safe Key-Preserving Renewal & Hot-Reload (`server.rs`)
- When any health check fails (e.g., DHCP IP `192.168.0.100 -> 192.168.0.103`), `issue_certificate_for_keypair()` signs a fresh 365-day (`now - 5m` to `now + 365d`) X.509 v3 certificate reusing the **exact existing ECDSA P-256 `KeyPair`**.
- `ConnectHostServer` stores `Arc<RwLock<TlsAcceptor>>` and swaps it atomically in `refresh_network_endpoints_inner()`, so zero inconsistent window exists and paired Android clients keep their SPKI pin without re-pairing.
- Keep-alive connections wrap `serve_connection` in `tokio::select!` with `shutdown_rx` for clean socket teardown on `stop()`.
