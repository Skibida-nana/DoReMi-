You are the Core Engineering Lead (Codex) working in ANTIGRAVITY_CODEX_COLLABORATIVE mode on NOT 2.0 Stage 2 — M07 Product Value MVP (Android Core).

STRICT FILE OWNERSHIP (DO NOT EDIT ANY OTHER FILES):
- G:\NOT-Android-Phone\src\shared\contracts\feature-gates.ts
- G:\NOT-Android-Phone\src\shared\utils\adaptive-source-resolver.ts (create)
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\NotLibraryDatabase.kt
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\BridgeContract.kt
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\MainActivity.kt
- G:\NOT-Android-Phone\android\app\src\main\java\com\losslessplayer\android\NotConnectClient.kt
- G:\NOT-Android-Phone\src\renderer\src\stores\player-store.ts
- G:\NOT-Android-Phone\tests\m07-moments-and-gates.test.ts (create)
- G:\NOT-Android-Phone\tests\m07-adaptive-library.test.ts (create)
- G:\NOT-Android-Phone\android\app\src\test\java\com\losslessplayer\android\M07MomentsAndDatabaseTest.kt (create)

DO NOT touch UI `.tsx` pages/components (Antigravity owns those).

TASKS:
1. Full-Stack Feature Gates (`momentsMvp`, `adaptiveLibraryMvp`):
   - In `src/shared/contracts/feature-gates.ts`: add `momentsMvp` (`moments_mvp`) and `adaptiveLibraryMvp` (`adaptive_library_mvp`) defaulting to `false` in standard candidate, overridable ONLY via isolated QA/UAT flags (`setExperimentalUatGateOverride` in memory/isolated UAT storage or env).
   - In `BridgeContract.kt` & `MainActivity.kt`: enforce feature gates natively! When `momentsMvp` is OFF, `listMoments`/`saveMoment`/`updateMoment`/`deleteMoment`/`syncMoments` MUST return `FEATURE_DISABLED` without mutating or deleting stored rows. When `adaptiveLibraryMvp` is OFF, `resolveAdaptiveSource` MUST return `FEATURE_DISABLED` / standard single-source behavior. Add `setExperimentalFeatureGates` & `getExperimentalFeatureGates` bridge actions for isolated UAT profile toggling.

2. M07-A: NỐT Moments Android SQLite v3 + Host Sync:
   - In `NotLibraryDatabase.kt`: atomically upgrade `DB_VERSION = 2 -> 3`:
     - Add `track_moments` table (`id TEXT PRIMARY KEY, track_id TEXT NOT NULL, recording_identity TEXT NOT NULL, edition_signature TEXT, timestamp_ms INTEGER NOT NULL CHECK(timestamp_ms >= 0), track_duration_ms INTEGER NOT NULL DEFAULT 0, label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1, deleted_at INTEGER, source_device_id TEXT`) + indexes.
     - Add `content_sha256 TEXT` and `recording_identity TEXT` columns to `tracks` safely (`PRAGMA table_info` check before `ALTER TABLE`).
     - Implement transactional Moments CRUD + idempotent tombstone-safe `mergeRemoteMoments` (deleted Moment NEVER resurrects).
   - In `NotConnectClient.kt` & `MainActivity.kt`:
     - Add `syncMomentsWithHost(serverUrl, token, sinceRevision)` calling `GET /api/v1/moments` & `POST /api/v1/moments/sync` off the UI thread (using serial worker / IO executor), fail-closed on revoked token.

3. M07-B: Adaptive Library Identity & Deterministic `SourceResolver` Integration:
   - In `src/shared/utils/adaptive-source-resolver.ts`: parity with Windows (`TrackIdentityRecord`, `TrackSourceCandidate`, `ResolvedPlaybackSource`, `resolveAdaptivePlaybackSource`, `mergeVerifiedExactCopies`). Never auto-merge by title/artist/album/duration/filename; merge ONLY on verified `exactContentSha256`.
   - In `NotLibraryDatabase.kt` / `MainActivity.kt`: add lazy cached `getOrComputeTrackContentHash(trackId)` computing SHA-256 on demand in background IO and caching on `tracks.content_sha256` (never hashing all files at startup).
   - In `player-store.ts`: when `adaptiveLibraryMvp` is enabled, consult `resolveAdaptivePlaybackSource(...)` at play/seek boundary so verified Local exact copies are preferred over Host without transcoding/downloading, while revoked Host fails closed cleanly.

4. Automated Tests:
   - Create `tests/m07-moments-and-gates.test.ts`, `tests/m07-adaptive-library.test.ts`, and `android/app/src/test/java/com/losslessplayer/android/M07MomentsAndDatabaseTest.kt`.

Run `npm run lint`, `npx tsx --test tests/m07-moments-and-gates.test.ts tests/m07-adaptive-library.test.ts`, and `.\gradlew.bat testDebugUnitTest` and report exact results.
