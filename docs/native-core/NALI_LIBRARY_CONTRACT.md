# NALI · Query-Based Library & Metadata Contract v1 (`NRC-09`)

Canonical TypeScript schema: [nali-library.ts](../../src/shared/types/nali-library.ts).

## 1. Ownership & Compatibility
- **SQLite v10** (`library.db`) remains the single authoritative library database (`src/main/database/migrations.ts` untouched; no destructive migration, no duplicate Rust library DB).
- **Existing `getLibrarySnapshot()`** remains intact for full-catalog consumers (`discovery-engine`, `SessionRestore`, `Statistics`) without breaking compatibility.
- **Unified Library & Playback Scope:** Pagination (`limit <= 500`, default `100`) never truncates playback queue scope. `queryLibraryIds()` returns only the ordered `trackIds` matching the active filter/sort/search so `Play All` and `Next`/`Previous` cross page boundaries seamlessly.

## 2. Bounded Query API
- `library:get-summary` → `LibrarySummaryDto` (`totalCount`, `availableCount`, `missingCount`, `totalDurationMs`, `revisionToken`, `roots`).
- `library:query-page` (`LibraryPageQuery`) → `LibraryPageResult` (`items: LibraryTrackRowDto[]`, `totalMatching`, `offset`, `limit`, `revisionToken`).
  - Allowlisted `sortBy`: `'added_at' | 'title' | 'artist' | 'album' | 'duration_ms'` with deterministic tie-breaker `id ASC`.
  - Allowlisted `filterMode`: `'all' | 'available' | 'missing' | 'source_unavailable' | 'access_error'`.
  - Vietnamese diacritic-insensitive & case-insensitive `searchQuery` supported.
- `library:query-ids` (`LibraryIdsQuery`) → `LibraryIdsResult` (`trackIds`, `totalMatching`, `revisionToken`).
- `library:delta` (push event) → `LibraryDeltaEvent` (`revisionToken`, `kind`: `'tracks-added' | 'tracks-updated' | 'tracks-removed' | 'full-resync'`, bounded `trackIds`).

## 3. Metadata Normalization & Parser Policy
- Existing `music-metadata` + user overrides (`track_metadata_overrides`) remain the authoritative normalization contract.
- User metadata overrides always take precedence; audio source files are never modified.
- Native metadata extraction (Symphonia) is adopted only where parity & benchmark evidence justify it; otherwise `music-metadata` remains active with bounded IRO concurrency (`1..4`).
