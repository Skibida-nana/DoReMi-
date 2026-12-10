# CCA-FIX-01 — Timeout, Watchdog & Process Lifecycle Report

## 1. Timeout & Watchdog Policy
| Layer | Mechanism | Deadline | Action on Expiry |
|---|---|---:|---|
| External Watchdog | `scripts/nrc14/run-cca-e2e.mjs` | `180,000 ms` | Logs timeout, kills child test process, exits `124` |
| E2E Step Runner | `runStep(id, name, deadlineMs)` | `15,000–30,000 ms` | Rejects step with `STEP_TIMEOUT(id)`, logs `FAIL`, triggers `finally` cleanup |
| Sidecar Startup | `spawnSidecar` `readyTimer` | `15,000 ms` | Rejects startup, triggers `shutdown()` |
| Sidecar RPC | `rpc(method, params, timeoutMs)` | `15,000 ms` | Removes pending entry, rejects with `RPC_TIMEOUT` |
| Sidecar Shutdown | `shutdown(timeoutMs)` | `5,000 ms` | Sends `shutdown` RPC; falls back to `SIGKILL` only after timeout |
| Rust `ConnectBridge` | `rx.recv_timeout(timeout)` | `15s` / `30s` | Cleans pending map, returns `SIDECAR_TIMEOUT` |

## 2. Repeatability & Fault-Injection Results
| Test Group | Duration | Exit | Result |
|---|---:|---:|---|
| Group A+C+D+E+F+G+H (12 steps) | `~400 ms` | Natural | **PASS** |
| Group H (Electron Host -> Tauri Client) | `~234 ms` | Natural | **PASS** |
| Group I (Malformed JSON, Crash mid-RPC, 10x Start/Stop) | `~385 ms` | Natural | **PASS** |
| 3x Consecutive Full Runs | `1334 / 1306 / 1326 ms` | `code=0` | **3/3 PASS** |
