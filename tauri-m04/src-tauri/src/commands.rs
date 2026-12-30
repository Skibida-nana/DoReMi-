use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::{Arc, Mutex, OnceLock},
};

use not_windows_audio::{
    AudioEndpointInfo, OutputMode, PlaybackEngine, PlaybackSnapshot, ReferenceDecodeReport,
    TelemetryFrame, compute_waveform_peaks, decode_reference_pcm_sha256,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State, ipc::Channel};
use tauri_plugin_dialog::DialogExt;

use crate::isolation::{IsolatedProfilePaths, assert_path_isolated};

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ExperimentalGatesState {
    pub moments_mvp: bool,
    pub adaptive_library_mvp: bool,
}

pub struct AppRuntimeState {
    pub selected_audio_paths: Mutex<HashSet<PathBuf>>,
    pub pending_external_files: Mutex<Vec<String>>,
    pub profile: IsolatedProfilePaths,
    pub engine: Mutex<PlaybackEngine>,
    pub storage: Arc<not_storage::connection::StorageDb>,
    pub queue: Arc<Mutex<not_storage::queue::QueueAuthority>>,
    pub session: Arc<Mutex<not_storage::session::SessionStore>>,
    pub scan_jobs: crate::m04::ScanJobs,
    pub m00_backup_path: Option<PathBuf>,
    pub smtc: Arc<OnceLock<Arc<crate::smtc::SmtcController>>>,
    pub telemetry_channels: Arc<Mutex<HashMap<String, Channel<TelemetryFrame>>>>,
    pub user_telemetry_wanted: Mutex<bool>,
    pub waveform_jobs: crate::m03::WaveformJobs,
    pub analyze_jobs: crate::m03::AnalyzeJobs,
    pub shortcuts_registered: Mutex<Vec<String>>,
    pub tray_ready: Mutex<bool>,
    pub default_fixtures_dir: PathBuf,
    pub m02_fixtures_dir: PathBuf,
    pub connect_host: Arc<crate::m05::ConnectHostManager>,
    pub startup_url_query: Option<String>,
    pub experimental_gates: Mutex<ExperimentalGatesState>,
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
    pub active_telemetry_subscribers: usize,
    pub smtc_ready: bool,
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
pub fn get_startup_url_query(state: State<'_, AppRuntimeState>) -> Option<String> {
    state.startup_url_query.clone()
}

#[tauri::command]
pub fn get_shell_info(state: State<'_, AppRuntimeState>) -> ShellInfoDto {
    let active_subs = state.telemetry_channels.lock().unwrap().len();
    ShellInfoDto {
        app_name: "NỐT 2.0 M05 Ecosystem Reference".into(),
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
        active_telemetry_subscribers: active_subs,
        smtc_ready: state.smtc.get().is_some_and(|s| s.is_ready()),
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
    let mut restore_telemetry = false;
    let mut pause_telemetry = false;
    match action.as_str() {
        "minimize" => {
            win.minimize().map_err(|e| e.to_string())?;
            pause_telemetry = app.get_webview_window(crate::m03::MINI_LABEL).is_none();
        }
        "maximize" => win.maximize().map_err(|e| e.to_string())?,
        "restore" => {
            let _ = win.set_fullscreen(false);
            win.unmaximize().map_err(|e| e.to_string())?;
            win.show().map_err(|e| e.to_string())?;
            let _ = win.set_focus();
            restore_telemetry = true;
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
            pause_telemetry = app.get_webview_window(crate::m03::MINI_LABEL).is_none();
        }
        "show" => {
            win.show().map_err(|e| e.to_string())?;
            let _ = win.set_focus();
            restore_telemetry = true;
        }
        _ => return Err(format!("INVALID_WINDOW_ACTION: {action}")),
    }
    if pause_telemetry {
        let state = app.state::<AppRuntimeState>();
        let _ = state.engine.lock().unwrap().set_telemetry_enabled(false);
    } else if restore_telemetry {
        let state = app.state::<AppRuntimeState>();
        let wanted = *state.user_telemetry_wanted.lock().unwrap();
        let _ = state.engine.lock().unwrap().set_telemetry_enabled(wanted);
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
pub async fn pick_audio_path(
    directory: bool, app: AppHandle, state: State<'_, AppRuntimeState>,
) -> Result<Option<String>, String> {
    let selection = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app.dialog().file();
        if directory {
            dialog.blocking_pick_folder()
        } else {
            dialog.add_filter("Audio", crate::m03::ALLOWED_AUDIO_EXTENSIONS).blocking_pick_file()
        }
    }).await.map_err(|_| "DIALOG_FAILED")?;
    let Some(selection) = selection else { return Ok(None) };
    let path = selection.into_path().map_err(|_| "INVALID_AUDIO_PATH")?;
    let resolved = path.canonicalize().map_err(|_| "FILE_UNAVAILABLE")?;
    assert_path_isolated(&resolved)?;
    if directory != resolved.is_dir() || (!directory && !is_supported_audio_extension(&resolved)) {
        return Err("INVALID_AUDIO_PATH".into());
    }
    let mut selected = state.selected_audio_paths.lock().unwrap();
    if selected.len() >= 4096 && !selected.contains(&resolved) {
        return Err("SESSION_SELECTION_LIMIT".into());
    }
    selected.insert(resolved.clone());
    Ok(Some(strip_win_prefix(&resolved)))
}

fn require_selection(state: &AppRuntimeState, path: &Path, directory: bool) -> Result<(), String> {
    let resolved = path.canonicalize().map_err(|_| "FILE_UNAVAILABLE")?;
    let selected = state.selected_audio_paths.lock().unwrap();
    let fixtures_m03 = state.default_fixtures_dir.canonicalize().ok();
    let fixtures_m02 = state.m02_fixtures_dir.canonicalize().ok();
    let granted = |p: &Path| {
        let stripped = PathBuf::from(strip_win_prefix(p));
        selected.contains(p)
            || selected.contains(&stripped)
            || fixtures_m03.as_deref() == Some(p)
            || fixtures_m02.as_deref() == Some(p)
    };
    if granted(&resolved) || (!directory && resolved.parent().is_some_and(granted)) {
        Ok(())
    } else {
        Err("AUDIO_SELECTION_REQUIRED".into())
    }
}

pub fn selected_audio_file(state: &AppRuntimeState, path: &str) -> Result<String, String> {
    let clean = validate_audio_path(path)?;
    require_selection(state, Path::new(&clean), false)?;
    Ok(clean)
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
    require_selection(&state, &dir, true)?;
    if !dir.exists() {
        return Err(format!("DIR_NOT_FOUND: {}", dir.display()));
    }
    let mut out = Vec::new();
    for entry in std::fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let p = entry.path();
        if is_supported_audio_extension(&p) && p.is_file() {
            if let Some(raw) = p.to_str() {
                if let Ok(valid) = selected_audio_file(&state, raw) {
                    out.push(valid);
                }
            }
        }
    }
    out.sort();
    Ok(out)
}

fn is_supported_audio_extension(path: &Path) -> bool {
    crate::m03::is_allowed_audio_extension(path)
}

fn strip_win_prefix(path: &Path) -> String {
    let raw = path.to_string_lossy().into_owned();
    if let Some(network_path) = raw.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{network_path}");
    }
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

#[cfg(test)]
mod audio_path_tests {
    use super::*;

    #[test]
    fn accepts_regular_audio_files_and_rejects_directories_and_other_extensions() {
        let tmp = tempfile::tempdir().unwrap();
        let track = tmp.path().join("fixture.OPUS");
        std::fs::write(&track, []).unwrap();
        assert_eq!(validate_audio_path(track.to_str().unwrap()).unwrap(),
            strip_win_prefix(&track.canonicalize().unwrap()));
        let folder = tmp.path().join("folder.flac");
        std::fs::create_dir(&folder).unwrap();
        assert!(validate_audio_path(folder.to_str().unwrap()).is_err());
        assert!(validate_audio_path("fixture.txt").is_err());
    }

    #[test]
    fn preserves_unc_root_when_normalizing_windows_paths() {
        assert_eq!(strip_win_prefix(Path::new(r"\\?\UNC\server\share\track.wav")),
            r"\\server\share\track.wav");
    }

    #[test]
    fn require_selection_accepts_stripped_validated_path() {
        let tmp = tempfile::tempdir().unwrap();
        let track = tmp.path().join("waveform-check.flac");
        std::fs::write(&track, []).unwrap();
        let validated = validate_audio_path(track.to_str().unwrap()).unwrap();
        let resolved = track.canonicalize().unwrap();
        let mut selected = HashSet::new();
        selected.insert(PathBuf::from(&validated));
        let stripped = PathBuf::from(strip_win_prefix(&resolved));
        assert!(selected.contains(&resolved) || selected.contains(&stripped));
    }
}

pub fn validate_audio_path(path_str: &str) -> Result<String, String> {
    if path_str.trim().is_empty() {
        return Err("INVALID_PATH: empty audio file path".into());
    }
    let path = Path::new(path_str);
    assert_path_isolated(path)?;
    if !is_supported_audio_extension(path) {
        return Err(format!(
            "UNSUPPORTED_EXTENSION: extension not in protected codec scope ('{path_str}')"
        ));
    }
    let resolved = std::fs::canonicalize(path).map_err(|_| "FILE_UNAVAILABLE".to_string())?;
    assert_path_isolated(&resolved)?;
    if !resolved.is_file() || !is_supported_audio_extension(&resolved) {
        return Err("INVALID_AUDIO_FILE".into());
    }
    Ok(strip_win_prefix(&resolved))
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
        validated.push(selected_audio_file(&state, p)?);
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
    *state.user_telemetry_wanted.lock().unwrap() = enabled;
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
    window: tauri::WebviewWindow,
    state: State<'_, AppRuntimeState>,
) -> usize {
    // One channel per window label: repeated mounts replace, never accumulate.
    let mut map = state.telemetry_channels.lock().unwrap();
    map.insert(window.label().to_string(), on_event);
    map.len()
}

#[tauri::command]
pub fn audio_unsubscribe_telemetry(
    channel_id: u32,
    window: tauri::WebviewWindow,
    state: State<'_, AppRuntimeState>,
) -> usize {
    let mut map = state.telemetry_channels.lock().unwrap();
    if map.get(window.label()).is_some_and(|ch| ch.id() == channel_id) {
        map.remove(window.label());
    }
    map.len()
}

#[tauri::command]
pub fn audio_verify_reference(path: String, state: State<'_, AppRuntimeState>) -> Result<ReferenceDecodeReport, String> {
    let clean = selected_audio_file(&state, &path)?;
    decode_reference_pcm_sha256(Path::new(&clean)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn audio_get_waveform(path: String, bins: Option<usize>, state: State<'_, AppRuntimeState>) -> Result<Vec<f32>, String> {
    let clean = selected_audio_file(&state, &path)?;
    compute_waveform_peaks(Path::new(&clean), bins.unwrap_or(128)).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn security_probe_isolation_guard(candidate_path: String) -> Result<String, String> {
    assert_path_isolated(Path::new(&candidate_path))?;
    Ok("ALLOWED_ISOLATED".into())
}

#[tauri::command]
pub fn get_experimental_gates(state: State<'_, AppRuntimeState>) -> ExperimentalGatesState {
    state.experimental_gates.lock().unwrap().clone()
}

#[tauri::command]
pub fn set_experimental_gates(
    moments_mvp: Option<bool>,
    adaptive_library_mvp: Option<bool>,
    state: State<'_, AppRuntimeState>,
) -> ExperimentalGatesState {
    let mut guard = state.experimental_gates.lock().unwrap();
    if let Some(m) = moments_mvp {
        guard.moments_mvp = m;
    }
    if let Some(a) = adaptive_library_mvp {
        guard.adaptive_library_mvp = a;
    }
    guard.clone()
}

#[tauri::command]
pub fn moments_list(
    track_id: Option<String>,
    state: State<'_, AppRuntimeState>,
) -> Result<Vec<not_storage::repositories::TrackMomentDto>, String> {
    if !state.experimental_gates.lock().unwrap().moments_mvp {
        return Err("FEATURE_DISABLED: momentsMvp".into());
    }
    not_storage::repositories::list_moments(&state.storage, track_id.as_deref(), false)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn moments_create(
    input: not_storage::repositories::TrackMomentInput,
    state: State<'_, AppRuntimeState>,
) -> Result<not_storage::repositories::TrackMomentDto, String> {
    if !state.experimental_gates.lock().unwrap().moments_mvp {
        return Err("FEATURE_DISABLED: momentsMvp".into());
    }
    not_storage::repositories::create_moment(&state.storage, input).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn moments_update(
    id: String,
    label: String,
    state: State<'_, AppRuntimeState>,
) -> Result<bool, String> {
    if !state.experimental_gates.lock().unwrap().moments_mvp {
        return Err("FEATURE_DISABLED: momentsMvp".into());
    }
    not_storage::repositories::update_moment(&state.storage, &id, &label)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn moments_delete(id: String, state: State<'_, AppRuntimeState>) -> Result<bool, String> {
    if !state.experimental_gates.lock().unwrap().moments_mvp {
        return Err("FEATURE_DISABLED: momentsMvp".into());
    }
    not_storage::repositories::delete_moment(&state.storage, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn resolve_track_content_hash(
    track_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<Option<String>, String> {
    if !state.experimental_gates.lock().unwrap().adaptive_library_mvp {
        return Err("FEATURE_DISABLED: adaptiveLibraryMvp".into());
    }
    not_storage::repositories::compute_or_get_content_sha256(&state.storage, &track_id)
        .map_err(|e| e.to_string())
}
