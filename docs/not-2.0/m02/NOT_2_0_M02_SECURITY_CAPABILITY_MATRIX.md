# NỐT 2.0 M02 — Tauri 2 Security & Capability Matrix (M02-R04 / R07)

- **Target Configuration Audited:** `tauri-poc/src-tauri/tauri.conf.json`, `tauri-poc/src-tauri/capabilities/default.json`, `tauri-poc/src-tauri/src/{isolation,commands,host_poc}.rs`.
- **Security Posture:** Least-privilege Tauri 2 ACL Capabilities + Strict CSP + Backend Canonical Path Enforcement + Private-LAN-Only TLS/SPKI Host.

## 1. Capability & Permission Allowlist Matrix

| Window / Scope | Capability / Plugin | Allowed Permissions | Explicitly Denied / Not Installed | Risk Mitigated |
|---|---|---|---|---|
| `main` (`m02-poc-main-capability`) | `core` | `core:default`, `core:window:allow-{minimize,maximize,unmaximize,is-maximized,set-fullscreen,is-fullscreen,set-size,close,show,hide,set-focus}` | No `core:webview:allow-internal-toggle-devtools` in prod; no arbitrary window creation from JS | Prevents unauthorized window spoofing or privileged core calls |
| `main` | `tauri-plugin-dialog` | `dialog:allow-open` (user-initiated native OS file/folder picker only) | No `dialog:allow-save` wildcard; picked paths re-validated in Rust backend | Prevents silent filesystem traversal without OS user consent |
| `main` | `tauri-plugin-global-shortcut` | `global-shortcut:allow-is-registered` (actual key registration runs strictly in Rust `setup()`) | Frontend JS cannot register arbitrary keyloggers or system-wide shortcuts | Eliminates global keyboard capture from compromised webview |
| `main` | `tauri-plugin-single-instance` | Rust-only plugin hook (`setup()`) | No frontend invoke surface | Safely forwards external file args to existing instance |
| `main` | `tauri-plugin-fs` | **NOT INSTALLED / NOT PERMITTED** | Zero direct frontend filesystem read/write (`fs:*` absent) | Eliminates entire class of WebView XSS → arbitrary file exfiltration |
| `main` | `tauri-plugin-shell` | **NOT INSTALLED / NOT PERMITTED** | Zero `shell:allow-execute` / `shell:allow-open` | Eliminates arbitrary command execution (`RCE`) from WebView |
| `main` | Asset Protocol (`asset://`) | `enable: true`, `scope: ["$APPLOCALDATA/cache/**"]` | Cannot read `%APPDATA%\Lossless Player`, user home, or arbitrary drive roots | Confines WebView image loading strictly to isolated artwork cache |
| Remote URLs | External origins | **NONE** (`remote` capability omitted) | Zero remote web pages receive IPC privileges | Prevents remote-origin privilege escalation |

## 2. Content Security Policy (CSP) Verification

```text
default-src 'self';
connect-src 'self' ipc: http://ipc.localhost;
img-src 'self' data: blob: asset: http://asset.localhost;
style-src 'self' 'unsafe-inline';
font-src 'self' data:;
media-src 'none';
script-src 'self';
object-src 'none';
frame-ancestors 'none';
base-uri 'none';
form-action 'none';
```

- **`media-src 'none'`:** Cryptographically guarantees the WebView cannot bypass the Native Rust WASAPI Audio Engine using HTML `<audio>` or external media URLs.
- **`script-src 'self'` & `object-src 'none'`:** Blocks inline script injection, `eval`, and external CDNs.
- **`connect-src 'self' ipc: http://ipc.localhost`:** Blocks arbitrary outbound network fetches from the frontend renderer.

## 3. Backend Validation & Negative Security Test Results

| Control | Implementation | Verification Method & Result |
|---|---|---|
| **Profile Isolation Preflight Guard** | `isolation::assert_path_isolated()` canonicalizes + lexically resolves `..` and blocks `%APPDATA%\Lossless Player` & `release\v1.2.0` (exits `91` on startup violation) | Unit tests `rejects_production_electron_appdata_and_traversal` **PASS** + UI command `security_probe_isolation_guard` blocks `%APPDATA%\Lossless Player\library.db` |
| **Local Drive Guard (No UNC/SMB Escape)** | `not_windows_audio::track::open_local()` checks `GetDriveTypeW` (`2|3|5|6`) + `GetFinalPathNameByHandleW` | Rejects UNC/network shares (`SOURCE_NOT_LOCAL`) and missing paths (`SOURCE_IO`) |
| **Extension & Queue Bound Validation** | `commands::validate_audio_path()` enforces `.flac/.wav/.m4a/.alac`, queue size `1..=256`, finite non-negative seek, volume `[0.0, 1.0]` | Corrupt `.flac` & non-existent files fail closed (`CORRUPT_SOURCE` / `SOURCE_IO`), audio thread stays alive |
| **LAN Host Peer IP Filter** | `host_poc.rs` checks `is_private_or_loopback(peer_addr.ip())` BEFORE TLS handshake | Drops any public/WAN socket before TLS negotiation; zero WAN/tunnel opened |
| **TLS 1.2+ & SPKI Identity Pinning** | `rustls` (ring provider) + ECDSA P-256 cert (`doremi.local` SAN) + `SHA-256(DER SPKI)` | Verified end-to-end with Rust TLS client AND real Android M01-R11 `NotConnectClient.kt` SPKI pin check |
| **Fail-Closed Auth & Revocation** | Constant-time salted SHA-256 token verification; `revoke_device` clears hash + immediately returns `403 ACCESS_REVOKED` on catalog & stream; `stop()` aborts active keep-alive sockets | Integration test `full_rust_host_wire_protocol_pairing_range_seek_restart_and_revoke` **PASS** (caught & fixed keep-alive teardown hazard!) |
| **No Sensitive Secret Logging** | `RequestAuditEntry` records only `timestamp`, `method`, `path`, `status`, `device_id`, `range_header` | Zero Bearer tokens, zero invite secrets, zero token hashes logged in stdout/audit log |
