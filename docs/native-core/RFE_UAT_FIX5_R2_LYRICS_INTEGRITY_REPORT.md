# RFE-UAT-FIX5-R2 — Lyrics Integrity Report (`LIA`)

## 1. End-to-End Pipeline (`lyrics_engine.rs` + `library.rs` + `lib.rs`)

- **Precedence (aligned with `src/main/services/lyrics-service.ts`):**
  1. Custom override (`track_lyrics.custom_content`)
  2. Sidecar `.lrc` in same directory with exact basename (case-insensitive, `<= 2 MiB`, read fresh from disk)
  3. Embedded Lyrics from **original** audio file (never from prepared ALAC WAV cache), cached in `track_lyrics(embedded_content, embedded_mtime_ms)` with automatic `mtime` invalidation
  4. Honest `'none'` state
- **Encoding & Parser Parity:**
  - `decode_lyrics_bytes`: UTF-8, UTF-8 BOM (`EF BB BF`), UTF-16 LE (`FF FE`), UTF-16 BE (`FE FF`), CRLF/LF normalization, Vietnamese Unicode preserved intact.
  - `parse_lrc_content`: supports `[mm:ss]`, `[mm:ss.x]`, `[mm:ss.xx]`, `[mm:ss.xxx]`, `[mm:ss:xx]`, `[hh:mm:ss.xx]`, multiple timestamps per line, `[offset:±ms]`, metadata headers (`[ti:]`, `[ar:]`, etc.), chronological sort preserving equal-timestamp order.
  - Unsynchronized text returns `format: "txt"` with `timedLines: []` — **zero fake timestamps generated**.
- **Track Details Integration (`TrackMetadataModal.tsx`):**
  - Displays compact read-only `Lời bài hát` summary (`Đồng bộ LRC · N dòng` / `Văn bản chưa đồng bộ · N dòng` / `Chưa có lời bài hát`) and exact source (`File .lrc cùng thư mục` / `Nhúng trong file nhạc` / `Tùy chỉnh`).
