# NỐT 2.0 — M04 Metadata Compatibility Report

**Module:** `native/crates/not-storage/src/metadata.rs` | **Parser:** `lofty 0.22.4` + `not-audio::LocalDecoder` fallback

## 1. Protected Format Coverage
All 7 protected formats verified: **FLAC, ALAC/M4A, WAV, MP3, AAC, OGG Vorbis, Opus**.

## 2. Extracted Fields & Precedence
- Embedded tags: Title, Artist, Album Artist, Album, Genre, Year, Track #, Disc #, ReplayGain, Embedded Lyrics, Embedded Artwork.
- Audio properties: Duration, Codec, Sample Rate, Bit Depth, Bitrate, Channels.
- **Precedence:** User Override (`track_metadata_overrides`) > Embedded Tag > Filename Fallback.
- Incremental rescans NEVER overwrite saved `track_metadata_overrides`, and M04 NEVER writes tags back into user audio files.
- Embedded artwork extraction enforces a bounded `<=8 MiB` decode/cache limit with safe invalid-image fallback.
