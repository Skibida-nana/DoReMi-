# NOT_LYRICS_NORMALIZATION_CONTRACT (UX-01)

- **Chủ sở hữu triển khai:** Codex (`gpt-6.2-astra`) trong Stage 1A.
- **Files:** `src/shared/utils/lyrics-parser.ts` (Windows & Android).
- **Nguyên nhân gốc:** Android `lyrics-parser.ts` chưa loại bỏ word-level `<mm:ss.xxx>` tags; cả hai nền tảng chưa chuẩn hóa tiền tố cấu trúc `v1:`/`v2:`/`bg:`/`[bg:...]` và tách âm tiết khi ghép từ tiếng Việt có dấu.
- **Contract `NormalizedLyricsContract`:**
  - Hàm `normalizeLyricsDocument(raw, ctx?)` tách rõ `lineTimestampSec`, `words?: Array<{ startSec, endSec?, text }>`, `voice?`, `cleanText`, `metadata` (`ti`, `ar`, `al`, `offsetMs`), `trackId`, `sourceId`, `lyricsVersion`.
  - Tiền tố `v1:` / `v2:` / `bg:` / `f:` / `m:` / `duet:` chỉ bị tách ở đầu cấu trúc dòng timed/enhanced (không xóa nhầm `Chapter 1:` hoặc `03:00` trong lời thường).
  - Ghép đúng âm tiết liền kề khi `<tag>` nằm giữa từ, giữ nguyên khoảng trắng thật giữa các từ và dấu tiếng Việt.
- **Kiểm thử:** `14/14` Windows (`tests/lyrics-normalization-ux01.test.ts`) + `20/20` Android (`tests/lyrics-normalization-ux01.test.ts`) PASS.
