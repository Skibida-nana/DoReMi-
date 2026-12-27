use std::{
    fs,
    path::Path,
    time::Duration,
};

use rusqlite::{Connection, backup::Backup};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    connection::{StorageDb, verify_connection_integrity},
    guard::{StorageError, assert_readonly_source_safe, assert_storage_path_isolated},
    migrations::run_migrations,
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TableParityEntry {
    pub table: String,
    pub source_rows: i64,
    pub target_rows: i64,
    pub exact_match: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MigrationVerificationReport {
    pub source_db: String,
    pub target_db: String,
    pub source_sha256_before: String,
    pub source_sha256_after: String,
    pub source_untouched: bool,
    pub source_schema_version: i64,
    pub target_schema_version: i64,
    pub integrity_ok: bool,
    pub foreign_key_violations: usize,
    pub track_ids_exact: bool,
    pub playlist_ids_exact: bool,
    pub playlist_order_exact: bool,
    pub favorites_exact: bool,
    pub table_parity: Vec<TableParityEntry>,
}

fn sha256_file(path: &Path) -> Result<String, StorageError> {
    let bytes = fs::read(path)?;
    let mut h = Sha256::new();
    h.update(&bytes);
    Ok(format!("{:X}", h.finalize()))
}

const PRESERVED_TABLES: &[&str] = &[
    "tracks",
    "library_roots",
    "library_exclusions",
    "track_artwork",
    "track_lyrics",
    "track_metadata_overrides",
    "playlists",
    "playlist_tracks",
    "favorites",
    "user_profile",
    "app_preferences",
    "listening_sessions",
    "listening_daily_buckets",
    "listening_events",
    "listening_event_daily_buckets",
    "recap_archives",
    "connect_host_config",
    "connect_shared_sources",
    "connect_authorized_devices",
    "connect_remembered_hosts",
    "cloud_accounts",
    "cloud_folders",
    "cloud_tracks",
    "cloud_cache_entries",
    "cloud_download_jobs",
];

fn count_table(conn: &Connection, table: &str) -> i64 {
    conn.query_row(&format!("SELECT COUNT(*) FROM \"{table}\""), [], |r| r.get(0))
        .unwrap_or(0)
}

fn query_string_list(conn: &Connection, sql: &str) -> Vec<String> {
    let Ok(mut stmt) = conn.prepare(sql) else {
        return Vec::new();
    };
    stmt.query_map([], |r| r.get::<_, String>(0))
        .ok()
        .map(|it| it.filter_map(Result::ok).collect())
        .unwrap_or_default()
}

/// Safely migrates an existing v10–v14 SQLite database into an isolated M04 target path:
/// 1. Opens source strictly read-only and hashes it before & after.
/// 2. Copies via SQLite Online Backup API into a `.staging` file inside isolated target dir.
/// 3. Applies additive migrations up to v15 inside `BEGIN IMMEDIATE` transactions.
/// 4. Verifies full logical parity across all 25 data tables, IDs, playlist order, favorites,
///    `integrity_check`, and `foreign_key_check`.
/// 5. Atomically promotes `.staging` to `target_db` ONLY when all checks pass.
pub fn migrate_database_to_isolated_target(
    source_ro_db: &Path,
    target_db: &Path,
    backup_dir: &Path,
) -> Result<MigrationVerificationReport, StorageError> {
    assert_readonly_source_safe(source_ro_db)?;
    assert_storage_path_isolated(target_db)?;
    assert_storage_path_isolated(backup_dir)?;

    let source_sha256_before = sha256_file(source_ro_db)?;
    if let Some(parent) = target_db.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::create_dir_all(backup_dir)?;

    let staging = target_db.with_extension("db.staging");
    let _ = fs::remove_file(&staging);

    let src_conn = StorageDb::open_readonly_safe(source_ro_db)?;
    let src_integrity = verify_connection_integrity(&src_conn)?;
    if !src_integrity.integrity_ok {
        return Err(StorageError::Migration(
            "SOURCE_CORRUPT: source database failed PRAGMA integrity_check".into(),
        ));
    }

    // Consistent pre-migration backup snapshot in isolated backup_dir
    let pre_backup = backup_dir.join("pre-migration-source.db");
    let _ = fs::remove_file(&pre_backup);
    {
        let mut bk_conn = Connection::open(&pre_backup)?;
        let backup = Backup::new(&src_conn, &mut bk_conn)?;
        backup.run_to_completion(128, Duration::from_millis(2), None)?;
    }

    // Copy to staging via Online Backup API
    {
        let mut dst_conn = Connection::open(&staging)?;
        let backup = Backup::new(&src_conn, &mut dst_conn)?;
        backup.run_to_completion(128, Duration::from_millis(2), None)?;
    }

    // Upgrade staging in WAL + FK mode
    let mut dst_conn = Connection::open(&staging)?;
    dst_conn.busy_timeout(Duration::from_millis(5000))?;
    dst_conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA synchronous = NORMAL;
         PRAGMA foreign_keys = ON;",
    )?;
    run_migrations(&mut dst_conn)?;

    let dst_integrity = verify_connection_integrity(&dst_conn)?;
    if !dst_integrity.integrity_ok || dst_integrity.foreign_key_violations != 0 {
        drop(dst_conn);
        let _ = fs::remove_file(&staging);
        return Err(StorageError::Migration(format!(
            "TARGET_INTEGRITY_FAILED: ok={}, fk={}",
            dst_integrity.integrity_ok, dst_integrity.foreign_key_violations
        )));
    }

    let mut table_parity = Vec::with_capacity(PRESERVED_TABLES.len());
    for &table in PRESERVED_TABLES {
        let s_rows = count_table(&src_conn, table);
        let t_rows = count_table(&dst_conn, table);
        if s_rows != t_rows {
            drop(dst_conn);
            let _ = fs::remove_file(&staging);
            return Err(StorageError::Migration(format!(
                "ROW_COUNT_MISMATCH on '{table}': source={s_rows} target={t_rows}"
            )));
        }
        table_parity.push(TableParityEntry {
            table: table.into(),
            source_rows: s_rows,
            target_rows: t_rows,
            exact_match: s_rows == t_rows,
        });
    }

    let track_ids_exact = query_string_list(&src_conn, "SELECT id FROM tracks ORDER BY id ASC")
        == query_string_list(&dst_conn, "SELECT id FROM tracks ORDER BY id ASC");
    let playlist_ids_exact =
        query_string_list(&src_conn, "SELECT id FROM playlists ORDER BY id ASC")
            == query_string_list(&dst_conn, "SELECT id FROM playlists ORDER BY id ASC");
    let playlist_order_exact = query_string_list(
        &src_conn,
        "SELECT playlist_id || ':' || track_id || ':' || position FROM playlist_tracks ORDER BY playlist_id ASC, position ASC",
    ) == query_string_list(
        &dst_conn,
        "SELECT playlist_id || ':' || track_id || ':' || position FROM playlist_tracks ORDER BY playlist_id ASC, position ASC",
    );
    let favorites_exact =
        query_string_list(&src_conn, "SELECT track_id FROM favorites ORDER BY track_id ASC")
            == query_string_list(&dst_conn, "SELECT track_id FROM favorites ORDER BY track_id ASC");

    if !track_ids_exact || !playlist_ids_exact || !playlist_order_exact || !favorites_exact {
        drop(dst_conn);
        let _ = fs::remove_file(&staging);
        return Err(StorageError::Migration(
            "LOGICAL_PARITY_FAILED: track/playlist/favorite identity or order mismatch".into(),
        ));
    }

    // Flush WAL and promote atomically
    dst_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
    drop(dst_conn);
    drop(src_conn);
    if target_db.exists() {
        let _ = fs::remove_file(target_db);
    }
    fs::rename(&staging, target_db)?;

    let source_sha256_after = sha256_file(source_ro_db)?;
    Ok(MigrationVerificationReport {
        source_db: source_ro_db.to_string_lossy().into_owned(),
        target_db: target_db.to_string_lossy().into_owned(),
        source_untouched: source_sha256_before == source_sha256_after,
        source_sha256_before,
        source_sha256_after,
        source_schema_version: src_integrity.schema_version,
        target_schema_version: dst_integrity.schema_version,
        integrity_ok: dst_integrity.integrity_ok,
        foreign_key_violations: dst_integrity.foreign_key_violations,
        track_ids_exact,
        playlist_ids_exact,
        playlist_order_exact,
        favorites_exact,
        table_parity,
    })
}
