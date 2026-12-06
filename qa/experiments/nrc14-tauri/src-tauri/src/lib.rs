mod analyzer_bridge;
mod connect_bridge;
mod lyrics_engine;
mod audio;
mod fixture_audio;
mod library;
mod media_probe;
mod preferences;

use analyzer_bridge::{AnalyzeOptions, FullSpectrumAnalysisReport};
use audio::{Audio, AudioResult, Dsp, DspState, Open, Snapshot};
use library::{
    Ids, ImportSummary, LibrarySnapshot, Page, Query, RemoveTracksResult, Summary,
    TrackSourceDetails, VerifyTrackResult,
};
use preferences::Preferences;
use rusqlite::Connection;
use serde::Serialize;
use serde_json::{Map, Value};
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex, MutexGuard,
    },
};
use tauri::{Emitter, Manager, RunEvent, State, WindowEvent, http};
use tauri_plugin_dialog::DialogExt;

struct Backend {
    db: Mutex<Connection>,
    db_path: PathBuf,
    artwork_cache_dir: PathBuf,
    alac_cache_dir: PathBuf,
    analysis_cache_dir: PathBuf,
    analysis_cancel: Mutex<Arc<AtomicBool>>,
    audio: Mutex<Audio>,
    connect: connect_bridge::ConnectBridge,
    dir: PathBuf,
}
impl Backend {
    fn db(&self) -> Result<MutexGuard<'_, Connection>, String> {
        self.db
            .lock()
            .map_err(|_| "Library database unavailable".into())
    }
    fn audio(&self) -> AudioResult<MutexGuard<'_, Audio>> {
        self.audio.lock().map_err(|_| "PROCESS_FAILURE")
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Info {
    app_name: &'static str,
    app_version: &'static str,
    electron_version: &'static str,
    platform: &'static str,
    database_path: String,
    sqlite_version: &'static str,
    operating_mode: &'static str,
}

#[tauri::command]
fn app_get_info(state: State<'_, Backend>) -> Info {
    Info {
        app_name: "NOT NRC-14 Tauri UAT FIX2 Experimental",
        app_version: env!("CARGO_PKG_VERSION"),
        electron_version: "",
        platform: if cfg!(windows) {
            "win32"
        } else {
            std::env::consts::OS
        },
        database_path: state.db_path.to_string_lossy().to_string(),
        sqlite_version: rusqlite::version(),
        operating_mode: "tauri-v2-fix2-persistent",
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Visibility {
    main_visible: bool,
    minimized: bool,
    mini_player_visible: bool,
    on_battery: Option<bool>,
    policy_mode: &'static str,
}

#[tauri::command]
fn adpo_get_state(window: tauri::WebviewWindow) -> Result<Visibility, String> {
    let minimized = window.is_minimized().map_err(|e| e.to_string())?;
    Ok(Visibility {
        main_visible: window.is_visible().map_err(|e| e.to_string())? && !minimized,
        minimized,
        mini_player_visible: false,
        on_battery: None,
        policy_mode: not_core::resource::ResourcePolicyEngine::default()
            .mode()
            .name(),
    })
}

#[tauri::command(async)]
fn library_get_snapshot(state: State<'_, Backend>) -> Result<LibrarySnapshot, String> {
    let db = state.db()?;
    library::snapshot(&db, &state.db_path).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_get_summary(state: State<'_, Backend>) -> Result<Summary, String> {
    let db = state.db()?;
    library::summary(&db).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_query_page(state: State<'_, Backend>, query: Query) -> Result<Page, String> {
    let db = state.db()?;
    let n = library::summary(&db).map(|s| s.total_count).unwrap_or(0);
    query.page(&db, n).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_query_ids(state: State<'_, Backend>, query: Query) -> Result<Ids, String> {
    let db = state.db()?;
    let n = library::summary(&db).map(|s| s.total_count).unwrap_or(0);
    query.ids(&db, n).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_import_files(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: State<'_, Backend>,
) -> Result<ImportSummary, String> {
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Chọn file nhạc (NỐT Tauri FIX3)")
        .add_filter(
            "Audio Files",
            &["flac", "wav", "mp3", "m4a", "aac", "ogg", "opus"],
        )
        .blocking_pick_files();

    let Some(file_paths) = picked else {
        return Ok(ImportSummary::canceled());
    };
    let paths: Vec<PathBuf> = file_paths
        .into_iter()
        .filter_map(|fp| fp.into_path().ok())
        .collect();
    if paths.is_empty() {
        return Ok(ImportSummary::canceled());
    }
    let mut db = state.db()?;
    library::import_local_files(&mut db, &paths, &state.artwork_cache_dir)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_import_files_from_paths(
    state: State<'_, Backend>,
    paths: Vec<String>,
) -> Result<ImportSummary, String> {
    let valid_paths: Vec<PathBuf> = paths
        .into_iter()
        .map(PathBuf::from)
        .filter(|p| p.is_file())
        .collect();
    if valid_paths.is_empty() {
        return Ok(ImportSummary::canceled());
    }
    let mut db = state.db()?;
    library::import_local_files(&mut db, &valid_paths, &state.artwork_cache_dir)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_import_folder(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    state: State<'_, Backend>,
) -> Result<ImportSummary, String> {
    let picked = app
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Chọn thư mục nhạc (NỐT Tauri FIX3)")
        .blocking_pick_folder();

    let Some(folder) = picked else {
        return Ok(ImportSummary::canceled());
    };
    let Ok(folder_path) = folder.into_path() else {
        return Ok(ImportSummary::canceled());
    };
    let mut db = state.db()?;
    library::import_folder(&mut db, &folder_path, &state.artwork_cache_dir)
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_verify_track(
    state: State<'_, Backend>,
    track_id: String,
) -> Result<VerifyTrackResult, String> {
    let db = state.db()?;
    library::verify_track(&db, &track_id).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_rescan(state: State<'_, Backend>) -> Result<ImportSummary, String> {
    let mut db = state.db()?;
    library::rescan_library(&mut db, &state.artwork_cache_dir).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_remove_tracks(
    state: State<'_, Backend>,
    track_ids: Vec<String>,
    add_exclusion: Option<bool>,
) -> Result<RemoveTracksResult, String> {
    let mut db = state.db()?;
    library::remove_tracks(&mut db, &track_ids, add_exclusion.unwrap_or(false))
        .map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn library_show_in_folder(state: State<'_, Backend>, track_id: String) -> Result<Value, String> {
    let resolved = {
        let db = state.db()?;
        library::resolve_track_path(&db, &track_id).map_err(|e| e.to_string())?
    };
    let Some((path, _)) = resolved else {
        return Ok(serde_json::json!({ "shown": false, "error": "Không tìm thấy bài hát trong thư viện." }));
    };
    if !path.is_file() {
        return Ok(serde_json::json!({ "shown": false, "error": "File gốc không còn tồn tại trên ổ đĩa." }));
    }
    let arg = format!("/select,{}", path.display());
    match std::process::Command::new("explorer.exe").arg(arg).spawn() {
        Ok(_) => Ok(serde_json::json!({ "shown": true })),
        Err(e) => Ok(serde_json::json!({ "shown": false, "error": e.to_string() })),
    }
}

#[tauri::command(async)]
fn library_get_track_details(
    state: State<'_, Backend>,
    track_id: String,
) -> Result<Option<TrackSourceDetails>, String> {
    let db = state.db()?;
    library::get_track_source_details(&db, &track_id).map_err(|e| e.to_string())
}

#[tauri::command]
async fn audio_analyze_track(
    app: tauri::AppHandle,
    state: State<'_, Backend>,
    track_id: String,
    options: Option<AnalyzeOptions>,
) -> Result<FullSpectrumAnalysisReport, String> {
    let (source_path, _) = {
        let db = state.db()?;
        library::resolve_track_path(&db, &track_id)
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Không tìm thấy bài hát hợp lệ trong thư viện.".to_string())?
    };
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut guard = state
            .analysis_cancel
            .lock()
            .map_err(|_| "Analyzer state unavailable".to_string())?;
        guard.store(true, Ordering::Relaxed);
        *guard = cancel.clone();
    }
    let cache_dir = state.analysis_cache_dir.clone();
    let opts = options.unwrap_or(AnalyzeOptions {
        fft_size: Some(4096),
        channel_mode: Some("combined".to_string()),
    });
    tauri::async_runtime::spawn_blocking(move || {
        analyzer_bridge::analyze_registered_track(
            Some(&app),
            &track_id,
            &source_path,
            &cache_dir,
            &opts,
            &cancel,
        )
    })
    .await
    .map_err(|e| format!("Analyzer task failed: {e}"))?
}

#[tauri::command(async)]
fn audio_analyze_cancel(state: State<'_, Backend>) -> Result<Value, String> {
    if let Ok(guard) = state.analysis_cancel.lock() {
        guard.store(true, Ordering::Relaxed);
    }
    Ok(serde_json::json!({ "canceled": true }))
}

#[tauri::command(async)]
fn library_clear_all(state: State<'_, Backend>) -> Result<Value, String> {
    let mut db = state.db()?;
    library::clear_all(&mut db).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({ "cleared": true }))
}

#[tauri::command(async)]
fn favorite_toggle(state: State<'_, Backend>, track_id: String) -> Result<Value, String> {
    let db = state.db()?;
    let (is_fav, ids) = library::toggle_favorite(&db, &track_id).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({ "isFavorite": is_fav, "favoriteTrackIds": ids }))
}

#[tauri::command(async)]
fn playlist_get_snapshot(state: State<'_, Backend>) -> Result<Value, String> {
    let db = state.db()?;
    let ids = library::get_favorite_ids(&db).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({ "playlists": [], "favoriteTrackIds": ids }))
}

#[tauri::command(async)]
fn session_restore_load(state: State<'_, Backend>) -> Result<Option<Value>, String> {
    let path = state.dir.join("fix3-session-restore.json");
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return Ok(None);
    };
    Ok(serde_json::from_str(&raw).ok())
}

#[tauri::command(async)]
fn session_restore_save(state: State<'_, Backend>, snapshot: Value) -> Result<Value, String> {
    let _ = std::fs::create_dir_all(&state.dir);
    let path = state.dir.join("fix3-session-restore.json");
    let tmp = state.dir.join("fix3-session-restore.json.tmp");
    let body = serde_json::to_string(&snapshot).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, body).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(serde_json::json!({ "saved": true }))
}

#[tauri::command(async)]
fn session_restore_clear(state: State<'_, Backend>) -> Result<Value, String> {
    let path = state.dir.join("fix3-session-restore.json");
    let _ = std::fs::remove_file(path);
    Ok(serde_json::json!({ "cleared": true }))
}

#[tauri::command(async)]
fn lyrics_get(
    state: State<'_, Backend>,
    track_id: String,
) -> Result<lyrics_engine::ResolvedLyrics, String> {
    let db = state.db()?;
    let resolved = library::resolve_track_path(&db, &track_id).map_err(|e| e.to_string())?;
    let audio_path = resolved.as_ref().map(|(p, _)| p.as_path());
    Ok(lyrics_engine::resolve_track_lyrics(
        &db,
        &track_id,
        audio_path,
    ))
}

#[tauri::command(async)]
fn preferences_get(state: State<'_, Backend>) -> Result<Preferences, String> {
    preferences::access(&state.dir, None)
}
#[tauri::command(async)]
fn preferences_update(
    state: State<'_, Backend>,
    patch: Map<String, Value>,
) -> Result<Preferences, String> {
    preferences::access(&state.dir, Some(patch))
}

#[derive(Serialize)]
#[serde(untagged)]
enum Reply<T> {
    Success { ok: bool, result: T },
    Failure { ok: bool, code: &'static str },
}
impl<T> From<AudioResult<T>> for Reply<T> {
    fn from(r: AudioResult<T>) -> Self {
        match r {
            Ok(result) => Self::Success { ok: true, result },
            Err(code) => Self::Failure { ok: false, code },
        }
    }
}
#[tauri::command]
fn native_audio_open_track(state: State<'_, Backend>, input: Open) -> Reply<Snapshot> {
    (|| {
        let db = state.db().map_err(|_| "SOURCE_IO")?;
        let exists: bool = db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM tracks WHERE id=?1)",
                [&input.track_id],
                |row| row.get(0),
            )
            .map_err(|_| "SOURCE_IO")?;
        drop(db);
        if !exists {
            return Err("SOURCE_NOT_FOUND");
        }
        let mut audio = state.audio()?;
        let generation = input.generation.unwrap_or(audio.generation + 1);
        audio.open(generation)
    })()
    .into()
}
fn transport<T>(
    state: &Backend,
    generation: Option<u64>,
    operation: impl FnOnce(&mut Audio, u64) -> AudioResult<T>,
) -> Reply<T> {
    state
        .audio()
        .and_then(|mut a| {
            let g = generation.unwrap_or(a.generation);
            a.active(g)?;
            operation(&mut a, g)
        })
        .into()
}
#[tauri::command]
fn native_audio_play(state: State<'_, Backend>, generation: Option<u64>) -> Reply<Snapshot> {
    transport(&state, generation, |_, _| Err("DISABLED"))
}
#[tauri::command]
fn native_audio_pause(state: State<'_, Backend>, generation: Option<u64>) -> Reply<Snapshot> {
    transport(&state, generation, Audio::pause)
}
#[tauri::command]
fn native_audio_seek(
    state: State<'_, Backend>,
    generation: Option<u64>,
    position_ms: f64,
) -> Reply<Snapshot> {
    transport(&state, generation, |a, g| a.seek(g, position_ms / 1000.))
}
#[tauri::command]
fn native_audio_stop(state: State<'_, Backend>, generation: Option<u64>) -> Reply<Snapshot> {
    transport(&state, generation, Audio::stop)
}
#[tauri::command]
fn native_audio_set_dsp(
    state: State<'_, Backend>,
    generation: Option<u64>,
    dsp: Dsp,
) -> Reply<DspState> {
    transport(&state, generation, |a, g| a.dsp(g, dsp))
}
#[tauri::command]
fn native_audio_get_snapshot(state: State<'_, Backend>) -> AudioResult<Snapshot> {
    Ok(state.audio()?.snapshot())
}
#[tauri::command]
fn ipc_ping(payload: String) -> Result<String, &'static str> {
    if payload.len() > not_core::MAX_PAYLOAD_BYTES {
        return Err("INVALID_REQUEST");
    }
    Ok(payload)
}

#[tauri::command(async)]
fn connect_rpc(
    app: tauri::AppHandle,
    state: State<'_, Backend>,
    method: String,
    params: Option<Vec<Value>>,
) -> Result<Value, String> {
    let timeout_secs = match method.as_str() {
        "connect.getHostSnapshot"
        | "connect.startHost"
        | "connect.stopHost"
        | "connect.updateHostConfig"
        | "connect.addSharedSource"
        | "connect.removeSharedSource"
        | "connect.createInvitation"
        | "connect.revokeInvitation"
        | "connect.approveEnrollment"
        | "connect.rejectEnrollment"
        | "connect.renameDevice"
        | "connect.disconnectDevice"
        | "connect.revokeDevice"
        | "connect.removeDevice"
        | "connect.setDeviceRemoteAccess"
        | "connect.checkRemoteProvider"
        | "connect.enableRemoteAccess"
        | "connect.disableRemoteAccess"
        | "connect.rotateHostIdentity"
        | "connect.setHostPowerPolicy"
        | "connect.getHostResourceBreakdown"
        | "connect.getClientSnapshot"
        | "connect.discoverHosts"
        | "connect.probeHost"
        | "connect.enrollWithHost"
        | "connect.enrollFromPairingPayload"
        | "connect.toRememberedHost"
        | "connect.syncRemoteAccess"
        | "connect.setPreferredTransport"
        | "connect.setConnectionMode"
        | "connect.manualReconnect"
        | "connect.notifyNetworkHint"
        | "connect.verifyTrackSource"
        | "connect.recordHandoverOutcome"
        | "connect.rotateHostToken"
        | "connect.disconnectClient"
        | "connect.removeRememberedHost"
        | "connect.listRemoteTracks"
        | "connect.listRemoteAlbums"
        | "connect.listRemoteArtists"
        | "connect.getRemoteLyrics"
        | "connect.getClientDiagnostics"
        | "connect.setPlaybackContext" => {
            if matches!(
                method.as_str(),
                "connect.discoverHosts"
                    | "connect.enrollWithHost"
                    | "connect.enrollFromPairingPayload"
                    | "connect.enableRemoteAccess"
                    | "connect.toRememberedHost"
            ) {
                30
            } else {
                15
            }
        }
        _ => return Err(format!("FORBIDDEN_CONNECT_METHOD: {method}")),
    };

    state.connect.invoke(
        Some(&app),
        &method,
        params.unwrap_or_default(),
        std::time::Duration::from_secs(timeout_secs),
    )
}

fn mime_for_path(path: &std::path::Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "flac" => "audio/flac",
        "wav" => "audio/wav",
        "mp3" => "audio/mpeg",
        "m4a" => "audio/mp4",
        "aac" => "audio/aac",
        "ogg" => "audio/ogg",
        "opus" => "audio/ogg; codecs=opus",
        _ => "application/octet-stream",
    }
}

fn parse_lossless_media_route(uri: &http::Uri) -> Option<(&'static str, String)> {
    let host = uri.host().unwrap_or("");
    let raw_path = uri.path().trim_start_matches('/');
    let path_with_query = match uri.query() {
        Some(q) if !q.is_empty() => format!("{raw_path}?{q}"),
        _ => raw_path.to_string(),
    };
    if host == "track" {
        return Some(("track", raw_path.to_string()));
    }
    if host == "artwork" {
        return Some(("artwork", raw_path.to_string()));
    }
    if host == "remote-track" {
        return Some(("remote-track", path_with_query));
    }
    if host == "remote-artwork" {
        return Some(("remote-artwork", path_with_query));
    }
    if let Some(rest) = raw_path.strip_prefix("track/") {
        return Some(("track", rest.to_string()));
    }
    if let Some(rest) = raw_path.strip_prefix("artwork/") {
        return Some(("artwork", rest.to_string()));
    }
    if let Some(rest) = path_with_query.strip_prefix("remote-track/") {
        return Some(("remote-track", rest.to_string()));
    }
    if let Some(rest) = path_with_query.strip_prefix("remote-artwork/") {
        return Some(("remote-artwork", rest.to_string()));
    }
    None
}

fn serve_lossless_media(
    app: &tauri::AppHandle,
    req: &http::Request<Vec<u8>>,
) -> http::Response<Vec<u8>> {
    let empty_err = |status: u16| {
        http::Response::builder()
            .status(status)
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .unwrap()
    };

    if req.method() == http::Method::OPTIONS {
        return http::Response::builder()
            .status(204)
            .header("Access-Control-Allow-Origin", "*")
            .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
            .header("Access-Control-Allow-Headers", "Range")
            .body(Vec::new())
            .unwrap();
    }

    let Some((kind, id_part)) = parse_lossless_media_route(req.uri()) else {
        return empty_err(403);
    };
    let clean_id = id_part.split(['?', '#']).next().unwrap_or("");

    let Some(backend) = app.try_state::<Backend>() else {
        return empty_err(503);
    };

    if kind == "remote-track" || kind == "remote-artwork" {
        let range_hdr = req.headers().get("range").and_then(|v| v.to_str().ok());
        return backend.connect.proxy_remote_media(
            Some(app),
            kind,
            &id_part,
            req.method().as_str(),
            range_hdr,
        );
    }

    if kind == "artwork" {
        let resolved_art = {
            let Ok(db) = backend.db() else {
                return empty_err(500);
            };
            library::resolve_artwork_file(&db, clean_id, &backend.artwork_cache_dir)
                .ok()
                .flatten()
        };
        let Some((art_path, mime)) = resolved_art else {
            return empty_err(404);
        };
        let Ok(bytes) = std::fs::read(&art_path) else {
            return empty_err(404);
        };
        return http::Response::builder()
            .status(200)
            .header("Content-Type", mime)
            .header("Content-Length", bytes.len().to_string())
            .header("Cache-Control", "public, max-age=31536000, immutable")
            .header("Access-Control-Allow-Origin", "*")
            .body(bytes)
            .unwrap();
    }

    let resolved = {
        let Ok(db) = backend.db() else {
            return empty_err(500);
        };
        library::resolve_track_path(&db, clean_id).ok().flatten()
    };
    let Some((orig_path, codec)) = resolved else {
        return empty_err(404);
    };
    if !orig_path.is_file() {
        return empty_err(404);
    }

    let (serve_path, mime) = if codec.eq_ignore_ascii_case("ALAC") {
        match media_probe::ensure_alac_pcm_wav(&orig_path, clean_id, &backend.alac_cache_dir) {
            Ok(wav_path) => (wav_path, "audio/wav"),
            Err(_) => return empty_err(415),
        }
    } else {
        let m = mime_for_path(&orig_path);
        (orig_path, m)
    };

    let Ok(mut file) = File::open(&serve_path) else {
        return empty_err(404);
    };
    let Ok(meta) = file.metadata() else {
        return empty_err(500);
    };
    let total = meta.len();
    if total == 0 {
        return empty_err(416);
    }

    if req.method() == http::Method::HEAD {
        return http::Response::builder()
            .status(200)
            .header("Content-Type", mime)
            .header("Accept-Ranges", "bytes")
            .header("Content-Length", total.to_string())
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .unwrap();
    }

    const MAX_CHUNK_BYTES: u64 = 2 * 1024 * 1024;
    const MAX_UNRANGED_BYTES: u64 = 16 * 1024 * 1024;

    let range_hdr = req.headers().get("range").and_then(|v| v.to_str().ok());
    let (start, end, is_partial) = if let Some(raw) = range_hdr {
        let spec = raw.trim().strip_prefix("bytes=").unwrap_or("");
        let mut parts = spec.splitn(2, '-');
        let s_str = parts.next().unwrap_or("").trim();
        let e_str = parts.next().unwrap_or("").trim();
        if s_str.is_empty() {
            if let Ok(suffix) = e_str.parse::<u64>() {
                if suffix == 0 {
                    return http::Response::builder()
                        .status(416)
                        .header("Content-Range", format!("bytes */{total}"))
                        .header("Access-Control-Allow-Origin", "*")
                        .body(Vec::new())
                        .unwrap();
                }
                let start = total.saturating_sub(suffix);
                let end = (total - 1).min(start + MAX_CHUNK_BYTES - 1);
                (start, end, true)
            } else {
                return empty_err(416);
            }
        } else if let Ok(s) = s_str.parse::<u64>() {
            let max_end = total - 1;
            if s >= total {
                return http::Response::builder()
                    .status(416)
                    .header("Content-Range", format!("bytes */{total}"))
                    .header("Access-Control-Allow-Origin", "*")
                    .body(Vec::new())
                    .unwrap();
            }
            let requested_end = if e_str.is_empty() {
                max_end
            } else {
                match e_str.parse::<u64>() {
                    Ok(e) => e.min(max_end),
                    Err(_) => return empty_err(416),
                }
            };
            if s > requested_end {
                return http::Response::builder()
                    .status(416)
                    .header("Content-Range", format!("bytes */{total}"))
                    .header("Access-Control-Allow-Origin", "*")
                    .body(Vec::new())
                    .unwrap();
            }
            let capped_end = requested_end.min(s + MAX_CHUNK_BYTES - 1);
            (s, capped_end, true)
        } else {
            return empty_err(416);
        }
    } else if total <= MAX_UNRANGED_BYTES {
        (0, total - 1, false)
    } else {
        (0, (total - 1).min(MAX_CHUNK_BYTES - 1), true)
    };

    let len = (end - start + 1) as usize;
    let mut buf = vec![0u8; len];
    if file.seek(SeekFrom::Start(start)).is_err() || file.read_exact(&mut buf).is_err() {
        return empty_err(500);
    }

    let mut builder = http::Response::builder()
        .status(if is_partial { 206 } else { 200 })
        .header("Content-Type", mime)
        .header("Accept-Ranges", "bytes")
        .header("Content-Length", len.to_string())
        .header("Access-Control-Allow-Origin", "*");
    if is_partial {
        builder = builder.header("Content-Range", format!("bytes {start}-{end}/{total}"));
    }
    builder.body(buf).unwrap()
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("lossless-media", |ctx, req| {
            serve_lossless_media(ctx.app_handle(), &req)
        })
        .setup(|app| {
            let dir = app.path().app_local_data_dir()?;
            let db_path = dir.join("cca-library.db");
            let artwork_cache_dir = dir.join("artwork-cache");
            let alac_cache_dir = dir.join("alac-pcm-cache");
            let analysis_cache_dir = dir.join("analysis-cache");
            let mut db = library::open_persistent_db(&db_path)?;
            if let Some(local_app_data) = dir.parent() {
                for cand in [
                    "com.losslessplayer.nrc14.tauri.fix5.r2/fix5-r2-library.db",
                    "com.losslessplayer.nrc14.tauri.fix5.r1/fix5-r1-library.db",
                    "com.losslessplayer.nrc14.tauri.fix5/fix5-library.db",
                    "com.losslessplayer.nrc14.tauri.fix4/fix4-library.db",
                    "com.losslessplayer.nrc14.tauri.fix3/fix3-library.db",
                    "com.losslessplayer.nrc14.tauri.fix2/fix2-library.db",
                ] {
                    let p = local_app_data.join(cand);
                    if p.is_file() {
                        let _ = library::seed_from_fix2_readonly(&mut db, &p, &artwork_cache_dir);
                        break;
                    }
                }
            }
            let connect = connect_bridge::ConnectBridge::new(
                dir.clone(),
                db_path.clone(),
                artwork_cache_dir.clone(),
            );
            app.manage(Backend {
                db: Mutex::new(db),
                db_path,
                artwork_cache_dir,
                alac_cache_dir,
                analysis_cache_dir,
                analysis_cancel: Mutex::new(Arc::new(AtomicBool::new(false))),
                audio: Mutex::default(),
                connect,
                dir,
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::Resized(_) | WindowEvent::Focused(_)) {
                let minimized = window.is_minimized().unwrap_or(false);
                let visible = window.is_visible().unwrap_or(true) && !minimized;
                let _ = window.app_handle().emit(
                    "app:visibility-changed",
                    Visibility {
                        main_visible: visible,
                        minimized,
                        mini_player_visible: false,
                        on_battery: None,
                        policy_mode: not_core::resource::ResourcePolicyEngine::default()
                            .mode()
                            .name(),
                    },
                );
            }
        })
        .invoke_handler(tauri::generate_handler![
            app_get_info,
            adpo_get_state,
            library_get_snapshot,
            library_get_summary,
            library_query_page,
            library_query_ids,
            library_import_files,
            library_import_files_from_paths,
            library_import_folder,
            library_verify_track,
            library_rescan,
            library_remove_tracks,
            library_show_in_folder,
            library_get_track_details,
            library_clear_all,
            audio_analyze_track,
            audio_analyze_cancel,
            favorite_toggle,
            playlist_get_snapshot,
            session_restore_load,
            session_restore_save,
            session_restore_clear,
            lyrics_get,
            preferences_get,
            preferences_update,
            native_audio_open_track,
            native_audio_play,
            native_audio_pause,
            native_audio_seek,
            native_audio_stop,
            native_audio_set_dsp,
            native_audio_get_snapshot,
            ipc_ping,
            connect_rpc
        ])
        .build(tauri::generate_context!())
        .expect("NRC-14 CCA build failed");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::ExitRequested { .. }) {
            if let Some(backend) = app_handle.try_state::<Backend>() {
                backend.connect.shutdown();
                if let Ok(guard) = backend.analysis_cancel.lock() {
                    guard.store(true, Ordering::Relaxed);
                }
                if let Ok(mut audio) = backend.audio.lock() {
                    let g = audio.generation;
                    let _ = audio.stop(g);
                }
            }
        }
    });
}
