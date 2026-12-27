use std::{
    fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{
    guard::{StorageError, assert_storage_path_isolated},
    queue::QueueStateDto,
};

pub const SESSION_SNAPSHOT_VERSION: u32 = 1;
const PRIMARY_FILE: &str = "session-restore.v1.json";
const BACKUP_FILE: &str = "session-restore.v1.prev.json";
const STAGING_FILE: &str = "session-restore.v1.tmp";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSnapshotDto {
    pub version: u32,
    pub sequence: u64,
    pub saved_at_ms: u64,
    pub position_seconds: f64,
    pub duration_seconds: f64,
    pub volume: f64,
    pub muted: bool,
    pub queue: QueueStateDto,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "kebab-case")]
pub enum SessionLoadResult {
    Missing,
    Ok {
        snapshot: SessionSnapshotDto,
        recovered_from_backup: bool,
    },
    Corrupt {
        reason: String,
    },
    FutureVersion {
        version: u32,
    },
}

pub struct SessionStore {
    primary_path: PathBuf,
    backup_path: PathBuf,
    staging_path: PathBuf,
    last_sequence: u64,
}

impl SessionStore {
    pub fn new(data_dir: &Path) -> Result<Self, StorageError> {
        assert_storage_path_isolated(data_dir)?;
        fs::create_dir_all(data_dir)?;
        Ok(Self {
            primary_path: data_dir.join(PRIMARY_FILE),
            backup_path: data_dir.join(BACKUP_FILE),
            staging_path: data_dir.join(STAGING_FILE),
            last_sequence: 0,
        })
    }

    fn read_file(path: &Path) -> SessionLoadResult {
        if !path.exists() {
            return SessionLoadResult::Missing;
        }
        let Ok(raw) = fs::read_to_string(path) else {
            return SessionLoadResult::Corrupt {
                reason: "Failed to read session file".into(),
            };
        };
        let Ok(snap) = serde_json::from_str::<SessionSnapshotDto>(&raw) else {
            return SessionLoadResult::Corrupt {
                reason: "Malformed session JSON".into(),
            };
        };
        if snap.version > SESSION_SNAPSHOT_VERSION {
            return SessionLoadResult::FutureVersion {
                version: snap.version,
            };
        }
        SessionLoadResult::Ok {
            snapshot: snap,
            recovered_from_backup: false,
        }
    }

    pub fn load(&mut self) -> SessionLoadResult {
        match Self::read_file(&self.primary_path) {
            SessionLoadResult::Ok { snapshot, .. } => {
                self.last_sequence = self.last_sequence.max(snapshot.sequence);
                SessionLoadResult::Ok {
                    snapshot,
                    recovered_from_backup: false,
                }
            }
            fv @ SessionLoadResult::FutureVersion { .. } => fv,
            primary_err => match Self::read_file(&self.backup_path) {
                SessionLoadResult::Ok { snapshot, .. } => {
                    self.last_sequence = self.last_sequence.max(snapshot.sequence);
                    SessionLoadResult::Ok {
                        snapshot,
                        recovered_from_backup: true,
                    }
                }
                fv @ SessionLoadResult::FutureVersion { .. } => fv,
                _ => primary_err,
            },
        }
    }

    pub fn save(&mut self, mut snapshot: SessionSnapshotDto) -> Result<bool, StorageError> {
        if matches!(
            Self::read_file(&self.primary_path),
            SessionLoadResult::FutureVersion { .. }
        ) {
            return Ok(false);
        }
        if snapshot.sequence <= self.last_sequence && self.last_sequence > 0 {
            return Ok(false);
        }
        snapshot.version = SESSION_SNAPSHOT_VERSION;
        snapshot.volume = snapshot.volume.clamp(0.0, 1.0);
        if !snapshot.position_seconds.is_finite() || snapshot.position_seconds < 0.0 {
            snapshot.position_seconds = 0.0;
        }

        let json = serde_json::to_string_pretty(&snapshot)
            .map_err(|e| StorageError::Io(e.to_string()))?;
        fs::write(&self.staging_path, json)?;
        if self.primary_path.exists() {
            let _ = fs::copy(&self.primary_path, &self.backup_path);
            let _ = fs::remove_file(&self.primary_path);
        }
        fs::rename(&self.staging_path, &self.primary_path)?;
        self.last_sequence = snapshot.sequence;
        Ok(true)
    }
}
