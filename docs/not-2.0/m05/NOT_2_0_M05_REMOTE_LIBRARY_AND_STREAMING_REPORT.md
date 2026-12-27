# NỐT 2.0 — M05 Remote Library & Streaming Report

## 1. Storage-Backed Catalog (`StorageCatalogProvider`)
- Queries `not_storage::connection::StorageDb` (`get_library_summary`, `query_tracks_page`, `query_albums`, `query_artists`, `get_track_lyrics`) so the Rust Host serves the real M04 SQLite library without `better-sqlite3` or Node.js.
- Embedded artwork (`not_storage::metadata::extract_track_artwork_bytes`) and static waveforms (`not_audio::waveform::compute_waveform_peaks(120)`) are cached in bounded 256-entry LRU caches (`BoundedLru`).

## 2. Chunked HTTP Range Streaming (`streaming.rs`)
- Streams audio files in bounded `64 KiB` async chunks (`tokio::fs::File`), supporting `HEAD`, `200 OK`, `206 Partial Content` (`Range: bytes=...`), and `416 Range Not Satisfiable`.
- Verified in `not-connect-tests.log` (FLAC/ALAC `StorageDb` scan -> summary/tracks/waveform/`206` Range) and `m05-emulator-e2e.json` (Android Media3 live FLAC `positionMs: 1749`, `seekTo(1200)` -> `observedPositionMs: 1788`, and ALAC `positionMs: 1477`).
- Loopback streaming throughput measured at `39.41 MB/s` (`m05-benchmark-audit.json`).
