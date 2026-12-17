# ECU_RECAP_DATA_COVERAGE_MATRIX.md

| Metric / Story | Source | Attribution / Rule | Unknown / Missing Handling | Automated Test |
|---|---|---|---|---|
| Total Listening Time | `listening_event_daily_buckets` / `listening_events` | Sum of active `listened_ms` inside `[startDate, endDate]` | `0` if empty | `ECU-08.1` |
| Qualified Plays | `listening_events.qualified_play` | `>=30s` (>=60s track) or `>=50%` (<60s); attributed to `started_at_ms` period | `0` if empty | `ECU-08.1` |
| Top Tracks / Artists / Albums / Genres | `listening_events` snapshots | Canonical track ID; multi-credit split without inflating totals; deterministic tie-break | Missing artist/album labeled honestly | `ECU-08.2` |
| Top Moods | Explicit `mood` tag | Rendered only if explicit mood data exists | Suppressed + limitation note | `ECU-08.2`, `ECU-09` |
| Audiophile Lossless / Lossy / Unknown | `source_codec` | Strict lossless codec set; WAV/OGG container alone != lossless | Kept in `unknownQualityMs` | `ECU-08.2` |
| Hi-Res & Verified Bit-Perfect | `source_sample_rate_hz`, `source_bit_depth`, `bit_perfect_verified` | Hi-Res `>48kHz` or `>16-bit`; Bit-Perfect strictly `bitPerfectVerified === true` | Never inferred from FLAC or Exclusive | `ECU-08.2` |
| Listening Personality | `evaluateListeningPersonality` | Requires `>=10` qualified plays & `>=60` minutes | Ineligible state shown clearly | `ECU-09` |
| Private Listening | `ListeningHistoryService` | Rejected before DB insert | Never enters Recap or exports | `ECU-11` |
