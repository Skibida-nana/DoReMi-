# NOT_FULL_APPLICATION_REGRESSION_MATRIX.md — Ma trận Đối chiếu Toàn ứng dụng (FIX1)

| Feature | Approved Baseline (R19) | Before Fix (`dev.1..3`) | Root Cause | After Fix (`dev.5`) | Dev | Packaged | Delta Updated (`dev.1/4 → dev.5`) | Automated Evidence | Physical UAT |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Static Waveform (`HybridWaveformSeekBar`)** | PASS (R19-02) | FAIL (Thiếu) | Sai nhánh `f44049f` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `fix1-protected-parity`, `r19-playback-recovery` | `NOT_RUN` |
| **Orbital 360° & Focus Vinyl Spectrum** | PASS (R19-05/06) | FAIL (Bản cũ) | Sai nhánh `f44049f` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `fix1-protected-parity`, `nve-imp03-04` | `NOT_RUN` |
| **System Theme Sync** | PASS (R19-07) | FAIL (Bản cũ) | Sai nhánh `f44049f` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `fix1-protected-parity` | `NOT_RUN` |
| **Google Drive Integration** | PASS (R12..R18) | FAIL (Thiếu) | Sai nhánh `f44049f` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `fix1-protected-parity`, `ner-r18-fix1` | `NOT_RUN` |
| **Year Recap & Listening History** | PASS (ECU19) | FAIL (Thiếu) | Sai nhánh `f44049f` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `fix1-protected-parity`, `stage5-profile-stats` | `NOT_RUN` |
| **Rust Native Core (`addon.node` + workers)** | PASS (R19) | FAIL (Thiếu worker/addon) | Thiếu `nrc04` build & `extraResources` | **PASS** | PASS | PASS | PASS (SHA-256 match) | `unified-fix6-recovery`, `release-preflight` | `NOT_RUN` |
| **Intelligent Update (`IUR-01..15`)** | N/A | PASS | — | **PASS** | PASS | PASS | **PASS** (`95.73%` / `95.39%` savings) | `iur-update-system` (10/10), Live GH E2E | `NOT_RUN` |
| **Audio Engine, Connect, Lyrics, Library** | PASS | PASS | — | **PASS** | PASS | PASS | PASS (SHA-256 match) | Full Electron `477 PASS / 3 FAIL / 14 SKIP` | `NOT_RUN` |
