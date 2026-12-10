# CCA-03 — Connect Architecture Options Report

**Workstream:** NRC-14 CCA  
**Objective:** Evaluate Options A, B, C, and Reference Option D using actual dependency evidence, security gates, and reuse principles before writing integration code.

---

## 1. Options Evaluated

### Option A — Tauri + Rust Native Connect (Full Rewrite)
- **Scope:** Reimplement Host HTTPS/TLS server, SPKI pinning, ECDSA P-256 cert gen, mDNS 5353, QR pairing + rate-limit/replay protection, `RemoteGatewayService`, `TailscaleFunnelProvider`, `SmartConnectionManager`, `RemotePlaybackBuffer`, and `RemoteAlacStreamManager` in Rust.
- **Assessment:** ~12,000+ lines of security-critical TypeScript would have to be rewritten and re-audited. High risk of subtle protocol/SPKI/range/handover regressions. Violates *"Reuse before rewriting"*.
- **Verdict:** **REJECTED** for experimental PoC.

### Option B — Tauri + Node.js Connect Sidecar (Pure Sidecar)
- **Scope:** Run `src/main/services/connect/*` inside an isolated Node.js process supervised by Tauri Rust over stdio NDJSON.
- **Assessment:** Reuses 100% of Connect services, but without defining Rust's boundary over local `library.db`, `lossless-media://` protocol, and local playback, it leaves data ownership ambiguous.
- **Verdict:** **SUPERSEDED BY OPTION C** (which is Option B with explicit Rust/Node responsibility boundaries).

### Option C — Hybrid Rust + Node.js Connect Sidecar (**SELECTED FOR EXPERIMENTAL POC**)
- **Rust (Tauri Core):**
  - Owns local playback (`audio.rs`, `not-audio`), Audio Analyzer (`analyzer_bridge.rs`), `library.db` (`library.rs`), `lossless-media` URI scheme handler, window/ADPO lifecycle, and **Sidecar Supervision** (spawn, readiness handshake, crash detection, graceful shutdown).
  - Mediates all renderer IPC (`tauri::command`) and proxies `remote-track` / `remote-artwork` via an authenticated loopback-only media bridge (`127.0.0.1:0` + per-session 256-bit `X-Not-Media-Bridge-Token`).
- **Node.js Connect Sidecar (`not-connect-sidecar`):**
  - Reuses 19/21 Connect modules **unchanged** and wraps the 2 Electron-touching modules (`host-power-manager.ts`, `resource-sampler.ts`) with runtime-neutral adapters.
  - Owns `connect.db` (`ConnectRepository`), `connect/secrets.json`, `connect/host-cert.json`, TLS 1.2+ Host, mDNS Discovery, Secure Pairing, `RemotePlaybackBuffer`, `RemoteAlacStreamManager`, `SmartConnectionManager`, and `TailscaleFunnelProvider`.
  - Queries Rust over bidirectional stdio NDJSON RPC for `library_roots`, `tracks`, `artwork`, and `lyrics` (zero dual-process SQLite contention).

### Reference Option D — Retain Electron (Mandatory Comparison)
- **Scope:** Keep Electron Main + Renderer + Utility Process (`not-windows` NAPI-RS).
- **Assessment:** Zero migration cost, 100% Connect & Native Audio parity, single Node/V8 runtime, no sidecar process overhead. Remains the benchmark baseline for the Final Runtime Decision Gate.

---

## 2. Weighted Architecture Scorecard (Pre-PoC Evidence)

| Criterion | Weight | Option A (Rust Rewrite) | Option B (Pure Sidecar) | Option C (Hybrid Rust + Node) | Option D (Retain Electron) |
|---|---:|---:|---:|---:|---:|
| Security & protocol correctness | 25% | 2/5 (rewrite risk) | 4/5 | **5/5** (100% proven TLS/SPKI/Auth) | **5/5** (baseline) |
| Existing feature reuse & reliability | 20% | 1/5 | 4/5 | **5/5** (reuses 21/21 Connect modules) | **5/5** |
| Functional parity | 20% | 2/5 | 4/5 | **5/5** (full Host/Client/Remote/ALAC) | **5/5** |
| Resource efficiency | 15% | 5/5 (projected) | 3/5 | **3/5** (adds Node sidecar RAM/disk) | **4/5** (single Node runtime) |
| Development & maintenance cost | 10% | 1/5 | 3/5 | **4/5** (thin bridge, 0 fork) | **5/5** |
| Cross-platform portability (Android) | 10% | 4/5 | 2/5 | **3/5** (protocol & `not-core` portable) | **3/5** |
| **Weighted Total** | **100%** | **2.25 / 5** | **3.65 / 5** | **4.45 / 5** | **4.65 / 5** |

---

## 3. Decision

1. **Selected Experimental Architecture for CCA-04 → CCA-15:** **Option C (Hybrid Rust Core + Node.js Connect Sidecar)**.
2. **Hard Rule:** This selection is strictly for **experimental evaluation** inside `qa/experiments/nrc14-tauri/`. Production migration remains `RUNTIME_MIGRATION_DECISION_PENDING`.
