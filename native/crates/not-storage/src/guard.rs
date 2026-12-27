use std::{
    env, fs,
    path::{Component, Path, PathBuf},
};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("ISOLATION_VIOLATION: {0}")]
    IsolationViolation(String),
    #[error("SQLITE_ERROR: {0}")]
    Sqlite(String),
    #[error("IO_ERROR: {0}")]
    Io(String),
    #[error("INVALID_INPUT: {0}")]
    InvalidInput(String),
    #[error("MIGRATION_ERROR: {0}")]
    Migration(String),
    #[error("BACKUP_ERROR: {0}")]
    Backup(String),
    #[error("NOT_FOUND: {0}")]
    NotFound(String),
    #[error("CANCELLED: {0}")]
    Cancelled(String),
}

impl From<rusqlite::Error> for StorageError {
    fn from(value: rusqlite::Error) -> Self {
        Self::Sqlite(value.to_string())
    }
}

impl From<std::io::Error> for StorageError {
    fn from(value: std::io::Error) -> Self {
        Self::Io(value.to_string())
    }
}

fn lexical_normalize(path: &Path) -> PathBuf {
    let mut stack = Vec::new();
    for comp in path.components() {
        match comp {
            Component::CurDir => {}
            Component::ParentDir => {
                if !matches!(
                    stack.last(),
                    None | Some(Component::Prefix(_)) | Some(Component::RootDir)
                ) {
                    stack.pop();
                }
            }
            other => stack.push(other),
        }
    }
    stack.into_iter().collect()
}

pub fn normalize_for_compare(path: &Path) -> String {
    let resolved = fs::canonicalize(path).unwrap_or_else(|_| {
        if let Some(parent) = path.parent()
            && let Ok(canon_parent) = fs::canonicalize(parent)
            && let Some(name) = path.file_name()
        {
            return canon_parent.join(name);
        }
        lexical_normalize(path)
    });
    let raw = resolved.to_string_lossy().replace('/', "\\");
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    stripped.trim_end_matches('\\').to_ascii_lowercase()
}

pub fn forbidden_production_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(appdata) = env::var("APPDATA") {
        roots.push(PathBuf::from(&appdata).join("Lossless Player"));
    }
    if let Ok(local) = env::var("LOCALAPPDATA") {
        roots.push(PathBuf::from(&local).join("Lossless Player"));
    }
    roots
}

/// Hard preflight guard: blocks any read/write SQLite or backup target path inside
/// `%APPDATA%\Lossless Player`, `%LOCALAPPDATA%\Lossless Player`, or `release\v1.2.0`.
pub fn assert_storage_path_isolated(candidate: &Path) -> Result<(), StorageError> {
    let norm = normalize_for_compare(candidate);
    for forbidden in forbidden_production_roots() {
        let f_norm = normalize_for_compare(&forbidden);
        if norm == f_norm || norm.starts_with(&format!("{f_norm}\\")) {
            return Err(StorageError::IsolationViolation(format!(
                "Path '{}' resolves inside protected production directory '{}'",
                candidate.display(),
                forbidden.display()
            )));
        }
    }
    if norm.contains(r"\appdata\roaming\lossless player")
        || norm.contains(r"\appdata\local\lossless player")
        || norm.ends_with(r"\lossless player\library.db")
        || norm.contains(r"\release\v1.2.0")
    {
        return Err(StorageError::IsolationViolation(format!(
            "Path '{}' targets a protected Electron Stable / v1.2.0 location",
            candidate.display()
        )));
    }
    Ok(())
}

/// Checks if a path is safe for read-only inspection (still blocks live production `%APPDATA%\Lossless Player`
/// so M04 never opens production DB even read-only; use M00 backup clones or isolated fixtures).
pub fn assert_readonly_source_safe(source: &Path) -> Result<(), StorageError> {
    assert_storage_path_isolated(source)
}
