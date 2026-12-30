use std::{
    fs,
    path::{Path, PathBuf},
};

use rusqlite::{Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    connection::{StorageDb, verify_connection_integrity},
    guard::{StorageError, assert_storage_path_isolated},
    migrations::{now_iso8601, run_migrations},
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupFileEntry {
    pub file: String,
    pub bytes: u64,
    pub sha256: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupManifest {
    pub version: u32,
    pub app_version: String,
    pub schema: i64,
    pub created_at: String,
    pub exclusions: Vec<String>,
    pub files: Vec<BackupFileEntry>,
}

fn sha256_of(path: &Path) -> Result<(u64, String), StorageError> {
    let bytes = fs::read(path)?;
    let mut h = Sha256::new();
    h.update(&bytes);
    Ok((bytes.len() as u64, format!("{:x}", h.finalize())))
}

/// Creates a consistent SQLite + sidecar backup inside an isolated `backup_dir`.
pub fn create_isolated_backup(
    db: &StorageDb,
    data_dir: &Path,
    backup_dir: &Path,
    app_version: &str,
) -> Result<BackupManifest, StorageError> {
    assert_storage_path_isolated(backup_dir)?;
    fs::create_dir_all(backup_dir)?;

    let db_dest = backup_dir.join("library.db");
    db.online_backup_to(&db_dest)?;
    let integrity = db.verify_integrity()?;
    if !integrity.integrity_ok {
        return Err(StorageError::Backup(
            "SOURCE_INTEGRITY_FAILED: cannot create backup from corrupt DB".into(),
        ));
    }

    let mut files = Vec::new();
    let (db_bytes, db_sha) = sha256_of(&db_dest)?;
    files.push(BackupFileEntry {
        file: "library.db".into(),
        bytes: db_bytes,
        sha256: db_sha,
    });

    let sess_src = data_dir.join("session-restore.v1.json");
    if sess_src.is_file() {
        let sess_dst = backup_dir.join("session-restore.v1.json");
        fs::copy(&sess_src, &sess_dst)?;
        let (b, s) = sha256_of(&sess_dst)?;
        files.push(BackupFileEntry {
            file: "session-restore.v1.json".into(),
            bytes: b,
            sha256: s,
        });
    }

    let manifest = BackupManifest {
        version: 1,
        app_version: app_version.to_string(),
        schema: integrity.schema_version,
        created_at: now_iso8601(),
        exclusions: vec![
            "connect-identity-and-permissions".into(),
            "music-and-sidecars".into(),
            "caches-and-logs".into(),
        ],
        files,
    };
    let manifest_json = serde_json::to_string_pretty(&manifest)
        .map_err(|e| StorageError::Backup(e.to_string()))?;
    fs::write(backup_dir.join("manifest.json"), manifest_json)?;
    Ok(manifest)
}

/// Validates a backup manifest, SHA-256 checksums, schema bounds (10..=15), and SQLite integrity.
pub fn verify_backup_dir(backup_dir: &Path) -> Result<BackupManifest, StorageError> {
    assert_storage_path_isolated(backup_dir)?;
    let manifest_path = backup_dir.join("manifest.json");
    if !manifest_path.is_file() {
        return Err(StorageError::Backup("MISSING_MANIFEST: manifest.json not found".into()));
    }
    let raw = fs::read_to_string(&manifest_path)?;
    let manifest: BackupManifest = serde_json::from_str(&raw)
        .map_err(|e| StorageError::Backup(format!("INVALID_MANIFEST: {e}")))?;
    if !(10..=crate::migrations::CURRENT_SCHEMA_VERSION).contains(&manifest.schema) {
        return Err(StorageError::Backup(format!(
            "UNSUPPORTED_BACKUP_SCHEMA: v{}",
            manifest.schema
        )));
    }
    for entry in &manifest.files {
        if entry.file.contains("..") || entry.file.starts_with('/') || entry.file.starts_with('\\') {
            return Err(StorageError::Backup(format!("UNSAFE_BACKUP_PATH: {}", entry.file)));
        }
        let target: PathBuf = backup_dir.join(&entry.file);
        if !target.is_file() {
            return Err(StorageError::Backup(format!("MISSING_BACKUP_FILE: {}", entry.file)));
        }
        let (bytes, sha) = sha256_of(&target)?;
        if bytes != entry.bytes || sha != entry.sha256 {
            return Err(StorageError::Backup(format!(
                "CHECKSUM_MISMATCH on '{}': expected {}, got {}",
                entry.file, entry.sha256, sha
            )));
        }
    }

    let db_path = backup_dir.join("library.db");
    let conn = Connection::open_with_flags(
        &db_path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    let rep = verify_connection_integrity(&conn)?;
    if !rep.integrity_ok || rep.foreign_key_violations != 0 {
        return Err(StorageError::Backup(format!(
            "BACKUP_DB_INTEGRITY_FAILED: ok={}, fk={}",
            rep.integrity_ok, rep.foreign_key_violations
        )));
    }
    Ok(manifest)
}

/// Restores a verified backup strictly into an isolated target profile directory.
pub fn restore_backup_to_isolated_profile(
    backup_dir: &Path,
    target_db_path: &Path,
    target_data_dir: &Path,
) -> Result<BackupManifest, StorageError> {
    assert_storage_path_isolated(target_db_path)?;
    assert_storage_path_isolated(target_data_dir)?;
    let manifest = verify_backup_dir(backup_dir)?;

    if let Some(parent) = target_db_path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::create_dir_all(target_data_dir)?;

    let staging_db = target_db_path.with_extension("db.restore_staging");
    let _ = fs::remove_file(&staging_db);
    fs::copy(backup_dir.join("library.db"), &staging_db)?;

    let mut conn = Connection::open(&staging_db)?;
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
    run_migrations(&mut conn)?;
    let rep = verify_connection_integrity(&conn)?;
    if !rep.integrity_ok || rep.foreign_key_violations != 0 {
        drop(conn);
        let _ = fs::remove_file(&staging_db);
        return Err(StorageError::Backup("RESTORED_DB_INTEGRITY_FAILED".into()));
    }
    conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")?;
    drop(conn);

    if target_db_path.exists() {
        let _ = fs::remove_file(target_db_path);
    }
    fs::rename(&staging_db, target_db_path)?;

    let sess_src = backup_dir.join("session-restore.v1.json");
    if sess_src.is_file() {
        fs::copy(sess_src, target_data_dir.join("session-restore.v1.json"))?;
    }

    Ok(manifest)
}
