use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    connection::StorageDb,
    guard::StorageError,
    migrations::{fold_vietnamese, now_iso8601},
    search::{LibraryTrackDto, TrackPageQuery, query_tracks_page},
};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibrarySummaryDto {
    pub total_tracks: i64,
    pub available_tracks: i64,
    pub missing_tracks: i64,
    pub album_count: i64,
    pub artist_count: i64,
    pub playlist_count: i64,
    pub favorite_count: i64,
    pub history_count: i64,
    pub schema_version: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AlbumSummaryDto {
    pub name: String,
    pub artist: String,
    pub year: Option<i64>,
    pub track_count: i64,
    pub total_duration_ms: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArtistSummaryDto {
    pub name: String,
    pub track_count: i64,
    pub album_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistDto {
    pub id: String,
    pub name: String,
    pub description: String,
    pub track_count: usize,
    pub ordered_track_ids: Vec<String>,
    pub remote_track_count: usize,
    pub updated_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MetadataOverrideInput {
    pub title_override: Option<String>,
    pub artist_override: Option<String>,
    pub album_override: Option<String>,
    pub genre_override: Option<String>,
    pub year_override: Option<i64>,
    pub album_artist_override: Option<String>,
    pub track_number_override: Option<i64>,
    pub disc_number_override: Option<i64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListeningSessionInput {
    pub id: String,
    pub track_id: String,
    pub track_title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_ms: Option<i64>,
    pub started_at_ms: i64,
    pub ended_at_ms: i64,
    pub listened_ms: i64,
    pub qualified_play: bool,
    pub source_type: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListeningHistoryDto {
    pub id: String,
    pub track_id: String,
    pub track_title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub listened_ms: i64,
    pub qualified_play: bool,
    pub started_at_ms: i64,
    pub ended_at_ms: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedLyricsDto {
    pub track_id: String,
    pub custom_format: Option<String>,
    pub custom_content: Option<String>,
    pub embedded_content: Option<String>,
}

pub fn get_library_summary(db: &StorageDb) -> Result<LibrarySummaryDto, StorageError> {
    db.with_conn(|conn| {
        let count_of = |sql: &str| -> i64 { conn.query_row(sql, [], |r| r.get(0)).unwrap_or(0) };
        Ok(LibrarySummaryDto {
            total_tracks: count_of("SELECT COUNT(*) FROM tracks"),
            available_tracks: count_of("SELECT COUNT(*) FROM tracks WHERE COALESCE(availability_state, 'available') = 'available'"),
            missing_tracks: count_of("SELECT COUNT(*) FROM tracks WHERE COALESCE(availability_state, 'available') <> 'available'"),
            album_count: count_of("SELECT COUNT(DISTINCT COALESCE(NULLIF(TRIM(album), ''), 'Unknown Album')) FROM tracks"),
            artist_count: count_of("SELECT COUNT(DISTINCT COALESCE(NULLIF(TRIM(artist), ''), 'Unknown Artist')) FROM tracks"),
            playlist_count: count_of("SELECT COUNT(*) FROM playlists"),
            favorite_count: count_of("SELECT COUNT(*) FROM favorites"),
            history_count: count_of("SELECT COUNT(*) FROM listening_sessions"),
            schema_version: count_of("SELECT COALESCE(MAX(version), 0) FROM schema_migrations"),
        })
    })
}

pub fn query_albums(db: &StorageDb) -> Result<Vec<AlbumSummaryDto>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT
                COALESCE(NULLIF(TRIM(m.album_override), ''), NULLIF(TRIM(t.album), ''), 'Unknown Album') AS eff_album,
                MIN(COALESCE(NULLIF(TRIM(m.album_artist_override), ''), NULLIF(TRIM(t.album_artist), ''), NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist')) AS eff_artist,
                MAX(COALESCE(m.year_override, t.year)) AS eff_year,
                COUNT(*) AS cnt,
                SUM(COALESCE(t.duration_ms, 0)) AS dur
             FROM tracks t
             LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
             GROUP BY eff_album
             ORDER BY LOWER(eff_album) ASC",
        )?;
        let out = stmt
            .query_map([], |r| {
                Ok(AlbumSummaryDto {
                    name: r.get(0)?,
                    artist: r.get(1)?,
                    year: r.get(2)?,
                    track_count: r.get(3)?,
                    total_duration_ms: r.get(4)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();
        Ok(out)
    })
}

pub fn get_album_tracks(db: &StorageDb, album_name: &str) -> Result<Vec<LibraryTrackDto>, StorageError> {
    let page = query_tracks_page(
        db,
        &TrackPageQuery {
            album: Some(album_name.to_string()),
            sort_by: Some("album".into()),
            limit: Some(500),
            ..Default::default()
        },
    )?;
    Ok(page.items)
}

pub fn query_artists(db: &StorageDb) -> Result<Vec<ArtistSummaryDto>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT
                COALESCE(NULLIF(TRIM(m.artist_override), ''), NULLIF(TRIM(t.artist), ''), 'Unknown Artist') AS eff_artist,
                COUNT(*) AS cnt,
                COUNT(DISTINCT COALESCE(NULLIF(TRIM(m.album_override), ''), NULLIF(TRIM(t.album), ''), 'Unknown Album')) AS alb_cnt
             FROM tracks t
             LEFT JOIN track_metadata_overrides m ON m.track_id = t.id
             GROUP BY eff_artist
             ORDER BY LOWER(eff_artist) ASC",
        )?;
        let out = stmt
            .query_map([], |r| {
                Ok(ArtistSummaryDto {
                    name: r.get(0)?,
                    track_count: r.get(1)?,
                    album_count: r.get(2)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();
        Ok(out)
    })
}

pub fn get_artist_tracks(db: &StorageDb, artist_name: &str) -> Result<Vec<LibraryTrackDto>, StorageError> {
    let page = query_tracks_page(
        db,
        &TrackPageQuery {
            artist: Some(artist_name.to_string()),
            sort_by: Some("artist".into()),
            limit: Some(500),
            ..Default::default()
        },
    )?;
    Ok(page.items)
}

pub fn list_playlists(db: &StorageDb) -> Result<Vec<PlaylistDto>, StorageError> {
    db.with_conn(|conn| {
        let remote_pref: String = conn
            .query_row(
                "SELECT value_json FROM app_preferences WHERE key = 'uxr.remote_playlist_tracks.v1'",
                [],
                |r| r.get(0),
            )
            .unwrap_or_else(|_| "[]".into());
        let remote_entries: Vec<serde_json::Value> =
            serde_json::from_str(&remote_pref).unwrap_or_default();

        let mut stmt = conn.prepare(
            "SELECT id, name, COALESCE(description, ''), updated_at FROM playlists ORDER BY sort_order ASC, created_at ASC",
        )?;
        let raw_pls: Vec<(String, String, String, String)> = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
            .filter_map(Result::ok)
            .collect();

        let mut pt_stmt = conn.prepare(
            "SELECT track_id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY position ASC",
        )?;
        let mut out = Vec::with_capacity(raw_pls.len());
        for (id, name, description, updated_at) in raw_pls {
            let ordered_track_ids: Vec<String> = pt_stmt
                .query_map([&id], |r| r.get(0))?
                .filter_map(Result::ok)
                .collect();
            let remote_track_count = remote_entries
                .iter()
                .filter(|v| v.get("playlistId").and_then(|s| s.as_str()) == Some(id.as_str()))
                .count();
            out.push(PlaylistDto {
                id,
                name,
                description,
                track_count: ordered_track_ids.len() + remote_track_count,
                ordered_track_ids,
                remote_track_count,
                updated_at,
            });
        }
        Ok(out)
    })
}

pub fn create_playlist(
    db: &StorageDb,
    name: &str,
    description: Option<&str>,
) -> Result<PlaylistDto, StorageError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(StorageError::InvalidInput("Playlist name must not be empty".into()));
    }
    let id = Uuid::new_v4().to_string();
    let now = now_iso8601();
    let desc = description.unwrap_or("").trim().to_string();
    db.with_conn(|conn| {
        let next_order: i64 = conn
            .query_row("SELECT COALESCE(MAX(sort_order), -1) + 1 FROM playlists", [], |r| r.get(0))
            .unwrap_or(0);
        conn.execute(
            "INSERT INTO playlists (id, name, description, sort_order, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            rusqlite::params![id, trimmed, desc, next_order, now],
        )?;
        Ok(PlaylistDto {
            id,
            name: trimmed.to_string(),
            description: desc,
            track_count: 0,
            ordered_track_ids: Vec::new(),
            remote_track_count: 0,
            updated_at: now,
        })
    })
}

pub fn rename_playlist(db: &StorageDb, playlist_id: &str, name: &str) -> Result<(), StorageError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(StorageError::InvalidInput("Playlist name must not be empty".into()));
    }
    let now = now_iso8601();
    db.with_conn(|conn| {
        let n = conn.execute(
            "UPDATE playlists SET name = ?1, updated_at = ?2 WHERE id = ?3",
            rusqlite::params![trimmed, now, playlist_id],
        )?;
        if n == 0 {
            return Err(StorageError::NotFound(format!("Playlist not found: {playlist_id}")));
        }
        Ok(())
    })
}

pub fn delete_playlist(db: &StorageDb, playlist_id: &str) -> Result<bool, StorageError> {
    db.with_conn(|conn| {
        let n = conn.execute("DELETE FROM playlists WHERE id = ?1", [playlist_id])?;
        Ok(n > 0)
    })
}

pub fn add_tracks_to_playlist(
    db: &StorageDb,
    playlist_id: &str,
    track_ids: &[String],
) -> Result<usize, StorageError> {
    if track_ids.is_empty() {
        return Ok(0);
    }
    let now = now_iso8601();
    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let exists: i64 = tx
            .query_row("SELECT COUNT(*) FROM playlists WHERE id = ?1", [playlist_id], |r| r.get(0))
            .unwrap_or(0);
        if exists == 0 {
            return Err(StorageError::NotFound(format!("Playlist not found: {playlist_id}")));
        }
        let mut next_pos: i64 = tx
            .query_row(
                "SELECT COALESCE(MAX(position), -1) + 1 FROM playlist_tracks WHERE playlist_id = ?1",
                [playlist_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let mut existing_ids: HashSet<String> = {
            let mut s = tx.prepare("SELECT track_id FROM playlist_tracks WHERE playlist_id = ?1")?;
            s.query_map([playlist_id], |r| r.get(0))?
                .filter_map(Result::ok)
                .collect()
        };

        let mut added = 0usize;
        for tid in track_ids {
            if !existing_ids.insert(tid.clone()) {
                continue;
            }
            tx.execute(
                "INSERT INTO playlist_tracks (id, playlist_id, track_id, position, added_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![Uuid::new_v4().to_string(), playlist_id, tid, next_pos, now],
            )?;
            next_pos += 1;
            added += 1;
        }
        tx.execute(
            "UPDATE playlists SET updated_at = ?1 WHERE id = ?2",
            rusqlite::params![now, playlist_id],
        )?;
        tx.commit()?;
        Ok(added)
    })
}

pub fn reorder_playlist_tracks(
    db: &StorageDb,
    playlist_id: &str,
    ordered_track_ids: &[String],
) -> Result<(), StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let current: Vec<(String, String)> = {
            let mut s = tx.prepare(
                "SELECT id, track_id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY position ASC",
            )?;
            s.query_map([playlist_id], |r| Ok((r.get(0)?, r.get(1)?)))?
                .filter_map(Result::ok)
                .collect()
        };
        if current.len() != ordered_track_ids.len() {
            return Err(StorageError::InvalidInput(
                "REORDER_MISMATCH: orderedTrackIds length does not match playlist tracks".into(),
            ));
        }
        let mut by_tid: std::collections::HashMap<String, String> =
            current.into_iter().map(|(eid, tid)| (tid, eid)).collect();
        for (pos, tid) in ordered_track_ids.iter().enumerate() {
            let entry_id = by_tid.remove(tid).ok_or_else(|| {
                StorageError::InvalidInput(format!("REORDER_MISMATCH: missing track {tid}"))
            })?;
            tx.execute(
                "UPDATE playlist_tracks SET position = ?1 WHERE id = ?2",
                rusqlite::params![pos as i64, entry_id],
            )?;
        }
        tx.execute(
            "UPDATE playlists SET updated_at = ?1 WHERE id = ?2",
            rusqlite::params![now, playlist_id],
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn list_favorite_track_ids(db: &StorageDb) -> Result<Vec<String>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare("SELECT track_id FROM favorites ORDER BY added_at DESC")?;
        let mut ids: Vec<String> = stmt
            .query_map([], |r| r.get(0))?
            .filter_map(Result::ok)
            .collect();
        if let Ok(remote_json) = conn.query_row(
            "SELECT value_json FROM app_preferences WHERE key = 'uxr.remote_favorites.v1'",
            [],
            |r| r.get::<_, String>(0),
        ) && let Ok(arr) = serde_json::from_str::<Vec<serde_json::Value>>(&remote_json)
        {
            for item in arr {
                if let Some(tid) = item.get("trackId").and_then(|v| v.as_str()) {
                    ids.push(tid.to_string());
                }
            }
        }
        Ok(ids)
    })
}

pub fn toggle_favorite(db: &StorageDb, track_id: &str) -> Result<bool, StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        let exists: i64 = conn
            .query_row("SELECT COUNT(*) FROM favorites WHERE track_id = ?1", [track_id], |r| r.get(0))
            .unwrap_or(0);
        if exists > 0 {
            conn.execute("DELETE FROM favorites WHERE track_id = ?1", [track_id])?;
            Ok(false)
        } else {
            conn.execute(
                "INSERT INTO favorites (track_id, added_at) VALUES (?1, ?2)",
                rusqlite::params![track_id, now],
            )?;
            Ok(true)
        }
    })
}

pub fn update_metadata_override(
    db: &StorageDb,
    track_id: &str,
    input: &MetadataOverrideInput,
) -> Result<(), StorageError> {
    let now = now_iso8601();
    let clean = |v: &Option<String>| {
        v.as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToString::to_string)
    };
    let t_ov = clean(&input.title_override);
    let a_ov = clean(&input.artist_override);
    let al_ov = clean(&input.album_override);
    let g_ov = clean(&input.genre_override);
    let aa_ov = clean(&input.album_artist_override);

    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let (orig_t, orig_a, orig_al, orig_g): (String, Option<String>, Option<String>, Option<String>) = tx
            .query_row(
                "SELECT title, artist, album, genre FROM tracks WHERE id = ?1",
                [track_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .map_err(|_| StorageError::NotFound(format!("Track not found: {track_id}")))?;

        tx.execute(
            "INSERT INTO track_metadata_overrides (
               track_id, title_override, artist_override, album_override, genre_override,
               year_override, album_artist_override, track_number_override, disc_number_override, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(track_id) DO UPDATE SET
               title_override = excluded.title_override,
               artist_override = excluded.artist_override,
               album_override = excluded.album_override,
               genre_override = excluded.genre_override,
               year_override = excluded.year_override,
               album_artist_override = excluded.album_artist_override,
               track_number_override = excluded.track_number_override,
               disc_number_override = excluded.disc_number_override,
               updated_at = excluded.updated_at",
            rusqlite::params![
                track_id, t_ov, a_ov, al_ov, g_ov, input.year_override, aa_ov,
                input.track_number_override, input.disc_number_override, now
            ],
        )?;

        tx.execute(
            "UPDATE tracks SET title_folded = ?1, artist_folded = ?2, album_folded = ?3, genre_folded = ?4 WHERE id = ?5",
            rusqlite::params![
                fold_vietnamese(t_ov.as_deref().unwrap_or(&orig_t)),
                fold_vietnamese(a_ov.as_deref().unwrap_or(orig_a.as_deref().unwrap_or(""))),
                fold_vietnamese(al_ov.as_deref().unwrap_or(orig_al.as_deref().unwrap_or(""))),
                fold_vietnamese(g_ov.as_deref().unwrap_or(orig_g.as_deref().unwrap_or(""))),
                track_id
            ],
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn restore_metadata_original(db: &StorageDb, track_id: &str) -> Result<(), StorageError> {
    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        tx.execute("DELETE FROM track_metadata_overrides WHERE track_id = ?1", [track_id])?;
        let (t, a, al, g): (String, Option<String>, Option<String>, Option<String>) = tx
            .query_row(
                "SELECT title, artist, album, genre FROM tracks WHERE id = ?1",
                [track_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .map_err(|_| StorageError::NotFound(format!("Track not found: {track_id}")))?;
        tx.execute(
            "UPDATE tracks SET title_folded = ?1, artist_folded = ?2, album_folded = ?3, genre_folded = ?4 WHERE id = ?5",
            rusqlite::params![
                fold_vietnamese(&t),
                fold_vietnamese(a.as_deref().unwrap_or("")),
                fold_vietnamese(al.as_deref().unwrap_or("")),
                fold_vietnamese(g.as_deref().unwrap_or("")),
                track_id
            ],
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn record_listening_session(
    db: &StorageDb,
    input: &ListeningSessionInput,
) -> Result<(), StorageError> {
    let now = now_iso8601();
    let src_type = input.source_type.as_deref().unwrap_or("local");
    let qp = if input.qualified_play { 1 } else { 0 };
    db.with_conn(|conn| {
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        tx.execute(
            "INSERT INTO listening_sessions (
               id, track_id, track_title_snapshot, artist_snapshot, album_snapshot,
               duration_ms, started_at_ms, ended_at_ms, listened_ms, qualified_play, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(id) DO UPDATE SET
               ended_at_ms = excluded.ended_at_ms,
               listened_ms = excluded.listened_ms,
               qualified_play = excluded.qualified_play,
               updated_at = excluded.updated_at",
            rusqlite::params![
                input.id, input.track_id, input.track_title, input.artist, input.album,
                input.duration_ms, input.started_at_ms, input.ended_at_ms, input.listened_ms, qp, now
            ],
        )?;
        tx.execute(
            "INSERT INTO listening_events (
               id, schema_version, playback_session_id, device_id, canonical_track_id, source_track_id,
               source_type, track_title_snapshot, artist_snapshot, album_snapshot,
               started_at_ms, ended_at_ms, actual_listened_ms, track_duration_ms, qualified_play,
               provenance, is_finalized, created_at, updated_at
             ) VALUES (?1, 1, ?1, 'm04-desktop', ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'm04-rust-storage', 1, ?12, ?12)
             ON CONFLICT(id) DO UPDATE SET
               ended_at_ms = excluded.ended_at_ms,
               actual_listened_ms = excluded.actual_listened_ms,
               qualified_play = excluded.qualified_play,
               updated_at = excluded.updated_at",
            rusqlite::params![
                input.id, input.track_id, src_type, input.track_title, input.artist, input.album,
                input.started_at_ms, input.ended_at_ms, input.listened_ms, input.duration_ms, qp, now
            ],
        )?;
        tx.commit()?;
        Ok(())
    })
}

pub fn list_recent_history(
    db: &StorageDb,
    limit: usize,
) -> Result<Vec<ListeningHistoryDto>, StorageError> {
    db.with_conn(|conn| {
        let mut stmt = conn.prepare(
            "SELECT id, track_id, track_title_snapshot, artist_snapshot, album_snapshot,
                    listened_ms, qualified_play, started_at_ms, ended_at_ms
             FROM listening_sessions
             ORDER BY ended_at_ms DESC
             LIMIT ?1",
        )?;
        let out = stmt
            .query_map([limit.clamp(1, 200) as i64], |r| {
                Ok(ListeningHistoryDto {
                    id: r.get(0)?,
                    track_id: r.get(1)?,
                    track_title: r.get(2)?,
                    artist: r.get(3)?,
                    album: r.get(4)?,
                    listened_ms: r.get(5)?,
                    qualified_play: r.get::<_, i64>(6)? != 0,
                    started_at_ms: r.get(7)?,
                    ended_at_ms: r.get(8)?,
                })
            })?
            .filter_map(Result::ok)
            .collect();
        Ok(out)
    })
}

pub fn get_track_lyrics(db: &StorageDb, track_id: &str) -> Result<Option<ResolvedLyricsDto>, StorageError> {
    db.with_conn(|conn| {
        let res = conn.query_row(
            "SELECT track_id, custom_format, custom_content, embedded_content
             FROM track_lyrics WHERE track_id = ?1",
            [track_id],
            |r| {
                Ok(ResolvedLyricsDto {
                    track_id: r.get(0)?,
                    custom_format: r.get(1)?,
                    custom_content: r.get(2)?,
                    embedded_content: r.get(3)?,
                })
            },
        );
        match res {
            Ok(v) => Ok(Some(v)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e.into()),
        }
    })
}

pub fn save_custom_lyrics(
    db: &StorageDb,
    track_id: &str,
    format: &str,
    content: &str,
) -> Result<ResolvedLyricsDto, StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO track_lyrics (track_id, custom_format, custom_content, updated_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(track_id) DO UPDATE SET
               custom_format = excluded.custom_format,
               custom_content = excluded.custom_content,
               updated_at = excluded.updated_at",
            rusqlite::params![track_id, format, content, now],
        )?;
        Ok(())
    })?;
    get_track_lyrics(db, track_id)?.ok_or_else(|| StorageError::NotFound(track_id.into()))
}

pub fn remove_custom_lyrics(
    db: &StorageDb,
    track_id: &str,
) -> Result<Option<ResolvedLyricsDto>, StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        conn.execute(
            "UPDATE track_lyrics SET custom_format = NULL, custom_content = NULL, updated_at = ?2
             WHERE track_id = ?1",
            rusqlite::params![track_id, now],
        )?;
        Ok(())
    })?;
    get_track_lyrics(db, track_id)
}

pub fn update_playlist(
    db: &StorageDb,
    playlist_id: &str,
    name: Option<&str>,
    description: Option<&str>,
) -> Result<PlaylistDto, StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        let tx = conn.transaction()?;
        if let Some(n) = name {
            let trimmed = n.trim();
            if !trimmed.is_empty() {
                tx.execute(
                    "UPDATE playlists SET name = ?2, updated_at = ?3 WHERE id = ?1",
                    rusqlite::params![playlist_id, trimmed, now],
                )?;
            }
        }
        if let Some(desc) = description {
            tx.execute(
                "UPDATE playlists SET description = ?2, updated_at = ?3 WHERE id = ?1",
                rusqlite::params![playlist_id, desc, now],
            )?;
        }
        tx.commit()?;
        Ok(())
    })?;
    list_playlists(db)?
        .into_iter()
        .find(|p| p.id == playlist_id)
        .ok_or_else(|| StorageError::NotFound(playlist_id.into()))
}

pub fn remove_entries_from_playlist(
    db: &StorageDb,
    playlist_id: &str,
    track_ids: &[String],
) -> Result<PlaylistDto, StorageError> {
    let now = now_iso8601();
    db.with_conn(|conn| {
        let tx = conn.transaction()?;
        for tid in track_ids {
            tx.execute(
                "DELETE FROM playlist_tracks WHERE playlist_id = ?1 AND (id = ?2 OR track_id = ?2)",
                rusqlite::params![playlist_id, tid],
            )?;
        }
        let ids: Vec<String> = {
            let mut stmt = tx.prepare(
                "SELECT id FROM playlist_tracks WHERE playlist_id = ?1 ORDER BY position ASC",
            )?;
            stmt.query_map([playlist_id], |r| r.get(0))?
                .filter_map(Result::ok)
                .collect()
        };
        for (idx, row_id) in ids.iter().enumerate() {
            tx.execute(
                "UPDATE playlist_tracks SET position = ?2 WHERE id = ?1",
                rusqlite::params![row_id, idx as i64],
            )?;
        }
        tx.execute(
            "UPDATE playlists SET updated_at = ?2 WHERE id = ?1",
            rusqlite::params![playlist_id, now],
        )?;
        tx.commit()?;
        Ok(())
    })?;
    list_playlists(db)?
        .into_iter()
        .find(|p| p.id == playlist_id)
        .ok_or_else(|| StorageError::NotFound(playlist_id.into()))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListeningStatisticsSummaryDto {
    pub total_qualified_plays: i64,
    pub total_listened_ms: i64,
    pub distinct_tracks: i64,
}

pub fn get_listening_statistics_summary(
    db: &StorageDb,
) -> Result<ListeningStatisticsSummaryDto, StorageError> {
    db.with_conn(|conn| {
        conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN qualified_play != 0 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(listened_ms), 0),
                COUNT(DISTINCT track_id)
             FROM playback_history",
            [],
            |r| {
                Ok(ListeningStatisticsSummaryDto {
                    total_qualified_plays: r.get(0)?,
                    total_listened_ms: r.get(1)?,
                    distinct_tracks: r.get(2)?,
                })
            },
        )
        .map_err(Into::into)
    })
}
