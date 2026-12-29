//! M04 typed storage, library, queue authority, session restore, and backup commands.
//! Every SQLite / scan / backup operation runs via `not-storage` off the audio realtime thread
//! and never touches `%APPDATA%\Lossless Player\library.db`.

use std::{
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use not_core::playback::RepeatMode;
use not_storage::{
    backup::{BackupManifest, create_isolated_backup, restore_backup_to_isolated_profile, verify_backup_dir},
    guard::assert_storage_path_isolated,
    identity::{
        ResolvedSourceContract, ensure_track_content_hash, find_exact_copies, relink_track,
        resolve_track_source,
    },
    migration_service::MigrationVerificationReport,
    queue::{QueueContextDto, QueueStateDto},
    repositories::{
        AlbumSummaryDto, ArtistSummaryDto, ListeningHistoryDto, ListeningSessionInput,
        ListeningStatisticsSummaryDto, MetadataOverrideInput, PlaylistDto, ResolvedLyricsDto,
        add_tracks_to_playlist, create_playlist, delete_playlist, get_album_tracks,
        get_artist_tracks, get_library_summary, get_listening_statistics_summary,
        get_track_lyrics, list_favorite_track_ids, list_playlists, list_recent_history,
        query_albums, query_artists, record_listening_session, remove_custom_lyrics,
        remove_entries_from_playlist, rename_playlist, reorder_playlist_tracks,
        restore_metadata_original, save_custom_lyrics, toggle_favorite, update_metadata_override,
        update_playlist, LibrarySummaryDto,
    },
    scanner::{
        LibraryRootDto, ScanProgressDto, ScanSummaryDto, add_library_root, list_library_roots,
        remove_library_root, remove_tracks_from_library, scan_library_root,
    },
    search::{LibraryTrackDto, TrackPageQuery, TrackPageResult, query_tracks_page},
    session::{SessionLoadResult, SessionSnapshotDto},
};
use not_windows_audio::{PlaybackSnapshot, TransportQueueItem};
use tauri::{AppHandle, Emitter, Manager, State, ipc::Channel};
use tauri_plugin_dialog::DialogExt;

use crate::commands::AppRuntimeState;

#[derive(Default)]
pub struct ScanJobs {
    current: Mutex<Option<Arc<AtomicBool>>>,
}

impl ScanJobs {
    pub fn begin(&self) -> Arc<AtomicBool> {
        let mut slot = self.current.lock().unwrap();
        if let Some(old) = slot.take() {
            old.store(true, Ordering::Release);
        }
        let flag = Arc::new(AtomicBool::new(false));
        *slot = Some(Arc::clone(&flag));
        flag
    }

    pub fn cancel(&self) -> bool {
        let mut slot = self.current.lock().unwrap();
        match slot.take() {
            Some(flag) => {
                flag.store(true, Ordering::Release);
                true
            }
            None => false,
        }
    }
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

pub fn sync_current_queue_to_engine(
    app: &AppHandle,
    autoplay: bool,
) -> Result<(QueueStateDto, Option<PlaybackSnapshot>), String> {
    let state = app.state::<AppRuntimeState>();
    let q_snap = state.queue.lock().unwrap().snapshot();
    let _ = app.emit("queue:state", &q_snap);

    let Some(cur) = q_snap.current.as_ref() else {
        return Ok((q_snap, None));
    };
    let resolved = resolve_track_source(&state.storage, &cur.track_id).map_err(err)?;
    if resolved.availability != "available" {
        return Err(format!("TRACK_UNAVAILABLE: {}", cur.track_id));
    }
    let Some(local_path) = resolved.local_path else {
        return Err(format!("REMOTE_SOURCE_DEFERRED_M05: {}", cur.source_id));
    };

    let clean = crate::commands::validate_audio_path(&local_path)?;
    let canonical = Path::new(&clean)
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(&clean));
    state
        .selected_audio_paths
        .lock()
        .unwrap()
        .insert(canonical);

    let item = TransportQueueItem {
        track_id: cur.track_id.clone(),
        path: clean,
        title: Some(cur.title.clone()),
        artist: Some(cur.artist.clone()),
        album: Some(cur.album.clone()),
        artwork_url: None,
    };
    let pb = state
        .engine
        .lock()
        .unwrap()
        .load_transport_queue(vec![item], 0, autoplay, None)
        .map_err(err)?;
    Ok((q_snap, Some(pb)))
}

pub fn advance_queue_and_play(app: &AppHandle, auto_ended: bool) -> Result<QueueStateDto, String> {
    let state = app.state::<AppRuntimeState>();
    let next_entry = state.queue.lock().unwrap().advance_next(auto_ended);
    if next_entry.is_some() {
        let (q, _) = sync_current_queue_to_engine(app, true)?;
        Ok(q)
    } else {
        let q = state.queue.lock().unwrap().snapshot();
        let _ = app.emit("queue:state", &q);
        Ok(q)
    }
}

pub fn previous_queue_and_play(app: &AppHandle) -> Result<QueueStateDto, String> {
    let state = app.state::<AppRuntimeState>();
    let prev_entry = state.queue.lock().unwrap().step_previous();
    if prev_entry.is_some() {
        let (q, _) = sync_current_queue_to_engine(app, true)?;
        Ok(q)
    } else {
        let q = state.queue.lock().unwrap().snapshot();
        let _ = app.emit("queue:state", &q);
        Ok(q)
    }
}

pub fn migrate_m00_into_state(state: &AppRuntimeState) -> Result<MigrationVerificationReport, String> {
    let Some(src) = state.m00_backup_path.as_ref() else {
        return Err("M00_BACKUP_NOT_FOUND".into());
    };
    let backup_dir = state.profile.artifacts_dir.join("m04-migration-backup");
    state
        .storage
        .replace_with_migrated_source(src, &backup_dir)
        .map_err(err)
}

#[tauri::command]
pub async fn library_migrate_m00_clone(
    state: State<'_, AppRuntimeState>,
) -> Result<MigrationVerificationReport, String> {
    let Some(src) = state.m00_backup_path.clone() else {
        return Err("M00_BACKUP_NOT_FOUND: backups/m00-consistent-backup-20261226/library.db not found".into());
    };
    let db = Arc::clone(&state.storage);
    let backup_dir = state.profile.artifacts_dir.join("m04-migration-backup");
    tauri::async_runtime::spawn_blocking(move || db.replace_with_migrated_source(&src, &backup_dir))
        .await
        .map_err(|e| format!("MIGRATE_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub fn library_get_summary(state: State<'_, AppRuntimeState>) -> Result<LibrarySummaryDto, String> {
    get_library_summary(&state.storage).map_err(err)
}

#[tauri::command]
pub async fn library_query_tracks(
    query: TrackPageQuery,
    state: State<'_, AppRuntimeState>,
) -> Result<TrackPageResult, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || query_tracks_page(&db, &query))
        .await
        .map_err(|e| format!("QUERY_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub async fn library_query_albums(
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<AlbumSummaryDto>, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || query_albums(&db))
        .await
        .map_err(|e| format!("ALBUMS_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub async fn library_get_album_tracks(
    album: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<LibraryTrackDto>, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || get_album_tracks(&db, &album))
        .await
        .map_err(|e| format!("ALBUM_TRACKS_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub async fn library_query_artists(
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<ArtistSummaryDto>, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || query_artists(&db))
        .await
        .map_err(|e| format!("ARTISTS_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub async fn library_get_artist_tracks(
    artist: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<LibraryTrackDto>, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || get_artist_tracks(&db, &artist))
        .await
        .map_err(|e| format!("ARTIST_TRACKS_JOIN_FAILED: {e}"))?
        .map_err(err)
}

#[tauri::command]
pub fn library_list_roots(state: State<'_, AppRuntimeState>) -> Result<Vec<LibraryRootDto>, String> {
    list_library_roots(&state.storage).map_err(err)
}

#[tauri::command]
pub fn library_add_root(
    dir_path: String,
    state: State<'_, AppRuntimeState>,
) -> Result<LibraryRootDto, String> {
    let p = PathBuf::from(&dir_path);
    assert_storage_path_isolated(&p).map_err(err)?;
    add_library_root(&state.storage, &p).map_err(err)
}

#[tauri::command]
pub async fn library_scan_root(
    root_id: String,
    on_progress: Channel<ScanProgressDto>,
    state: State<'_, AppRuntimeState>,
) -> Result<ScanSummaryDto, String> {
    let db = Arc::clone(&state.storage);
    let art_dir = state.profile.cache_dir.join("artwork");
    let flag = state.scan_jobs.begin();
    tauri::async_runtime::spawn_blocking(move || {
        scan_library_root(&db, &root_id, Some(&art_dir), &flag, |prog| {
            let _ = on_progress.send(prog);
        })
    })
    .await
    .map_err(|e| format!("SCAN_JOIN_FAILED: {e}"))?
    .map_err(err)
}

#[tauri::command]
pub fn library_cancel_scan(state: State<'_, AppRuntimeState>) -> bool {
    state.scan_jobs.cancel()
}

#[tauri::command]
pub fn library_remove_root(
    root_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    remove_library_root(&state.storage, &root_id).map_err(err)
}

#[tauri::command]
pub fn library_remove_tracks(
    track_ids: Vec<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<usize, String> {
    remove_tracks_from_library(&state.storage, &track_ids).map_err(err)
}

#[tauri::command]
pub fn library_relink_track(
    track_id: String,
    new_path: String,
    state: State<'_, AppRuntimeState>,
) -> Result<ResolvedSourceContract, String> {
    let clean = crate::commands::validate_audio_path(&new_path)?;
    relink_track(&state.storage, &track_id, Path::new(&clean)).map_err(err)?;
    resolve_track_source(&state.storage, &track_id).map_err(err)
}

#[tauri::command]
pub fn library_update_metadata_override(
    track_id: String,
    input: MetadataOverrideInput,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    update_metadata_override(&state.storage, &track_id, &input).map_err(err)
}

#[tauri::command]
pub fn library_restore_metadata_original(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    restore_metadata_original(&state.storage, &track_id).map_err(err)
}

#[tauri::command]
pub fn library_resolve_source(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<ResolvedSourceContract, String> {
    let resolved = resolve_track_source(&state.storage, &track_id).map_err(err)?;
    if let Some(ref local_path) = resolved.local_path {
        if let Ok(clean) = crate::commands::validate_audio_path(local_path) {
            let canonical = Path::new(&clean)
                .canonicalize()
                .unwrap_or_else(|_| PathBuf::from(&clean));
            state
                .selected_audio_paths
                .lock()
                .unwrap()
                .insert(canonical);
        }
    }
    Ok(resolved)
}

#[tauri::command]
pub async fn library_find_exact_copies(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<String>, String> {
    let db = Arc::clone(&state.storage);
    tauri::async_runtime::spawn_blocking(move || {
        let cancel = AtomicBool::new(false);
        let _ = ensure_track_content_hash(&db, &track_id, &cancel)?;
        find_exact_copies(&db, &track_id)
    })
    .await
    .map_err(|e| format!("EXACT_COPY_JOIN_FAILED: {e}"))?
    .map_err(err)
}

// ---- Playlists, Favorites & Listening History ----

#[tauri::command]
pub fn playlists_list(state: State<'_, AppRuntimeState>) -> Result<Vec<PlaylistDto>, String> {
    list_playlists(&state.storage).map_err(err)
}

#[tauri::command]
pub fn playlists_create(
    name: String,
    description: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaylistDto, String> {
    create_playlist(&state.storage, &name, description.as_deref()).map_err(err)
}

#[tauri::command]
pub fn playlists_rename(
    playlist_id: String,
    name: String,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    rename_playlist(&state.storage, &playlist_id, &name).map_err(err)
}

#[tauri::command]
pub fn playlists_delete(
    playlist_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    delete_playlist(&state.storage, &playlist_id).map_err(err)
}

#[tauri::command]
pub fn playlists_add_tracks(
    playlist_id: String,
    track_ids: Vec<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<usize, String> {
    add_tracks_to_playlist(&state.storage, &playlist_id, &track_ids).map_err(err)
}

#[tauri::command]
pub fn playlists_reorder(
    playlist_id: String,
    ordered_track_ids: Vec<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    reorder_playlist_tracks(&state.storage, &playlist_id, &ordered_track_ids).map_err(err)
}

#[tauri::command]
pub fn favorites_list(state: State<'_, AppRuntimeState>) -> Result<Vec<String>, String> {
    list_favorite_track_ids(&state.storage).map_err(err)
}

#[tauri::command]
pub fn favorites_toggle(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    toggle_favorite(&state.storage, &track_id).map_err(err)
}

#[tauri::command]
pub fn history_record_session(
    input: ListeningSessionInput,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    record_listening_session(&state.storage, &input).map_err(err)
}

#[tauri::command]
pub fn history_list_recent(
    limit: Option<usize>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<ListeningHistoryDto>, String> {
    list_recent_history(&state.storage, limit.unwrap_or(50)).map_err(err)
}

// ---- Native Rust Queue Authority & Session Restore ----

#[tauri::command]
pub fn queue_get_state(state: State<'_, AppRuntimeState>) -> QueueStateDto {
    state.queue.lock().unwrap().snapshot()
}

#[tauri::command]
pub fn queue_play_context(
    app: AppHandle,
    context: QueueContextDto,
    track_ids: Vec<String>,
    start_index: usize,
    autoplay: Option<bool>,
    state: State<'_, AppRuntimeState>,
) -> Result<QueueStateDto, String> {
    state
        .queue
        .lock()
        .unwrap()
        .play_context(&state.storage, context, &track_ids, start_index)
        .map_err(err)?;
    let (q, _) = sync_current_queue_to_engine(&app, autoplay.unwrap_or(true))?;
    Ok(q)
}

#[tauri::command]
pub fn queue_enqueue_play_next(
    app: AppHandle,
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<QueueStateDto, String> {
    let q = state
        .queue
        .lock()
        .unwrap()
        .enqueue_play_next(&state.storage, &track_id)
        .map_err(err)?;
    let _ = app.emit("queue:state", &q);
    Ok(q)
}

#[tauri::command]
pub fn queue_enqueue_manual(
    app: AppHandle,
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<QueueStateDto, String> {
    let q = state
        .queue
        .lock()
        .unwrap()
        .enqueue_manual(&state.storage, &track_id)
        .map_err(err)?;
    let _ = app.emit("queue:state", &q);
    Ok(q)
}

#[tauri::command]
pub fn queue_remove_upcoming(
    app: AppHandle,
    queue_entry_id: String,
    state: State<'_, AppRuntimeState>,
) -> QueueStateDto {
    let q = state.queue.lock().unwrap().remove_upcoming(&queue_entry_id);
    let _ = app.emit("queue:state", &q);
    q
}

#[tauri::command]
pub fn queue_reorder_upcoming(
    app: AppHandle,
    from_index: usize,
    to_index: usize,
    state: State<'_, AppRuntimeState>,
) -> QueueStateDto {
    let q = state
        .queue
        .lock()
        .unwrap()
        .reorder_upcoming(from_index, to_index);
    let _ = app.emit("queue:state", &q);
    q
}

#[tauri::command]
pub fn queue_clear_upcoming(app: AppHandle, state: State<'_, AppRuntimeState>) -> QueueStateDto {
    let q = state.queue.lock().unwrap().clear_upcoming();
    let _ = app.emit("queue:state", &q);
    q
}

#[tauri::command]
pub fn queue_set_shuffle(
    app: AppHandle,
    shuffle: bool,
    state: State<'_, AppRuntimeState>,
) -> QueueStateDto {
    let q = state.queue.lock().unwrap().set_shuffle(shuffle);
    let _ = app.emit("queue:state", &q);
    q
}

#[tauri::command]
pub fn queue_set_repeat_mode(
    app: AppHandle,
    mode: RepeatMode,
    state: State<'_, AppRuntimeState>,
) -> Result<QueueStateDto, String> {
    let q = state.queue.lock().unwrap().set_repeat_mode(mode);
    let _ = state.engine.lock().unwrap().set_repeat_mode(mode);
    let _ = app.emit("queue:state", &q);
    Ok(q)
}

#[tauri::command]
pub fn queue_next(app: AppHandle) -> Result<QueueStateDto, String> {
    advance_queue_and_play(&app, false)
}

#[tauri::command]
pub fn queue_previous(app: AppHandle) -> Result<QueueStateDto, String> {
    previous_queue_and_play(&app)
}

#[tauri::command]
pub fn session_load(state: State<'_, AppRuntimeState>) -> SessionLoadResult {
    state.session.lock().unwrap().load()
}

#[tauri::command]
pub fn session_save(
    snapshot: SessionSnapshotDto,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    state.session.lock().unwrap().save(snapshot).map_err(err)
}

// ---- Isolated Backup / Restore ----

#[tauri::command]
pub async fn backup_create_isolated(
    dest_dir: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<BackupManifest, String> {
    let db = Arc::clone(&state.storage);
    let data_dir = state.profile.data_dir.clone();
    let backup_dir = match dest_dir {
        Some(d) if !d.trim().is_empty() => PathBuf::from(d),
        _ => state.profile.artifacts_dir.join("manual-backup"),
    };
    tauri::async_runtime::spawn_blocking(move || {
        create_isolated_backup(&db, &data_dir, &backup_dir, env!("CARGO_PKG_VERSION"))
    })
    .await
    .map_err(|e| format!("BACKUP_JOIN_FAILED: {e}"))?
    .map_err(err)
}

#[tauri::command]
pub fn backup_verify(backup_dir: String) -> Result<BackupManifest, String> {
    verify_backup_dir(Path::new(&backup_dir)).map_err(err)
}

#[tauri::command]
pub async fn backup_restore_isolated(
    backup_dir: String,
    state: State<'_, AppRuntimeState>,
) -> Result<BackupManifest, String> {
    let target_db = state.profile.db_dir.join("restored-library.db");
    let target_data = state.profile.data_dir.join("restored-data");
    tauri::async_runtime::spawn_blocking(move || {
        restore_backup_to_isolated_profile(Path::new(&backup_dir), &target_db, &target_data)
    })
    .await
    .map_err(|e| format!("RESTORE_JOIN_FAILED: {e}"))?
    .map_err(err)
}

// ---- M04-R20 Full Shared Renderer Support Commands ----

#[tauri::command]
pub fn library_get_full_snapshot(
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let summary = get_library_summary(&state.storage).map_err(err)?;
    let roots = list_library_roots(&state.storage).map_err(err)?;
    let page = query_tracks_page(
        &state.storage,
        &TrackPageQuery {
            limit: Some(10_000),
            offset: Some(0),
            ..Default::default()
        },
    )
    .map_err(err)?;
    Ok(serde_json::json!({
        "summary": summary,
        "roots": roots,
        "tracks": page.items,
        "total": page.total,
    }))
}

#[tauri::command]
pub fn library_get_track_lyrics(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Option<ResolvedLyricsDto>, String> {
    get_track_lyrics(&state.storage, &track_id).map_err(err)
}

#[tauri::command]
pub fn library_save_custom_lyrics(
    track_id: String,
    format: String,
    content: String,
    state: State<'_, AppRuntimeState>,
) -> Result<ResolvedLyricsDto, String> {
    save_custom_lyrics(&state.storage, &track_id, &format, &content).map_err(err)
}

#[tauri::command]
pub fn library_remove_custom_lyrics(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Option<ResolvedLyricsDto>, String> {
    remove_custom_lyrics(&state.storage, &track_id).map_err(err)
}

#[tauri::command]
pub async fn lyrics_import_file(
    app: AppHandle,
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Lyrics", &["lrc", "txt"])
            .blocking_pick_file()
    })
    .await
    .map_err(|_| "DIALOG_FAILED")?;
    let Some(fp) = picked else {
        return Ok(serde_json::json!({ "canceled": true }));
    };
    let path = fp.into_path().map_err(|_| "INVALID_PATH")?;
    let content = std::fs::read_to_string(&path).map_err(|e| format!("LYRICS_READ_FAILED: {e}"))?;
    let format = if path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("lrc"))
    {
        "lrc"
    } else {
        "txt"
    };
    let saved = save_custom_lyrics(&state.storage, &track_id, format, &content).map_err(err)?;
    Ok(serde_json::json!({
        "canceled": false,
        "lyrics": saved,
        "detectedEncoding": "utf-8"
    }))
}

#[tauri::command]
pub async fn artwork_import_custom(
    app: AppHandle,
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Images", &["jpg", "jpeg", "png", "webp"])
            .blocking_pick_file()
    })
    .await
    .map_err(|_| "DIALOG_FAILED")?;
    let Some(fp) = picked else {
        return Ok(serde_json::json!({ "canceled": true }));
    };
    let src = fp.into_path().map_err(|_| "INVALID_PATH")?;
    let dir = state.profile.data_dir.join("media").join("artwork");
    assert_storage_path_isolated(&dir).map_err(err)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    let dst = dir.join(format!("{}.img", track_id.to_ascii_lowercase()));
    std::fs::copy(&src, &dst).map_err(err)?;
    Ok(serde_json::json!({ "canceled": false }))
}

#[tauri::command]
pub fn artwork_remove_custom(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    let dst = state
        .profile
        .data_dir
        .join("media")
        .join("artwork")
        .join(format!("{}.img", track_id.to_ascii_lowercase()));
    if dst.exists() {
        let _ = std::fs::remove_file(&dst);
    }
    Ok(())
}

#[tauri::command]
pub fn playlists_update(
    playlist_id: String,
    name: Option<String>,
    description: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaylistDto, String> {
    update_playlist(&state.storage, &playlist_id, name.as_deref(), description.as_deref()).map_err(err)
}

#[tauri::command]
pub fn playlists_remove_entries(
    playlist_id: String,
    track_ids: Vec<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaylistDto, String> {
    remove_entries_from_playlist(&state.storage, &playlist_id, &track_ids).map_err(err)
}

#[tauri::command]
pub fn statistics_get(state: State<'_, AppRuntimeState>) -> Result<ListeningStatisticsSummaryDto, String> {
    get_listening_statistics_summary(&state.storage).map_err(err)
}

#[tauri::command]
pub fn profile_get(state: State<'_, AppRuntimeState>) -> Result<serde_json::Value, String> {
    let path = state.profile.config_dir.join("profile.json");
    assert_storage_path_isolated(&path).map_err(err)?;
    if path.is_file()
        && let Ok(raw) = std::fs::read_to_string(&path)
        && let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw)
    {
        return Ok(v);
    }
    Ok(serde_json::json!({
        "displayName": "Người nghe NỐT",
        "avatarUrl": null,
        "updatedAt": ""
    }))
}

#[tauri::command]
pub fn profile_update_display_name(
    display_name: String,
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let path = state.profile.config_dir.join("profile.json");
    assert_storage_path_isolated(&path).map_err(err)?;
    let mut cur = profile_get(state)?;
    if let Some(obj) = cur.as_object_mut() {
        obj.insert("displayName".into(), serde_json::Value::String(display_name));
    }
    std::fs::write(&path, serde_json::to_string_pretty(&cur).map_err(err)?).map_err(err)?;
    Ok(cur)
}

#[tauri::command]
pub async fn profile_import_media(
    app: AppHandle,
    kind: String,
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let kind_for_dialog = kind.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app.dialog().file();
        if kind_for_dialog == "font" {
            dialog.add_filter("Fonts", &["ttf", "otf", "woff2", "woff"]).blocking_pick_file()
        } else {
            dialog.add_filter("Images", &["jpg", "jpeg", "png", "webp", "gif"]).blocking_pick_file()
        }
    })
    .await
    .map_err(|_| "DIALOG_FAILED")?;
    let Some(fp) = picked else {
        return Ok(serde_json::json!({ "canceled": true }));
    };
    let src = fp.into_path().map_err(|_| "INVALID_PATH")?;
    let dir = state.profile.data_dir.join("media").join("profile");
    assert_storage_path_isolated(&dir).map_err(err)?;
    std::fs::create_dir_all(&dir).map_err(err)?;
    let file_name = if kind == "avatar" {
        "avatar.bin".to_string()
    } else if kind == "background" {
        "background.bin".to_string()
    } else {
        format!(
            "font_{}.woff2",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_millis())
                .unwrap_or(0)
        )
    };
    let dst = dir.join(&file_name);
    std::fs::copy(&src, &dst).map_err(err)?;
    Ok(serde_json::json!({
        "canceled": false,
        "kind": kind,
        "fileName": file_name
    }))
}

#[tauri::command]
pub fn profile_remove_media(
    kind: String,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    let file_name = if kind == "avatar" { "avatar.bin" } else { "background.bin" };
    let dst = state.profile.data_dir.join("media").join("profile").join(file_name);
    if dst.exists() {
        let _ = std::fs::remove_file(&dst);
    }
    Ok(())
}

#[tauri::command]
pub fn preferences_get(state: State<'_, AppRuntimeState>) -> Result<serde_json::Value, String> {
    let path = state.profile.config_dir.join("preferences.json");
    assert_storage_path_isolated(&path).map_err(err)?;
    if path.is_file()
        && let Ok(raw) = std::fs::read_to_string(&path)
        && let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw)
    {
        return Ok(v);
    }
    Ok(serde_json::Value::Null)
}

#[tauri::command]
pub fn preferences_update(
    prefs: serde_json::Value,
    state: State<'_, AppRuntimeState>,
) -> Result<serde_json::Value, String> {
    let path = state.profile.config_dir.join("preferences.json");
    assert_storage_path_isolated(&path).map_err(err)?;
    std::fs::write(&path, serde_json::to_string_pretty(&prefs).map_err(err)?).map_err(err)?;
    Ok(prefs)
}

#[tauri::command]
pub async fn shell_open_folder_picker(app: AppHandle) -> Result<Option<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
        .await
        .map_err(|_| "DIALOG_FAILED")?;
    Ok(picked.and_then(|p| p.into_path().ok()).map(|p| p.to_string_lossy().to_string()))
}

#[tauri::command]
pub async fn shell_open_files_picker(app: AppHandle) -> Result<Vec<String>, String> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .add_filter("Audio", &["flac", "alac", "m4a", "wav", "mp3", "aac", "ogg", "opus"])
            .blocking_pick_files()
    })
    .await
    .map_err(|_| "DIALOG_FAILED")?;
    Ok(picked
        .unwrap_or_default()
        .into_iter()
        .filter_map(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().to_string())
        .collect())
}

#[tauri::command]
pub fn shell_show_in_folder(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    let resolved = resolve_track_source(&state.storage, &track_id).map_err(err)?;
    let Some(path) = resolved.local_path else {
        return Ok(false);
    };
    let _ = std::process::Command::new("explorer.exe")
        .args(["/select,", &path])
        .spawn();
    Ok(true)
}
