use std::{
    fs::{self, File},
    io::Read,
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
    time::UNIX_EPOCH,
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    connection::StorageDb,
    guard::StorageError,
    migrations::{fold_vietnamese, now_iso8601},
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedSourceContract {
    pub track_id: String,
    pub source_id: String,
    pub source_kind: String,
    pub availability: String,
    pub local_path: Option<String>,
    pub remote_ref: Option<String>,
    pub auth_state: String,
    pub content_sha256: Option<String>,
    pub exact_copy_track_ids: Vec<String>,
}

pub fn normalize_file_path(path: &Path) -> String {
    let raw = fs::canonicalize(path)
        .unwrap_or_else(|_| path.to_path_buf())
        .to_string_lossy()
        .replace('/', "\\");
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    stripped.to_ascii_lowercase()
}

pub fn file_size_and_mtime_ms(path: &Path) -> Result<(i64, i64), StorageError> {
    let meta = fs::metadata(path)?;
    if !meta.is_file() {
        return Err(StorageError::InvalidInput(format!(
            "Not a regular file: {}",
            path.display()
        )));
    }
    let size = meta.len() as i64;
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    Ok((size, mtime_ms))
}

/// Computes streaming SHA-256 of an audio file with cancellation and mid-hash modification detection.
pub fn compute_content_sha256_cancellable(
    path: &Path,
    cancel: &AtomicBool,
) -> Result<(String, i64, i64), StorageError> {
    let (size_before, mtime_before) = file_size_and_mtime_ms(path)?;
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total_read: i64 = 0;

    loop {
        if cancel.load(Ordering::Acquire) {
            return Err(StorageError::Cancelled("HASH_CANCELLED".into()));
        }
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        total_read += n as i64;
        hasher.update(&buf[..n]);
    }

    let (size_after, mtime_after) = file_size_and_mtime_ms(path)?;
    if total_read != size_before || size_before != size_after || mtime_before != mtime_after {
        return Err(StorageError::Io(
            "FILE_CHANGED_DURING_HASH: file modified while computing content fingerprint".into(),
        ));
    }
    Ok((format!("{:x}", hasher.finalize()), size_after, mtime_after))
}

/// Computes (or returns cached) content SHA-256 for a track, refreshing only if size or mtime changed.
pub fn ensure_track_content_hash(
    db: &StorageDb,
    track_id: &str,
    cancel: &AtomicBool,
) -> Result<String, StorageError> {
    let (path_str, cached): (String, Option<(Option<String>, Option<i64>, Option<i64>)>) =
        db.with_conn(|conn| {
            let path: String = conn
                .query_row(
                    "SELECT original_path FROM tracks WHERE id = ?1",
                    [track_id],
                    |r| r.get(0),
                )
                .map_err(|_| StorageError::NotFound(format!("Track not found: {track_id}")))?;
            let id_row = conn
                .query_row(
                    "SELECT content_sha256, content_hash_size, content_hash_mtime_ms
                     FROM track_identities WHERE track_id = ?1",
                    [track_id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .ok();
            Ok((path, id_row))
        })?;

    let path = Path::new(&path_str);
    let (cur_size, cur_mtime) = file_size_and_mtime_ms(path)?;
    if let Some((Some(hash), Some(sz), Some(mt))) = cached
        && sz == cur_size
        && mt == cur_mtime
    {
        return Ok(hash);
    }

    let (hash, sz, mt) = compute_content_sha256_cancellable(path, cancel)?;
    let now = now_iso8601();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO track_identities (track_id, source_id, content_sha256, content_hash_size, content_hash_mtime_ms, created_at, updated_at)
             VALUES (?1, 'local', ?2, ?3, ?4, ?5, ?5)
             ON CONFLICT(track_id) DO UPDATE SET
               content_sha256 = excluded.content_sha256,
               content_hash_size = excluded.content_hash_size,
               content_hash_mtime_ms = excluded.content_hash_mtime_ms,
               updated_at = excluded.updated_at",
            rusqlite::params![track_id, hash, sz, mt, now],
        )?;
        Ok(())
    })?;
    Ok(hash)
}

/// Returns ONLY tracks with a verified identical content SHA-256 (never merges by title/artist/duration).
pub fn find_exact_copies(db: &StorageDb, track_id: &str) -> Result<Vec<String>, StorageError> {
    db.with_conn(|conn| {
        let hash: Option<String> = conn
            .query_row(
                "SELECT content_sha256 FROM track_identities WHERE track_id = ?1",
                [track_id],
                |r| r.get(0),
            )
            .ok()
            .flatten();
        let Some(sha) = hash else {
            return Ok(Vec::new());
        };
        let mut stmt = conn.prepare(
            "SELECT track_id FROM track_identities
             WHERE content_sha256 = ?1 AND track_id <> ?2
             ORDER BY track_id ASC",
        )?;
        let ids = stmt
            .query_map(rusqlite::params![sha, track_id], |r| r.get(0))?
            .filter_map(Result::ok)
            .collect();
        Ok(ids)
    })
}

/// Relinks a track to a moved/renamed path while preserving its stable `track_id` and all playlist/history links.
pub fn relink_track(
    db: &StorageDb,
    track_id: &str,
    new_path: &Path,
) -> Result<(), StorageError> {
    if !new_path.is_file() {
        return Err(StorageError::NotFound(format!(
            "Relink target file does not exist: {}",
            new_path.display()
        )));
    }
    let (size, mtime_ms) = file_size_and_mtime_ms(new_path)?;
    let orig = new_path.to_string_lossy().into_owned();
    let norm = normalize_file_path(new_path);
    let file_name = new_path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_string();
    let now = now_iso8601();

    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let updated = tx.execute(
            "UPDATE tracks
             SET original_path = ?1, normalized_path = ?2, file_name = ?3,
                 file_size_bytes = ?4, modified_at_ms = ?5,
                 status = 'available', availability_state = 'available',
                 availability_reason = NULL, last_verified_at = ?6, updated_at = ?6
             WHERE id = ?7",
            rusqlite::params![orig, norm, file_name, size, mtime_ms, now, track_id],
        )?;
        if updated == 0 {
            return Err(StorageError::NotFound(format!(
                "Track not found for relink: {track_id}"
            )));
        }
        // Keep title_folded refreshed if title was unchanged
        let title: String = tx.query_row(
            "SELECT COALESCE(NULLIF(TRIM(m.title_override), ''), t.title)
             FROM tracks t LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
             WHERE t.id = ?1",
            [track_id],
            |r| r.get(0),
        )?;
        tx.execute(
            "UPDATE tracks SET title_folded = ?1 WHERE id = ?2",
            rusqlite::params![fold_vietnamese(&title), track_id],
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn resolve_track_source(
    db: &StorageDb,
    track_id: &str,
) -> Result<ResolvedSourceContract, StorageError> {
    let copies = find_exact_copies(db, track_id)?;
    db.with_conn(|conn| {
        let (orig_path, avail_state): (String, String) = conn
            .query_row(
                "SELECT original_path, COALESCE(availability_state, 'available') FROM tracks WHERE id = ?1",
                [track_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .map_err(|_| StorageError::NotFound(format!("Track not found: {track_id}")))?;

        let (source_id, content_sha256): (String, Option<String>) = conn
            .query_row(
                "SELECT source_id, content_sha256 FROM track_identities WHERE track_id = ?1",
                [track_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap_or_else(|_| ("local".into(), None));

        let (source_kind, auth_state): (String, String) = conn
            .query_row(
                "SELECT kind, auth_state FROM source_records WHERE source_id = ?1",
                [&source_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .unwrap_or_else(|_| ("local".into(), "none".into()));

        let exists_on_disk = source_kind == "local" && Path::new(&orig_path).is_file();
        let availability = if source_kind == "local" {
            if exists_on_disk {
                "available".into()
            } else {
                "missing".into()
            }
        } else {
            avail_state
        };

        Ok(ResolvedSourceContract {
            track_id: track_id.into(),
            source_id,
            source_kind: source_kind.clone(),
            availability,
            local_path: if source_kind == "local" {
                Some(orig_path.clone())
            } else {
                None
            },
            remote_ref: if source_kind != "local" {
                Some(orig_path)
            } else {
                None
            },
            auth_state,
            content_sha256,
            exact_copy_track_ids: copies,
        })
    })
}
