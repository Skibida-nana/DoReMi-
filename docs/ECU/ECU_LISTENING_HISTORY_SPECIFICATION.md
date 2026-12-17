# ECU_LISTENING_HISTORY_SPECIFICATION.md — Listening History Engine

## 1. Audit of Existing Implementation (v1.1.0)
- **Current Storage:** SQLite `v10` tables `listening_sessions` & `listening_daily_buckets` (`src/main/database/migrations.ts:134-166`) + `localStorage` fallback `doremi_listening_sessions_v1` in `ui-store.ts`.
- **Current Instrumentation (`src/renderer/src/player/audio-engine.ts:2138-2185`):**
  - Tracks active intervals (`activeIntervals`) excluding pause, buffering, and seek skips.
  - **Critical Gap 1:** Line 2140 (`if (this.externalTrackResolver?.ownsTrackId(track.id)) return;`) **completely skips** all Remote/LAN Connect tracks!
  - **Critical Gap 2:** Missing `source_type`, `audio_format`, `sample_rate_hz`, `bit_depth`, `output_mode`, `output_sample_rate_hz`, `output_bit_depth`, `bit_perfect_verified`, `dsp_enabled`, `output_device`, `genre`, `release_year`, `skip_count`, `seek_count`, `repeat_mode`, `shuffle_enabled`, and `device_id`.
  - **Critical Gap 3:** `ui-store.ts` `listeningSessions` loads all sessions into renderer memory; will not scale to multi-year histories.

## 2. Proposed SQLite `v11` Additive Schema
Preserve `listening_sessions` & `listening_daily_buckets` untouched. Add:
- **`listening_events`**:
  - `id TEXT PRIMARY KEY`, `playback_session_id TEXT NOT NULL`, `device_id TEXT NOT NULL`
  - `canonical_track_id TEXT NOT NULL`, `source_track_id TEXT NOT NULL`, `source_type TEXT NOT NULL` (`local` | `lan` | `remote-https` | `gdrive`)
  - Snapshots: `title TEXT NOT NULL`, `artist TEXT`, `album TEXT`, `genre TEXT`, `release_year INTEGER`, `duration_ms INTEGER`
  - Timing: `started_at_ms INTEGER NOT NULL`, `ended_at_ms INTEGER NOT NULL`, `actual_listened_ms INTEGER NOT NULL`, `qualified_play INTEGER NOT NULL DEFAULT 0`, `completion_pct REAL`, `active_intervals_json TEXT`, `tz_offset_min INTEGER NOT NULL`
  - Interaction: `skip_reason TEXT`, `seek_count INTEGER NOT NULL DEFAULT 0`, `repeat_count INTEGER NOT NULL DEFAULT 0`, `shuffle_active INTEGER NOT NULL DEFAULT 0`
  - Audio & Output (strictly separated): `audio_codec TEXT`, `source_sample_rate_hz INTEGER`, `source_bit_depth INTEGER`, `source_channels INTEGER`, `playback_engine TEXT` (`webaudio` | `native`), `output_mode TEXT` (`webaudio-shared` | `wasapi-shared` | `wasapi-exclusive` | `unknown`), `output_sample_rate_hz INTEGER`, `output_bit_depth INTEGER`, `bit_perfect_verified INTEGER NOT NULL DEFAULT 0`, `dsp_active INTEGER NOT NULL DEFAULT 0`, `output_device_name TEXT`
  - `created_at TEXT NOT NULL`, `updated_at TEXT NOT NULL`
- **`recap_archives`**:
  - `id TEXT PRIMARY KEY` (e.g. `yearly:2026`, `monthly:2026-12`), `period_type TEXT NOT NULL`, `period_key TEXT NOT NULL`, `payload_json TEXT NOT NULL`, `generated_at TEXT NOT NULL`
- **Indexes:** `(started_at_ms)`, `(canonical_track_id)`, `(source_type)`, `(qualified_play, started_at_ms)`.

## 3. Event Correctness & Privacy Rules
- **Qualified Play:** `actual_listened_ms >= 30_000` (or `>= 50%` of `duration_ms` when `duration_ms < 60_000`), max 1 qualified play per `listening_events` row (new row on Repeat One loop).
- **Zero Inflation:** Pause, buffering, seek jumps, network retries, and device-switch stalls close/pause the active interval immediately.
- **Durability:** Checkpoint every `15s` of active playback + on pause/track-change/seek/shutdown (`before-quit` flush).
- **Honest Output:** `bit_perfect_verified` is `1` ONLY if `playback_engine = 'native'` AND `output_mode = 'wasapi-exclusive'` AND `dsp_active = 0` AND hardware/driver format match is confirmed; otherwise `0` (never inferred from FLAC alone).
- **Migration:** On `v11` upgrade, backfill `listening_events` from existing `listening_sessions` with `source_type = 'local'`, `output_mode = 'unknown'`, `bit_perfect_verified = 0`. Never fabricate data.
- **Privacy:** `historyPersonalizationEnabled = false` (Private Listening) prevents new writes while preserving existing history; user can delete history by range/all or export JSON backup.
