# NỐT 2.0 — Lyrics Parser Remediation Report (`WIN-UI-01`)

## 1. Root Cause
1. `tauri-m04/src/api/tauri-lossless-api.ts` (`getTrackLyrics`, L457–501) returned `format: 'txt'`, `timedLines: []`, and `plainLines: rawContent.split(/\r?\n/)` without calling `parseLyricsAuto`.
2. `src/shared/utils/lyrics-parser.ts` did not strip Enhanced LRC inline word-level `<mm:ss.xx>` / `<hh:mm:ss.xx>` tags and only matched a narrow set of LRC metadata headers.

## 2. Implemented Changes
- `src/shared/types/track.ts`: Added `TimedLyricWord { timeSec: number; text: string }` and optional `words?: TimedLyricWord[]` on `TimedLyricEntry`.
- `src/shared/utils/lyrics-parser.ts`:
  - Added `ENHANCED_WORD_TAG_GLOBAL` and `parseEnhancedWords(rawLine, lineTimeSec)` to strip inline `<mm:ss.xx>` tags from display `text` while preserving structured word timings in `words`.
  - Broadened `LRC_META_TAG` (`[ti:]`, `[ar:]`, `[al:]`, `[au:]`, `[by:]`, `[re:]`, `[ve:]`, `[length:]`, `[offset:]`, etc.) to populate `metadata` and exclude them from lyric lines.
  - Hardened `parsePlainTextLyrics` to strip stray metadata/timestamps without fabricating fake sync timings.
- `tauri-m04/src/api/tauri-lossless-api.ts`: Wired `parseLyricsAuto` for both `customContent` and `embeddedContent` inside `getTrackLyrics`.

## 3. Verification Evidence
- Unit tests (`tests/windows-ui-remediation.test.ts`):
  - Standard LRC metadata stripping & timestamp sorting: **PASS**
  - Enhanced LRC `<mm:ss.xx>` stripping + `words` preservation + multi-timestamp lines: **PASS**
  - Plain text fallback tag exclusion: **PASS**
- Packaged Visual QA (`screenshots/after/01..12`): Zero raw LRC/Enhanced LRC tags visible across Now Playing, Focus Vinyl, and Orbital.
