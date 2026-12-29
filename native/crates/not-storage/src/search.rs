use rusqlite::types::Value;
use serde::{Deserialize, Serialize};

use crate::{
    connection::StorageDb,
    guard::StorageError,
    migrations::fold_vietnamese,
};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackPageQuery {
    pub search: Option<String>,
    pub source_filter: Option<String>, // "all" | "local" | "host"
    pub availability: Option<String>,  // "all" | "available" | "missing"
    pub codec: Option<String>,
    pub favorites_only: Option<bool>,
    pub album: Option<String>,
    pub artist: Option<String>,
    pub playlist_id: Option<String>,
    pub sort_by: Option<String>,
    pub descending: Option<bool>,
    pub offset: Option<usize>,
    pub limit: Option<usize>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryTrackDto {
    pub id: String,
    pub original_path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<i64>,
    pub track_number: Option<i64>,
    pub disc_number: Option<i64>,
    pub duration_ms: Option<i64>,
    pub codec: Option<String>,
    pub container: Option<String>,
    pub sample_rate_hz: Option<i64>,
    pub bit_depth: Option<i64>,
    pub bitrate_bps: Option<i64>,
    pub channels: Option<i64>,
    pub file_size_bytes: Option<i64>,
    pub status: String,
    pub availability_state: String,
    pub source_id: String,
    pub is_favorite: bool,
    pub has_override: bool,
    pub artwork_hash: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TrackPageResult {
    pub items: Vec<LibraryTrackDto>,
    pub total: usize,
    pub offset: usize,
    pub limit: usize,
    pub has_more: bool,
}

pub fn query_tracks_page(
    db: &StorageDb,
    q: &TrackPageQuery,
) -> Result<TrackPageResult, StorageError> {
    db.with_conn(|conn| {
        let mut where_clauses: Vec<String> = Vec::new();
        let mut params: Vec<Value> = Vec::new();

        if let Some(raw) = &q.search {
            let needle = fold_vietnamese(raw.trim());
            if !needle.is_empty() {
                let pat = format!("%{needle}%");
                where_clauses.push(
                    "(COALESCE(t.title_folded, '') LIKE ? OR COALESCE(t.artist_folded, '') LIKE ? OR COALESCE(t.album_folded, '') LIKE ? OR COALESCE(t.genre_folded, '') LIKE ? OR LOWER(COALESCE(t.codec, '')) LIKE ?)".into()
                );
                for _ in 0..5 {
                    params.push(Value::Text(pat.clone()));
                }
            }
        }

        if let Some(src) = &q.source_filter {
            match src.as_str() {
                "local" => where_clauses.push("COALESCE(ti.source_id, 'local') = 'local'".into()),
                "host" => where_clauses.push("COALESCE(ti.source_id, 'local') <> 'local'".into()),
                _ => {}
            }
        }

        if let Some(av) = &q.availability {
            match av.as_str() {
                "available" => where_clauses.push("COALESCE(t.availability_state, 'available') = 'available'".into()),
                "missing" => where_clauses.push("COALESCE(t.availability_state, 'available') <> 'available'".into()),
                _ => {}
            }
        }

        if let Some(codec) = &q.codec {
            let c = codec.trim();
            if !c.is_empty() && !c.eq_ignore_ascii_case("all") {
                where_clauses.push("LOWER(COALESCE(t.codec, '')) = LOWER(?)".into());
                params.push(Value::Text(c.to_string()));
            }
        }

        if q.favorites_only.unwrap_or(false) {
            where_clauses.push("f.track_id IS NOT NULL".into());
        }

        if let Some(album) = &q.album {
            if album == "Unknown Album" || album.trim().is_empty() {
                where_clauses.push("(COALESCE(NULLIF(TRIM(m.album_override), ''), t.album) IS NULL OR TRIM(COALESCE(m.album_override, t.album, '')) = '')".into());
            } else {
                where_clauses.push("COALESCE(NULLIF(TRIM(m.album_override), ''), t.album) = ?".into());
                params.push(Value::Text(album.clone()));
            }
        }

        if let Some(artist) = &q.artist {
            where_clauses.push("COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist') = ?".into());
            params.push(Value::Text(artist.clone()));
        }

        let mut join_extra = String::new();
        if let Some(pl_id) = &q.playlist_id {
            join_extra = "INNER JOIN playlist_tracks pt ON pt.track_id = t.id AND pt.playlist_id = ? ".into();
            // playlist_id parameter goes first if join_extra is active
            params.insert(0, Value::Text(pl_id.clone()));
        }

        let where_sql = if where_clauses.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", where_clauses.join(" AND "))
        };

        let base_from = format!(
            "FROM tracks t
             LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
             LEFT JOIN favorites f ON f.track_id = t.id
             LEFT JOIN track_identities ti ON ti.track_id = t.id
             LEFT JOIN track_artwork ta ON ta.track_id = t.id
             {join_extra}
             {where_sql}"
        );

        let count_sql = format!("SELECT COUNT(*) {base_from}");
        let total: usize = conn
            .query_row(
                &count_sql,
                rusqlite::params_from_iter(params.iter()),
                |r| r.get::<_, i64>(0),
            )
            .unwrap_or(0) as usize;

        let dir = if q.descending.unwrap_or(false) { "DESC" } else { "ASC" };
        let order_sql = if q.playlist_id.is_some() && q.sort_by.is_none() {
            "ORDER BY pt.position ASC, t.id ASC".to_string()
        } else {
            match q.sort_by.as_deref().unwrap_or("title") {
                "artist" => format!(
                    "ORDER BY LOWER(COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist')) {dir}, LOWER(COALESCE(NULLIF(TRIM(m.album_override), ''), t.album, '')) ASC, COALESCE(m.track_number_override, t.track_number, 0) ASC, t.id ASC"
                ),
                "album" => format!(
                    "ORDER BY LOWER(COALESCE(NULLIF(TRIM(m.album_override), ''), t.album, 'Unknown Album')) {dir}, COALESCE(m.disc_number_override, t.disc_number, 1) ASC, COALESCE(m.track_number_override, t.track_number, 0) ASC, t.id ASC"
                ),
                "duration" => format!("ORDER BY COALESCE(t.duration_ms, 0) {dir}, t.id ASC"),
                "sampleRate" => format!("ORDER BY COALESCE(t.sample_rate_hz, 0) {dir}, t.id ASC"),
                "addedAt" => format!("ORDER BY t.added_at {dir}, t.id ASC"),
                _ => format!(
                    "ORDER BY LOWER(COALESCE(NULLIF(TRIM(m.title_override), ''), t.title)) {dir}, t.id ASC"
                ),
            }
        };

        let offset = q.offset.unwrap_or(0).min(total);
        let limit = q.limit.unwrap_or(100).clamp(1, 500);

        let select_sql = format!(
            "SELECT
                t.id,
                t.original_path,
                COALESCE(NULLIF(TRIM(m.title_override), ''), NULLIF(TRIM(t.title), ''), 'Untitled'),
                COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist'),
                COALESCE(NULLIF(TRIM(m.album_override), ''), NULLIF(TRIM(t.album), ''), 'Unknown Album'),
                COALESCE(NULLIF(TRIM(m.album_artist_override), ''), t.album_artist),
                COALESCE(NULLIF(TRIM(m.genre_override), ''), t.genre),
                COALESCE(m.year_override, t.year),
                COALESCE(m.track_number_override, t.track_number),
                COALESCE(m.disc_number_override, t.disc_number),
                t.duration_ms,
                t.codec,
                t.container,
                t.sample_rate_hz,
                t.bit_depth,
                t.bitrate_bps,
                t.channels,
                t.file_size_bytes,
                t.status,
                COALESCE(t.availability_state, 'available'),
                COALESCE(ti.source_id, 'local'),
                CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END,
                CASE WHEN m.track_id IS NOT NULL THEN 1 ELSE 0 END,
                COALESCE(NULLIF(TRIM(ta.embedded_hash), ''), NULLIF(TRIM(ta.folder_hash), ''))
             {base_from}
             {order_sql}
             LIMIT ? OFFSET ?"
        );

        let mut page_params = params;
        page_params.push(Value::Integer(limit as i64));
        page_params.push(Value::Integer(offset as i64));

        let mut stmt = conn.prepare(&select_sql)?;
        let items: Vec<LibraryTrackDto> = stmt
            .query_map(rusqlite::params_from_iter(page_params.iter()), |r| {
                Ok(LibraryTrackDto {
                    id: r.get(0)?,
                    original_path: r.get(1)?,
                    title: r.get(2)?,
                    artist: r.get(3)?,
                    album: r.get(4)?,
                    album_artist: r.get(5)?,
                    genre: r.get(6)?,
                    year: r.get(7)?,
                    track_number: r.get(8)?,
                    disc_number: r.get(9)?,
                    duration_ms: r.get(10)?,
                    codec: r.get(11)?,
                    container: r.get(12)?,
                    sample_rate_hz: r.get(13)?,
                    bit_depth: r.get(14)?,
                    bitrate_bps: r.get(15)?,
                    channels: r.get(16)?,
                    file_size_bytes: r.get(17)?,
                    status: r.get(18)?,
                    availability_state: r.get(19)?,
                    source_id: r.get(20)?,
                    is_favorite: r.get::<_, i64>(21)? != 0,
                    has_override: r.get::<_, i64>(22)? != 0,
                    artwork_hash: r.get(23)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();

        Ok(TrackPageResult {
            has_more: offset + items.len() < total,
            items,
            total,
            offset,
            limit,
        })
    })
}

pub fn get_track_by_id(
    db: &StorageDb,
    track_id: &str,
) -> Result<Option<LibraryTrackDto>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT
                t.id,
                t.original_path,
                COALESCE(NULLIF(TRIM(m.title_override), ''), NULLIF(TRIM(t.title), ''), 'Untitled'),
                COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist'),
                COALESCE(NULLIF(TRIM(m.album_override), ''), NULLIF(TRIM(t.album), ''), 'Unknown Album'),
                COALESCE(NULLIF(TRIM(m.album_artist_override), ''), t.album_artist),
                COALESCE(NULLIF(TRIM(m.genre_override), ''), t.genre),
                COALESCE(m.year_override, t.year),
                COALESCE(m.track_number_override, t.track_number),
                COALESCE(m.disc_number_override, t.disc_number),
                t.duration_ms,
                t.codec,
                t.container,
                t.sample_rate_hz,
                t.bit_depth,
                t.bitrate_bps,
                t.channels,
                t.file_size_bytes,
                t.status,
                COALESCE(t.availability_state, 'available'),
                COALESCE(ti.source_id, 'local'),
                CASE WHEN f.track_id IS NOT NULL THEN 1 ELSE 0 END,
                CASE WHEN m.track_id IS NOT NULL THEN 1 ELSE 0 END,
                COALESCE(NULLIF(TRIM(ta.embedded_hash), ''), NULLIF(TRIM(ta.folder_hash), ''))
             FROM tracks t
             LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
             LEFT JOIN favorites f ON f.track_id = t.id
             LEFT JOIN track_identities ti ON ti.track_id = t.id
             LEFT JOIN track_artwork ta ON ta.track_id = t.id
             WHERE t.id = ?1
               AND COALESCE(ti.source_id, 'local') = 'local'
               AND COALESCE(t.availability_state, 'available') = 'available'
             LIMIT 1",
        )?;
        let mut rows = stmt.query_map(rusqlite::params![track_id], |r| {
            Ok(LibraryTrackDto {
                id: r.get(0)?,
                original_path: r.get(1)?,
                title: r.get(2)?,
                artist: r.get(3)?,
                album: r.get(4)?,
                album_artist: r.get(5)?,
                genre: r.get(6)?,
                year: r.get(7)?,
                track_number: r.get(8)?,
                disc_number: r.get(9)?,
                duration_ms: r.get(10)?,
                codec: r.get(11)?,
                container: r.get(12)?,
                sample_rate_hz: r.get(13)?,
                bit_depth: r.get(14)?,
                bitrate_bps: r.get(15)?,
                channels: r.get(16)?,
                file_size_bytes: r.get(17)?,
                status: r.get(18)?,
                availability_state: r.get(19)?,
                source_id: r.get(20)?,
                is_favorite: r.get::<_, i64>(21)? != 0,
                has_override: r.get::<_, i64>(22)? != 0,
                artwork_hash: r.get(23)?,
            })
        })?;
        match rows.next() {
            Some(row) => Ok(Some(row?)),
            None => Ok(None),
        }
    })
}
