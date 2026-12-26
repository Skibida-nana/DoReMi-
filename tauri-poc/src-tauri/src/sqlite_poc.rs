use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, backup::Backup};
use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

use crate::isolation::assert_path_isolated;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteInspectReport {
    pub db_path: String,
    pub read_only: bool,
    pub integrity_ok: bool,
    pub integrity_messages: Vec<String>,
    pub foreign_key_violations: usize,
    pub journal_mode: String,
    pub schema_migrations_max: i64,
    pub schema_migrations_count: i64,
    pub tables: Vec<TableCountDto>,
    pub indexes_count: usize,
    pub counts: LibraryCountsDto,
    pub sample_session_keys: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableCountDto {
    pub name: String,
    pub row_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryCountsDto {
    pub tracks: i64,
    pub distinct_albums: i64,
    pub distinct_artists: i64,
    pub playlists: i64,
    pub playlist_tracks: i64,
    pub favorites: i64,
    pub library_roots: i64,
    pub listening_sessions: i64,
    pub listening_events: i64,
    pub track_artwork: i64,
    pub track_lyrics: i64,
    pub app_preferences: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteTrackQuery {
    pub search: Option<String>,
    pub sort_by: Option<String>,
    pub descending: Option<bool>,
    pub offset: Option<usize>,
    pub limit: Option<usize>,
    pub favorites_only: Option<bool>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteTrackRow {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: i64,
    pub codec: String,
    pub sample_rate_hz: i64,
    pub bit_depth: Option<i64>,
    pub channels: i64,
    pub track_number: Option<i64>,
    pub is_favorite: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteTracksPage {
    pub items: Vec<SqliteTrackRow>,
    pub total: usize,
    pub offset: usize,
    pub limit: usize,
    pub has_more: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqlitePlaylistSummary {
    pub id: String,
    pub name: String,
    pub track_count: usize,
    pub ordered_track_ids: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteAlbumSummary {
    pub album: String,
    pub artist: String,
    pub track_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteArtistSummary {
    pub artist: String,
    pub track_count: i64,
    pub album_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SqliteWritableTxReport {
    pub clone_db_path: String,
    pub backup_api_ok: bool,
    pub wal_mode_enabled: bool,
    pub transaction_commit_ok: bool,
    pub rollback_on_error_ok: bool,
    pub corrupt_db_rejected: bool,
    pub corrupt_error_message: String,
    pub integrity_after_tx_ok: bool,
    pub foreign_key_violations_after_tx: usize,
}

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

fn open_readonly(db_path: &Path) -> Result<Connection, String> {
    assert_path_isolated(db_path)?;
    if !db_path.exists() {
        return Err(format!("SQLITE_NOT_FOUND: '{}'", db_path.display()));
    }
    let conn = Connection::open_with_flags(
        db_path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|e| format!("SQLITE_OPEN_FAILED: {e}"))?;
    conn.busy_timeout(Duration::from_millis(5000))
        .map_err(|e| format!("SQLITE_BUSY_TIMEOUT_FAILED: {e}"))?;
    Ok(conn)
}

pub fn inspect_readonly(db_path: &Path) -> Result<SqliteInspectReport, String> {
    let conn = open_readonly(db_path)?;

    let mut integrity_stmt = conn
        .prepare("PRAGMA integrity_check")
        .map_err(|e| format!("SQLITE_INTEGRITY_ERR: {e}"))?;
    let integrity_messages: Vec<String> = integrity_stmt
        .query_map([], |row| row.get(0))
        .map_err(|e| format!("SQLITE_INTEGRITY_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();
    let integrity_ok = integrity_messages.len() == 1 && integrity_messages[0] == "ok";

    let mut fk_stmt = conn
        .prepare("PRAGMA foreign_key_check")
        .map_err(|e| format!("SQLITE_FK_ERR: {e}"))?;
    let foreign_key_violations = fk_stmt
        .query_map([], |_| Ok(()))
        .map_err(|e| format!("SQLITE_FK_QUERY: {e}"))?
        .count();

    let journal_mode: String = conn
        .query_row("PRAGMA journal_mode", [], |r| r.get(0))
        .unwrap_or_else(|_| "unknown".into());

    let mut table_stmt = conn
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .map_err(|e| format!("SQLITE_SCHEMA_ERR: {e}"))?;
    let table_names: Vec<String> = table_stmt
        .query_map([], |r| r.get(0))
        .map_err(|e| format!("SQLITE_SCHEMA_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();

    let mut tables = Vec::with_capacity(table_names.len());
    for name in &table_names {
        let escaped = name.replace('"', "\"\"");
        let count: i64 = conn
            .query_row(&format!("SELECT COUNT(*) FROM \"{escaped}\""), [], |r| {
                r.get(0)
            })
            .unwrap_or(0);
        tables.push(TableCountDto {
            name: name.clone(),
            row_count: count,
        });
    }

    let indexes_count: usize = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='index'",
            [],
            |r| r.get::<_, i64>(0),
        )
        .unwrap_or(0) as usize;

    let count_of = |sql: &str| -> i64 { conn.query_row(sql, [], |r| r.get(0)).unwrap_or(0) };

    let counts = LibraryCountsDto {
        tracks: count_of("SELECT COUNT(*) FROM tracks"),
        distinct_albums: count_of("SELECT COUNT(DISTINCT album) FROM tracks"),
        distinct_artists: count_of("SELECT COUNT(DISTINCT artist) FROM tracks"),
        playlists: count_of("SELECT COUNT(*) FROM playlists"),
        playlist_tracks: count_of("SELECT COUNT(*) FROM playlist_tracks"),
        favorites: count_of("SELECT COUNT(*) FROM favorites"),
        library_roots: count_of("SELECT COUNT(*) FROM library_roots"),
        listening_sessions: count_of("SELECT COUNT(*) FROM listening_sessions"),
        listening_events: count_of("SELECT COUNT(*) FROM listening_events"),
        track_artwork: count_of("SELECT COUNT(*) FROM track_artwork"),
        track_lyrics: count_of("SELECT COUNT(*) FROM track_lyrics"),
        app_preferences: count_of("SELECT COUNT(*) FROM app_preferences"),
    };

    let schema_migrations_count = count_of("SELECT COUNT(*) FROM schema_migrations");
    let schema_migrations_max = count_of("SELECT COALESCE(MAX(version), 0) FROM schema_migrations");

    let mut sample_session_keys = Vec::new();
    if let Some(parent) = db_path.parent() {
        let sess_path = parent.join("session-restore.v1.json");
        if sess_path.exists()
            && let Ok(text) = fs::read_to_string(&sess_path)
            && let Ok(val) = serde_json::from_str::<serde_json::Value>(&text)
            && let Some(obj) = val.as_object()
        {
            sample_session_keys = obj.keys().cloned().collect();
            sample_session_keys.sort();
        }
    }

    Ok(SqliteInspectReport {
        db_path: db_path.to_string_lossy().into_owned(),
        read_only: true,
        integrity_ok,
        integrity_messages,
        foreign_key_violations,
        journal_mode,
        schema_migrations_max,
        schema_migrations_count,
        tables,
        indexes_count,
        counts,
        sample_session_keys,
    })
}

pub fn query_tracks_readonly(
    db_path: &Path,
    query: &SqliteTrackQuery,
) -> Result<SqliteTracksPage, String> {
    let conn = open_readonly(db_path)?;
    let fav_only = query.favorites_only.unwrap_or(false);
    let sql = if fav_only {
        "SELECT t.id, COALESCE(t.title,''), COALESCE(t.artist,''), COALESCE(t.album,''),
                COALESCE(t.duration_ms,0), COALESCE(t.codec,''), COALESCE(t.sample_rate_hz,0),
                t.bit_depth, COALESCE(t.channels,2), t.track_number, 1
         FROM tracks t
         INNER JOIN favorites f ON f.track_id = t.id"
    } else {
        "SELECT t.id, COALESCE(t.title,''), COALESCE(t.artist,''), COALESCE(t.album,''),
                COALESCE(t.duration_ms,0), COALESCE(t.codec,''), COALESCE(t.sample_rate_hz,0),
                t.bit_depth, COALESCE(t.channels,2), t.track_number,
                CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END
         FROM tracks t
         LEFT JOIN favorites f ON f.track_id = t.id"
    };

    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("SQLITE_TRACKS_PREPARE: {e}"))?;
    let mut rows: Vec<SqliteTrackRow> = stmt
        .query_map([], |r| {
            Ok(SqliteTrackRow {
                id: r.get(0)?,
                title: r.get(1)?,
                artist: r.get(2)?,
                album: r.get(3)?,
                duration_ms: r.get(4)?,
                codec: r.get(5)?,
                sample_rate_hz: r.get(6)?,
                bit_depth: r.get(7)?,
                channels: r.get(8)?,
                track_number: r.get(9)?,
                is_favorite: r.get::<_, i64>(10)? != 0,
            })
        })
        .map_err(|e| format!("SQLITE_TRACKS_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();

    if let Some(q) = &query.search {
        let needle = fold_vietnamese(q.trim());
        if !needle.is_empty() {
            rows.retain(|row| {
                fold_vietnamese(&row.title).contains(&needle)
                    || fold_vietnamese(&row.artist).contains(&needle)
                    || fold_vietnamese(&row.album).contains(&needle)
                    || row.codec.to_ascii_lowercase().contains(&needle)
            });
        }
    }

    let sort_by = query.sort_by.as_deref().unwrap_or("title");
    let desc = query.descending.unwrap_or(false);
    rows.sort_by(|a, b| {
        let ord = match sort_by {
            "artist" => a
                .artist
                .to_lowercase()
                .cmp(&b.artist.to_lowercase())
                .then_with(|| a.album.to_lowercase().cmp(&b.album.to_lowercase()))
                .then_with(|| a.track_number.cmp(&b.track_number)),
            "album" => a
                .album
                .to_lowercase()
                .cmp(&b.album.to_lowercase())
                .then_with(|| a.track_number.cmp(&b.track_number)),
            "duration" => a.duration_ms.cmp(&b.duration_ms),
            "sampleRate" => a.sample_rate_hz.cmp(&b.sample_rate_hz),
            _ => a
                .title
                .to_lowercase()
                .cmp(&b.title.to_lowercase())
                .then_with(|| a.id.cmp(&b.id)),
        };
        if desc { ord.reverse() } else { ord }
    });

    let total = rows.len();
    let offset = query.offset.unwrap_or(0).min(total);
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let end = (offset + limit).min(total);
    let items = rows[offset..end].to_vec();

    Ok(SqliteTracksPage {
        items,
        total,
        offset,
        limit,
        has_more: end < total,
    })
}

pub fn query_playlists_readonly(db_path: &Path) -> Result<Vec<SqlitePlaylistSummary>, String> {
    let conn = open_readonly(db_path)?;
    let mut p_stmt = conn
        .prepare("SELECT id, name FROM playlists ORDER BY created_at ASC, id ASC")
        .map_err(|e| format!("SQLITE_PLAYLISTS_ERR: {e}"))?;
    let playlists: Vec<(String, String)> = p_stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(|e| format!("SQLITE_PLAYLISTS_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();

    let mut pt_stmt = conn
        .prepare("SELECT track_id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY position ASC")
        .map_err(|e| format!("SQLITE_PLAYLIST_TRACKS_ERR: {e}"))?;

    let mut out = Vec::with_capacity(playlists.len());
    for (id, name) in playlists {
        let track_ids: Vec<String> = pt_stmt
            .query_map([&id], |r| r.get(0))
            .map_err(|e| format!("SQLITE_PLAYLIST_TRACKS_QUERY: {e}"))?
            .filter_map(Result::ok)
            .collect();
        out.push(SqlitePlaylistSummary {
            id,
            name,
            track_count: track_ids.len(),
            ordered_track_ids: track_ids,
        });
    }
    Ok(out)
}

pub fn query_albums_readonly(db_path: &Path) -> Result<Vec<SqliteAlbumSummary>, String> {
    let conn = open_readonly(db_path)?;
    let mut stmt = conn
        .prepare(
            "SELECT COALESCE(album,'Unknown Album'), MIN(COALESCE(artist,'Unknown Artist')), COUNT(*)
             FROM tracks GROUP BY album ORDER BY LOWER(album) ASC",
        )
        .map_err(|e| format!("SQLITE_ALBUMS_ERR: {e}"))?;
    let out = stmt
        .query_map([], |r| {
            Ok(SqliteAlbumSummary {
                album: r.get(0)?,
                artist: r.get(1)?,
                track_count: r.get(2)?,
            })
        })
        .map_err(|e| format!("SQLITE_ALBUMS_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();
    Ok(out)
}

pub fn query_artists_readonly(db_path: &Path) -> Result<Vec<SqliteArtistSummary>, String> {
    let conn = open_readonly(db_path)?;
    let mut stmt = conn
        .prepare(
            "SELECT COALESCE(artist,'Unknown Artist'), COUNT(*), COUNT(DISTINCT album)
             FROM tracks GROUP BY artist ORDER BY LOWER(artist) ASC",
        )
        .map_err(|e| format!("SQLITE_ARTISTS_ERR: {e}"))?;
    let out = stmt
        .query_map([], |r| {
            Ok(SqliteArtistSummary {
                artist: r.get(0)?,
                track_count: r.get(1)?,
                album_count: r.get(2)?,
            })
        })
        .map_err(|e| format!("SQLITE_ARTISTS_QUERY: {e}"))?
        .filter_map(Result::ok)
        .collect();
    Ok(out)
}

/// Runs writable-clone transaction, rollback, SQLite Online Backup API, WAL mode,
/// and corrupt-DB fail-closed checks strictly inside an isolated working directory.
pub fn run_writable_clone_tx_poc(
    source_ro_db: &Path,
    isolated_work_dir: &Path,
) -> Result<SqliteWritableTxReport, String> {
    assert_path_isolated(source_ro_db)?;
    assert_path_isolated(isolated_work_dir)?;
    fs::create_dir_all(isolated_work_dir)
        .map_err(|e| format!("Failed to create sqlite work dir: {e}"))?;

    let clone_path: PathBuf = isolated_work_dir.join("m02-writable-clone-test.db");
    if clone_path.exists() {
        let _ = fs::remove_file(&clone_path);
    }

    // 1. SQLite Online Backup API from read-only M00 source into isolated writable clone
    let src_conn = open_readonly(source_ro_db)?;
    let mut dst_conn = Connection::open(&clone_path).map_err(|e| format!("OPEN_CLONE_ERR: {e}"))?;
    {
        let backup = Backup::new(&src_conn, &mut dst_conn)
            .map_err(|e| format!("BACKUP_INIT_ERR: {e}"))?;
        backup
            .run_to_completion(128, Duration::from_millis(5), None)
            .map_err(|e| format!("BACKUP_RUN_ERR: {e}"))?;
    }
    drop(src_conn);

    // 2. Enable WAL + foreign keys + busy timeout
    dst_conn
        .busy_timeout(Duration::from_millis(5000))
        .map_err(|e| format!("BUSY_TIMEOUT_ERR: {e}"))?;
    let jm: String = dst_conn
        .query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))
        .map_err(|e| format!("WAL_ERR: {e}"))?;
    dst_conn
        .execute_batch("PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("FK_ON_ERR: {e}"))?;

    // 3. Transaction COMMIT proof: create a temporary playlist + insert first 2 tracks
    let first_two: Vec<String> = {
        let mut s = dst_conn
            .prepare("SELECT id FROM tracks ORDER BY id LIMIT 2")
            .map_err(|e| format!("SELECT_2_ERR: {e}"))?;
        s.query_map([], |r| r.get(0))
            .map_err(|e| format!("SELECT_2_MAP: {e}"))?
            .filter_map(Result::ok)
            .collect()
    };

    let test_pl_id = "m02-poc-tx-commit-playlist";
    let now = "2026-12-26T16:00:00.000Z";
    {
        let tx = dst_conn
            .transaction()
            .map_err(|e| format!("TX_BEGIN_ERR: {e}"))?;
        tx.execute(
            "INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![test_pl_id, "M02 POC Commit Test", now, now],
        )
        .map_err(|e| format!("TX_INSERT_PL: {e}"))?;
        for (pos, tid) in first_two.iter().enumerate() {
            let entry_id = format!("m02-poc-pt-commit-{pos}");
            tx.execute(
                "INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![entry_id, test_pl_id, tid, pos as i64, now],
            )
            .map_err(|e| format!("TX_INSERT_PT: {e}"))?;
        }
        tx.commit().map_err(|e| format!("TX_COMMIT_ERR: {e}"))?;
    }
    let committed_count: i64 = dst_conn
        .query_row(
            "SELECT COUNT(*) FROM playlist_tracks WHERE playlist_id = ?1",
            [test_pl_id],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let transaction_commit_ok = committed_count == first_two.len() as i64;

    // 4. Transaction ROLLBACK on error proof: insert valid playlist, then trigger FK violation -> rollback
    let rollback_pl_id = "m02-poc-tx-rollback-playlist";
    let tx_err = {
        let tx = dst_conn
            .transaction()
            .map_err(|e| format!("TX_RB_BEGIN: {e}"))?;
        tx.execute(
            "INSERT INTO playlists (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![rollback_pl_id, "Should Rollback", now, now],
        )
        .map_err(|e| format!("TX_RB_PL: {e}"))?;
        // Trigger FK failure referencing non-existent track_id
        let bad_insert = tx.execute(
            "INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at) VALUES (?1, ?2, ?3, 0, ?4)",
            rusqlite::params!["m02-poc-pt-rb-0", rollback_pl_id, "non-existent-track-id-m02", now],
        );
        // Drop tx without commit -> automatic ROLLBACK
        bad_insert.is_err()
    };
    let rb_remaining: i64 = dst_conn
        .query_row(
            "SELECT COUNT(*) FROM playlists WHERE id = ?1",
            [rollback_pl_id],
            |r| r.get(0),
        )
        .unwrap_or(-1);
    let rollback_on_error_ok = tx_err && rb_remaining == 0;

    // 5. Post-transaction integrity & FK check
    let integrity_msg: String = dst_conn
        .query_row("PRAGMA integrity_check", [], |r| r.get(0))
        .unwrap_or_else(|_| "error".into());
    let fk_after: usize = dst_conn
        .prepare("PRAGMA foreign_key_check")
        .and_then(|mut s| Ok(s.query_map([], |_| Ok(()))?.count()))
        .unwrap_or(999);

    // 6. Corrupt DB fail-closed test
    let corrupt_path = isolated_work_dir.join("m02-corrupt-test.db");
    fs::write(&corrupt_path, b"NOT_A_VALID_SQLITE_HEADER_0123456789_CORRUPT")
        .map_err(|e| format!("WRITE_CORRUPT_ERR: {e}"))?;
    let corrupt_res = inspect_readonly(&corrupt_path);
    let (corrupt_db_rejected, corrupt_error_message) = match corrupt_res {
        Err(msg) => (true, msg),
        Ok(rep) => (!rep.integrity_ok, format!("integrity_ok={}", rep.integrity_ok)),
    };

    Ok(SqliteWritableTxReport {
        clone_db_path: clone_path.to_string_lossy().into_owned(),
        backup_api_ok: true,
        wal_mode_enabled: jm.eq_ignore_ascii_case("wal"),
        transaction_commit_ok,
        rollback_on_error_ok,
        corrupt_db_rejected,
        corrupt_error_message,
        integrity_after_tx_ok: integrity_msg == "ok",
        foreign_key_violations_after_tx: fk_after,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn m00_backup_db() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../backups/m00-consistent-backup-20261226/library.db")
            .canonicalize()
            .expect("M00 consistent backup library.db must exist")
    }

    #[test]
    fn vietnamese_folding_matches_diacritics_and_d_stroke() {
        assert_eq!(fold_vietnamese("Đen Vâu — Đi Về Nhà"), "den vau — di ve nha");
        assert_eq!(fold_vietnamese("NỐT Nhạc Chạm Tới"), "not nhac cham toi");
    }

    #[test]
    fn reads_verified_m00_clone_and_passes_tx_rollback_backup_and_corrupt_tests() {
        let db = m00_backup_db();
        let report = inspect_readonly(&db).expect("inspect M00 clone");
        assert!(report.integrity_ok);
        assert_eq!(report.foreign_key_violations, 0);
        assert_eq!(report.counts.tracks, 882);
        assert_eq!(report.counts.distinct_albums, 130);
        assert_eq!(report.counts.distinct_artists, 107);
        assert_eq!(report.counts.playlists, 5);
        assert_eq!(report.counts.playlist_tracks, 93);
        assert_eq!(report.counts.favorites, 3);
        assert_eq!(report.schema_migrations_count, 13);

        // Pagination & sorting
        let page1 = query_tracks_readonly(
            &db,
            &SqliteTrackQuery {
                search: None,
                sort_by: Some("title".into()),
                descending: Some(false),
                offset: Some(0),
                limit: Some(25),
                favorites_only: Some(false),
            },
        )
        .expect("page1");
        assert_eq!(page1.total, 882);
        assert_eq!(page1.items.len(), 25);
        assert!(page1.has_more);

        // Favorites query
        let favs = query_tracks_readonly(
            &db,
            &SqliteTrackQuery {
                search: None,
                sort_by: None,
                descending: None,
                offset: Some(0),
                limit: Some(20),
                favorites_only: Some(true),
            },
        )
        .expect("favorites");
        assert_eq!(favs.total, 3);

        // Playlists ordering exact
        let pls = query_playlists_readonly(&db).expect("playlists");
        assert_eq!(pls.len(), 5);
        let total_entries: usize = pls.iter().map(|p| p.track_count).sum();
        assert_eq!(total_entries, 93);

        // Albums (130 named + 1 NULL/Unknown Album group = 131) & artists
        let albums = query_albums_readonly(&db).expect("albums");
        assert!(albums.len() >= 130 && albums.len() <= 131);
        let artists = query_artists_readonly(&db).expect("artists");
        assert!(artists.len() >= 107 && artists.len() <= 108);

        // Writable clone: Online Backup API + WAL + Commit + Rollback + Corrupt rejection
        let work = tempfile::tempdir().expect("tempdir");
        let tx_rep = run_writable_clone_tx_poc(&db, work.path()).expect("writable clone tx poc");
        assert!(tx_rep.backup_api_ok);
        assert!(tx_rep.wal_mode_enabled);
        assert!(tx_rep.transaction_commit_ok);
        assert!(tx_rep.rollback_on_error_ok);
        assert!(tx_rep.corrupt_db_rejected);
        assert!(tx_rep.integrity_after_tx_ok);
        assert_eq!(tx_rep.foreign_key_violations_after_tx, 0);
    }
}
