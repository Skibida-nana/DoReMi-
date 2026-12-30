You are the Core Engineering Lead (Codex) working in ANTIGRAVITY_CODEX_COLLABORATIVE mode on NOT 2.0 Stage 2 — M07 Product Value MVP (Windows Core).

STRICT FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
- G:\Source code DoReMi\src\shared\contracts\feature-gates.ts
- G:\Source code DoReMi\src\shared\utils\adaptive-source-resolver.ts (create)
- G:\Source code DoReMi\native\crates\not-storage\src\migrations.rs
- G:\Source code DoReMi\native\crates\not-storage\src\repositories.rs
- G:\Source code DoReMi\native\crates\not-connect\src\server.rs
- G:\Source code DoReMi\tauri-m04\src-tauri\src\commands.rs
- G:\Source code DoReMi\tauri-m04\src-tauri\src\lib.rs
- G:\Source code DoReMi\tests\m07-moments-and-gates.test.ts (create)
- G:\Source code DoReMi\tests\m07-adaptive-library.test.ts (create)

DO NOT touch MiniPlayer.tsx, HybridWaveformSeekBar.tsx, waveform-seek.ts, release/v1.2.0/, or UI .tsx files.

TASKS:
1. Full-Stack Feature Gates (`momentsMvp`, `adaptiveLibraryMvp`):
   - In `src/shared/contracts/feature-gates.ts`: add `'momentsMvp'` (`moments_mvp`) and `'adaptiveLibraryMvp'` (`adaptive_library_mvp`) to `CandidateFeatureGateId` / `CandidateFeatureGates`. Default BOTH to `false` in standard candidate! Allow enabling ONLY via explicit env (`NOT_ENABLE_MOMENTS_MVP=1`, `NOT_ENABLE_ADAPTIVE_LIBRARY_MVP=1`) or explicit UAT runtime override object (never mutating/deleting stored DB records when disabled).
   - Provide runtime `assertExperimentalFeatureEnabled(...)` and `getExperimentalFeatureGates(...)`.

2. M07-A: NỐT Moments Domain, Atomic SQLite Migration v16 & Host API:
   - In `native/crates/not-storage/src/migrations.rs`: bump `CURRENT_SCHEMA_VERSION` from `15` to `16` with atomic migration adding `track_moments`:
     `id TEXT PRIMARY KEY, track_id TEXT NOT NULL, recording_identity TEXT NOT NULL, edition_signature TEXT, timestamp_ms INTEGER NOT NULL CHECK(timestamp_ms >= 0), track_duration_ms INTEGER NOT NULL DEFAULT 0, label TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, deleted_at TEXT, source_device_id TEXT`
     + indexes `idx_track_moments_track` on `(track_id, deleted_at, timestamp_ms)` and `idx_track_moments_recording` on `(recording_identity, deleted_at)`.
     Ensure idempotent re-run, `PRAGMA integrity_check`, and `PRAGMA foreign_key_check` pass.
   - In `native/crates/not-storage/src/repositories.rs`:
     - Implement transactional Moments CRUD: `create_moment`, `list_moments`, `list_track_moments`, `update_moment`, `delete_moment` (soft tombstone setting `deleted_at` and incrementing `revision`), `merge_remote_moments` (idempotent LWW by `(revision, updated_at, id)`; tombstone wins over stale pre-delete updates so deleted Moments NEVER resurrect).
     - Validate `timestamp_ms <= duration_ms` when duration > 0 and compute `master_mismatch` / `track_unavailable` status if `recording_identity` diverges. Never bind Moment only to file path/URL/title.
   - In `native/crates/not-connect/src/server.rs`:
     - Add authenticated, feature-gated `GET /api/v1/moments` (optional `sinceRevision`, `trackId`) and `POST /api/v1/moments/sync` (metadata-only batch sync with tombstone propagation; fail-closed on revoked token; returns `403 FEATURE_DISABLED` when `NOT_ENABLE_MOMENTS_MVP` is off unless explicitly enabled in server config).
   - In `tauri-m04/src-tauri/src/commands.rs` & `lib.rs`:
     - Expose feature-gated Tauri commands `moments_list`, `moments_create`, `moments_update`, `moments_delete` (checking runtime gate; returning `FEATURE_DISABLED` error when OFF without touching DB data).

3. M07-B: Adaptive Library Stable Identity & Deterministic SourceResolver:
   - In `src/shared/utils/adaptive-source-resolver.ts`:
     - Define `TrackIdentityRecord`, `TrackSourceCandidate`, `ResolvedPlaybackSource`, and pure deterministic `resolveAdaptivePlaybackSource(...)` + `mergeVerifiedExactCopies(...)`:
       - NEVER auto-merge by title, artist, album, duration, or filename. Merge ONLY when `exactContentSha256` matches!
       - Prefer verified Local exact copy when available -> else authorized live Host endpoint -> fail-closed if Host revoked/disconnected (NEVER reuse stale URL/cache) -> return `unavailable` status without deleting playlist/queue/favorite/Moments entries.
   - In `native/crates/not-storage/src/repositories.rs`:
     - Add lazy cached `compute_or_get_content_sha256` helper keyed by `(normalized_path, file_size_bytes, modified_at_ms)` updating `track_identities.content_sha256` on demand (never hashing entire library synchronously at startup).

4. Automated Tests:
   - Rust `cargo test -p not-storage -p not-connect` (verify v16 migration, idempotency, integrity, Moments CRUD/tombstone merge, lazy sha256 cache, Host `/api/v1/moments*` auth & feature gate `403`).
   - TS `tests/m07-moments-and-gates.test.ts` (X01-X03, X08 negative gates when disabled) and `tests/m07-adaptive-library.test.ts` (all 16 Adaptive Library acceptance scenarios).

Run `npm run lint`, `npx tsx --test tests/m07-moments-and-gates.test.ts tests/m07-adaptive-library.test.ts`, and `cargo test -p not-storage -p not-connect` and report exact results.
