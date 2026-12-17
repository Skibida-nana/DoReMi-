# ECU-10 — Recap Experience Report

- **Phase:** `ECU-10` (Recap Experience)
- **Status:** `TECHNICALLY_COMPLETE_AWAITING_UAT_03`
- **Core Files:** [recap-tokens.css](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/styles/recap-tokens.css), [RecapStoryCardView.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/recap/RecapStoryCardView.tsx), [RecapExperience.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/components/recap/RecapExperience.tsx), [StatisticsPage.tsx](file:///G:/NOT_WINDOWS_V1.2.0_ECU/src/renderer/src/pages/StatisticsPage.tsx)
- **Acceptance:** `V01–V25` verified.

## Summary
- Integrated `NỐT Recap` switcher cleanly into `StatisticsPage.tsx` without disturbing existing navigation, Focus Vinyl, Editorial Gallery, or active playback.
- Implemented scoped `.not-recap-scope` editorial tokens (`#171717`, `#F16B32`, `#F1EDE5`, static paper grain, Vietnamese-safe display font stack).
- Built 9:16 Story Viewer with mouse + keyboard (`ArrowLeft`/`ArrowRight`) navigation, progress strip, Detailed Statistics tab, Archives tab, and explicitly labeled synthetic preview mode for empty DB inspection.
