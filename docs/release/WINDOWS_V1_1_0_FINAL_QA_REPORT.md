# NỐT — WINDOWS v1.1.0 FINAL QA REPORT

## A. Executive Summary
- **Current Source State:** `feature/nrc-windows-native-core` (`HEAD: 081b8c901946f1266797a1a7acf5c2fae0113aa3` + uncommitted UXR/FIX1/BIA/NRC-15B changes, Feature Freeze Active).
- **Current Checkpoint:** `UXR_FIX1_FINAL_PACKAGED_UAT_READY`
- **Product Owner Integrated UAT:** **50 PASS / 0 FAIL / 0 N/A / 0 NOT_RUN** (`UXR_FIX1_PRODUCT_OWNER_UAT_PASS`).
- **Final Automated QA Result:** Full Node **404 PASS / 0 FAIL / 14 SKIP** (`33.17s`), Full Electron **404 PASS / 0 FAIL / 14 SKIP** (`22.59s`), FFmpeg Transition **9 PASS / 0 FAIL**, `lint` / `build` / `nrc04` / `docs:sync` / `codecs:verify` / `smoke:electron` / Packaged `NOT.exe` smoke **PASS**.
- **Remaining Blockers:** Remaining 25-item Final Packaged Physical UAT (`NOT_RUN`).
- **Release Readiness:** `UXR_FIX1_FINAL_PACKAGED_UAT_READY` (awaiting Product Owner Final Packaged Physical UAT before `WINDOWS_V1_1_0_STABLE_RELEASE_READY`).

## B. Product Owner Acceptance (`UXR-FIX1` Integrated UAT)
| Group | PASS | FAIL | NOT_RUN |
|---|---:|---:|---:|
| A — Unified Playback | 10 | 0 | 0 |
| B — Startup | 6 | 0 | 0 |
| C — Client Library | 12 | 0 | 0 |
| D — Intelligent Transition | 13 | 0 | 0 |
| E — Stability | 9 | 0 | 0 |
| **Total** | **50** | **0** | **0** |

## C. Final Automated Validation
| Suite | PASS | FAIL | SKIP | BLOCKED | Duration |
|---|---:|---:|---:|---:|---:|
| Full Node (`npm run test`, `DOREMI_REAL_FFMPEG_DIR`, concurrency=4) | 404 | 0 | 14 | 0 | 33.17s |
| Full Electron (`npm run test:electron`, `DOREMI_REAL_FFMPEG_DIR`, concurrency=4) | 404 | 0 | 14 | 0 | 22.59s |
| FFmpeg Transition (`tests/phase667-fix4-transition-and-warmup.test.ts`) | 9 | 0 | 0 | 0 | 5.39s |
| Audio Fidelity (`tests/audio-fidelity-audit.test.ts`, included in Full suites) | 4 | 0 | 0 | 0 | — |
| Native Rust (`cargo test` — reused NRC-15B-FIX1 verified evidence, Rust unchanged) | 32 | 0 | 3 (ignored) | 0 | — |
| `npm run lint` / `build` / `nrc04` / `docs:sync` / `codecs:verify` / `smoke:electron` | PASS | 0 | 0 | 0 | — |
| Packaged Smoke (`release/v1.1.0-not-uxr-fix1-stable-candidate/win-unpacked/NOT.exe`) | PASS (`exit 0`) | 0 | 0 | 0 | — |

- **FFmpeg 9.1 Local Test Setup:** `DOREMI_REAL_FFMPEG_DIR="D:\ffmpeg-2026-11-23-git-05c674c913-full_build\bin"` (`ffmpeg version 2026-11-23-git-05c674c913-full_build-www.gyan.dev`).

## D. Timing Test Closure (`SR-FINAL-06`)
- **Previous Failure:** `tests/phase2-playback-queue.test.ts` (`318.86 ms` vs `300 ms` threshold under 4-way concurrent Electron workers during Stage 4).
- **Current Result:** **PASS** inside full 4-way concurrent Electron regression (`404 PASS / 0 FAIL / 14 SKIP`, `22.59s`), plus standalone Electron (`8/8 PASS`) and Node (`8/8 PASS`).
- **Verdict:** Transient CPU contention during prior run; zero functional or performance regression in production code. No test thresholds modified.

## E. Audio Fidelity
- **Encoded Stream & Transport Integrity:** `Audio Fidelity` + `phase63-remote-playback-e2e` PASS (original-byte WAV/FLAC/ALAC, HTTP 206 Range parity, FLAC metadata-only sanitizer).
- **Decoded PCM Integrity:** ALAC WASM decoder bit-exact PCM across 16/44.1, 24/48, 24/96 PASS.
- **DSP Bypass Integrity:** `AudioDspGraph` bypass mode unity gain (`0.000 dB`) PASS.
- **Hardware Verification Limitation:** Hardware bit-perfect output is **NOT** independently verified (`HARDWARE_BIT_PERFECT_NOT_VERIFIED`).

## F. Resource & Performance
- **User-Observed Estimates (UXR-FIX1 Physical UAT):** Startup connection 2–3s (down from 5–6s), First Remote playback 3–4s, Next Remote 1–2s, Previous Remote ~1s, 30-min continuous Remote playback without interruption under sufficient bandwidth.
- **Instrumented Benchmark Status:** `PHYSICAL_PERFORMANCE_BENCHMARK_DEFERRED`.
- **Deferred Backlog:** `PERF-01` (First Remote Playback Latency), `PERF-02` (Prefetch Cache Hit Instrumentation), `PERF-03` (Prepared Remote Transition Optimization), `PERF-04` (Previous Cache Optimization), `PERF-05` (True Gapless Playback Research), `PERF-06` (Instrumented Median/P95 Latency Benchmark), `PERF-07` (Adaptive Device-specific Optimization).

## G. Source & Artifact Provenance
- **Git HEAD:** `081b8c901946f1266797a1a7acf5c2fae0113aa3` (plus UXR/UXR-FIX1/BIA/NRC-15B working tree).
- **Functional Changes Since Accepted UAT (`qa/packaged/uxr-fix1-integrated-uat/`):** **None** (0 functional code changes).
- **UAT Equivalence Evidence:**
  - `win-unpacked/NOT.exe`: `AC81AAC99641AC9E399578589A5B9084C2905A822B7B49817BA8BA79184CDE58` (**bit-for-bit identical** to accepted `qa/packaged/uxr-fix1-integrated-uat/win-unpacked/NOT.exe`).
  - `win-unpacked/resources/app.asar`: `8D54085BF8FA27EDAF13C1182240CA236F10EBBF15C3C0FACCCEE1718B507F9C` (**bit-for-bit identical** to accepted UAT `app.asar`).
  - `win-unpacked/resources/nrc04/addon.node`: `19457C867FCD2C2DE1D0763F6C81AFA93CF6EF61D11247454E9A336A548BC83D` (**bit-for-bit identical**).
- **Packaging Config:** `scripts/nrc15b/stable-candidate-electron-builder.yml` (`--config.directories.output=release/v1.1.0-not-uxr-fix1-stable-candidate`).

## H. Final Artifacts (`G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\`)
| Artifact | Size (bytes) | SHA-256 | Status |
|---|---:|---|---|
| `G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\NOT-1.1.0-x64-setup.exe` | 135,668,791 | `8EE8310391FEDEC3211000D20E0CB662954C77E962EEE163C5A7D2E55A06C54E` | Ready (`UNSIGNED_BUILD`) |
| `G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\NOT-1.1.0-x64-portable.exe` | 123,059,063 | `6DC0F941443C3B4A48281648B6A28B829F56FBBD3D6115060BDF5D6FBD4D4508` | Ready (`UNSIGNED_BUILD`) |
| `G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\NOT-1.1.0-x64-portable.zip` | 177,031,704 | `C3F81333137EEEE21FC6CA6C2F58ECCE38C51FBD49497551EB2985F758C8E499` | Ready (`UNSIGNED_BUILD`) |
| `G:\Source code DoReMi\release\v1.1.0-not-uxr-fix1-stable-candidate\win-unpacked\NOT.exe` | 249,978,880 | `AC81AAC99641AC9E399578589A5B9084C2905A822B7B49817BA8BA79184CDE58` | Smoke PASS (`exit 0`) |

## I. Branding & Data Safety
- **Identity:** `NỐT` (`nốt.`), `NOT.exe`, `com.losslessplayer.desktop` / `com.notmusic.desktop`, `build/icon.ico` (10 resolutions), `Lossless Player` userData.
- **Data Preservation:** SQLite `v10` schema preserved; `uxr.client_remote_exclusions.v1`, `uxr.remote_playlist_tracks.v1`, `uxr.remote_favorites.v1` stored in `app_preferences`; metadata-only `userData/connect-catalog-cache/`; zero tokens in logs/cache; Host files and library untouched.

## J. Final Packaged Physical UAT (25 Items — All `NOT_RUN`)

### Safe Installation Procedure
1. Đóng hoàn toàn NỐT đang chạy.
2. Sao lưu `%APPDATA%\Lossless Player` trước khi nâng cấp.
3. Chạy `NOT-1.1.0-x64-setup.exe` để cài đặt/nâng cấp.
4. Kiểm tra dữ liệu, nhận diện icon, hành vi FIX1 và các bản Portable.

### A — Installation & Branding
- [ ] `NOT_RUN` — Setup.exe hiển thị đúng logo NỐT.
- [ ] `NOT_RUN` — Nâng cấp từ phiên bản cũ thành công.
- [ ] `NOT_RUN` — Start Menu shortcut đúng logo.
- [ ] `NOT_RUN` — Desktop shortcut đúng logo nếu được tạo.
- [ ] `NOT_RUN` — Taskbar đúng logo.
- [ ] `NOT_RUN` — Alt + Tab đúng logo.
- [ ] `NOT_RUN` — Pin/Unpin hoạt động đúng.
- [ ] `NOT_RUN` — Không xuất hiện hai Taskbar icons.

### B — Portable & Runtime
- [ ] `NOT_RUN` — Portable.exe hoạt động.
- [ ] `NOT_RUN` — Portable.zip hoạt động sau khi giải nén đầy đủ.
- [ ] `NOT_RUN` — Single-instance hoạt động đúng theo thiết kế.

### C — Data Preservation
- [ ] `NOT_RUN` — Thư viện cũ giữ nguyên.
- [ ] `NOT_RUN` — Playlist cũ giữ nguyên.
- [ ] `NOT_RUN` — Settings giữ nguyên.
- [ ] `NOT_RUN` — Theme và Custom Background giữ nguyên.
- [ ] `NOT_RUN` — EQ Presets giữ nguyên.
- [ ] `NOT_RUN` — Remote source configuration giữ nguyên.

### D — FIX1 Persistence & Packaged Integration
- [ ] `NOT_RUN` — Client exclusion preferences giữ nguyên sau upgrade.
- [ ] `NOT_RUN` — Cached Remote Library hoạt động đúng sau restart.
- [ ] `NOT_RUN` — Host tự động kết nối lại.
- [ ] `NOT_RUN` — Phát trực tiếp bài Remote từ Library hoạt động.
- [ ] `NOT_RUN` — Context Menu — Phát ngay hoạt động.
- [ ] `NOT_RUN` — Next Remote hoạt động đúng.
- [ ] `NOT_RUN` — Host vẫn giữ nguyên bài hát bị Client loại trừ.
- [ ] `NOT_RUN` — Không tái phát Remote Playback stalling trên final packaged build.

## K. Documentation Updated
- `docs/release/WINDOWS_V1_1_0_FINAL_QA_REPORT.md`
- `docs/release/UXR_FIX1_IMPLEMENTATION_REPORT.md`
- `release/v1.1.0-not-uxr-fix1-stable-candidate/RELEASE_NOTES.md`
- `release/v1.1.0-not-uxr-fix1-stable-candidate/SHA256SUMS.txt`
- `.ai-context/CURRENT_STATE.md`
- `.ai-context/NEXT_TASK.md`

## L. Remaining Limitations
- `UNSIGNED_BUILD` (no Authenticode code signing certificate).
- `HARDWARE_BIT_PERFECT_NOT_VERIFIED`.
- `PHYSICAL_PERFORMANCE_BENCHMARK_DEFERRED` (`PERF-01`..`PERF-07`).
- 14 intentional skips in Full Node/Electron suites (environment-specific/optional) and 3 ignored tests in Rust suite.
- 25-item Final Packaged Physical UAT pending Product Owner execution.

## M. Final Verdict
`UXR_FIX1_FINAL_PACKAGED_UAT_READY`
