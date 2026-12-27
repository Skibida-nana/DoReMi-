use std::{
    collections::{HashMap, HashSet},
    path::Path,
    sync::atomic::{AtomicBool, Ordering},
};

use serde::{Deserialize, Serialize};
use uuid::Uuid;
use walkdir::WalkDir;

use crate::{
    connection::StorageDb,
    guard::StorageError,
    identity::{file_size_and_mtime_ms, normalize_file_path},
    metadata::extract_track_metadata,
    migrations::{fold_vietnamese, now_iso8601},
};

pub const SUPPORTED_EXTENSIONS: &[&str] = &[
    "flac", "alac", "m4a", "wav", "mp3", "aac", "ogg", "oga", "opus", "webm", "mp4",
];

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryRootDto {
    pub id: String,
    pub original_path: String,
    pub normalized_path: String,
    pub added_at: String,
    pub last_scanned_at: Option<String>,
    pub status: String,
    pub availability_state: String,
    pub availability_reason: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressDto {
    pub root_id: String,
    pub scanned_files: usize,
    pub added_count: usize,
    pub updated_count: usize,
    pub skipped_count: usize,
    pub missing_count: usize,
    pub phase: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummaryDto {
    pub root_id: String,
    pub scanned_files: usize,
    pub added_count: usize,
    pub updated_count: usize,
    pub skipped_count: usize,
    pub missing_count: usize,
    pub source_unavailable: bool,
    pub cancelled: bool,
}

fn is_supported_audio(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .is_some_and(|e| SUPPORTED_EXTENSIONS.contains(&e.as_str()))
}

pub fn list_library_roots(db: &StorageDb) -> Result<Vec<LibraryRootDto>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, original_path, normalized_path, added_at, last_scanned_at,
                    status, COALESCE(availability_state, 'available'), availability_reason
             FROM library_roots ORDER BY added_at ASC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(LibraryRootDto {
                    id: r.get(0)?,
                    original_path: r.get(1)?,
                    normalized_path: r.get(2)?,
                    added_at: r.get(3)?,
                    last_scanned_at: r.get(4)?,
                    status: r.get(5)?,
                    availability_state: r.get(6)?,
                    availability_reason: r.get(7)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();
        Ok(rows)
    })
}

pub fn add_library_root(db: &StorageDb, dir_path: &Path) -> Result<LibraryRootDto, StorageError> {
    if !dir_path.is_dir() {
        return Err(StorageError::InvalidInput(format!(
            "Not a directory: {}",
            dir_path.display()
        )));
    }
    let orig = dir_path.to_string_lossy().into_owned();
    let norm = normalize_file_path(dir_path);
    let now = now_iso8601();

    db.with_conn(|conn| {
        if let Ok(existing) = conn.query_row(
            "SELECT id, original_path, normalized_path, added_at, last_scanned_at, status,
                    COALESCE(availability_state, 'available'), availability_reason
             FROM library_roots WHERE normalized_path = ?1",
            [&norm],
            |r| {
                Ok(LibraryRootDto {
                    id: r.get(0)?,
                    original_path: r.get(1)?,
                    normalized_path: r.get(2)?,
                    added_at: r.get(3)?,
                    last_scanned_at: r.get(4)?,
                    status: r.get(5)?,
                    availability_state: r.get(6)?,
                    availability_reason: r.get(7)?,
                })
            },
        ) {
            return Ok(existing);
        }
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO library_roots (id, original_path, normalized_path, added_at, status, availability_state, recursive, enabled, auto_watch)
             VALUES (?1, ?2, ?3, ?4, 'available', 'available', 1, 1, 1)",
            rusqlite::params![id, orig, norm, now],
        )?;
        Ok(LibraryRootDto {
            id,
            original_path: orig,
            normalized_path: norm,
            added_at: now,
            last_scanned_at: None,
            status: "available".into(),
            availability_state: "available".into(),
            availability_reason: None,
        })
    })
}

/// Incrementally scans a library root:
/// - If the root directory is offline/unplugged, marks root `source_unavailable` and preserves all tracks.
/// - Skips unchanged files `(size, mtime_ms)` and matching `library_exclusions` fingerprints.
/// - Preserves user `track_metadata_overrides` on rescan.
/// - Marks genuinely deleted files inside an available root as `missing` (never deletes playlists/history).
pub fn scan_library_root(
    db: &StorageDb,
    root_id: &str,
    artwork_cache_dir: Option<&Path>,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(ScanProgressDto),
) -> Result<ScanSummaryDto, StorageError> {
    let root = db.with_conn(|conn| {
        conn.query_row(
            "SELECT id, original_path, normalized_path, added_at, last_scanned_at, status,
                    COALESCE(availability_state, 'available'), availability_reason
             FROM library_roots WHERE id = ?1",
            [root_id],
            |r| {
                Ok(LibraryRootDto {
                    id: r.get(0)?,
                    original_path: r.get(1)?,
                    normalized_path: r.get(2)?,
                    added_at: r.get(3)?,
                    last_scanned_at: r.get(4)?,
                    status: r.get(5)?,
                    availability_state: r.get(6)?,
                    availability_reason: r.get(7)?,
                })
            },
        )
        .map_err(|_| StorageError::NotFound(format!("Library root not found: {root_id}")))
    })?;

    let root_path = Path::new(&root.original_path);
    let now = now_iso8601();
    if !root_path.is_dir() {
        db.with_conn(|conn| {
            conn.execute(
                "UPDATE library_roots
                 SET status = 'missing', availability_state = 'source_unavailable',
                     availability_reason = 'Thư mục gốc tạm thời không khả dụng'
                 WHERE id = ?1",
                [root_id],
            )?;
            Ok(())
        })?;
        return Ok(ScanSummaryDto {
            root_id: root_id.into(),
            scanned_files: 0,
            added_count: 0,
            updated_count: 0,
            skipped_count: 0,
            missing_count: 0,
            source_unavailable: true,
            cancelled: false,
        });
    }

    // Load existing tracks & exclusions snapshot for fast incremental diff
    let (existing_by_norm, exclusions_by_norm) = db.with_conn(|conn| {
        let mut ex_map: HashMap<String, (Option<i64>, Option<i64>)> = HashMap::new();
        {
            let mut s = conn.prepare(
                "SELECT normalized_path, file_size_bytes, modified_at_ms FROM library_exclusions",
            )?;
            for row in s.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get(1)?, r.get(2)?)))? {
                if let Ok((p, sz, mt)) = row {
                    ex_map.insert(p, (sz, mt));
                }
            }
        }
        let mut tr_map: HashMap<String, (String, Option<i64>, Option<i64>, String)> = HashMap::new();
        {
            let mut s = conn.prepare(
                "SELECT normalized_path, id, file_size_bytes, modified_at_ms, status FROM tracks",
            )?;
            for row in s.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))? {
                if let Ok((p, id, sz, mt, st)) = row {
                    tr_map.insert(p, (id, sz, mt, st));
                }
            }
        }
        Ok((tr_map, ex_map))
    })?;

    let mut discovered_norms = HashSet::new();
    let mut scanned_files = 0usize;
    let mut added_count = 0usize;
    let mut updated_count = 0usize;
    let mut skipped_count = 0usize;
    let mut pending_upserts = Vec::new();

    for entry in WalkDir::new(root_path).follow_links(false).into_iter().filter_map(Result::ok) {
        if cancel.load(Ordering::Acquire) {
            return Ok(ScanSummaryDto {
                root_id: root_id.into(),
                scanned_files,
                added_count,
                updated_count,
                skipped_count,
                missing_count: 0,
                source_unavailable: false,
                cancelled: true,
            });
        }
        let p = entry.path();
        if !is_supported_audio(p) {
            continue;
        }
        scanned_files += 1;
        let norm = normalize_file_path(p);
        discovered_norms.insert(norm.clone());
        let Ok((size, mtime_ms)) = file_size_and_mtime_ms(p) else {
            continue;
        };

        if let Some((ex_sz, ex_mt)) = exclusions_by_norm.get(&norm) {
            let fingerprint_match = match (ex_sz, ex_mt) {
                (Some(s), Some(m)) => *s == size && *m == mtime_ms,
                _ => true,
            };
            if fingerprint_match {
                skipped_count += 1;
                continue;
            }
        }

        if let Some((_id, old_sz, old_mt, old_status)) = existing_by_norm.get(&norm)
            && *old_sz == Some(size)
            && *old_mt == Some(mtime_ms)
            && old_status == "available"
        {
            skipped_count += 1;
            continue;
        }

        if let Ok(meta) = extract_track_metadata(p, artwork_cache_dir) {
            pending_upserts.push((
                p.to_string_lossy().into_owned(),
                norm,
                size,
                mtime_ms,
                meta,
            ));
        }

        if scanned_files % 50 == 0 {
            on_progress(ScanProgressDto {
                root_id: root_id.into(),
                scanned_files,
                added_count,
                updated_count,
                skipped_count,
                missing_count: 0,
                phase: "scanning".into(),
            });
        }
    }

    let root_prefix = format!("{}\\", root.normalized_path.trim_end_matches('\\'));
    let mut missing_count = 0usize;

    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        for (orig, norm, size, mtime_ms, meta) in pending_upserts {
            let file_name = Path::new(&orig)
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();

            if let Some((existing_id, _, _, _)) = existing_by_norm.get(&norm) {
                tx.execute(
                    "UPDATE tracks
                     SET original_path = ?1, title = ?2, artist = ?3, album = ?4,
                         genre = ?5, year = ?6, album_artist = ?7,
                         track_number = ?8, track_total = ?9, disc_number = ?10, disc_total = ?11,
                         composer = ?12, lyricist = ?13, comment = ?14,
                         channels = ?15, file_name = ?16, duration_ms = ?17,
                         codec = ?18, container = ?19, sample_rate_hz = ?20, bit_depth = ?21,
                         bitrate_bps = ?22, file_size_bytes = ?23, modified_at_ms = ?24,
                         replaygain_track_gain_db = ?25, replaygain_album_gain_db = ?26,
                         replaygain_track_peak = ?27, replaygain_album_peak = ?28,
                         status = 'available', availability_state = 'available',
                         availability_reason = NULL, last_verified_at = ?29, updated_at = ?29
                     WHERE id = ?30",
                    rusqlite::params![
                        orig, meta.title, meta.artist, meta.album,
                        meta.genre, meta.year, meta.album_artist,
                        meta.track_number, meta.track_total, meta.disc_number, meta.disc_total,
                        meta.composer, meta.lyricist, meta.comment,
                        meta.channels, file_name, meta.duration_ms,
                        meta.codec, meta.container, meta.sample_rate_hz, meta.bit_depth,
                        meta.bitrate_bps, size, mtime_ms,
                        meta.replaygain_track_gain_db, meta.replaygain_album_gain_db,
                        meta.replaygain_track_peak, meta.replaygain_album_peak,
                        now, existing_id
                    ],
                )?;
                // Refresh folded search columns respecting user overrides
                tx.execute(
                    "UPDATE tracks
                     SET title_folded = ?1, artist_folded = ?2, album_folded = ?3, genre_folded = ?4
                     WHERE id = ?5 AND NOT EXISTS (SELECT 1 FROM track_metadata_overrides WHERE track_id = ?5)",
                    rusqlite::params![
                        fold_vietnamese(&meta.title),
                        fold_vietnamese(&meta.artist),
                        fold_vietnamese(meta.album.as_deref().unwrap_or("")),
                        fold_vietnamese(meta.genre.as_deref().unwrap_or("")),
                        existing_id
                    ],
                )?;
                updated_count += 1;
            } else {
                let id = Uuid::new_v4().to_string();
                tx.execute(
                    "INSERT INTO tracks (
                       id, original_path, normalized_path, title, artist, album,
                       genre, year, album_artist, track_number, track_total, disc_number, disc_total,
                       composer, lyricist, comment, channels, file_name, duration_ms,
                       codec, container, sample_rate_hz, bit_depth, bitrate_bps,
                       file_size_bytes, modified_at_ms,
                       replaygain_track_gain_db, replaygain_album_gain_db,
                       replaygain_track_peak, replaygain_album_peak,
                       status, availability_state, last_verified_at, metadata_version,
                       title_folded, artist_folded, album_folded, genre_folded,
                       added_at, updated_at
                     ) VALUES (
                       ?1, ?2, ?3, ?4, ?5, ?6,
                       ?7, ?8, ?9, ?10, ?11, ?12, ?13,
                       ?14, ?15, ?16, ?17, ?18, ?19,
                       ?20, ?21, ?22, ?23, ?24,
                       ?25, ?26, ?27, ?28, ?29, ?30,
                       'available', 'available', ?31, 2,
                       ?32, ?33, ?34, ?35, ?31, ?31
                     )",
                    rusqlite::params![
                        id, orig, norm, meta.title, meta.artist, meta.album,
                        meta.genre, meta.year, meta.album_artist, meta.track_number, meta.track_total, meta.disc_number, meta.disc_total,
                        meta.composer, meta.lyricist, meta.comment, meta.channels, file_name, meta.duration_ms,
                        meta.codec, meta.container, meta.sample_rate_hz, meta.bit_depth, meta.bitrate_bps,
                        size, mtime_ms,
                        meta.replaygain_track_gain_db, meta.replaygain_album_gain_db,
                        meta.replaygain_track_peak, meta.replaygain_album_peak,
                        now,
                        fold_vietnamese(&meta.title),
                        fold_vietnamese(&meta.artist),
                        fold_vietnamese(meta.album.as_deref().unwrap_or("")),
                        fold_vietnamese(meta.genre.as_deref().unwrap_or("")),
                    ],
                )?;
                tx.execute(
                    "INSERT OR IGNORE INTO track_identities (track_id, source_id, created_at, updated_at)
                     VALUES (?1, 'local', ?2, ?2)",
                    rusqlite::params![id, now],
                )?;
                if meta.embedded_lyrics.is_some() {
                    tx.execute(
                        "INSERT OR IGNORE INTO track_lyrics (track_id, embedded_content, updated_at)
                         VALUES (?1, ?2, ?3)",
                        rusqlite::params![id, meta.embedded_lyrics, now],
                    )?;
                }
                if meta.artwork_cache_file.is_some() {
                    tx.execute(
                        "INSERT OR IGNORE INTO track_artwork (track_id, embedded_cache_file, embedded_mime, embedded_hash, source_mtime_ms, updated_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                        rusqlite::params![id, meta.artwork_cache_file, meta.artwork_mime, meta.artwork_hash, mtime_ms, now],
                    )?;
                }
                added_count += 1;
            }
        }

        // Mark missing files belonging strictly to this available root
        for (norm, (id, _, _, old_status)) in &existing_by_norm {
            if norm.starts_with(&root_prefix)
                && !discovered_norms.contains(norm)
                && old_status == "available"
            {
                tx.execute(
                    "UPDATE tracks SET status = 'missing', availability_state = 'missing',
                     availability_reason = 'Tệp không còn tồn tại trong thư mục gốc', updated_at = ?1
                     WHERE id = ?2",
                    rusqlite::params![now, id],
                )?;
                missing_count += 1;
            }
        }

        tx.execute(
            "UPDATE library_roots
             SET status = 'available', availability_state = 'available',
                 availability_reason = NULL, last_scanned_at = ?1, last_successful_scan_at = ?1
             WHERE id = ?2",
            rusqlite::params![now, root_id],
        )?;
        tx.commit()?;
        Ok(())
    })?;

    on_progress(ScanProgressDto {
        root_id: root_id.into(),
        scanned_files,
        added_count,
        updated_count,
        skipped_count,
        missing_count,
        phase: "complete".into(),
    });

    Ok(ScanSummaryDto {
        root_id: root_id.into(),
        scanned_files,
        added_count,
        updated_count,
        skipped_count,
        missing_count,
        source_unavailable: false,
        cancelled: false,
    })
}

/// Removes tracks from library (records exclusions, NEVER deletes original audio files on disk).
pub fn remove_tracks_from_library(
    db: &StorageDb,
    track_ids: &[String],
) -> Result<usize, StorageError> {
    if track_ids.is_empty() {
        return Ok(0);
    }
    let now = now_iso8601();
    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let mut removed = 0usize;
        for tid in track_ids {
            if let Ok((orig, norm, sz, mt, title, artist, album)) = tx.query_row(
                "SELECT original_path, normalized_path, file_size_bytes, modified_at_ms, title, artist, album
                 FROM tracks WHERE id = ?1",
                [tid],
                |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, Option<i64>>(2)?,
                        r.get::<_, Option<i64>>(3)?,
                        r.get::<_, String>(4)?,
                        r.get::<_, Option<String>>(5)?,
                        r.get::<_, Option<String>>(6)?,
                    ))
                },
            ) {
                tx.execute(
                    "INSERT INTO library_exclusions (id, normalized_path, original_path, file_size_bytes, modified_at_ms, title, artist, album, reason, excluded_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'user-removed', ?9)
                     ON CONFLICT(normalized_path) DO UPDATE SET
                       file_size_bytes = excluded.file_size_bytes,
                       modified_at_ms = excluded.modified_at_ms,
                       excluded_at = excluded.excluded_at",
                    rusqlite::params![Uuid::new_v4().to_string(), norm, orig, sz, mt, title, artist, album, now],
                )?;
                tx.execute("DELETE FROM tracks WHERE id = ?1", [tid])?;
                removed += 1;
            }
        }
        tx.commit()?;
        Ok(removed)
    })
}

pub fn remove_library_root(db: &StorageDb, root_id: &str) -> Result<bool, StorageError> {
    db.with_conn(|conn| {
        let count = conn.execute("DELETE FROM library_roots WHERE id = ?1", [root_id])?;
        Ok(count > 0)
    })
}
