# NỐT 2.0 — M05-HOTFIX-01 Benchmark Report

Measured on `qa/packaged/not-2.0-m05-hotfix01-connect-reliability/windows/not-2-m05-hotfix01.exe` (`docs/not-2.0/m05-hotfix01/evidence/m05-hotfix01-benchmark-audit.json` & `m05-hotfix01-emulator-e2e.json`):

| Metric | M05 Baseline | M05-HOTFIX-01 Measured | Delta / Status |
|---|---:|---:|---|
| Host Idle Working Set | `19.65 MB` | **`16.38 MB`** (`5.10 MB` Private) | Improved / PASS |
| Host Post-5×-Refresh Working Set | N/A | **`16.48 MB`** (`5.14 MB` Private) | `+0.10 MB`, 0 leak |
| Host Handles / Threads (Idle -> Post-Refresh) | N/A | `249` / `28` -> `249` / `28` | `0` leaked handles/threads |
| Live IP/SAN/TLS/mDNS Refresh Latency (5 runs) | N/A | **`186.68–250.20 ms`** (avg `211.76 ms`) | Fast event-driven reload |
| 20× Consecutive Reconnects (`NOT_Phone_QA`) | N/A | **`842 ms`** total (`~42.1 ms/cycle`) | `0` duplicate devices |
| 100× Play/Seek/Skip/Pause Ops (`NOT_Phone_QA`) | N/A | **`2662 ms`** | `0` Android ANR |
| NSIS Installer Size | `7.85 MiB` | **`7.91 MiB`** (`8,295,292 B`) | Pure-Rust, 0 Electron/Node |
| Standalone EXE Size | `21.78 MiB` | **`22.05 MiB`** (`23,120,384 B`) | Pure-Rust, 0 `addon.node` |
| Isolation Guard (`--data-dir` prod) | Exit `91` | **Exit `91`** | PASS |
