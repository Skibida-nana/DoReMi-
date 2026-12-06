# NRC-14 CCA — Final Owner Review & Runtime Decision Report

**Verdict:** `CCA_EXPERIMENTAL_CONNECT_PHYSICAL_UAT_REQUIRED`  
**Owner Decision Status:** `RUNTIME_MIGRATION_DECISION_PENDING`  
**Recommended Runtime Option:** **Runtime Option B — Hybrid Cross-Platform** (Retain Electron on Windows; share `not-core`/`not-audio` Rust crates, React UI, and Connect Protocol for future Android)

---

## A. Executive Summary
- **Selected CCA Experimental Architecture:** **Option C (Hybrid Rust Core + Node.js Connect Sidecar)**.
- **Implemented & Verified:** All 49 Connect renderer APIs + `lossless-media://remote-track` & `remote-artwork` are now live in `NOT NRC-14 CCA Experimental.exe` by reusing **21/21** production Connect services inside an isolated Node.js sidecar supervised by Rust `ConnectBridge` over private NDJSON stdio + authenticated loopback media proxy.
- **Key Empirical Finding (Benchmark):** Once Tauri includes the real Connect Node.js Sidecar (`34.72–72.88 MiB`), **Tauri CCA uses `299.00 MiB` Private Bytes / `488.84 MiB` Working Set (`9` processes) at Idle and `582.59 MiB` Private Bytes (`612.19 MiB` WS) when Host is active**, which is **heavier** than Electron NRC-12 (`280.04 MiB` Private Bytes / `404.86 MiB` WS, `4` processes) while still lacking Native WASAPI Exclusive and NỐT Mini.

## B. Product Owner Baseline Preserved
- **FIX4 Owner UAT:** `22 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN` preserved.
- **FIX5-R2 Owner UAT:** `22 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN` preserved (`NOT NRC-14 Tauri UAT FIX5 R2 Experimental.exe` SHA-256 `31877E145A31FBCFE84CE3568621F4D9056F1C51EDE9EBB4A57992EC28946BE8` verified intact).
- **Windows Stable (`v1.0.0`), Electron, Android (`PAUSED`), Converter (`DEFERRED`), `NRC_14M_NOT_STARTED`, `NRC_15_NOT_STARTED`:** All preserved untouched.

## C. Architecture & Reused Components
- **Rust (`qa/experiments/nrc14-tauri/src-tauri/src/`):** `connect_bridge.rs` (sidecar spawn with `CREATE_NO_WINDOW`, 256-bit `BCryptGenRandom` media token, 47-method allowlist in `connect_rpc`, bounded timeouts, graceful shutdown), `lib.rs` (`remote-track` / `remote-artwork` proxy), `library.rs` (`library_roots.enabled` compatibility).
- **Node.js Sidecar (`qa/experiments/nrc14-tauri/sidecar/connect-sidecar.ts` -> `connect-sidecar.cjs`):** Reuses `ConnectHostService`, `ConnectClientService`, `DeviceAuthService`, `HostIdentityService`, `LanDirectProvider`, `LanDiscoveryService`, `RemoteGatewayService`, `TailscaleFunnelProvider`, `SmartConnectionManager`, `RemotePlaybackBuffer`, `RemoteAlacStreamManager`, `HostPowerManager`, `HostResourceSampler`, `ConnectRepository` (`cca-connect.db` + `ATTACH` read-only `cca-library.db`).
- **Shared Contract (`src/shared/contracts/media-protocol.ts`):** Added `__TAURI_INTERNALS__` `http://lossless-media.localhost/` routing to `buildRemoteTrackMediaUrl` and `buildRemoteArtworkMediaUrl`.

## D. Architecture Options Comparison (CCA-03)
| Option | Reuse | Security | Complexity | Resource Cost | Verdict |
|---|---|---|---|---|---|
| **A — Rust Native Rewrite** | Low (rewrite ~12k LOC) | High regression risk | Very High | Lowest if complete | **Rejected** |
| **B — Pure Node Sidecar** | High | Proven | Medium | +Node process | **Superseded by C** |
| **C — Hybrid Rust + Node Sidecar** | **100% (21/21 modules)** | **100% Proven** | **Low–Medium** | **+34.7–72.9 MiB RAM, +95.5 MiB disk** | **Selected for CCA** |
| **D — Retain Electron** | **100% (Native)** | **100% Proven** | **Zero** | **280.04 MiB Idle (4 procs)** | **Recommended Production** |

## E. Cross-Runtime Compatibility & Security Evidence
| Host | Client | Pairing & TLS/SPKI | Library & Lyrics | FLAC 1:1 & Range 206/416 | ALAC WASM -> WAV | Revocation | Physical 2-Device |
|---|---|---|---|---|---|---|---|
| Tauri CCA | Tauri CCA | **PASS** (lab) | **PASS** (lab) | **PASS** (lab) | **PASS** (lab) | **PASS** (lab) | `PHYSICAL_UAT_REQUIRED` |
| Tauri CCA | Electron Ref | **PASS** (lab) | **PASS** (lab) | **PASS** (lab) | — | **PASS** | `PHYSICAL_UAT_REQUIRED` |
| Electron Ref | Tauri CCA | **PASS** (lab) | **PASS** (lab) | **PASS** (lab) | — | — | `PHYSICAL_UAT_REQUIRED` |
| Electron | Electron | **PASS** (reg) | **PASS** (reg) | **PASS** (reg) | **PASS** (reg) | **PASS** (reg) | `PHYSICAL_UAT_REQUIRED` |

- **Negative Security Verified:** Unauthenticated loopback media bridge requests (`403`), wrong SPKI pin (`HOST_IDENTITY_MISMATCH`), revoked device blocked (`ACCESS_REVOKED` / `401`/`403`), Host filesystem paths absent from `RemoteTrackDto`, unknown RPC rejected (`UNKNOWN_METHOD`), disallowed Rust RPC rejected (`FORBIDDEN_CONNECT_METHOD`).

## F. Whole-Process-Tree Resource Benchmark
| Workload | Electron NRC-12 | Tauri CCA (incl. Sidecar) | Difference | Comparable? |
|---|---:|---:|---|---|
| **Idle (Host STOPPED)** | `280.04 MiB` Priv / `404.86 MiB` WS (`4` procs) | **`299.00 MiB` Priv / `488.84 MiB` WS (`9` procs)** | **+18.96 MiB Priv / +83.98 MiB WS** | Yes (complete trees; Tauri lacks WASAPI/Mini) |
| **Host Active (Sidecar Active)** | — | **`582.59 MiB` Priv / `612.19 MiB` WS (`9` procs, Sidecar `72.88 MiB`)** | — | Tauri Sidecar adds `34.7–72.9 MiB` |
| **Package Size (Sidecar)** | Single Electron bundle | `13.44 MiB` EXE + `95.45 MiB` `node.exe` + deps = **`138.64 MiB`** | — | Self-contained |

## G. Packaged E2E & Regression Summary
- **Packaged WebView2 CDP E2E (`scripts/nrc14/e2e-cca-connect.mjs`):** `11/11` routes `crashed: false`, `0` exceptions, `0` console errors, `"chưa hỗ trợ"` placeholder removed, real Host `STANDBY` on port `59832`, Electron Client paired & connected, `STOPPED` cleanly, `0` residual processes after close.
- **Automated Regressions (Post-Final-Edit):**
  - `npm run lint` (`tsc --noEmit`): **PASS**
  - `npm run build` + `verify:build` + `docs:sync -- --check` + `codecs:verify` + `smoke:electron`: **PASS**
  - Native Rust (`cargo test`): **31 PASS / 0 FAIL / 3 ignored**
  - Tauri Rust (`cargo test`): **14 PASS / 0 FAIL**
  - Full Node (`npm test`, FFmpeg 9.1): **383 PASS / 0 FAIL / 11 SKIP** (`28.73s`, natural exit)
  - Full Electron (`npm run test:electron`, FFmpeg 9.1): **383 PASS / 0 FAIL / 11 SKIP** (`23.24s`, natural exit)

## H. Artifact & Launch Instructions
- **Executable:** `qa/packaged/nrc14-cca/NOT NRC-14 CCA Experimental.exe` (`SHA-256: 7A31E2BFEFD80D28A80FF153D005E59FD8A3F88C3F567A7ECAD5A4ACFFA68F05`)
- **Sidecar Bundle:** `qa/packaged/nrc14-cca/sidecar/connect-sidecar.cjs` (`SHA-256: B93C3D45075FD968599FFE5BB41BA3D6D6F7532BECEFFE476FD85CB625A0A332`) + `sidecar/node.exe` (`v26.13.1`, `SHA-256: F5109DC868EC38703AD8F305E0ACEECE717CB60D4889873F434017AF4E96CCCB`) + `sidecar/node_modules/`
- **Raw Evidence:** `qa/logs/nrc14-cca/packaged-e2e-and-benchmark.json`, `qa/logs/nrc14-cca/screenshots/`
- **Physical UAT Guide:** [`CCA_PHYSICAL_UAT_GUIDE.md`](./CCA_PHYSICAL_UAT_GUIDE.md)

## I. Remaining Blockers & Final Runtime Recommendation
- **Remaining Blockers:** Physical 2-machine LAN UAT, physical Remote HTTPS (Tailscale Funnel on separate network), physical Sleep/Resume, and 60-minute physical soak / 8 GB laptop hardware benchmark remain `PHYSICAL_UAT_REQUIRED`.
- **Final Recommendation (`RUNTIME_MIGRATION_DECISION_PENDING`):** **Recommend Runtime Option B — Hybrid Cross-Platform** (Retain Electron on Windows; keep `not-core`/`not-audio` Rust crates and Connect Protocol portable for future Android). Tauri + Node Sidecar successfully restores Connect in experimental mode, but its combined WebView2 + Sidecar memory footprint (`299.00 MiB` Idle, `9` processes) and `138.64 MiB` package size do not outperform Electron (`280.04 MiB`, `4` processes) on Windows.
