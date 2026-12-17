# NVE_PERFORMANCE_REPORT.md — Resource & Frame Pacing Benchmarks

- **Status:** `BASELINE_PENDING_NVE_IMP_05`
- **Reference Baseline (from `.ai-context/CURRENT_STATE.md`):**
  - `v1.1.0` UXR-FIX1 / NRC-15B-FIX1 Electron Idle: ~`278.27 MiB` Private Bytes, `4` processes, ~`176 MB` RAM minimized (Product Owner observed).
- **NVE Target Budgets (Section 12):**
  - 60 FPS on suitable hardware; P95 interaction feedback `< 100 ms`.
  - Suspend spectrum/vinyl/backdrop rendering when minimized, hidden, visualization disabled, or Reduced Motion active.
  - Zero memory growth during repeated mode switching, track skipping, and lyric scrolling.
- Benchmarks comparing NVE-IMP-05 against baseline will be recorded here in `NVE-IMP-05`.
