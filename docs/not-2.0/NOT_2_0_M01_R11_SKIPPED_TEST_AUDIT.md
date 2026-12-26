# NỐT 2.0 — M01-R11 Skipped Tests & Issue Reconciliation Audit

**Workstream:** `R11-G`  
**Logs Inspected:** `docs/not-2.0/logs/m01/win-npm-test.log` & `docs/not-2.0/logs/m01/win-test-electron.log` (`507 tests: 496 pass, 0 fail, 11 skipped` in BOTH suites).

## 1. Exact Inventory of All 11 Skipped Tests (Identical in Node & Electron)
| # | Test Name | Skip Reason | Env Dependency | Feature | Class | Equivalent Coverage | G01/M02 Impact |
|---|---|---|---|---|---|---|---|
| 1 | `Optional dependency behavior (QAAC CoreAudioToolbox.dll & FHG AAC enc_fhgaac.dll)` | `qaac64.exe not present in test paths` | Proprietary Apple/FHG DLLs | Codec Converter | Optional | `codecs:verify` + mocked codec tests | None (intentionally excluded) |
| 2 | `Native flac -> flac` | `Native encoder flac is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | FFmpeg FLAC test + Rust `symphonia` FLAC | None |
| 3 | `Native refalac -> alac` | `Native encoder refalac is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | `@mgz-dev/alac` + FFmpeg ALAC tests | None |
| 4 | `Native wavpack -> wv` | `Native encoder wavpack is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | Codec manager unit tests | None |
| 5 | `Native lame -> mp3` | `Native encoder lame is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | Codec manager unit tests | None |
| 6 | `Native opusenc -> opus` | `Native encoder opusenc is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | Codec manager unit tests | None |
| 7 | `Native oggenc -> ogg` | `Native encoder oggenc is not available/ready in configured pack` | foobar2000 Encoder Pack | Codec Converter | Optional | Codec manager unit tests | None |
| 8 | `Native Encoder Matrix (strict native-only CodecManager...)` | `No native encoders from foobar2000 Encoder Pack found` | foobar2000 Encoder Pack | Codec Converter | Optional | `verify-codecs.mjs` | None |
| 9 | `built IRO worker preserves pause, reports pressure, and releases native buffers` | `Set DOREMI_IRO_BACKEND_BUILD and DOREMI_IRO_BACKEND_FIXTURE` | Prebuilt IRO binary + fixture | Rust Audio IRO | Opt-in Harness | `cargo test --locked --workspace` + TS worker tests | Low (verified in M02 POC) |
| 10 | `built NALI worker applies versioned DSP and retires visualization at transport boundaries` | `Set DOREMI_NALI_BACKEND_BUILD and DOREMI_NALI_BACKEND_FIXTURE` | Prebuilt NALI binary + fixture | Rust Audio NALI | Opt-in Harness | `cargo test --locked --workspace` + TS worker tests | Low (verified in M02 POC) |
| 11 | `NRC-09 records native and existing parser parity on synthetic tagged media` | `Set NALI_METADATA_BENCH to the offline Rust metadata_bench executable` | `metadata_bench` binary | Native Metadata | Opt-in Harness | `music-metadata` + `cargo test` | None |

## 2. Reconciled Issue Counts (`STG0-01..16` + `M01-R11-PKG-001`)
- **Baseline Protection (`2`):** `STG0-01` (Windows Stable `v1.2.0`), `STG0-02` (Android `9e097bd`) — `PROTECTED_INTACT`.
- **Technical Fixes Verified (`12`):** `STG0-03`, `STG0-04`, `STG0-05`, `STG0-06`, `STG0-07`, `STG0-08`, `STG0-10`, `STG0-11`, `STG0-12`, `STG0-13`, `STG0-14`, `STG0-15` (`FIXED_VERIFIED` / `FIXED_AUTOMATED`, zero double-counting).
- **R11 Packaging Blocker (`1`):** `M01-R11-PKG-001` (`r11-temp-990af83` NTFS junction `dijkstrajs` omission) — `FIXED_VERIFIED` (and `M01 Reference` verified clean with `nm_count = 65`).
- **Compliance Pending Owner Decision (`1`):** `STG0-09` (`THIRD_PARTY_NOTICES.md` + `@mgz-dev/alac/NOTICE` fixed; `public/assets/aistudio/` remains `REVIEW_REQUIRED`).
- **Physical Hardware Pending (`1`):** `STG0-16` (Honor X9e Pro, USB DAC, QR camera, real router DHCP, 24h reconnect, 2h soak — `NOT_RUN / BLOCKED` due to `0` physical ADB devices attached).
