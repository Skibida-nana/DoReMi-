# UNIFIED_FEATURE_PARITY_MATRIX.md

| Subsystem | Authority | Status |
|---|---|---|
| Now Playing, Focus Vinyl, Orbital Vinyl, Fluid Wave | NVE | Preserved + FIX8 dual Orbital wave |
| Legacy Playback Bar, Floating Mini Player, 7-Card Gallery | NVE / Stable | Preserved |
| Queue Scrolling & Readability | NVE FIX8 | Fixed (`min-h-0`, `overscroll-contain`, localized glass) |
| Predictive Auto Continue & Immediate Next | NVE FIX8 | Implemented (`appendPreparedRecommendations`, `clearPreparedRecommendations`) |
| Global Theme & Light Theme Artwork | NVE FIX8 | Synchronized to active track + Light scrim/opacity recovered |
| Google Drive Music & Cloud Library | ECU | Integrated (`cloud-auth-service`, `cloud-library-service`, `cloud-media-service`, `cloud-cache-service`) |
| Listening History & Year Recap | ECU | Integrated (`listening-history-service`, `recap-service`, `RecapExperience`) |
| ECU Motion Tokens & Crossfade | ECU | Integrated (`motion-tokens.css`, `animation-policy.ts`, `CrossfadeArtwork`) |
| Native Rust Audio Core & Pure Audio | Protected Baseline | Unmodified |
