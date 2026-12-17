# ECU_RECAP_PERFORMANCE_REPORT.md

- **Measurement Harness:** `tests/ecu08-11-recap-suite.test.ts` (`computeRecapStatistics` on synthetic datasets)
- **Measured Results:**
  - `1,000` events: **10.43 ms**
  - `10,000` events: **55.71 ms**
  - `100,000` events: **308.54 ms**
- **Caching & Invalidation:** `RecapService` caches snapshots by serialized `RecapPeriodQuery` and invalidates immediately on `LISTENING_RECORD_EVENT`, `LISTENING_SET_PRIVACY`, and `LISTENING_CLEAR_HISTORY`.
- **Export Resource Cleanup:** Offscreen `BrowserWindow` for PNG export is destroyed in `try ... finally` after capture.
