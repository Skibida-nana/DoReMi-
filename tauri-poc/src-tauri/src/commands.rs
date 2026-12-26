use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use not_windows_audio::{
    AudioEndpointInfo, OutputMode, PlaybackEngine, PlaybackSnapshot, ReferenceDecodeReport,
    TelemetryFrame, compute_waveform_peaks, decode_reference_pcm_sha256,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State, ipc::Channel};

use crate::{
    host_poc::{DeviceSummaryDto, HostPocServer, HostStatusDto, RequestAuditEntry},
    isolation::{IsolatedProfilePaths, assert_path_isolated},
    sqlite_poc::{
        SqliteAlbumSummary, SqliteArtistSummary, SqliteInspectReport, SqlitePlaylistSummary,
        SqliteTrackQuery, SqliteTracksPage, SqliteWritableTxReport, inspect_readonly,
        query_albums_readonly, query_artists_readonly, query_playlists_readonly,
        query_tracks_readonly, run_writable_clone_tx_poc,
    },
};

pub struct AppRuntimeState {
    pub profile: IsolatedProfilePaths,
    pub engine: Mutex<PlaybackEngine>,
    pub telemetry_channel: Arc<Mutex<Option<Channel<TelemetryFrame>>>>,
    pub host: tokio::sync::Mutex<Option<HostPocServer>>,
    pub shortcuts_registered: Mutex<Vec<String>>,
    pub tray_ready: Mutex<bool>,
    pub default_fixtures_dir: PathBuf,
    pub default_m00_clone_db: PathBuf,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfoDto {
    pub app_name: String,
    pub version: String,
    pub identifier: String,
    pub runtime: String,
    pub electron_present: bool,
    pub node_runtime_present: bool,
    pub napi_present: bool,
    pub profile: IsolatedProfilePaths,
    pub tray_ready: bool,
    pub shortcuts_registered: Vec<String>,
    pub default_fixtures_dir: String,
    pub default_m00_clone_db: String,
    pub active_telemetry_subscribers: usize,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowStateDto {
    pub maximized: bool,
    pub fullscreen: bool,
    pub width: u32,
    pub height: u32,
}

#[tauri::command]
pub fn get_shell_info(state: State<'_, AppRuntimeState>) -> ShellInfoDto {
    let active_subs = usize::from(state.telemetry_channel.lock().unwrap().is_some());
    ShellInfoDto {
        app_name: "NỐT 2.0 M02 Tauri POC".into(),
        version: env!("CARGO_PKG_VERSION").into(),
        identifier: state.profile.app_identifier.clone(),
        runtime: "tauri-2-rust-webview2".into(),
        electron_present: false,
        node_runtime_present: false,
        napi_present: false,
        profile: state.profile.clone(),
        tray_ready: *state.tray_ready.lock().unwrap(),
        shortcuts_registered: state.shortcuts_registered.lock().unwrap().clone(),
        default_fixtures_dir: state.default_fixtures_dir.to_string_lossy().into_owned(),
        default_m00_clone_db: state.default_m00_clone_db.to_string_lossy().into_owned(),
        active_telemetry_subscribers: active_subs,
    }
}

#[tauri::command]
pub fn window_action(
    app: AppHandle,
    action: String,
    width: Option<u32>,
    height: Option<u32>,
) -> Result<WindowStateDto, String> {
    let win = app
        .get_webview_window("main")
        .ok_or_else(|| "WINDOW_NOT_FOUND".to_string())?;
    match action.as_str() {
        "minimize" => win.minimize().map_err(|e| e.to_string())?,
        "maximize" => win.maximize().map_err(|e| e.to_string())?,
        "restore" => {
            let _ = win.set_fullscreen(false);
            win.unmaximize().map_err(|e| e.to_string())?;
            win.show().map_err(|e| e.to_string())?;
            let _ = win.set_focus();
        }
        "toggleFullscreen" => {
            let current = win.is_fullscreen().unwrap_or(false);
            win.set_fullscreen(!current).map_err(|e| e.to_string())?;
        }
        "resize" => {
            let w = width.unwrap_or(1120).clamp(960, 2560);
            let h = height.unwrap_or(720).clamp(640, 1440);
            win.set_size(tauri::LogicalSize::new(w, h))
                .map_err(|e| e.to_string())?;
        }
        "hideToTray" => {
            win.hide().map_err(|e| e.to_string())?;
        }
        "show" => {
            win.show().map_err(|e| e.to_string())?;
            let _ = win.set_focus();
        }
        _ => return Err(format!("INVALID_WINDOW_ACTION: {action}")),
    }
    let size = win.inner_size().map_err(|e| e.to_string())?;
    Ok(WindowStateDto {
        maximized: win.is_maximized().unwrap_or(false),
        fullscreen: win.is_fullscreen().unwrap_or(false),
        width: size.width,
        height: size.height,
    })
}

#[tauri::command]
pub fn shutdown_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn list_fixture_files(
    dir_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<String>, String> {
    let dir = match dir_path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => state.default_fixtures_dir.clone(),
    };
    assert_path_isolated(&dir)?;
    if !dir.exists() {
        return Err(format!("DIR_NOT_FOUND: {}", dir.display()));
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let p = entry.path();
        if is_supported_audio_extension(&p) {
            out.push(strip_win_prefix(&p));
        }
    }
    out.sort();
    Ok(out)
}

fn is_supported_audio_extension(path: &Path) -> bool {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase());
    matches!(ext.as_deref(), Some("flac" | "wav" | "m4a" | "alac"))
}

fn strip_win_prefix(path: &Path) -> String {
    let raw = path.to_string_lossy().into_owned();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn validate_audio_path(path_str: &str) -> Result<String, String> {
    if path_str.trim().is_empty() {
        return Err("INVALID_PATH: empty audio file path".into());
    }
    let path = Path::new(path_str);
    assert_path_isolated(path)?;
    if !is_supported_audio_extension(path) {
        return Err(format!(
            "UNSUPPORTED_EXTENSION: only .flac/.wav/.m4a/.alac permitted in M02 POC ('{path_str}')"
        ));
    }
    if !path.exists() {
        return Err(format!("FILE_NOT_FOUND: '{path_str}'"));
    }
    Ok(strip_win_prefix(path))
}

// === Native Rust Audio Engine Commands (M02-R03 / R04) ===

#[tauri::command]
pub fn audio_list_devices(
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<AudioEndpointInfo>, String> {
    state
        .engine
        .lock()
        .unwrap()
        .list_devices()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_get_snapshot(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .snapshot()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_load_queue(
    paths: Vec<String>,
    start_index: usize,
    autoplay: bool,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    if paths.is_empty() || paths.len() > 256 {
        return Err("INVALID_QUEUE: queue must contain 1..=256 valid files".into());
    }
    let mut validated = Vec::with_capacity(paths.len());
    for p in &paths {
        validated.push(validate_audio_path(p)?);
    }
    state
        .engine
        .lock()
        .unwrap()
        .load_queue(validated, start_index, autoplay)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_play(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().play().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_pause(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .pause()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_resume(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .resume()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_stop(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().stop().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_seek(
    seconds: f64,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .seek(seconds)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_next(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().next().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_previous(state: State<'_, AppRuntimeState>) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .previous()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_set_volume(
    volume: f64,
    muted: bool,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .set_volume(volume, muted)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_set_output_config(
    mode: String,
    device_id: Option<String>,
    allow_fallback: bool,
    pure_audio: bool,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    let parsed_mode = match mode.as_str() {
        "shared" => OutputMode::Shared,
        "exclusive" => OutputMode::Exclusive,
        _ => return Err(format!("INVALID_OUTPUT_MODE: {mode}")),
    };
    state
        .engine
        .lock()
        .unwrap()
        .set_output_config(parsed_mode, device_id, allow_fallback, pure_audio)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_set_telemetry_enabled(
    enabled: bool,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .set_telemetry_enabled(enabled)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_subscribe_telemetry(
    on_event: Channel<TelemetryFrame>,
    state: State<'_, AppRuntimeState>,
) -> usize {
    // Replaces any previous channel so repeated mounts never accumulate leaked subscriptions.
    let mut slot = state.telemetry_channel.lock().unwrap();
    *slot = Some(on_event);
    1
}

#[tauri::command]
pub fn audio_unsubscribe_telemetry(state: State<'_, AppRuntimeState>) -> usize {
    let mut slot = state.telemetry_channel.lock().unwrap();
    *slot = None;
    0
}

#[tauri::command]
pub fn audio_verify_reference(path: String) -> Result<ReferenceDecodeReport, String> {
    let clean = validate_audio_path(&path)?;
    decode_reference_pcm_sha256(Path::new(&clean)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_get_waveform(path: String, bins: Option<usize>) -> Result<Vec<f32>, String> {
    let clean = validate_audio_path(&path)?;
    compute_waveform_peaks(Path::new(&clean), bins.unwrap_or(128)).map_err(|e| e.to_string())
}

// === Rust SQLite Compatibility Commands (M02-R05) ===

fn resolve_clone_db(db_path: Option<String>, state: &AppRuntimeState) -> Result<PathBuf, String> {
    let path = match db_path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => state.default_m00_clone_db.clone(),
    };
    assert_path_isolated(&path)?;
    Ok(path)
}

#[tauri::command]
pub fn sqlite_inspect_readonly(
    db_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<SqliteInspectReport, String> {
    let p = resolve_clone_db(db_path, &state)?;
    inspect_readonly(&p)
}

#[tauri::command]
pub fn sqlite_query_tracks(
    db_path: Option<String>,
    query: SqliteTrackQuery,
    state: State<'_, AppRuntimeState>,
) -> Result<SqliteTracksPage, String> {
    let p = resolve_clone_db(db_path, &state)?;
    query_tracks_readonly(&p, &query)
}

#[tauri::command]
pub fn sqlite_get_playlists(
    db_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<SqlitePlaylistSummary>, String> {
    let p = resolve_clone_db(db_path, &state)?;
    query_playlists_readonly(&p)
}

#[tauri::command]
pub fn sqlite_get_albums(
    db_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<SqliteAlbumSummary>, String> {
    let p = resolve_clone_db(db_path, &state)?;
    query_albums_readonly(&p)
}

#[tauri::command]
pub fn sqlite_get_artists(
    db_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<SqliteArtistSummary>, String> {
    let p = resolve_clone_db(db_path, &state)?;
    query_artists_readonly(&p)
}

#[tauri::command]
pub fn sqlite_run_tx_poc(
    source_db_path: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<SqliteWritableTxReport, String> {
    let src = resolve_clone_db(source_db_path, &state)?;
    run_writable_clone_tx_poc(&src, &state.profile.db_dir)
}

// === Pure-Rust LAN HTTPS Host Commands (M02-R06) ===

#[tauri::command]
pub async fn host_start(
    port: Option<u16>,
    fixtures_dir: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<HostStatusDto, String> {
    let mut guard = state.host.lock().await;
    if let Some(existing) = guard.as_ref() {
        return Ok(existing.status());
    }
    let fdir = match fixtures_dir {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => state.default_fixtures_dir.clone(),
    };
    let server = HostPocServer::start(&state.profile.data_dir, &fdir, port.unwrap_or(48620)).await?;
    let status = server.status();
    *guard = Some(server);
    Ok(status)
}

#[tauri::command]
pub async fn host_stop(state: State<'_, AppRuntimeState>) -> Result<bool, String> {
    let mut guard = state.host.lock().await;
    if let Some(mut server) = guard.take() {
        server.stop();
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub async fn host_status(state: State<'_, AppRuntimeState>) -> Result<Option<HostStatusDto>, String> {
    let guard = state.host.lock().await;
    Ok(guard.as_ref().map(HostPocServer::status))
}

#[tauri::command]
pub async fn host_create_invite(
    state: State<'_, AppRuntimeState>,
) -> Result<HostStatusDto, String> {
    let guard = state.host.lock().await;
    let Some(server) = guard.as_ref() else {
        return Err("HOST_NOT_RUNNING".into());
    };
    let _ = server.create_invite();
    Ok(server.status())
}

#[tauri::command]
pub async fn host_revoke_device(
    device_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<DeviceSummaryDto, String> {
    let guard = state.host.lock().await;
    let Some(server) = guard.as_ref() else {
        return Err("HOST_NOT_RUNNING".into());
    };
    server.revoke_device(&device_id)
}

#[tauri::command]
pub async fn host_get_audit_log(
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<RequestAuditEntry>, String> {
    let guard = state.host.lock().await;
    Ok(guard
        .as_ref()
        .map(HostPocServer::audit_log)
        .unwrap_or_default())
}

#[tauri::command]
pub fn security_probe_isolation_guard(candidate_path: String) -> Result<String, String> {
    assert_path_isolated(Path::new(&candidate_path))?;
    Ok("ALLOWED_ISOLATED".into())
}
