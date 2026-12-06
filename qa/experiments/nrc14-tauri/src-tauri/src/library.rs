use crate::media_probe;
use rusqlite::{Connection, OpenFlags, OptionalExtension, Result, Row, named_params};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use unicode_normalization::UnicodeNormalization;

#[cfg(test)]
use crate::fixture_audio::{RATE, SECONDS};

pub fn open_persistent_db(db_path: &Path) -> Result<Connection> {
    if let Some(parent) = db_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let db = Connection::open(db_path)?;
    init_schema(&db)?;
    Ok(db)
}

fn init_schema(db: &Connection) -> Result<()> {
    db.execute_batch(
        "PRAGMA journal_mode=WAL;
        PRAGMA foreign_keys=ON;
        PRAGMA user_version=10;
        CREATE TABLE IF NOT EXISTS tracks(
            id TEXT PRIMARY KEY,
            original_path TEXT NOT NULL,
            normalized_path TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT,
            album_artist TEXT,
            track_number INTEGER,
            disc_number INTEGER,
            year INTEGER,
            genre TEXT,
            duration_ms INTEGER,
            codec TEXT,
            container TEXT,
            sample_rate_hz INTEGER,
            bit_depth INTEGER,
            channels INTEGER,
            file_size_bytes INTEGER,
            modified_at_ms INTEGER,
            status TEXT NOT NULL,
            added_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            artwork_hash TEXT,
            artwork_ext TEXT,
            artwork_source TEXT
        );
        CREATE TABLE IF NOT EXISTS library_roots(
            id TEXT PRIMARY KEY,
            original_path TEXT NOT NULL,
            normalized_path TEXT NOT NULL UNIQUE,
            added_at TEXT NOT NULL,
            last_scanned_at TEXT,
            status TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS favorites(
            track_id TEXT PRIMARY KEY
        );
        CREATE TABLE IF NOT EXISTS app_meta(
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS exclusions(
            normalized_path TEXT PRIMARY KEY,
            original_path TEXT NOT NULL,
            excluded_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS track_lyrics(
            track_id TEXT PRIMARY KEY,
            custom_content TEXT,
            custom_format TEXT,
            embedded_content TEXT,
            embedded_mtime_ms INTEGER,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    )?;
    for col_sql in [
        "ALTER TABLE tracks ADD COLUMN album_artist TEXT",
        "ALTER TABLE tracks ADD COLUMN track_number INTEGER",
        "ALTER TABLE tracks ADD COLUMN disc_number INTEGER",
        "ALTER TABLE tracks ADD COLUMN year INTEGER",
        "ALTER TABLE tracks ADD COLUMN genre TEXT",
        "ALTER TABLE tracks ADD COLUMN artwork_hash TEXT",
        "ALTER TABLE tracks ADD COLUMN artwork_ext TEXT",
        "ALTER TABLE tracks ADD COLUMN artwork_source TEXT",
        "ALTER TABLE library_roots ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1",
    ] {
        let _ = db.execute(col_sql, []);
    }
    Ok(())
}

#[cfg(test)]
pub fn fixture(count: u32) -> Result<Connection> {
    let db = Connection::open_in_memory()?;
    init_schema(&db)?;
    db.execute(
        "WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i < ?1)
        INSERT INTO tracks(id, original_path, normalized_path, title, artist, album, duration_ms, codec, container, sample_rate_hz, bit_depth, channels, file_size_bytes, modified_at_ms, status, added_at, updated_at)
        SELECT
            printf('00000000-0000-4000-8000-%012x', i),
            printf('C:\\\\fixture\\\\%05d.wav', i),
            printf('c:\\\\fixture\\\\%05d.wav', i),
            printf('Track %05d', i),
            printf('Artist %02d', i % 32),
            printf('Album %03d', i % 128),
            ?2,
            'WAV_PCM',
            'wav',
            ?3,
            16,
            2,
            176444,
            1700000000000,
            'available',
            '2026-01-01T00:00:00.000Z',
            '2026-01-01T00:00:00.000Z'
        FROM n",
        (count, SECONDS * 1000, RATE),
    )?;
    Ok(db)
}

const TRACK_SELECT: &str = "id,original_path,normalized_path,title,artist,album,album_artist,track_number,disc_number,year,genre,duration_ms,codec,container,sample_rate_hz,bit_depth,channels,file_size_bytes,modified_at_ms,status,added_at,updated_at,artwork_hash,artwork_ext,artwork_source";

#[derive(Serialize)]
pub struct Track {
    pub id: String,
    pub original_path: String,
    pub normalized_path: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub track_number: Option<u32>,
    pub disc_number: Option<u32>,
    pub year: Option<u32>,
    pub genre: Option<String>,
    pub duration_ms: Option<u32>,
    pub codec: Option<String>,
    pub container: Option<String>,
    pub sample_rate_hz: Option<u32>,
    pub bit_depth: Option<u8>,
    pub bitrate_bps: Option<u32>,
    pub channels: Option<u16>,
    pub file_size_bytes: Option<u64>,
    pub modified_at_ms: Option<u64>,
    pub status: String,
    pub added_at: String,
    pub updated_at: String,
    pub artwork_source: String,
    pub artwork_url: Option<String>,
    pub artwork_thumb_url: Option<String>,
}

impl Track {
    fn read(row: &Row<'_>) -> Result<Self> {
        let id: String = row.get(0)?;
        let artwork_hash: Option<String> = row.get(22)?;
        let artwork_source_db: Option<String> = row.get(24)?;
        let (artwork_source, artwork_url, artwork_thumb_url) = match artwork_hash {
            Some(ref h) if !h.is_empty() => (
                artwork_source_db.unwrap_or_else(|| "embedded".to_string()),
                Some(format!("http://lossless-media.localhost/artwork/{id}?size=full&v={h}")),
                Some(format!("http://lossless-media.localhost/artwork/{id}?size=thumb&v={h}")),
            ),
            _ => ("default".to_string(), None, None),
        };
        let duration_ms: Option<u32> = row.get(11)?;
        let file_size_bytes: Option<u64> = row.get(17)?;
        let bitrate_bps = match (file_size_bytes, duration_ms) {
            (Some(sz), Some(dur)) if sz > 0 && dur > 0 => {
                Some(((u128::from(sz) * 8000) / u128::from(dur)).min(u128::from(u32::MAX)) as u32)
            }
            _ => None,
        };
        Ok(Self {
            id,
            original_path: row.get(1)?,
            normalized_path: row.get(2)?,
            title: row.get(3)?,
            artist: row.get(4)?,
            album: row.get(5)?,
            album_artist: row.get(6)?,
            track_number: row.get(7)?,
            disc_number: row.get(8)?,
            year: row.get(9)?,
            genre: row.get(10)?,
            duration_ms,
            codec: row.get(12)?,
            container: row.get(13)?,
            sample_rate_hz: row.get(14)?,
            bit_depth: row.get(15)?,
            bitrate_bps,
            channels: row.get(16)?,
            file_size_bytes,
            modified_at_ms: row.get(18)?,
            status: row.get(19)?,
            added_at: row.get(20)?,
            updated_at: row.get(21)?,
            artwork_source,
            artwork_url,
            artwork_thumb_url,
        })
    }
}

#[derive(Serialize)]
pub struct LibraryRoot {
    pub id: String,
    pub original_path: String,
    pub normalized_path: String,
    pub added_at: String,
    pub last_scanned_at: Option<String>,
    pub status: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibrarySnapshot {
    pub tracks: Vec<Track>,
    pub roots: Vec<LibraryRoot>,
    pub database_path: String,
}

#[derive(Serialize)]
pub struct ImportErrorItem {
    pub path: String,
    pub reason: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSummary {
    pub canceled: bool,
    pub scanned_count: usize,
    pub added_count: usize,
    pub updated_count: usize,
    pub skipped_count: usize,
    pub missing_marked_count: usize,
    pub recovered_count: usize,
    pub duplicate_skipped_count: usize,
    pub errors: Vec<ImportErrorItem>,
}

impl ImportSummary {
    pub fn canceled() -> Self {
        Self {
            canceled: true,
            scanned_count: 0,
            added_count: 0,
            updated_count: 0,
            skipped_count: 0,
            missing_marked_count: 0,
            recovered_count: 0,
            duplicate_skipped_count: 0,
            errors: vec![],
        }
    }
}

pub fn snapshot(db: &Connection, db_path: &Path) -> Result<LibrarySnapshot> {
    let mut stmt = db.prepare(&format!(
        "SELECT {TRACK_SELECT} FROM tracks ORDER BY added_at DESC, title COLLATE NOCASE ASC"
    ))?;
    let tracks = stmt.query_map([], Track::read)?.collect::<Result<Vec<_>>>()?;

    let mut r_stmt = db.prepare(
        "SELECT id,original_path,normalized_path,added_at,last_scanned_at,status FROM library_roots ORDER BY added_at DESC",
    )?;
    let roots = r_stmt
        .query_map([], |r| {
            Ok(LibraryRoot {
                id: r.get(0)?,
                original_path: r.get(1)?,
                normalized_path: r.get(2)?,
                added_at: r.get(3)?,
                last_scanned_at: r.get(4)?,
                status: r.get(5)?,
            })
        })?
        .collect::<Result<Vec<_>>>()?;

    Ok(LibrarySnapshot {
        tracks,
        roots,
        database_path: db_path.to_string_lossy().to_string(),
    })
}

pub fn resolve_track_path(db: &Connection, track_id: &str) -> Result<Option<(PathBuf, String)>> {
    if !is_valid_uuid(track_id) {
        return Ok(None);
    }
    db.query_row(
        "SELECT original_path, coalesce(codec, '') FROM tracks WHERE id = ?1",
        [track_id],
        |r| Ok((PathBuf::from(r.get::<_, String>(0)?), r.get::<_, String>(1)?)),
    )
    .optional()
}

fn is_valid_uuid(s: &str) -> bool {
    let bytes = s.as_bytes();
    if bytes.len() != 36 {
        return false;
    }
    for (i, &b) in bytes.iter().enumerate() {
        if matches!(i, 8 | 13 | 18 | 23) {
            if b != b'-' {
                return false;
            }
        } else if !b.is_ascii_hexdigit() {
            return false;
        }
    }
    true
}

fn normalize_path_key(canon: &Path) -> String {
    let s = canon.to_string_lossy();
    let stripped = s.strip_prefix(r"\\?\").unwrap_or(&s);
    if cfg!(windows) {
        stripped.to_ascii_lowercase()
    } else {
        stripped.to_string()
    }
}

fn clean_display_path(canon: &Path) -> String {
    let s = canon.to_string_lossy();
    s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
}

fn is_supported_audio_ext(ext: &str) -> bool {
    matches!(
        ext,
        "flac" | "wav" | "mp3" | "m4a" | "aac" | "ogg" | "opus"
    )
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyTrackResult {
    pub track_id: String,
    pub exists: bool,
    pub status: String,
    pub reason: Option<String>,
}

pub fn verify_track(db: &Connection, track_id: &str) -> Result<VerifyTrackResult> {
    if !is_valid_uuid(track_id) {
        return Ok(VerifyTrackResult {
            track_id: track_id.to_string(),
            exists: false,
            status: "missing".to_string(),
            reason: Some("ID bài hát không hợp lệ.".to_string()),
        });
    }
    let row: Option<(String, String)> = db
        .query_row(
            "SELECT original_path, status FROM tracks WHERE id = ?1",
            [track_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    let Some((original_path, current_status)) = row else {
        return Ok(VerifyTrackResult {
            track_id: track_id.to_string(),
            exists: false,
            status: "missing".to_string(),
            reason: Some("Không tìm thấy bản ghi bài hát trong cơ sở dữ liệu.".to_string()),
        });
    };

    let path = Path::new(&original_path);
    let meta = match std::fs::metadata(path) {
        Ok(m) => m,
        Err(e) => {
            let (next_status, reason) = if e.kind() == std::io::ErrorKind::PermissionDenied {
                (
                    "access_error",
                    format!("Không có quyền truy cập file âm thanh: {original_path}"),
                )
            } else {
                (
                    "missing",
                    format!("File gốc không còn tồn tại tại: {original_path}"),
                )
            };
            if current_status != next_status {
                let _ = db.execute(
                    "UPDATE tracks SET status = ?1 WHERE id = ?2",
                    (next_status, track_id),
                );
            }
            return Ok(VerifyTrackResult {
                track_id: track_id.to_string(),
                exists: false,
                status: next_status.to_string(),
                reason: Some(reason),
            });
        }
    };

    if !meta.is_file() {
        let _ = db.execute(
            "UPDATE tracks SET status = 'missing' WHERE id = ?1",
            [track_id],
        );
        return Ok(VerifyTrackResult {
            track_id: track_id.to_string(),
            exists: false,
            status: "missing".to_string(),
            reason: Some(format!(
                "Đường dẫn đã đăng ký không phải file âm thanh hợp lệ: {original_path}"
            )),
        });
    }

    if let Err(e) = std::fs::File::open(path) {
        let next_status = if e.kind() == std::io::ErrorKind::PermissionDenied {
            "access_error"
        } else {
            "missing"
        };
        let _ = db.execute(
            "UPDATE tracks SET status = ?1 WHERE id = ?2",
            (next_status, track_id),
        );
        return Ok(VerifyTrackResult {
            track_id: track_id.to_string(),
            exists: false,
            status: next_status.to_string(),
            reason: Some(format!("Không thể mở file âm thanh ({e}): {original_path}")),
        });
    }

    if current_status != "available" {
        let _ = db.execute(
            "UPDATE tracks SET status = 'available' WHERE id = ?1",
            [track_id],
        );
    }

    Ok(VerifyTrackResult {
        track_id: track_id.to_string(),
        exists: true,
        status: "available".to_string(),
        reason: None,
    })
}

pub fn resolve_artwork_file(
    db: &Connection,
    track_id: &str,
    artwork_cache_dir: &Path,
) -> Result<Option<(PathBuf, &'static str)>> {
    if !is_valid_uuid(track_id) {
        return Ok(None);
    }
    let row: Option<(Option<String>, Option<String>)> = db
        .query_row(
            "SELECT artwork_hash, artwork_ext FROM tracks WHERE id = ?1",
            [track_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;
    let Some((Some(hash), Some(ext))) = row else {
        return Ok(None);
    };
    if !hash.chars().all(|c| c.is_ascii_hexdigit()) {
        return Ok(None);
    }
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        _ => return Ok(None),
    };
    let candidate = artwork_cache_dir.join(format!("{hash}.{ext}"));
    let Ok(canon_cache) = std::fs::canonicalize(artwork_cache_dir) else {
        return Ok(None);
    };
    let Ok(canon_file) = std::fs::canonicalize(&candidate) else {
        return Ok(None);
    };
    if !canon_file.starts_with(&canon_cache) || !canon_file.is_file() {
        return Ok(None);
    }
    Ok(Some((canon_file, mime)))
}

pub fn import_local_files(
    db: &mut Connection,
    paths: &[PathBuf],
    artwork_cache_dir: &Path,
) -> Result<ImportSummary> {
    let mut added_count = 0usize;
    let mut skipped_count = 0usize;
    let mut duplicate_skipped_count = 0usize;
    let mut errors = Vec::new();
    let mut seen_in_batch = HashSet::new();

    let tx = db.transaction()?;
    for raw in paths {
        let canon = match std::fs::canonicalize(raw) {
            Ok(p) => p,
            Err(e) => {
                skipped_count += 1;
                errors.push(ImportErrorItem {
                    path: raw.file_name().and_then(|n| n.to_str()).unwrap_or("file").to_string(),
                    reason: e.to_string(),
                });
                continue;
            }
        };
        let meta = match std::fs::metadata(&canon) {
            Ok(m) if m.is_file() => m,
            _ => {
                skipped_count += 1;
                continue;
            }
        };
        let ext = canon
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !is_supported_audio_ext(&ext) {
            skipped_count += 1;
            errors.push(ImportErrorItem {
                path: canon.file_name().and_then(|n| n.to_str()).unwrap_or("file").to_string(),
                reason: format!("UNSUPPORTED_EXTENSION: .{ext}"),
            });
            continue;
        }

        let norm_key = normalize_path_key(&canon);
        if !seen_in_batch.insert(norm_key.clone()) {
            skipped_count += 1;
            duplicate_skipped_count += 1;
            continue;
        }
        let existing: Option<String> = tx
            .query_row(
                "SELECT id FROM tracks WHERE normalized_path = ?1",
                [&norm_key],
                |r| r.get(0),
            )
            .optional()?;
        if existing.is_some() {
            skipped_count += 1;
            duplicate_skipped_count += 1;
            continue;
        }

        let fallback_title = canon
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Imported Track")
            .to_string();

        let probed = match media_probe::probe_audio_metadata(&canon) {
            Ok(info) => Some(info),
            Err(err) => {
                if matches!(ext.as_str(), "flac" | "wav") {
                    skipped_count += 1;
                    errors.push(ImportErrorItem {
                        path: canon.file_name().and_then(|n| n.to_str()).unwrap_or("file").to_string(),
                        reason: err,
                    });
                    continue;
                }
                None
            }
        };

        let (
            title,
            artist,
            album,
            album_artist,
            track_number,
            disc_number,
            year,
            genre,
            duration_ms,
            codec,
            container,
            sample_rate_hz,
            bit_depth,
            channels,
            artwork_hash,
            artwork_ext,
            artwork_source,
        ) = if let Some(p) = probed {
            let (art_hash, art_ext, art_src) =
                if let (Some(bytes), Some(a_ext)) = (p.artwork_bytes.as_ref(), p.artwork_ext) {
                    match media_probe::store_artwork_in_cache(artwork_cache_dir, bytes, a_ext) {
                        Ok((h, _)) => (Some(h), Some(a_ext.to_string()), p.artwork_source.to_string()),
                        Err(_) => (None, None, "default".to_string()),
                    }
                } else {
                    (None, None, "default".to_string())
                };
            (
                p.title.unwrap_or(fallback_title),
                p.artist.unwrap_or_else(|| "Unknown Artist".to_string()),
                p.album,
                p.album_artist,
                p.track_number,
                p.disc_number,
                p.year,
                p.genre,
                Some(p.duration_ms.min(u64::from(u32::MAX)) as u32),
                p.codec,
                p.container,
                Some(p.sample_rate_hz),
                Some(p.bit_depth.min(255) as u8),
                Some(p.channels.min(65535) as u16),
                art_hash,
                art_ext,
                art_src,
            )
        } else {
            let fallback_codec = match ext.as_str() {
                "mp3" => "MP3",
                "m4a" | "aac" => "AAC_M4A",
                "ogg" | "opus" => "OGG",
                _ => "UNKNOWN",
            };
            (
                fallback_title,
                "Unknown Artist".to_string(),
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                fallback_codec.to_string(),
                ext.clone(),
                None,
                None,
                None,
                None,
                None,
                "default".to_string(),
            )
        };

        let id = uuid_v4_from_key(&norm_key);
        let display_path = clean_display_path(&canon);
        let file_size_bytes = meta.len();
        let modified_at_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let now_iso = "2026-12-06T00:00:00.000Z";

        tx.execute(
            "INSERT INTO tracks (
                id, original_path, normalized_path, title, artist, album,
                album_artist, track_number, disc_number, year, genre,
                duration_ms, codec, container, sample_rate_hz, bit_depth, channels,
                file_size_bytes, modified_at_ms, status, added_at, updated_at,
                artwork_hash, artwork_ext, artwork_source
             ) VALUES (
                ?1, ?2, ?3, ?4, ?5, ?6,
                ?7, ?8, ?9, ?10, ?11,
                ?12, ?13, ?14, ?15, ?16, ?17,
                ?18, ?19, 'available', ?20, ?20,
                ?21, ?22, ?23
             )",
            rusqlite::params![
                &id,
                &display_path,
                &norm_key,
                &title,
                &artist,
                &album,
                &album_artist,
                track_number,
                disc_number,
                year,
                &genre,
                duration_ms,
                &codec,
                &container,
                sample_rate_hz,
                bit_depth,
                channels,
                file_size_bytes,
                modified_at_ms,
                now_iso,
                &artwork_hash,
                &artwork_ext,
                &artwork_source,
            ],
        )?;
        added_count += 1;
    }
    tx.commit()?;

    Ok(ImportSummary {
        canceled: false,
        scanned_count: paths.len(),
        added_count,
        updated_count: 0,
        skipped_count,
        missing_marked_count: 0,
        recovered_count: 0,
        duplicate_skipped_count,
        errors,
    })
}

pub fn import_folder(
    db: &mut Connection,
    folder: &Path,
    artwork_cache_dir: &Path,
) -> Result<ImportSummary> {
    let Ok(canon_root) = std::fs::canonicalize(folder) else {
        return Ok(ImportSummary::canceled());
    };
    let mut files = Vec::new();
    collect_audio_files_bounded(&canon_root, &canon_root, 0, &mut files);
    let excluded: HashSet<String> = {
        let mut stmt = db.prepare("SELECT normalized_path FROM exclusions")?;
        stmt.query_map([], |r| r.get::<_, String>(0))?
            .collect::<Result<HashSet<_>>>()?
    };
    if !excluded.is_empty() {
        files.retain(|p| {
            std::fs::canonicalize(p)
                .map(|c| !excluded.contains(&normalize_path_key(&c)))
                .unwrap_or(true)
        });
    }
    let summary = import_local_files(db, &files, artwork_cache_dir)?;

    let norm_root = normalize_path_key(&canon_root);
    let root_id = uuid_v4_from_key(&format!("root:{norm_root}"));
    let display_root = clean_display_path(&canon_root);
    db.execute(
        "INSERT OR REPLACE INTO library_roots (id, original_path, normalized_path, added_at, last_scanned_at, status)
         VALUES (?1, ?2, ?3, '2026-12-06T00:00:00.000Z', '2026-12-06T00:00:00.000Z', 'available')",
        (&root_id, &display_root, &norm_root),
    )?;
    Ok(summary)
}

pub fn rescan_library(db: &mut Connection, artwork_cache_dir: &Path) -> Result<ImportSummary> {
    let rows: Vec<(String, String, Option<String>)> = {
        let mut stmt = db.prepare("SELECT id, original_path, artwork_hash FROM tracks")?;
        stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>>>()?
    };

    let mut scanned_count = 0usize;
    let mut updated_count = 0usize;
    let mut missing_marked_count = 0usize;
    let mut recovered_count = 0usize;
    let mut added_count = 0usize;

    for (id, orig_path, existing_art) in rows {
        scanned_count += 1;
        let path = PathBuf::from(&orig_path);
        let check = verify_track(db, &id)?;
        if !check.exists {
            missing_marked_count += 1;
            continue;
        }
        // Invalidate cached embedded lyrics mtime if missing or stale so next lyrics_get or recovery refreshes cleanly
        let _ = db.execute(
            "UPDATE track_lyrics SET embedded_mtime_ms = NULL WHERE track_id = ?1 AND custom_content IS NULL",
            [&id],
        );
        if existing_art.is_none() {
            if let Ok(p) = media_probe::probe_audio_metadata(&path) {
                let (art_hash, art_ext, art_src) =
                    if let (Some(bytes), Some(a_ext)) = (p.artwork_bytes.as_ref(), p.artwork_ext) {
                        match media_probe::store_artwork_in_cache(artwork_cache_dir, bytes, a_ext) {
                            Ok((h, _)) => (Some(h), Some(a_ext.to_string()), p.artwork_source.to_string()),
                            Err(_) => (None, None, "default".to_string()),
                        }
                    } else {
                        (None, None, "default".to_string())
                    };
                let _ = db.execute(
                    "UPDATE tracks SET
                        title = coalesce(?1, title),
                        artist = coalesce(?2, artist),
                        album = coalesce(?3, album),
                        album_artist = coalesce(?4, album_artist),
                        track_number = coalesce(?5, track_number),
                        disc_number = coalesce(?6, disc_number),
                        year = coalesce(?7, year),
                        genre = coalesce(?8, genre),
                        artwork_hash = coalesce(?9, artwork_hash),
                        artwork_ext = coalesce(?10, artwork_ext),
                        artwork_source = ?11,
                        status = 'available'
                     WHERE id = ?12",
                    rusqlite::params![
                        p.title,
                        p.artist,
                        p.album,
                        p.album_artist,
                        p.track_number,
                        p.disc_number,
                        p.year,
                        p.genre,
                        art_hash,
                        art_ext,
                        art_src,
                        id,
                    ],
                );
                updated_count += 1;
                recovered_count += 1;
            }
        }
    }

    let roots: Vec<String> = {
        let mut stmt = db.prepare("SELECT original_path FROM library_roots")?;
        stmt.query_map([], |r| r.get(0))?
            .collect::<Result<Vec<_>>>()?
    };
    for root in roots {
        let p = PathBuf::from(&root);
        if p.is_dir() {
            if let Ok(sum) = import_folder(db, &p, artwork_cache_dir) {
                added_count += sum.added_count;
                scanned_count += sum.scanned_count;
            }
        }
    }

    Ok(ImportSummary {
        canceled: false,
        scanned_count,
        added_count,
        updated_count,
        skipped_count: 0,
        missing_marked_count,
        recovered_count,
        duplicate_skipped_count: 0,
        errors: vec![],
    })
}

pub fn seed_from_fix2_readonly(
    db: &mut Connection,
    fix2_db_path: &Path,
    artwork_cache_dir: &Path,
) -> Result<usize> {
    let already_seeded: Option<String> = db
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'seed_completed'",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if already_seeded.as_deref() == Some("1") {
        return Ok(0);
    }
    let existing_count: u32 = db.query_row("SELECT count(*) FROM tracks", [], |r| r.get(0))?;
    if existing_count > 0 || !fix2_db_path.is_file() {
        let _ = db.execute(
            "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_completed', '1')",
            [],
        );
        return Ok(0);
    }
    let Ok(fix2) = Connection::open_with_flags(fix2_db_path, OpenFlags::SQLITE_OPEN_READ_ONLY) else {
        return Ok(0);
    };
    let mut rows_out: Vec<(String, String, String, String, String)> = Vec::new();
    if let Ok(mut stmt) = fix2.prepare(
        "SELECT id, original_path, normalized_path, title, artist FROM tracks",
    ) {
        if let Ok(mapped) = stmt.query_map([], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
            ))
        }) {
            for item in mapped.flatten() {
                rows_out.push(item);
            }
        }
    }
    let mut imported = 0usize;
    for (id, orig_path, norm_path, title, artist) in rows_out {
        let p = PathBuf::from(&orig_path);
        if let Ok(meta) = std::fs::metadata(&p)
            && meta.is_file()
        {
            let file_size_bytes = meta.len();
            let modified_at_ms = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0);
            if let Ok(probed) = media_probe::probe_audio_metadata(&p) {
                let (art_hash, art_ext, art_src) =
                    if let (Some(bytes), Some(a_ext)) = (probed.artwork_bytes.as_ref(), probed.artwork_ext) {
                        match media_probe::store_artwork_in_cache(artwork_cache_dir, bytes, a_ext) {
                            Ok((h, _)) => (Some(h), Some(a_ext.to_string()), probed.artwork_source.to_string()),
                            Err(_) => (None, None, "default".to_string()),
                        }
                    } else {
                        (None, None, "default".to_string())
                    };
                let _ = db.execute(
                    "INSERT OR IGNORE INTO tracks (
                        id, original_path, normalized_path, title, artist, album,
                        album_artist, track_number, disc_number, year, genre,
                        duration_ms, codec, container, sample_rate_hz, bit_depth, channels,
                        file_size_bytes, modified_at_ms,
                        status, added_at, updated_at, artwork_hash, artwork_ext, artwork_source
                     ) VALUES (
                        ?1, ?2, ?3, ?4, ?5, ?6,
                        ?7, ?8, ?9, ?10, ?11,
                        ?12, ?13, ?14, ?15, ?16, ?17,
                        ?18, ?19,
                        'available', '2026-12-06T00:00:00.000Z', '2026-12-06T00:00:00.000Z', ?20, ?21, ?22
                     )",
                    rusqlite::params![
                        id,
                        orig_path,
                        norm_path,
                        probed.title.unwrap_or(title),
                        probed.artist.unwrap_or(artist),
                        probed.album,
                        probed.album_artist,
                        probed.track_number,
                        probed.disc_number,
                        probed.year,
                        probed.genre,
                        probed.duration_ms.min(u64::from(u32::MAX)) as u32,
                        probed.codec,
                        probed.container,
                        probed.sample_rate_hz,
                        probed.bit_depth.min(255) as u8,
                        probed.channels.min(65535) as u16,
                        file_size_bytes,
                        modified_at_ms,
                        art_hash,
                        art_ext,
                        art_src,
                    ],
                );
                imported += 1;
            }
        }
    }
    let _ = db.execute(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seed_completed', '1')",
        [],
    );
    Ok(imported)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoveTracksResult {
    pub removed_track_ids: Vec<String>,
    pub excluded_count: usize,
    pub not_found_ids: Vec<String>,
}

pub fn remove_tracks(
    db: &mut Connection,
    track_ids: &[String],
    add_exclusion: bool,
) -> Result<RemoveTracksResult> {
    let mut removed_track_ids = Vec::new();
    let mut not_found_ids = Vec::new();
    let mut excluded_count = 0usize;
    let tx = db.transaction()?;
    for id in track_ids {
        if !is_valid_uuid(id) {
            not_found_ids.push(id.clone());
            continue;
        }
        let info: Option<(String, String)> = tx
            .query_row(
                "SELECT original_path, normalized_path FROM tracks WHERE id = ?1",
                [id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;
        let Some((orig_path, norm_path)) = info else {
            not_found_ids.push(id.clone());
            continue;
        };
        if add_exclusion {
            tx.execute(
                "INSERT OR REPLACE INTO exclusions (normalized_path, original_path, excluded_at)
                 VALUES (?1, ?2, '2026-12-06T00:00:00.000Z')",
                (&norm_path, &orig_path),
            )?;
            excluded_count += 1;
        }
        tx.execute("DELETE FROM favorites WHERE track_id = ?1", [id])?;
        let deleted = tx.execute("DELETE FROM tracks WHERE id = ?1", [id])?;
        if deleted > 0 {
            removed_track_ids.push(id.clone());
        } else {
            not_found_ids.push(id.clone());
        }
    }
    tx.commit()?;
    Ok(RemoveTracksResult {
        removed_track_ids,
        excluded_count,
        not_found_ids,
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackSourceDetails {
    pub track_id: String,
    pub original_path: String,
    pub file_name: String,
    pub directory: String,
    pub extension: String,
    pub exists: bool,
    pub is_file: bool,
    pub status: String,
    pub file_size_bytes: Option<u64>,
    pub modified_at_ms: Option<u64>,
    pub error: Option<String>,
}

pub fn get_track_source_details(db: &Connection, track_id: &str) -> Result<Option<TrackSourceDetails>> {
    if !is_valid_uuid(track_id) {
        return Ok(None);
    }
    let row: Option<(String, Option<u64>, Option<u64>)> = db
        .query_row(
            "SELECT original_path, file_size_bytes, modified_at_ms FROM tracks WHERE id = ?1",
            [track_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    let Some((original_path, cached_size, cached_mtime)) = row else {
        return Ok(None);
    };
    let p = Path::new(&original_path);
    let file_name = p
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(&original_path)
        .to_string();
    let directory = p
        .parent()
        .map(|d| d.to_string_lossy().to_string())
        .unwrap_or_default();
    let extension = p
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    match std::fs::metadata(p) {
        Ok(meta) if meta.is_file() => {
            let size = meta.len();
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as u64);
            let _ = db.execute(
                "UPDATE tracks SET file_size_bytes = ?1, modified_at_ms = ?2, status = 'available' WHERE id = ?3",
                rusqlite::params![size, mtime, track_id],
            );
            Ok(Some(TrackSourceDetails {
                track_id: track_id.to_string(),
                original_path,
                file_name,
                directory,
                extension,
                exists: true,
                is_file: true,
                status: "available".to_string(),
                file_size_bytes: Some(size),
                modified_at_ms: mtime,
                error: None,
            }))
        }
        Ok(_) => Ok(Some(TrackSourceDetails {
            track_id: track_id.to_string(),
            original_path,
            file_name,
            directory,
            extension,
            exists: false,
            is_file: false,
            status: "missing".to_string(),
            file_size_bytes: cached_size,
            modified_at_ms: cached_mtime,
            error: Some("Đường dẫn không phải file âm thanh hợp lệ.".to_string()),
        })),
        Err(e) => {
            let status = if e.kind() == std::io::ErrorKind::PermissionDenied {
                "access_error"
            } else {
                "missing"
            };
            let _ = db.execute(
                "UPDATE tracks SET status = ?1 WHERE id = ?2",
                (status, track_id),
            );
            Ok(Some(TrackSourceDetails {
                track_id: track_id.to_string(),
                original_path,
                file_name,
                directory,
                extension,
                exists: false,
                is_file: false,
                status: status.to_string(),
                file_size_bytes: cached_size,
                modified_at_ms: cached_mtime,
                error: Some(e.to_string()),
            }))
        }
    }
}

pub fn clear_all(db: &mut Connection) -> Result<()> {
    db.execute_batch("DELETE FROM tracks; DELETE FROM library_roots; DELETE FROM favorites;")
}

pub fn get_favorite_ids(db: &Connection) -> Result<Vec<String>> {
    let mut stmt = db.prepare("SELECT track_id FROM favorites")?;
    let ids = stmt
        .query_map([], |r| r.get(0))?
        .collect::<Result<Vec<String>>>()?;
    Ok(ids)
}

pub fn toggle_favorite(db: &Connection, track_id: &str) -> Result<(bool, Vec<String>)> {
    let exists: Option<String> = db
        .query_row(
            "SELECT track_id FROM favorites WHERE track_id = ?1",
            [track_id],
            |r| r.get(0),
        )
        .optional()?;
    let is_fav = if exists.is_some() {
        db.execute("DELETE FROM favorites WHERE track_id = ?1", [track_id])?;
        false
    } else {
        db.execute("INSERT OR IGNORE INTO favorites (track_id) VALUES (?1)", [track_id])?;
        true
    };
    Ok((is_fav, get_favorite_ids(db)?))
}

fn collect_audio_files_bounded(root: &Path, dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    const MAX_DEPTH: usize = 8;
    const MAX_FILES: usize = 2000;
    if depth > MAX_DEPTH || out.len() >= MAX_FILES {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= MAX_FILES {
            break;
        }
        let path = entry.path();
        let Ok(meta) = std::fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink() {
            if let Ok(target) = std::fs::canonicalize(&path)
                && !target.starts_with(root)
            {
                continue;
            }
        }
        if meta.is_dir() {
            collect_audio_files_bounded(root, &path, depth + 1, out);
        } else if meta.is_file() {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_ascii_lowercase();
            if is_supported_audio_ext(&ext) {
                out.push(path);
            }
        }
    }
}

fn uuid_v4_from_key(key: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    key.hash(&mut hasher);
    let h1 = hasher.finish();
    "nrc14-fix2".hash(&mut hasher);
    let h2 = hasher.finish();
    format!(
        "{:08x}-{:04x}-4{:03x}-8{:03x}-{:012x}",
        (h1 >> 32) as u32,
        ((h1 >> 16) & 0xFFFF) as u16,
        (h1 & 0x0FFF) as u16,
        ((h2 >> 48) & 0x0FFF) as u16,
        h2 & 0xFFFF_FFFF_FFFF
    )
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Sort {
    #[default]
    AddedAt,
    Title,
    Artist,
    Album,
    DurationMs,
}
impl Sort {
    fn column(&self) -> &str {
        match self {
            Self::AddedAt => "added_at",
            Self::Title => "title COLLATE NOCASE",
            Self::Artist => "artist COLLATE NOCASE",
            Self::Album => "album COLLATE NOCASE",
            Self::DurationMs => "duration_ms",
        }
    }
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Direction {
    #[default]
    Asc,
    Desc,
}
#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Query {
    offset: i64,
    limit: i64,
    sort_by: Sort,
    sort_dir: Direction,
    filter_mode: Option<String>,
    search_query: String,
    album: String,
    artist: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summary {
    pub total_count: u32,
    available_count: u32,
    missing_count: u32,
    total_duration_ms: u64,
    revision_token: String,
    roots: Vec<String>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    items: Vec<Track>,
    total_matching: u32,
    offset: i64,
    limit: i64,
    revision_token: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ids {
    track_ids: Vec<String>,
    total_matching: usize,
    revision_token: String,
}

pub fn summary(db: &Connection) -> Result<Summary> {
    db.query_row("SELECT count(*),coalesce(sum(duration_ms),0) FROM tracks", [], |r| {
        let n = r.get(0)?;
        Ok(Summary {
            total_count: n,
            available_count: n,
            missing_count: 0,
            total_duration_ms: r.get(1)?,
            revision_token: revision(n),
            roots: vec![],
        })
    })
}
pub fn revision(n: u32) -> String {
    format!("nrc14-fix5-v1-{n}")
}
const FILTER: &str = "WHERE (:mode IN ('all','available')) AND (:album='' OR coalesce(album,'')=:album)
    AND (:artist='' OR artist=:artist) AND (title LIKE :search OR coalesce(album,'') LIKE :search OR artist LIKE :search)";
impl Query {
    fn rows<T>(
        &self,
        db: &Connection,
        select: &str,
        suffix: &str,
        read: impl FnMut(&Row<'_>) -> Result<T>,
    ) -> Result<Vec<T>> {
        let mut stmt = db.prepare(&format!("SELECT {select} FROM tracks {FILTER} {suffix}"))?;
        let mut folded = String::new();
        for ch in self.search_query.nfc() {
            match ch {
                'đ' | 'Đ' => folded.push('d'),
                '\u{00c0}'..='\u{024f}' | '\u{1e00}'..='\u{1eff}' => {
                    folded.extend(
                        ch.to_string()
                            .nfd()
                            .filter(|c| !('\u{0300}'..='\u{036f}').contains(c)),
                    );
                }
                _ => folded.push(ch),
            }
        }
        let search = format!(
            "%{}%",
            folded.split_whitespace().collect::<Vec<_>>().join(" ")
        );
        let rows = stmt.query_map(
            named_params! {":mode":self.filter_mode.as_deref().unwrap_or("all"),
            ":album":self.album.trim(),":artist":self.artist.trim(),":search":search},
            read,
        )?;
        rows.collect()
    }
    fn order(&self) -> String {
        let dir = match self.sort_dir {
            Direction::Asc => "ASC",
            Direction::Desc => "DESC",
        };
        format!("ORDER BY {} {dir}, id ASC", self.sort_by.column())
    }
    pub fn page(&self, db: &Connection, n: u32) -> Result<Page> {
        let offset = self.offset.max(0);
        let limit = if self.limit == 0 {
            100
        } else {
            self.limit.clamp(1, 500)
        };
        let total_matching = self.rows(db, "count(*)", "", |r| r.get(0))?[0];
        let suffix = format!("{} LIMIT {limit} OFFSET {offset}", self.order());
        let items = self.rows(
            db,
            TRACK_SELECT,
            &suffix,
            Track::read,
        )?;
        Ok(Page {
            items,
            total_matching,
            offset,
            limit,
            revision_token: revision(n),
        })
    }
    pub fn ids(&self, db: &Connection, n: u32) -> Result<Ids> {
        let track_ids = self.rows(db, "id", &self.order(), |r| r.get(0))?;
        Ok(Ids {
            total_matching: track_ids.len(),
            track_ids,
            revision_token: revision(n),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ids_and_pages_share_order_and_filter() {
        let db = fixture(1000).unwrap();
        let q: Query = serde_json::from_str(
            r#"{"sortBy":"title","sortDir":"desc","artist":"Artist 01","offset":2,"limit":4}"#,
        )
        .unwrap();
        let ids = q.ids(&db, 1000).unwrap();
        let page = q.page(&db, 1000).unwrap();
        assert_eq!(page.total_matching as usize, ids.track_ids.len());
        assert_eq!(
            page.items.iter().map(|t| t.id.clone()).collect::<Vec<_>>(),
            ids.track_ids[2..6]
        );
        assert_eq!(summary(&db).unwrap().total_duration_ms, 2_000_000);
        let q = Query {
            limit: 10_000,
            ..Default::default()
        };
        assert_eq!(q.page(&db, 1000).unwrap().items.len(), 500);
    }

    #[test]
    fn persistent_import_deduplicates_rejects_corrupt_and_survives_reopen() {
        let temp = tempfile::tempdir().unwrap();
        let db_path = temp.path().join("fix2.db");
        let wav_path = temp.path().join("nhạc thử nghiệm.wav");
        let bad_path = temp.path().join("corrupt.flac");
        {
            use std::io::Write;
            let mut f = std::fs::File::create(&wav_path).unwrap();
            let frames = 44_100u32;
            let bytes = frames * 2;
            let mut data = Vec::with_capacity(44 + bytes as usize);
            data.extend(b"RIFF");
            data.extend((bytes + 36).to_le_bytes());
            data.extend(b"WAVEfmt ");
            data.extend(16u32.to_le_bytes());
            data.extend(1u16.to_le_bytes());
            data.extend(1u16.to_le_bytes());
            data.extend(44_100u32.to_le_bytes());
            data.extend((44_100u32 * 2).to_le_bytes());
            data.extend(2u16.to_le_bytes());
            data.extend(16u16.to_le_bytes());
            data.extend(b"data");
            data.extend(bytes.to_le_bytes());
            data.resize(44 + bytes as usize, 0);
            f.write_all(&data).unwrap();
        }
        std::fs::write(&bad_path, b"not a flac").unwrap();

        let art_dir = temp.path().join("art-cache");
        let first_id = {
            let mut db = open_persistent_db(&db_path).unwrap();
            let res = import_local_files(&mut db, &[wav_path.clone(), wav_path.clone(), bad_path], &art_dir).unwrap();
            assert!(!res.canceled);
            assert_eq!(res.added_count, 1);
            assert_eq!(res.duplicate_skipped_count, 1);
            assert_eq!(res.errors.len(), 1);
            let snap = snapshot(&db, &db_path).unwrap();
            assert_eq!(snap.tracks.len(), 1);
            let v = verify_track(&db, &snap.tracks[0].id).unwrap();
            assert!(v.exists);
            assert_eq!(v.status, "available");
            snap.tracks[0].id.clone()
        };

        let mut db2 = open_persistent_db(&db_path).unwrap();
        let snap2 = snapshot(&db2, &db_path).unwrap();
        assert_eq!(snap2.tracks.len(), 1);
        assert_eq!(snap2.tracks[0].id, first_id);
        let dup = import_local_files(&mut db2, &[wav_path.clone()], &art_dir).unwrap();
        assert_eq!(dup.added_count, 0);
        assert_eq!(dup.duplicate_skipped_count, 1);
        let details = get_track_source_details(&db2, &first_id).unwrap().unwrap();
        assert!(details.exists);
        assert!(details.file_size_bytes.unwrap_or(0) > 44);

        std::fs::remove_file(&wav_path).unwrap();
        let missing = verify_track(&db2, &first_id).unwrap();
        assert!(!missing.exists);
        assert_eq!(missing.status, "missing");

        // Must allow removing missing-file track without File::open
        let rem = remove_tracks(&mut db2, &[first_id.clone()], true).unwrap();
        assert_eq!(rem.removed_track_ids, vec![first_id.clone()]);
        assert_eq!(rem.excluded_count, 1);
        assert!(snapshot(&db2, &db_path).unwrap().tracks.is_empty());
    }
}
