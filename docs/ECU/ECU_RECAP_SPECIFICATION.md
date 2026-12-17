# ECU_RECAP_SPECIFICATION.md — NỐT Recap & Listening Intelligence

## 1. Brand & Editorial Identity
- **Feature Name:** `NỐT Recap`
- **Tagline (EN):** `YOUR YEAR IN MUSIC`
- **Creative Direction (VN):** `Một năm. Vạn nốt nhạc.`
- **Supported Periods:** Monthly, Seasonal/Quarterly, Yearly (`2026+`), Custom Date Range, All-Time, Historical Archive (`recap_archives`).

## 2. Core Metrics & Eligibility Rules
- **Total Listening Time:** Sum of `actual_listened_ms` (minutes/hours) across all events in window.
- **Qualified Plays:** Count of `qualified_play = 1`.
- **Unique Entities:** Distinct `canonical_track_id`, normalized `artist`, normalized `album` (with `qualified_play = 1`).
- **Top Songs / Artists / Albums / Genres:** Ranked by `actual_listened_ms` (tie-breaker: `qualified_play` count, then recency). Missing metadata grouped transparently as `"Chưa rõ nghệ sĩ"` / `"Chưa rõ thể loại"` (never fabricated).
- **Temporal Patterns:** Most active day (`YYYY-MM-DD`), most active month, preferred listening hours (0..23), longest continuous session (gap `<= 10 min`), longest daily streak (`>= 1` qualified play/day).
- **Discovery & Evolution:** Newly discovered artists/albums (first `qualified_play` in period), favorite music decade (`release_year`), quarterly/monthly shift.

## 3. NỐT Audiophile Recap
- **Lossless vs Hi-Res:**
  - `Lossless`: PCM/FLAC/ALAC/WAV with `bit_depth >= 16` and `sample_rate_hz >= 44100`.
  - `Hi-Res`: Lossless with `sample_rate_hz > 48000` OR `bit_depth > 16` (e.g., 24-bit/48kHz+, 24-bit/96kHz, 24-bit/192kHz).
- **Distributions:** Format (`FLAC`, `ALAC`, `WAV`, `MP3/AAC/OGG`), Sample Rate, Bit Depth, Output Mode (`WASAPI Exclusive`, `WASAPI Shared`, `WebAudio`), DSP/EQ usage %, Source (`Local`, `LAN`, `Remote HTTPS`, `Google Drive`), Favorite Output Device, Highest Verified Output Quality.

## 4. Deterministic Listening Personality (Local, Zero AI API)
- **Minimum Threshold:** `>= 10` qualified plays AND `>= 60` minutes total listening in period; otherwise fallback `"Người Nghe Mới"` (insufficient data).
- **10 Archetypes:** `The Midnight Listener` (22:00–04:00 share), `The Audiophile` (Hi-Res/Exclusive share), `The Explorer` (unique artists / total plays ratio), `The Loyal Fan` (top artist share), `The Album Collector` (full-album completion ratio), `The Time Traveler` (older decades share), `The Repeater` (max single-track repeat), `The Nomad` (multi-source/multi-device share), `The Morning Soul` (05:00–10:00 share), `The Eclectic` (genre entropy).
- Deterministic normalized score `[0..1]`, tie-break by fixed priority order, entertainment framing only.

## 5. Storytelling Experience & Export
- **20-Slide Sequence (Data-Gated):** Only slides with sufficient real data are shown (e.g., skip Decade slide if `< 3` tracks have `release_year`).
- **Playback Preservation:** Entering Recap does NOT stop current music; optional ambient preview is strictly opt-in.
- **Navigation:** Keyboard (Arrow/Space/Esc), Mouse/Touch, TV D-pad (`ArrowLeft`/`ArrowRight`/`Enter`/`Back`), Reduced Motion static card mode.
- **Exports:** Auto-playlists (`Top 100 Songs`, `Yearly Favorites`, `Most Repeated`, `High-Fidelity Favorites`) + local-only high-res PNG poster export (`9:16`, `1:1`, `16:9`) via HTML Canvas/SVG-to-PNG without uploading user data.
