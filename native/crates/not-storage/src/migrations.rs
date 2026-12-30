use rusqlite::{Connection, Transaction};
use unicode_normalization::UnicodeNormalization;

use crate::guard::StorageError;

pub const CURRENT_SCHEMA_VERSION: i64 = 16;

/// Normalizes Vietnamese + Unicode text for accent-insensitive search parity with `vietnamese-search.ts`.
pub fn fold_vietnamese(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.nfd() {
        if ('\u{0300}'..='\u{036F}').contains(&ch) {
            continue;
        }
        match ch {
            'đ' | 'Đ' => out.push('d'),
            other => {
                for lower in other.to_lowercase() {
                    out.push(lower);
                }
            }
        }
    }
    out
}

pub fn now_iso8601() -> String {
    time::OffsetDateTime::now_utc()
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_| "2026-12-27T00:00:00Z".into())
}

fn table_has_column(tx: &Transaction<'_>, table: &str, col: &str) -> Result<bool, StorageError> {
    let mut stmt = tx.prepare(&format!("PRAGMA table_info(\"{table}\")"))?;
    let names: Vec<String> = stmt
        .query_map([], |r| r.get::<_, String>(1))?
        .filter_map(Result::ok)
        .collect();
    Ok(names.iter().any(|n| n == col))
}

fn add_column_if_missing(
    tx: &Transaction<'_>,
    table: &str,
    col: &str,
    alter_sql: &str,
) -> Result<(), StorageError> {
    if !table_has_column(tx, table, col)? {
        tx.execute_batch(alter_sql)?;
    }
    Ok(())
}

fn apply_v1_to_v13(tx: &Transaction<'_>, version: i64) -> Result<(), StorageError> {
    match version {
        1 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS tracks (
              id TEXT PRIMARY KEY,
              original_path TEXT NOT NULL,
              normalized_path TEXT NOT NULL UNIQUE,
              title TEXT NOT NULL,
              artist TEXT,
              album TEXT,
              duration_ms INTEGER,
              codec TEXT,
              container TEXT,
              sample_rate_hz INTEGER,
              bit_depth INTEGER,
              bitrate_bps INTEGER,
              file_size_bytes INTEGER,
              modified_at_ms INTEGER,
              status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'missing', 'error')),
              added_at TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_tracks_status ON tracks(status);
            CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
            CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);
            CREATE INDEX IF NOT EXISTS idx_tracks_added_at ON tracks(added_at);
            CREATE TABLE IF NOT EXISTS library_roots (
              id TEXT PRIMARY KEY,
              original_path TEXT NOT NULL,
              normalized_path TEXT NOT NULL UNIQUE,
              added_at TEXT NOT NULL,
              last_scanned_at TEXT,
              status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'missing'))
            );
            CREATE INDEX IF NOT EXISTS idx_library_roots_status ON library_roots(status);",
        )?,
        2 => {
            add_column_if_missing(tx, "tracks", "year", "ALTER TABLE tracks ADD COLUMN year INTEGER;")?;
            tx.execute_batch(
                "CREATE TABLE IF NOT EXISTS track_artwork (
                  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
                  custom_file TEXT, custom_mime TEXT, custom_hash TEXT,
                  embedded_cache_file TEXT, embedded_mime TEXT, embedded_hash TEXT,
                  folder_source_path TEXT, folder_cache_file TEXT, folder_mime TEXT, folder_hash TEXT,
                  source_mtime_ms INTEGER, updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS track_lyrics (
                  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
                  custom_format TEXT CHECK (custom_format IN ('lrc', 'txt')),
                  custom_content TEXT, embedded_content TEXT, updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS track_metadata_overrides (
                  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
                  title_override TEXT, artist_override TEXT, album_override TEXT, updated_at TEXT NOT NULL
                );",
            )?;
        }
        3 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS user_profile (
              id INTEGER PRIMARY KEY CHECK (id = 1),
              display_name TEXT NOT NULL DEFAULT 'Người nghe nhạc',
              avatar_file TEXT, avatar_mime TEXT, avatar_is_animated INTEGER NOT NULL DEFAULT 0,
              avatar_hash TEXT, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS app_preferences (
              key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS listening_sessions (
              id TEXT PRIMARY KEY, track_id TEXT NOT NULL,
              track_title_snapshot TEXT NOT NULL, artist_snapshot TEXT, album_snapshot TEXT,
              duration_ms INTEGER, started_at_ms INTEGER NOT NULL, ended_at_ms INTEGER NOT NULL,
              listened_ms INTEGER NOT NULL, qualified_play INTEGER NOT NULL DEFAULT 0,
              active_intervals_json TEXT, updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_listening_sessions_track_id ON listening_sessions(track_id);
            CREATE INDEX IF NOT EXISTS idx_listening_sessions_started_at ON listening_sessions(started_at_ms);
            CREATE INDEX IF NOT EXISTS idx_listening_sessions_ended_at ON listening_sessions(ended_at_ms);
            CREATE TABLE IF NOT EXISTS listening_daily_buckets (
              session_id TEXT NOT NULL REFERENCES listening_sessions(id) ON DELETE CASCADE,
              local_date TEXT NOT NULL,
              local_hour INTEGER NOT NULL CHECK (local_hour >= 0 AND local_hour <= 23),
              listened_ms INTEGER NOT NULL,
              PRIMARY KEY (session_id, local_date, local_hour)
            );
            CREATE INDEX IF NOT EXISTS idx_listening_daily_buckets_date ON listening_daily_buckets(local_date);
            CREATE INDEX IF NOT EXISTS idx_listening_daily_buckets_hour ON listening_daily_buckets(local_hour);",
        )?,
        4 => {
            for (col, sql) in [
                ("replaygain_track_gain_db", "ALTER TABLE tracks ADD COLUMN replaygain_track_gain_db REAL;"),
                ("replaygain_album_gain_db", "ALTER TABLE tracks ADD COLUMN replaygain_album_gain_db REAL;"),
                ("replaygain_track_peak", "ALTER TABLE tracks ADD COLUMN replaygain_track_peak REAL;"),
                ("replaygain_album_peak", "ALTER TABLE tracks ADD COLUMN replaygain_album_peak REAL;"),
            ] {
                add_column_if_missing(tx, "tracks", col, sql)?;
            }
            add_column_if_missing(
                tx,
                "library_roots",
                "auto_watch",
                "ALTER TABLE library_roots ADD COLUMN auto_watch INTEGER NOT NULL DEFAULT 1;",
            )?;
        }
        5 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS library_exclusions (
              id TEXT PRIMARY KEY,
              normalized_path TEXT NOT NULL UNIQUE,
              original_path TEXT NOT NULL,
              root_id TEXT,
              file_size_bytes INTEGER,
              modified_at_ms INTEGER,
              title TEXT, artist TEXT, album TEXT,
              reason TEXT NOT NULL DEFAULT 'user-removed',
              excluded_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_library_exclusions_path ON library_exclusions(normalized_path);
            CREATE INDEX IF NOT EXISTS idx_library_exclusions_root ON library_exclusions(root_id);",
        )?,
        6 => {
            for (col, sql) in [
                ("genre", "ALTER TABLE tracks ADD COLUMN genre TEXT;"),
                ("album_artist", "ALTER TABLE tracks ADD COLUMN album_artist TEXT;"),
                ("track_number", "ALTER TABLE tracks ADD COLUMN track_number INTEGER;"),
                ("track_total", "ALTER TABLE tracks ADD COLUMN track_total INTEGER;"),
                ("disc_number", "ALTER TABLE tracks ADD COLUMN disc_number INTEGER;"),
                ("disc_total", "ALTER TABLE tracks ADD COLUMN disc_total INTEGER;"),
                ("composer", "ALTER TABLE tracks ADD COLUMN composer TEXT;"),
                ("lyricist", "ALTER TABLE tracks ADD COLUMN lyricist TEXT;"),
                ("comment", "ALTER TABLE tracks ADD COLUMN comment TEXT;"),
                ("channels", "ALTER TABLE tracks ADD COLUMN channels INTEGER;"),
                ("encoder", "ALTER TABLE tracks ADD COLUMN encoder TEXT;"),
                ("file_name", "ALTER TABLE tracks ADD COLUMN file_name TEXT;"),
                ("availability_state", "ALTER TABLE tracks ADD COLUMN availability_state TEXT NOT NULL DEFAULT 'available';"),
                ("availability_reason", "ALTER TABLE tracks ADD COLUMN availability_reason TEXT;"),
                ("last_verified_at", "ALTER TABLE tracks ADD COLUMN last_verified_at TEXT;"),
            ] {
                add_column_if_missing(tx, "tracks", col, sql)?;
            }
            tx.execute_batch(
                "CREATE INDEX IF NOT EXISTS idx_tracks_availability_state ON tracks(availability_state);
                 CREATE INDEX IF NOT EXISTS idx_tracks_album_artist ON tracks(album_artist);",
            )?;
            for (col, sql) in [
                ("genre_override", "ALTER TABLE track_metadata_overrides ADD COLUMN genre_override TEXT;"),
                ("year_override", "ALTER TABLE track_metadata_overrides ADD COLUMN year_override INTEGER;"),
                ("album_artist_override", "ALTER TABLE track_metadata_overrides ADD COLUMN album_artist_override TEXT;"),
                ("track_number_override", "ALTER TABLE track_metadata_overrides ADD COLUMN track_number_override INTEGER;"),
                ("track_total_override", "ALTER TABLE track_metadata_overrides ADD COLUMN track_total_override INTEGER;"),
                ("disc_number_override", "ALTER TABLE track_metadata_overrides ADD COLUMN disc_number_override INTEGER;"),
                ("disc_total_override", "ALTER TABLE track_metadata_overrides ADD COLUMN disc_total_override INTEGER;"),
                ("composer_override", "ALTER TABLE track_metadata_overrides ADD COLUMN composer_override TEXT;"),
                ("lyricist_override", "ALTER TABLE track_metadata_overrides ADD COLUMN lyricist_override TEXT;"),
                ("comment_override", "ALTER TABLE track_metadata_overrides ADD COLUMN comment_override TEXT;"),
            ] {
                add_column_if_missing(tx, "track_metadata_overrides", col, sql)?;
            }
            for (col, sql) in [
                ("recursive", "ALTER TABLE library_roots ADD COLUMN recursive INTEGER NOT NULL DEFAULT 1;"),
                ("enabled", "ALTER TABLE library_roots ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;"),
                ("availability_state", "ALTER TABLE library_roots ADD COLUMN availability_state TEXT NOT NULL DEFAULT 'available';"),
                ("availability_reason", "ALTER TABLE library_roots ADD COLUMN availability_reason TEXT;"),
                ("last_successful_scan_at", "ALTER TABLE library_roots ADD COLUMN last_successful_scan_at TEXT;"),
            ] {
                add_column_if_missing(tx, "library_roots", col, sql)?;
            }
        }
        7 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS playlists (
              id TEXT PRIMARY KEY, name TEXT NOT NULL,
              description TEXT NOT NULL DEFAULT '',
              custom_artwork_file TEXT, custom_artwork_mime TEXT, custom_artwork_hash TEXT,
              sort_order INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_playlists_sort_order ON playlists(sort_order, updated_at);
            CREATE TABLE IF NOT EXISTS playlist_tracks (
              id TEXT PRIMARY KEY,
              playlist_id TEXT NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
              track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
              position INTEGER NOT NULL, added_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist_pos ON playlist_tracks(playlist_id, position);
            CREATE INDEX IF NOT EXISTS idx_playlist_tracks_track ON playlist_tracks(track_id);
            CREATE TABLE IF NOT EXISTS favorites (
              track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
              added_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_favorites_added_at ON favorites(added_at);",
        )?,
        8 => {
            add_column_if_missing(
                tx,
                "tracks",
                "metadata_version",
                "ALTER TABLE tracks ADD COLUMN metadata_version INTEGER NOT NULL DEFAULT 1;",
            )?;
            tx.execute_batch("CREATE INDEX IF NOT EXISTS idx_tracks_metadata_version ON tracks(metadata_version);")?;
        }
        9 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS connect_host_config (
              id INTEGER PRIMARY KEY CHECK (id = 1),
              enabled INTEGER NOT NULL DEFAULT 0, auto_start INTEGER NOT NULL DEFAULT 0,
              display_name TEXT NOT NULL DEFAULT 'DoReMi Desktop',
              port INTEGER NOT NULL DEFAULT 48620,
              bind_address TEXT NOT NULL DEFAULT 'auto-private',
              max_active_clients INTEGER NOT NULL DEFAULT 3,
              max_requests_per_device INTEGER NOT NULL DEFAULT 4,
              max_global_requests INTEGER NOT NULL DEFAULT 12,
              updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS connect_shared_sources (
              id TEXT PRIMARY KEY,
              root_id TEXT NOT NULL UNIQUE REFERENCES library_roots(id) ON DELETE CASCADE,
              enabled INTEGER NOT NULL DEFAULT 1, added_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS connect_authorized_devices (
              device_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, platform TEXT NOT NULL,
              auth_state TEXT NOT NULL DEFAULT 'authorized' CHECK (auth_state IN ('authorized', 'revoked')),
              token_hash TEXT NOT NULL, token_salt TEXT NOT NULL, enrolled_at TEXT NOT NULL,
              last_activity_at TEXT, last_ip TEXT, revoked_at TEXT
            );
            CREATE TABLE IF NOT EXISTS connect_remembered_hosts (
              host_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, last_address TEXT NOT NULL,
              port INTEGER NOT NULL, pinned_fingerprint TEXT NOT NULL, short_fingerprint TEXT NOT NULL,
              device_id TEXT NOT NULL, api_version TEXT NOT NULL DEFAULT '1',
              credential_ref TEXT NOT NULL, last_connected_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );",
        )?,
        10 => {
            for (table, col, sql) in [
                ("connect_host_config", "remote_provider", "ALTER TABLE connect_host_config ADD COLUMN remote_provider TEXT NOT NULL DEFAULT 'tailscale-funnel';"),
                ("connect_host_config", "remote_public_port", "ALTER TABLE connect_host_config ADD COLUMN remote_public_port INTEGER NOT NULL DEFAULT 443;"),
                ("connect_host_config", "remote_mount_path", "ALTER TABLE connect_host_config ADD COLUMN remote_mount_path TEXT NOT NULL DEFAULT '/doremi-connect';"),
                ("connect_host_config", "remote_endpoint_generation", "ALTER TABLE connect_host_config ADD COLUMN remote_endpoint_generation INTEGER NOT NULL DEFAULT 1;"),
                ("connect_host_config", "remote_owned_route_json", "ALTER TABLE connect_host_config ADD COLUMN remote_owned_route_json TEXT;"),
                ("connect_host_config", "remote_user_acknowledged", "ALTER TABLE connect_host_config ADD COLUMN remote_user_acknowledged INTEGER NOT NULL DEFAULT 0;"),
                ("connect_authorized_devices", "remote_access_enabled", "ALTER TABLE connect_authorized_devices ADD COLUMN remote_access_enabled INTEGER NOT NULL DEFAULT 0;"),
                ("connect_authorized_devices", "remote_token_hash", "ALTER TABLE connect_authorized_devices ADD COLUMN remote_token_hash TEXT NOT NULL DEFAULT '';"),
                ("connect_authorized_devices", "remote_token_salt", "ALTER TABLE connect_authorized_devices ADD COLUMN remote_token_salt TEXT NOT NULL DEFAULT '';"),
                ("connect_authorized_devices", "remote_granted_at", "ALTER TABLE connect_authorized_devices ADD COLUMN remote_granted_at TEXT;"),
                ("connect_remembered_hosts", "preferred_transport", "ALTER TABLE connect_remembered_hosts ADD COLUMN preferred_transport TEXT NOT NULL DEFAULT 'lan-direct';"),
                ("connect_remembered_hosts", "remote_descriptor_json", "ALTER TABLE connect_remembered_hosts ADD COLUMN remote_descriptor_json TEXT;"),
                ("connect_remembered_hosts", "remote_credential_ref", "ALTER TABLE connect_remembered_hosts ADD COLUMN remote_credential_ref TEXT;"),
                ("connect_remembered_hosts", "last_remote_connected_at", "ALTER TABLE connect_remembered_hosts ADD COLUMN last_remote_connected_at TEXT;"),
            ] {
                add_column_if_missing(tx, table, col, sql)?;
            }
        }
        11 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS listening_events (
              id TEXT PRIMARY KEY, schema_version INTEGER NOT NULL DEFAULT 1,
              playback_session_id TEXT NOT NULL, device_id TEXT NOT NULL,
              canonical_track_id TEXT NOT NULL, source_track_id TEXT NOT NULL,
              source_type TEXT NOT NULL DEFAULT 'unknown' CHECK (source_type IN ('local', 'lan', 'remote-https', 'gdrive', 'unknown')),
              track_title_snapshot TEXT NOT NULL, artist_snapshot TEXT, album_snapshot TEXT,
              genre_snapshot TEXT, release_year INTEGER,
              started_at_ms INTEGER NOT NULL, ended_at_ms INTEGER NOT NULL,
              actual_listened_ms INTEGER NOT NULL, track_duration_ms INTEGER,
              qualified_play INTEGER NOT NULL DEFAULT 0, completion_pct REAL,
              skip_reason TEXT, seek_count INTEGER NOT NULL DEFAULT 0, repeat_count INTEGER NOT NULL DEFAULT 0,
              shuffle_active INTEGER, tz_offset_min INTEGER, active_intervals_json TEXT,
              source_codec TEXT, source_container TEXT, source_sample_rate_hz INTEGER,
              source_bit_depth INTEGER, source_channels INTEGER,
              playback_engine TEXT DEFAULT 'unknown' CHECK (playback_engine IN ('webaudio', 'native', 'unknown')),
              output_mode TEXT DEFAULT 'unknown' CHECK (output_mode IN ('webaudio-shared', 'wasapi-shared', 'wasapi-exclusive', 'unknown')),
              output_sample_rate_hz INTEGER, output_bit_depth INTEGER, output_device_name TEXT,
              dsp_active INTEGER, bit_perfect_verified INTEGER,
              provenance TEXT NOT NULL DEFAULT 'ecu-v11', is_finalized INTEGER NOT NULL DEFAULT 0,
              created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_listening_events_started_at ON listening_events(started_at_ms);
            CREATE INDEX IF NOT EXISTS idx_listening_events_canonical_track ON listening_events(canonical_track_id);
            CREATE TABLE IF NOT EXISTS listening_event_daily_buckets (
              event_id TEXT NOT NULL REFERENCES listening_events(id) ON DELETE CASCADE,
              local_date TEXT NOT NULL, local_hour INTEGER NOT NULL CHECK (local_hour >= 0 AND local_hour <= 23),
              listened_ms INTEGER NOT NULL, PRIMARY KEY (event_id, local_date, local_hour)
            );
            CREATE TABLE IF NOT EXISTS recap_archives (
              id TEXT PRIMARY KEY, period_type TEXT NOT NULL, period_key TEXT NOT NULL,
              payload_json TEXT NOT NULL, generated_at TEXT NOT NULL
            );",
        )?,
        12 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS cloud_accounts (
              account_id TEXT PRIMARY KEY, provider TEXT NOT NULL DEFAULT 'gdrive',
              email TEXT, display_name TEXT, status TEXT NOT NULL DEFAULT 'disconnected',
              last_error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS cloud_folders (
              id TEXT PRIMARY KEY,
              account_id TEXT NOT NULL REFERENCES cloud_accounts(account_id) ON DELETE CASCADE,
              folder_id TEXT NOT NULL, folder_name TEXT NOT NULL,
              last_sync_token TEXT, last_scanned_at TEXT, status TEXT NOT NULL DEFAULT 'active',
              UNIQUE(account_id, folder_id)
            );
            CREATE TABLE IF NOT EXISTS cloud_tracks (
              track_id TEXT PRIMARY KEY,
              account_id TEXT NOT NULL REFERENCES cloud_accounts(account_id) ON DELETE CASCADE,
              file_id TEXT NOT NULL, folder_id TEXT NOT NULL, revision_id TEXT,
              title TEXT NOT NULL, artist TEXT, album TEXT, album_artist TEXT,
              track_number INTEGER, disc_number INTEGER, genre TEXT, release_year INTEGER,
              duration_ms INTEGER, codec TEXT, container TEXT, sample_rate_hz INTEGER,
              bit_depth INTEGER, channels INTEGER, file_size_bytes INTEGER,
              md5_checksum TEXT, mime_type TEXT,
              status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'unavailable', 'trashed')),
              updated_at TEXT NOT NULL, UNIQUE(account_id, file_id)
            );
            CREATE TABLE IF NOT EXISTS cloud_cache_entries (
              cache_key TEXT PRIMARY KEY, account_id TEXT NOT NULL, file_id TEXT NOT NULL,
              revision_id TEXT, local_path TEXT NOT NULL, size_bytes INTEGER NOT NULL DEFAULT 0,
              expected_size_bytes INTEGER, md5_checksum TEXT,
              is_pinned_offline INTEGER NOT NULL DEFAULT 0, is_complete INTEGER NOT NULL DEFAULT 0,
              last_accessed_at TEXT NOT NULL, created_at TEXT NOT NULL
            );",
        )?,
        13 => tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS cloud_download_jobs (
              job_id TEXT PRIMARY KEY, track_id TEXT NOT NULL, source_id TEXT NOT NULL,
              account_id TEXT NOT NULL, file_id TEXT NOT NULL, mode TEXT NOT NULL,
              title TEXT NOT NULL, artist TEXT, artwork_url TEXT,
              destination_dir TEXT, final_path TEXT, temp_path TEXT,
              expected_size_bytes INTEGER, downloaded_bytes INTEGER NOT NULL DEFAULT 0,
              speed_bytes_per_sec REAL, status TEXT NOT NULL,
              collision_policy TEXT NOT NULL DEFAULT 'rename',
              import_to_local INTEGER NOT NULL DEFAULT 0, error_message TEXT,
              created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );",
        )?,
        _ => {}
    }
    Ok(())
}

pub fn run_migrations(conn: &mut Connection) -> Result<Vec<i64>, StorageError> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
          version INTEGER PRIMARY KEY,
          name TEXT NOT NULL,
          applied_at TEXT NOT NULL
        );",
    )?;

    let existing: Vec<i64> = {
        let mut stmt = conn.prepare("SELECT version FROM schema_migrations ORDER BY version ASC")?;
        stmt.query_map([], |r| r.get(0))?
            .filter_map(Result::ok)
            .collect()
    };

    if let Some(&max_ver) = existing.iter().max()
        && max_ver > CURRENT_SCHEMA_VERSION
    {
        return Err(StorageError::Migration(format!(
            "UNSUPPORTED_FUTURE_SCHEMA: database schema v{max_ver} > supported v{CURRENT_SCHEMA_VERSION}"
        )));
    }

    let names = [
        (1, "001_initial_library_schema"),
        (2, "002_stage3_artwork_lyrics_metadata_overrides"),
        (3, "003_stage5_profile_preferences_stats"),
        (4, "004_stage6_replaygain_watcher_backup"),
        (5, "005_phase8_library_exclusions"),
        (6, "006_phase3_library_sources_availability_metadata"),
        (7, "007_phase3_playlists_favorites_and_demo_cleanup"),
        (8, "008_phase451_track_metadata_version"),
        (9, "009_phase61_connect_hybrid_server"),
        (10, "010_phase63_remote_https_access"),
        (11, "011_ecu_listening_history_foundation"),
        (12, "012_ecu_google_drive_cloud_library"),
        (13, "013_fix4_download_manager_and_storage"),
        (14, "014_connect_installation_identity"),
        (15, "015_m04_stable_identity_and_search"),
        (16, "016_m07_track_moments"),
    ];

    for (ver, name) in names {
        if existing.contains(&ver) {
            continue;
        }
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        if ver <= 13 {
            apply_v1_to_v13(&tx, ver)?;
        } else if ver == 14 {
            add_column_if_missing(
                &tx,
                "connect_authorized_devices",
                "client_installation_id",
                "ALTER TABLE connect_authorized_devices ADD COLUMN client_installation_id TEXT;",
            )?;
            tx.execute_batch(
                "CREATE UNIQUE INDEX IF NOT EXISTS idx_connect_installation_id
                 ON connect_authorized_devices(client_installation_id);",
            )?;
        } else if ver == 15 {
            let now = now_iso8601();
            tx.execute_batch(
                "CREATE TABLE IF NOT EXISTS source_records (
                  source_id TEXT PRIMARY KEY,
                  kind TEXT NOT NULL CHECK (kind IN ('local', 'host', 'remote', 'cloud')),
                  display_name TEXT NOT NULL,
                  availability_state TEXT NOT NULL DEFAULT 'available',
                  endpoint_hint TEXT,
                  auth_state TEXT NOT NULL DEFAULT 'none',
                  last_seen_at TEXT,
                  updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS track_identities (
                  track_id TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
                  source_id TEXT NOT NULL DEFAULT 'local',
                  content_sha256 TEXT,
                  content_hash_size INTEGER,
                  content_hash_mtime_ms INTEGER,
                  recording_edition_hint TEXT,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_track_identities_sha256 ON track_identities(content_sha256);
                CREATE INDEX IF NOT EXISTS idx_track_identities_source ON track_identities(source_id);",
            )?;
            tx.execute(
                "INSERT OR IGNORE INTO source_records (source_id, kind, display_name, availability_state, auth_state, updated_at)
                 VALUES ('local', 'local', 'Máy tính này', 'available', 'none', ?1)",
                [&now],
            )?;

            for (col, sql) in [
                ("title_folded", "ALTER TABLE tracks ADD COLUMN title_folded TEXT;"),
                ("artist_folded", "ALTER TABLE tracks ADD COLUMN artist_folded TEXT;"),
                ("album_folded", "ALTER TABLE tracks ADD COLUMN album_folded TEXT;"),
                ("genre_folded", "ALTER TABLE tracks ADD COLUMN genre_folded TEXT;"),
            ] {
                add_column_if_missing(&tx, "tracks", col, sql)?;
            }
            tx.execute_batch(
                "CREATE INDEX IF NOT EXISTS idx_tracks_title_folded ON tracks(title_folded);
                 CREATE INDEX IF NOT EXISTS idx_tracks_artist_folded ON tracks(artist_folded);
                 CREATE INDEX IF NOT EXISTS idx_tracks_album_folded ON tracks(album_folded);",
            )?;

            // Backfill folded search columns & local track_identities without mutating original tags
            let rows: Vec<(String, String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>)> = {
                let mut stmt = tx.prepare(
                    "SELECT t.id, t.title, t.artist, t.album, t.genre,
                            m.title_override, m.artist_override, m.album_override, m.genre_override
                     FROM tracks t
                     LEFT JOIN track_metadata_overrides m ON m.track_id = t.id",
                )?;
                stmt.query_map([], |r| {
                    Ok((
                        r.get(0)?,
                        r.get(1)?,
                        r.get(2)?,
                        r.get(3)?,
                        r.get(4)?,
                        r.get(5)?,
                        r.get(6)?,
                        r.get(7)?,
                        r.get(8)?,
                    ))
                })?
                .filter_map(Result::ok)
                .collect()
            };

            {
                let mut upd = tx.prepare(
                    "UPDATE tracks
                     SET title_folded = ?1, artist_folded = ?2, album_folded = ?3, genre_folded = ?4
                     WHERE id = ?5",
                )?;
                let mut ins_id = tx.prepare(
                    "INSERT OR IGNORE INTO track_identities (track_id, source_id, created_at, updated_at)
                     VALUES (?1, 'local', ?2, ?2)",
                )?;
                for (id, t, a, al, g, to, ao, alo, go) in rows {
                    let eff_t = to.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or(&t);
                    let eff_a = ao.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or(a.as_deref().unwrap_or(""));
                    let eff_al = alo.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or(al.as_deref().unwrap_or(""));
                    let eff_g = go.as_deref().map(str::trim).filter(|s| !s.is_empty()).unwrap_or(g.as_deref().unwrap_or(""));
                    upd.execute(rusqlite::params![
                        fold_vietnamese(eff_t),
                        fold_vietnamese(eff_a),
                        fold_vietnamese(eff_al),
                        fold_vietnamese(eff_g),
                        id
                    ])?;
                    ins_id.execute(rusqlite::params![id, now])?;
                }
            }
        } else if ver == 16 {
            tx.execute_batch(
                "CREATE TABLE IF NOT EXISTS track_moments (
                  id TEXT PRIMARY KEY,
                  track_id TEXT NOT NULL,
                  recording_identity TEXT NOT NULL,
                  edition_signature TEXT,
                  timestamp_ms INTEGER NOT NULL CHECK (timestamp_ms >= 0),
                  track_duration_ms INTEGER NOT NULL DEFAULT 0,
                  label TEXT NOT NULL DEFAULT '',
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL,
                  revision INTEGER NOT NULL DEFAULT 1,
                  deleted_at TEXT,
                  source_device_id TEXT
                );
                CREATE INDEX IF NOT EXISTS idx_track_moments_track
                  ON track_moments(track_id, deleted_at, timestamp_ms);
                CREATE INDEX IF NOT EXISTS idx_track_moments_recording
                  ON track_moments(recording_identity, deleted_at);",
            )?;
        }
        tx.execute(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
            rusqlite::params![ver, name, now_iso8601()],
        )?;
        tx.commit()?;
    }

    let mut stmt = conn.prepare("SELECT version FROM schema_migrations ORDER BY version ASC")?;
    let all: Vec<i64> = stmt
        .query_map([], |r| r.get(0))?
        .filter_map(Result::ok)
        .collect();
    Ok(all)
}
