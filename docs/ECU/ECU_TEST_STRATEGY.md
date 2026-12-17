# ECU_TEST_STRATEGY.md — Testing & Quality Strategy

## 1. Test Tiers & Allowed Statuses
- Allowed statuses: `PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`, `SKIP` (with documented justification). Never mark unexecuted tests as `PASS`.
- **Automated Suites:**
  1. `npm run lint` (`tsc --noEmit`) & `npm run build` & `npm run verify:build`.
  2. `npm test` (Node test runner) & `npm run test:electron` (Electron test runner).
  3. `cargo fmt --check` & `cargo test --offline --locked` (Rust `not-audio`, `not-core`, `not-windows`).
  4. `npm run smoke:electron` & `npm run codecs:verify` & `npm run docs:sync -- --check`.
- **ECU-Specific Test Suites (Planned for ECU-02..ECU-19):**
  - **ECU-02:** `v10 → v11` migration + backup safety, cross-midnight event splitting, pause/buffering/seek exclusion, remote/local attribution, Private Listening mode.
  - **ECU-03..07:** Motion token resolution, 5-mode Adaptive Motion Engine (`auto/full/balanced/lite/reduced`), `data-app-hidden` suspension, Focus Vinyl & Editorial Gallery regression snapshots.
  - **ECU-08..11:** Recap period boundaries, Audiophile classification (`Lossless` vs `Hi-Res`, `bit_perfect_verified` honesty), Listening Personality determinism, PNG poster export.
  - **ECU-12..17:** Mocked OAuth PKCE loopback, `safeStorage` encryption roundtrip, `changes.list` delta sync, HTTP `206` Range streaming + `429`/`401` mid-stream recovery, LRU cache eviction, Unified Library source filtering.
  - **ECU-19:** Full regression + Physical UAT on Windows (`ECU_UAT_MATRIX.md`).
