# ECU-09 — Recap Engine Report

- **Phase:** `ECU-09` (Recap Engine)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_03`
- **Core Module:** [recap-engine.ts](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/shared/utils/recap-engine.ts)
- **Acceptance:** `R01–R20` verified via `tests/ecu08-11-recap-suite.test.ts`.

## Key Guarantees
- **Periods:** `monthly`, `seasonal` (`Q1–Q4`), `yearly` (including Year-to-date detection), `custom` (validated), and `all-time`.
- **Versioned Snapshot:** Deterministic `RecapSnapshot` (`schemaVersion: 1`, `engineVersion: '1.0.0'`).
- **Story Engine:** Up to 20 data-driven `RecapStoryCard` items; empty or unsupported cards (e.g. `top-moods` when untagged) are omitted rather than fabricated.
- **Listening Personality:** Deterministic rule-based classification across 8 profiles (`explorer`, `loyalist`, `album-collector`, `repeater`, `night-listener`, `genre-nomad`, `audiophile`, `all-rounder`) enforcing `>= 10` qualified plays and `>= 60` listening minutes; never invents global percentiles.
