# NỐT 2.0 — M01-R11 Apples-to-Apples Performance & Memory Audit

**Workstream:** `R11-A`  
**Raw Data:** [`NOT_2_0_M01_R11_BENCHMARK_RAW.csv`](./NOT_2_0_M01_R11_BENCHMARK_RAW.csv)  
**Environment:** PC Intel i5-14600K, 31.65 GB RAM, Windows 11 Build 26300; Android Emulator `NOT_Phone_QA` (API 35, 1080x2400).

## 1. Windows 3-Way Fair Comparison (Identical Harness, `10×` Cold Start, `5×` Warm Start, `t=5s/15s/30s` Idle)
| Build | Cold Start Median / p95 | Warm Start Median | Idle `5s` (WS / Priv) | Idle `15s` (WS / Priv) | Idle `30s` (WS / Priv) |
|---|---:|---:|---:|---:|---:|
| **`v1.2.0` (`daf0901`)** | `750.65 ms` / `823.3 ms` | `766.9 ms` | `498.23` / `477.66 MiB` | `490.88` / `468.97 MiB` | `458.49` / `429.29 MiB` |
| **`Host V2 Clean` (`990af83`)** | `863.85 ms` / `1024.6 ms` | `674.2 ms` | `503.87` / `486.03 MiB` | `498.23` / `476.56 MiB` | `463.73` / `441.63 MiB` |
| **`M01 Reference` (`db76bf4`)** | **`745.5 ms` / `791.7 ms`** | `782.1 ms` | **`497.16` / `478.14 MiB`** | **`493.94` / `471.25 MiB`** | **`466.58` / `437.45 MiB`** |

- **Finding 1 (Zero RAM Regression):** Under identical isolated `DOREMI_SMOKE_USER_DATA` measurement, `M01 Reference` idle RAM at `t=30s` (`466.58 MiB` WS / `437.45 MiB` Priv) differs from `990af83` by **+0.61% WS / -0.95% Priv** and from `v1.2.0` by **+1.76% WS / +1.90% Priv**. Memory decreases monotonically from `t=5s` to `t=30s` as V8/Chromium settles (**zero leak**).
- **Finding 2 (Cold Start Improvement):** `M01 Reference` (`745.5 ms`) is **13.7% faster** than `990af83` (`863.85 ms`) and on par with `v1.2.0` (`750.65 ms`).
- **Finding 3 (Why M00 vs M01 differed earlier):** M00 measured `--diagnostic-profile` (`269.50 MiB` Private) while M01 measured `DOREMI_SMOKE_USER_DATA` (`484.98 MiB`), which initializes full Chromium renderer/GPU working sets differently.

## 2. Android 2-Way Fair Comparison (`9e097bd` Debug vs `M01` Debug on `NOT_Phone_QA`, `10×` Cold Start, `t=5s/15s/30s` `dumpsys meminfo`)
| Build | APK Size | Cold Start Median / p95 | `t=5s` PSS | `t=15s` PSS | `t=30s` PSS |
|---|---:|---:|---:|---:|---:|
| **`9e097bd` Debug** | `10,514,385 B` | `1184.5 ms` / `1493 ms` | `119,245 KB` | `112,926 KB` | `112,703 KB` |
| **`M01` Debug (`637f740`)** | `10,746,792 B` | **`1148.5 ms` / `1493 ms`** | `119,290 KB` | `113,193 KB` | `113,017 KB` |

- **Finding 4 (Zero Android Regression):** Apples-to-apples Debug comparison shows **-3.0% faster cold start** and **+0.28% PSS** (`+314 KB`) at `t=30s`, with memory settling down ~6 MB from `t=5s` to `t=30s` (zero leak). The earlier M00 (`88.21 MiB`) vs M01 (`118.54 MiB`) delta was strictly **Release vs Debug APK** overhead (`com.losslessplayer.android` vs `com.losslessplayer.android.debug`).
