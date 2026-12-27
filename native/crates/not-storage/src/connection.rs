use std::{
    fs,
    path::{Path, PathBuf},
    sync::Mutex,
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, backup::Backup};
use serde::{Deserialize, Serialize};

use crate::{
    guard::{StorageError, assert_readonly_source_safe, assert_storage_path_isolated},
    migrations::run_migrations,
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntegrityReport {
    pub integrity_ok: bool,
    pub messages: Vec<String>,
    pub foreign_key_violations: usize,
    pub schema_version: i64,
}

pub struct StorageDb {
    path: PathBuf,
    conn: Mutex<Connection>,
}

impl StorageDb {
    pub fn open_isolated(db_path: &Path) -> Result<Self, StorageError> {
        assert_storage_path_isolated(db_path)?;
        if let Some(parent) = db_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut conn = Connection::open(db_path)?;
        conn.busy_timeout(Duration::from_millis(5000))?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;",
        )?;
        run_migrations(&mut conn)?;
        Ok(Self {
            path: db_path.to_path_buf(),
            conn: Mutex::new(conn),
        })
    }

    pub fn open_readonly_safe(db_path: &Path) -> Result<Connection, StorageError> {
        assert_readonly_source_safe(db_path)?;
        if !db_path.exists() {
            return Err(StorageError::NotFound(format!(
                "Database not found: {}",
                db_path.display()
            )));
        }
        let conn = Connection::open_with_flags(
            db_path,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
        )?;
        conn.busy_timeout(Duration::from_millis(5000))?;
        Ok(conn)
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn with_conn<F, T>(&self, f: F) -> Result<T, StorageError>
    where
        F: FnOnce(&mut Connection) -> Result<T, StorageError>,
    {
        let mut guard = self
            .conn
            .lock()
            .map_err(|_| StorageError::Sqlite("Storage mutex poisoned".into()))?;
        f(&mut guard)
    }

    pub fn verify_integrity(&self) -> Result<IntegrityReport, StorageError> {
        self.with_conn(|conn| verify_connection_integrity(conn))
    }

    pub fn online_backup_to(&self, dest_db_path: &Path) -> Result<(), StorageError> {
        assert_storage_path_isolated(dest_db_path)?;
        if let Some(parent) = dest_db_path.parent() {
            fs::create_dir_all(parent)?;
        }
        self.with_conn(|src| {
            let mut dst = Connection::open(dest_db_path)?;
            let backup = Backup::new(src, &mut dst)?;
            backup.run_to_completion(128, Duration::from_millis(2), None)?;
            Ok(())
        })
    }

    /// Safely migrates a read-only source DB into `self.path` by temporarily releasing
    /// the Windows file lock on `self.conn` and reopening atomically after promotion.
    pub fn replace_with_migrated_source(
        &self,
        source_ro_db: &Path,
        backup_dir: &Path,
    ) -> Result<crate::migration_service::MigrationVerificationReport, StorageError> {
        let mut guard = self
            .conn
            .lock()
            .map_err(|_| StorageError::Sqlite("Storage mutex poisoned".into()))?;
        *guard = Connection::open_in_memory()?;
        let report = crate::migration_service::migrate_database_to_isolated_target(
            source_ro_db,
            &self.path,
            backup_dir,
        )?;
        let reopened = Connection::open(&self.path)?;
        reopened.busy_timeout(Duration::from_millis(5000))?;
        reopened.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             PRAGMA foreign_keys = ON;",
        )?;
        *guard = reopened;
        Ok(report)
    }
}

pub fn verify_connection_integrity(conn: &Connection) -> Result<IntegrityReport, StorageError> {
    let mut int_stmt = conn.prepare("PRAGMA integrity_check")?;
    let messages: Vec<String> = int_stmt
        .query_map([], |r| r.get(0))?
        .filter_map(Result::ok)
        .collect();
    let integrity_ok = messages.len() == 1 && messages[0] == "ok";

    let mut fk_stmt = conn.prepare("PRAGMA foreign_key_check")?;
    let foreign_key_violations = fk_stmt.query_map([], |_| Ok(()))?.count();

    let schema_version: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    Ok(IntegrityReport {
        integrity_ok,
        messages,
        foreign_key_violations,
        schema_version,
    })
}
