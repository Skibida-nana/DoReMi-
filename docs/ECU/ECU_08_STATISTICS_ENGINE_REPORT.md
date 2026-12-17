# ECU-08 — Statistics Engine Report

- **Phase:** `ECU-08` (Statistics Engine)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_03`
- **Core Modules:** [recap.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/shared/contracts/recap.ts), [recap-statistics-engine.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/shared/utils/recap-statistics-engine.ts), [recap-service.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/main/services/recap-service.ts)
- **Acceptance:** `S01–S26` verified via `tests/ecu08-11-recap-suite.test.ts` (zero SQL/React coupling in engine; `1k/10k/100k` event perf measured).

## Key Guarantees
- **Authoritative Source:** Reads `listening_events` (`ecu-v11` + `legacy-v3-backfill`) and `listening_event_daily_buckets`; prevents double counting across `listening_sessions` and adjacent calendar boundaries.
- **Calendar & Timezone:** Inclusive start, exclusive end; conserves listening duration across midnight, month, year, and leap-year (`2024-02-29`) boundaries; attributes `qualified_play` deterministically to the period of `started_at_ms`.
- **Audiophile Honesty:** Separates `losslessMs`, `lossyMs`, `unknownQualityMs`, and overlapping `hiResMs` (`>48kHz` or `>16-bit`); WAV/OGG containers alone never assume lossless; `verifiedBitPerfectMs` strictly requires `bitPerfectVerified === true`.
- **Mood Honesty:** `topMoods` populates only when explicit mood metadata exists; otherwise suppressed with transparent limitation note.
