# NỐT Android — UI/UX Research, Refinement & Engineering Sprint Final Report

- **Status:** `TECHNICAL_PASS_OWNER_PHYSICAL_UAT_REQUIRED`
- **Date:** 2026-12-29
- **Product Owner:** Hoàng Giang
- **Execution Team:** Antigravity IDE (Primary Research, Design & Implementation) + OpenAI Codex CLI `0.172.0` (Independent Audit, Code Review & Verification)
- **Android Branch & Commit:** `feature/not-android-ui-ux-refinement` · Base `488c6c8` → HEAD `1c2b6ef` (8 atomic commits)
- **Windows Stable (`release/v1.2.0/`):** **100% Untouched** (`git status --short -- release/v1.2.0/` empty).

---

## 1. Root Causes & Implemented Fixes Summary

| Issue ID | Root Cause | Implemented Fix | Key Commits |
| :--- | :--- | :--- | :--- |
| `AND-UI-01` | `NowPlayingPage` flex layout stretched `justify-between` across full height, creating `176–215dp` dead void on tall screens. | Shared mobile tokens + balanced vertical stack grouping artwork, metadata, waveform, and controls (`20–21dp` Art→Title gap). | `e066aa3`, `1163950` |
| `AND-UI-02` | Legacy `24dp` bar seekbar; native waveform peaks lacked track-envelope normalization. | High-density responsive two-tier mirrored waveform (`56dp`), real audio cache, neutral placeholder, peak normalization (`normalizeWaveformPeaks`). | `67664ff`, `1c2b6ef` |
| `AND-UI-03` | No GPU parallax feedback; inline `onSeekPreview` callback & Orbital `<input type="range">` risked drag reset / seek spam. | GPU `translate3d` artwork parallax synced to preview time, seek-on-release commit (`0` spam), ref-stabilized drag callbacks. | `67664ff`, `99a8f5f` |
| `AND-UI-04` | Focus Vinyl spectrum used partial bottom arc instead of full 360° disc rim geometry. | Shared disc center `(cx, cy)`, full 360° `outerRimRadiusPx` coverage, dynamic Landscape/Controls-Hidden radial clearance. | `1163950`, `6eae74f` |
| `AND-UI-05` | `LibraryBackToTopButton` rendered inside scroll flow near list bottom and had static bottom offset. | Viewport-anchored portal/fixed button (`>=1.05× vh` threshold) + `ResizeObserver` on `[data-testid="mini-player-wrapper"]`. | `e066aa3`, `6eae74f` |
| `AND-PERF-01` | `WebSettings.LOAD_NO_CACHE`, full-res decoding on scroll, duplicate Host requests, uncached `SSLSocketFactory`. | `LOAD_DEFAULT`, `192px`/`768px` RAM+Disk LRU (`12/64 MiB`), single-flight + album-key dedup, pinned SSL cache, read-only Host fetch. | `5c53e21`, `99a8f5f` |
| `AND-UI-06` | Undersized MiniPlayer touch targets (`36/40dp`) and cramped Landscape layout. | `44/48/44dp` touch targets, `42dp` artwork, compact `44dp` waveform hit box, 3-column Landscape grid. | `78e2119`, `99a8f5f` |

---

## 2. Verification, Performance & Regression Evidence

- **Typecheck & TS Tests (`G:\NOT-Android-Phone`):** `npm run lint` (`tsc --noEmit`) **PASS (0 errors)**; `tests/android-ui-refinement.test.ts` + 8 M05–M06 regression suites = **43/43 PASS**. *(Note: pre-existing legacy test `APH-11` in `tests/android-aph-regression.test.ts:38` asserts pre-M06 disc offset `cy=-138` vs PO-locked `129` — unchanged from baseline.)*
- **Android Native Build & Unit Tests:** `npm run build:android:assets` + `.\android\gradlew.bat testDebugUnitTest assembleDebug -PincludeX86_64` **PASS** on `1c2b6ef`.
- **Cross-Review (`codex-cli 0.172.0`):** 3 real rounds logged in [`codex-logs/`](./codex-logs/) (`round0`, `round1`, `round2`). Found and resolved 2 P1 blockers + 12 P2 items across `99a8f5f` and `6eae74f`.
- **Emulator Benchmark (`NOT_Phone_QA`, `488c6c8` → `1c2b6ef`):**
  - Now Playing Art→Title Gap (`400×871dp`): `176dp → 20dp` (**-88.6%**); (`432×936dp`): `215dp → 21dp` (**-90.2%**).
  - Total App PSS RAM: `199.47 MB → 156.28 MB` (**-43.19 MB / -21.65%**).
  - Frame P90/P95: `93ms → 69ms` (**-25.8%**) / `150ms → 101ms` (**-32.7%**); Janky %: `68.42% → 50.00%` (`-18.42 pp`).
  - LAN Host 40-track Warm Fetch: `10ms` (`p95=7ms`, `0` errors); Kotlin cache `memoryHits=11`, `835,790 B` cached.
  - Lock/Unlock & Host Reconnect: **PASS**.

---

## 3. Acceptance Gates Verdict

| Gate | Scope | Verdict | Notes |
| :--- | :--- | :--- | :--- |
| **Gate A — Research** | Competitor matrix, 5W2H, Skills, Codex Round 0 | **PASS** | All research & traceability docs completed. |
| **Gate B — UI Geometry** | `AND-UI-01`, `AND-UI-06`, multi-viewport CDP | **PASS** | Portrait MiniPlayer `110dp` tradeoff (44dp waveform hit box) handled via `ResizeObserver`. |
| **Gate C — Waveform** | `AND-UI-02`, `AND-UI-03` mirrored waveform & parallax seek | **PASS** | Constant-amp synthetic FLAC in emu; `normalizeWaveformPeaks` verified in unit test. |
| **Gate D — Focus Vinyl** | `AND-UI-04` 360° outer-rim ring & clearance | **PARTIAL (Emu)** | Dark & Landscape PASS; Light mode needs real Settings toggle UAT on Honor X9e Pro. |
| **Gate E — Library** | `AND-UI-05`, `AND-PERF-01` ScrollToTop & artwork perf | **PASS** | `-21.65%` PSS, `10ms` warm 40-track fetch, `inViewport=true` at `1.3× vh`. |
| **Gate F — Regression** | Local/Host playback, Lock/Unlock, Reconnect, Windows Stable | **PASS** | `43/43` TS, Gradle unit tests, Windows `release/v1.2.0/` untouched. |
| **Gate G — Delivery** | APK, SHA-256, 11 reports, commits, Owner checklist | **OWNER UAT REQUIRED** | Emulator PASS; Physical Honor X9e Pro `NOT RUN`. |

---

## 4. Delivery Artifact & Git Reference

- **Packaged APK:** [`qa/packaged/not-2.0-win-android-refinement/android/not-android-ui-refinement-debug.apk`](../../../qa/packaged/not-2.0-win-android-refinement/android/not-android-ui-refinement-debug.apk)
- **Version:** `1.0.0-rc.14-hotfix.2-debug` (`versionCode: 10116`)
- **Size:** `12,531,322 bytes`
- **SHA-256:** `4E6135A215248E73749E50F051531A22A8C593AC62AB4ED99DA8A0F543D9BFA1`
- **Packaged Windows (Section 25):** [`NOT-2.0-Win-Android-Refinement-x64-setup.exe`](../../../qa/packaged/not-2.0-win-android-refinement/windows/NOT-2.0-Win-Android-Refinement-x64-setup.exe) (`8,525,986 B`, SHA-256 `7EF51E6B34866FADC4604AE1EF9E289707CD05E519804A3F458190E9289D6EC1`) · Portable ZIP (`8,719,134 B`, SHA-256 `626FBFBC2C4C46B8B7B659EDF4C23E58AB6CFA347E01E552C098C1EA6F9C11E1`) · Unpacked EXE (`23,789,568 B`, SHA-256 `E061B9BA6421B4148A621E4D9FE93A78CFC84F6E3DAB90F6E9C335C33B02C8C7`) — chi tiết đầy đủ tại [`NOT_WIN_ANDROID_INTEGRATION_REPORT.md`](./NOT_WIN_ANDROID_INTEGRATION_REPORT.md).
- **Android Commits (`488c6c8..a7fa244`):** `5c53e21`, `e066aa3`, `67664ff`, `1163950`, `78e2119`, `99a8f5f`, `6eae74f`, `1c2b6ef`, `a7fa244`.
- **Owner UAT Guide:** Follow Sections 3 & 4 of [`NOT_ANDROID_REFINEMENT_UAT.md`](./NOT_ANDROID_REFINEMENT_UAT.md) on **Honor X9e Pro + Windows PC**.
