# NỐT 2.0 — M05 Performance & Resource Benchmark

Measured on packaged `qa/packaged/not-2.0-m05-ecosystem-reference/windows/not-2-m05-ecosystem.exe` via `scripts/m05/run-m05-benchmark-and-audit.mjs` (`docs/not-2.0/m05/evidence/m05-benchmark-audit.json`):

| Metric | Measured Value | Target / Guard | Status |
|---|---|---|---|
| Host Idle WorkingSet (RSS) | **19.65 MB** | `< 80 MB` | PASS |
| Host Active Streaming RSS | **20.59 MB** | Bounded (`64 KiB` chunks) | PASS |
| Loopback TLS Streaming Throughput | **39.41 MB/s** (`1,287,240 bytes` over 10 streams) | Zero stalling | PASS |
| NSIS Setup Installer Size | **7.85 MiB** | Pure-Rust, zero Node/Electron | PASS |
| Isolation Guard (`--data-dir` prod) | **Exit 91** | Zero writes to `%APPDATA%\Lossless Player` | PASS |
