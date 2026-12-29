# NỐT 2.0 — M05–M06 Performance Benchmark Report (R18)

Measured on the final packaged artifact `not-2-m05-m06-integrated.exe` (`23,129,088` bytes) in an isolated profile vs M01 Electron Reference (`437.45 MiB` idle private / `466.58 MiB` idle working set) and M05-HOTFIX-01 (`54.7 MB` main WS / `432.6 MB` tree WS).

| Metric | Windows M01 Electron | M05-HOTFIX-01 Tauri | M05–M06 Integrated Tauri | Delta vs M05-HOTFIX-01 |
|---|---:|---:|---:|---|
| Main Process Idle Working Set | 466.58 MiB (total) | 54.7 MB | **51.66 MB** | **-5.6% (improved)** |
| Main Process Idle Private Memory | 437.45 MiB (total) | — | **10.08 MB** | — |
| Total Process Tree Idle Working Set (incl. WebView2) | 466.58 MiB | 432.6 MB | **460.86 MB** | +6.5% (within `<10%` threshold) |
| Total Process Tree Idle Private Memory (incl. WebView2) | 437.45 MiB | — | **331.71 MB** | **-24.2% vs Electron M01** |
| Playback Process Tree Working Set (ALAC) | — | — | **510.02 MB** (Main 43.3 MB) | Measured baseline |
| Cold Start to `render-ready` (first run + migrate) | 745.5 ms (Electron shell) | — | **2,228 ms** (incl. `--migrate-m00` + WebView2 cold init) | Scope includes M00 migration |
| Warm Start to `render-ready` | — | — | **2,049 ms** | Measured |
| Headless Rust Host Startup | — | 210 ms | **214 ms** | +1.9% (within `<10%`) |
| Headless Rust Host Working Set / Private | — | 16.4 MB / 5.1 MB | **16.36 MB / 5.11 MB** | Parity (`0%` regression) |

- **Note on Functional Scope:** Tauri measurements include full WebView2 multi-process tree (`7` processes); main Rust binary uses only `51.66 MB` WS / `10.08 MB` Private idle and `16.36 MB` WS headless Host.
- **Physical Battery / Thermal Soak:** `NOT_RUN` (no physical Honor X9e Pro attached).
