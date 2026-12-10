# NRC_14_CONNECT_AND_SECURITY_FEASIBILITY.md — Connect, Media Protocol & Security Audit

**Workstream:** `NRC-14 — RFE`

## 1. Security Boundary Comparison

| Security Control | Electron (`v1.0.0` / `NRC-12`) | Tauri v2 (`WebView2 158`) | Risk / Notes |
| :--- | :--- | :--- | :--- |
| **Renderer Isolation** | `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` | Capability ACLs (`capabilities/default.json`) + CSP | Equivalent *only if* Tauri avoids blanket `fs:*` / `shell:*` |
| **Native Audio Fault Containment** | **OS Utility Process** (`nrc04-worker`) isolates Rust/WASAPI panics & driver faults from Main/UI | **In-process Rust** shares process with Tauri backend (unless separate `AudioWorker` exe is spawned) | **Regression in Tauri Option A** unless Option B worker process is kept |
| **Connect TLS SPKI Pinning & Pairing** | Node `https.Agent` (`checkServerIdentity` + SPKI SHA-256), `ScopedHttpsAgentPool`, `TailscaleFunnelProvider` | Requires Rust `rustls` custom `ServerCertVerifier` + HTTP server (`hyper`/`axum`) + `RemotePlaybackBuffer` port | **CRITICAL** complexity; zero parity in Tauri PoC |
| **Custom Media Protocol** | `lossless-media://` with UUID validation + HTTP `206` Range | `register_asynchronous_uri_scheme_protocol` | Achievable in Rust (`~250` LOC) for local files |

## 2. Connect PoC Decision (`Option C — Feasibility Only`)

- Full Connect (`Host`, `Client`, `Pairing QR`, `TLS SPKI`, `Tailscale Funnel`, `RemoteAlacStreamManager`, `Handover`) is **UNSUPPORTED** in the NRC-14 Tauri PoC and is honestly recorded as a major feature gap rather than rewritten or mocked.
- Reusing it via a **Scoped Node Sidecar** adds `~45–65 MB` disk + `~35–55 MiB` Private Bytes, eliminating most Tauri RAM savings when Connect is active.
