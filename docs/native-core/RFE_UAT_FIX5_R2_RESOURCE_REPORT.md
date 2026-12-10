# RFE-UAT-FIX5-R2 — Resource Protection Report

- **Analyzer Cache Cap:** `MAX_ANALYSIS_CACHE_BYTES = 64 * 1024 * 1024` (64 MiB) preserved in `analyzer_bridge.rs`.
- **Spectrogram Matrix:** Bounded `256 × 128` overview matrix; no unbounded full-track STFT allocation.
- **Lyrics Extraction & Cache:**
  - Embedded metadata read via Symphonia tag probe without full PCM decode.
  - Bounded at `MAX_LYRICS_BYTES = 2 * 1024 * 1024` (2 MiB).
  - SQLite `track_lyrics` caches `embedded_content` per `track_id` with `embedded_mtime_ms` invalidation (no full-library Lyrics payload sent in `library_query_page`).
- **Frontend Cleanup:** `AudioSpectrumAnalyzerModal` unregisters `keydown`, `onAudioAnalyzeProgress`, and focus trap cleanly on unmount/close; 20 open/close cycles completed with 0 exceptions.
