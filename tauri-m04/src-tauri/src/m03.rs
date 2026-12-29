//! M03 typed platform adapter: playback transport with request ids, DSP / Quick EQ A-B,
//! ReplayGain, repeat / sleep timer, Signal Path, cancellable waveform, MiniPlayer window.
//! Every command validates input in Rust and returns typed serde DTOs (no mocks).

use std::{
    fs,
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
};

use not_audio::acra::spectrum::{SpectrumAnalyzeOptions, analyze_spectrum_file};
use not_core::resource::Mode as ResourceMode;
use not_windows_audio::{
    EqPresetDefinition, EqSlotId, PersistentDspState, PlaybackSnapshot, RepeatMode,
    SignalPathReport, SleepTimerMode, builtin_eq_presets, compute_waveform_peaks_cancellable,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, ipc::Channel};
use windows::{
    Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW},
    core::w,
};

use crate::{commands::AppRuntimeState, isolation::assert_path_isolated};

pub const MINI_LABEL: &str = "mini-player";
pub const MINI_STANDARD: (f64, f64) = (364.0, 136.0);
pub const MINI_COMPACT: (f64, f64) = (260.0, 60.0);

/// Protected codec scope (content-sniffed by the decoder; the extension is only an access allowlist).
pub const ALLOWED_AUDIO_EXTENSIONS: &[&str] = &[
    "flac", "wav", "m4a", "alac", "mp3", "aac", "ogg", "oga", "opus", "webm", "mp4",
];

pub fn is_allowed_audio_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .is_some_and(|e| ALLOWED_AUDIO_EXTENSIONS.contains(&e.as_str()))
}

#[derive(Default)]
pub struct WaveformJobs {
    current: Mutex<Option<Arc<AtomicBool>>>,
}

impl WaveformJobs {
    /// Cancels the previous in-flight waveform job and installs a fresh cancel flag.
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

fn parse_eq_slot(slot: &str) -> Result<EqSlotId, String> {
    match slot {
        "A" | "a" => Ok(EqSlotId::A),
        "B" | "b" => Ok(EqSlotId::B),
        _ => Err(format!("INVALID_EQ_SLOT: {slot}")),
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WaveformDto {
    pub path: String,
    pub bins: Vec<f32>,
}

// ---- Transport with request-id correlation (stale requests rejected in Rust) ----

#[tauri::command]
pub fn audio_transport(
    action: String,
    request_id: Option<u64>,
    seconds: Option<f64>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    let engine = state.engine.lock().unwrap();
    match action.as_str() {
        "play" => engine.play_with_request(request_id),
        "pause" => engine.pause_with_request(request_id),
        "resume" => engine.resume_with_request(request_id),
        "stop" => engine.stop_with_request(request_id),
        "next" => engine.next_with_request(request_id),
        "previous" => engine.previous_with_request(request_id),
        "seek" => {
            let s = seconds.ok_or("INVALID_REQUEST: seek requires seconds")?;
            engine.seek_with_request(s, request_id)
        }
        other => return Err(format!("INVALID_TRANSPORT_ACTION: {other}")),
    }
    .map_err(err)
}

// ---- DSP / Quick EQ A-B / ReplayGain / Fade ----

#[tauri::command]
pub fn audio_list_eq_presets() -> Vec<EqPresetDefinition> {
    builtin_eq_presets()
}

#[tauri::command]
pub fn audio_set_eq_enabled(
    enabled: bool,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().set_eq_enabled(enabled).map_err(err)
}

#[tauri::command]
pub fn audio_set_eq_slot(
    slot: String,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    let slot = parse_eq_slot(&slot)?;
    state.engine.lock().unwrap().set_active_eq_slot(slot).map_err(err)
}

#[tauri::command]
pub fn audio_apply_eq_preset(
    preset_id: String,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().apply_eq_preset(preset_id).map_err(err)
}

#[tauri::command]
pub fn audio_set_dsp_state(
    dsp: PersistentDspState,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().set_dsp_state(dsp).map_err(err)
}

#[tauri::command]
pub fn audio_set_fade(
    fade_seconds: f64,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().set_fade_seconds(fade_seconds).map_err(err)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn audio_set_replay_gain(
    mode: String,
    prevent_clipping: bool,
    track_gain_db: Option<f64>,
    track_peak: Option<f64>,
    album_gain_db: Option<f64>,
    album_peak: Option<f64>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .set_replay_gain(
            mode,
            prevent_clipping,
            track_gain_db,
            track_peak,
            album_gain_db,
            album_peak,
        )
        .map_err(err)
}

#[tauri::command]
pub fn audio_set_repeat_mode(
    mode: RepeatMode,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state.engine.lock().unwrap().set_repeat_mode(mode).map_err(err)
}

#[tauri::command]
pub fn audio_set_sleep_timer(
    mode: SleepTimerMode,
    duration_seconds: Option<u64>,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    state
        .engine
        .lock()
        .unwrap()
        .set_sleep_timer(mode, duration_seconds)
        .map_err(err)
}

#[tauri::command]
pub fn audio_set_resource_mode(
    mode: String,
    state: State<'_, AppRuntimeState>,
) -> Result<PlaybackSnapshot, String> {
    let parsed = match mode.as_str() {
        "conservative" => ResourceMode::Conservative,
        "balanced" => ResourceMode::Balanced,
        "expanded" => ResourceMode::Expanded,
        "pressure-recovery" => ResourceMode::Recovery,
        _ => return Err(format!("INVALID_RESOURCE_MODE: {mode}")),
    };
    state.engine.lock().unwrap().set_resource_mode(parsed).map_err(err)
}

#[tauri::command]
pub fn audio_get_signal_path(
    state: State<'_, AppRuntimeState>,
) -> Result<Option<SignalPathReport>, String> {
    state.engine.lock().unwrap().signal_path().map_err(err)
}

// ---- Cancellable static waveform (never blocks the async runtime or audio thread) ----

#[tauri::command]
pub async fn audio_get_waveform_cancellable(
    path: String,
    bins: Option<usize>,
    state: State<'_, AppRuntimeState>,
) -> Result<WaveformDto, String> {
    let clean = crate::commands::selected_audio_file(&state, &path)?;
    let flag = state.waveform_jobs.begin();
    let bins = bins.unwrap_or(128).clamp(16, 512);
    let clean_for_job = clean.clone();
    let cache_dir = state.profile.data_dir.join("cache").join("waveforms");
    let result = tauri::async_runtime::spawn_blocking(move || {
        let meta = std::fs::metadata(&clean_for_job).ok();
        let len = meta.as_ref().map(|m| m.len()).unwrap_or(0);
        let mtime = meta
            .and_then(|m| m.modified().ok())
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let mut hash: u64 = 0xcbf29ce484222325;
        let mut mix = |bytes: &[u8]| {
            for &b in bytes {
                hash ^= u64::from(b);
                hash = hash.wrapping_mul(0x100000001b3);
            }
        };
        mix(clean_for_job.as_bytes());
        mix(&len.to_le_bytes());
        mix(&mtime.to_le_bytes());
        mix(&(bins as u64).to_le_bytes());
        let key = format!("{hash:016x}.json");
        let cache_path = cache_dir.join(key);
        if let Ok(raw) = std::fs::read_to_string(&cache_path) {
            if let Ok(cached_bins) = serde_json::from_str::<Vec<f32>>(&raw) {
                if !cached_bins.is_empty() {
                    return Ok::<Vec<f32>, String>(cached_bins);
                }
            }
        }
        let computed = compute_waveform_peaks_cancellable(Path::new(&clean_for_job), bins, &flag)
            .map_err(err)?;
        if let Ok(()) = std::fs::create_dir_all(&cache_dir) {
            if let Ok(json) = serde_json::to_string(&computed) {
                let _ = std::fs::write(&cache_path, json);
            }
        }
        Ok(computed)
    })
    .await
    .map_err(|e| format!("WAVEFORM_JOIN_FAILED: {e}"))?;
    Ok(WaveformDto {
        path: clean,
        bins: result?,
    })
}

#[tauri::command]
pub fn audio_cancel_waveform(state: State<'_, AppRuntimeState>) -> bool {
    state.waveform_jobs.cancel()
}

#[derive(Default)]
pub struct AnalyzeJobs {
    current: Mutex<Option<Arc<AtomicBool>>>,
}

impl AnalyzeJobs {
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

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeProgressDto {
    pub stage: String,
    pub percent: u8,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WaveformBinDto {
    pub min: f64,
    pub max: f64,
    pub rms: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpectrumAnalysisReportDto {
    pub track_id: String,
    pub source_path: String,
    pub source_file_size_bytes: u64,
    pub codec: String,
    pub sample_rate_hz: u32,
    pub nyquist_hz: f64,
    pub valid_bit_depth: u8,
    pub channels: u16,
    pub total_frames: u64,
    pub duration_sec: f64,
    pub fft_size: usize,
    pub channel_mode: String,
    pub sample_peak_dbfs: f64,
    pub true_peak_dbtp: f64,
    pub rms_dbfs: f64,
    pub crest_factor_db: f64,
    pub integrated_loudness_lufs: Option<f64>,
    pub short_term_max_lufs: Option<f64>,
    pub loudness_range_lu: Option<f64>,
    pub dc_offset_per_channel: Vec<f64>,
    pub channel_balance_db: Option<f64>,
    pub clipped_samples: u64,
    pub clipped_segments: u64,
    pub silence_duration_sec: f64,
    pub bandwidth_indicator: String,
    pub waveform_bins: Vec<WaveformBinDto>,
    pub spectrum_bins_db: Vec<f64>,
    pub peak_spectrum_bins_db: Vec<f64>,
    pub spectrogram_frames: usize,
    pub spectrogram_bins: usize,
    pub spectrogram_matrix_db: Vec<Vec<f64>>,
}

#[tauri::command]
pub async fn audio_analyze_spectrum(
    path: String,
    fft_size: Option<usize>,
    channel_mode: Option<String>,
    on_progress: Channel<AnalyzeProgressDto>,
    state: State<'_, AppRuntimeState>,
) -> Result<SpectrumAnalysisReportDto, String> {
    let clean = crate::commands::selected_audio_file(&state, &path)?;
    let flag = state.analyze_jobs.begin();
    let opts = SpectrumAnalyzeOptions {
        fft_size: fft_size.unwrap_or(4096),
        channel_mode: channel_mode.unwrap_or_else(|| "combined".into()),
    };
    let clean_for_job = clean.clone();
    let report = tauri::async_runtime::spawn_blocking(move || {
        analyze_spectrum_file(&clean_for_job, Path::new(&clean_for_job), &opts, &flag, |stage, percent| {
            let _ = on_progress.send(AnalyzeProgressDto {
                stage: stage.to_string(),
                percent,
            });
        })
    })
    .await
    .map_err(|e| format!("ANALYZE_JOIN_FAILED: {e}"))??;

    Ok(SpectrumAnalysisReportDto {
        track_id: report.track_id,
        source_path: report.source_path,
        source_file_size_bytes: report.source_file_size_bytes,
        codec: report.codec,
        sample_rate_hz: report.sample_rate_hz,
        nyquist_hz: report.nyquist_hz,
        valid_bit_depth: report.valid_bit_depth,
        channels: report.channels,
        total_frames: report.total_frames,
        duration_sec: report.duration_sec,
        fft_size: report.fft_size,
        channel_mode: report.channel_mode,
        sample_peak_dbfs: report.sample_peak_dbfs,
        true_peak_dbtp: report.true_peak_dbtp,
        rms_dbfs: report.rms_dbfs,
        crest_factor_db: report.crest_factor_db,
        integrated_loudness_lufs: report.integrated_loudness_lufs,
        short_term_max_lufs: report.short_term_max_lufs,
        loudness_range_lu: report.loudness_range_lu,
        dc_offset_per_channel: report.dc_offset_per_channel,
        channel_balance_db: report.channel_balance_db,
        clipped_samples: report.clipped_samples,
        clipped_segments: report.clipped_segments,
        silence_duration_sec: report.silence_duration_sec,
        bandwidth_indicator: report.bandwidth_indicator,
        waveform_bins: report
            .waveform_bins
            .into_iter()
            .map(|b| WaveformBinDto {
                min: b.min,
                max: b.max,
                rms: b.rms,
            })
            .collect(),
        spectrum_bins_db: report.spectrum_bins_db,
        peak_spectrum_bins_db: report.peak_spectrum_bins_db,
        spectrogram_frames: report.spectrogram_frames,
        spectrogram_bins: report.spectrogram_bins,
        spectrogram_matrix_db: report.spectrogram_matrix_db,
    })
}

#[tauri::command]
pub fn audio_cancel_analyze(state: State<'_, AppRuntimeState>) -> bool {
    state.analyze_jobs.cancel()
}

// ---- NOT Mini secondary window (no second player: only commands/events to the one engine) ----

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MiniPlayerStateDto {
    pub visible: bool,
    pub mode: String,
    pub always_on_top: bool,
    pub window_count: usize,
}

fn mini_state(app: &AppHandle, mode: &str, on_top: bool) -> MiniPlayerStateDto {
    let win = app.get_webview_window(MINI_LABEL);
    MiniPlayerStateDto {
        visible: win.as_ref().is_some_and(|w| w.is_visible().unwrap_or(false)),
        mode: mode.into(),
        always_on_top: on_top,
        window_count: app.webview_windows().len(),
    }
}

#[tauri::command]
pub fn mini_player_get_state(app: AppHandle) -> MiniPlayerStateDto {
    let (mode, on_top) = if let Some(win) = app.get_webview_window(MINI_LABEL) {
        let size = win.inner_size().ok();
        let mode = match size {
            Some(s) if s.height <= 90 => "compact",
            _ => "standard",
        };
        (mode, win.is_always_on_top().unwrap_or(true))
    } else {
        ("standard", true)
    };
    mini_state(&app, mode, on_top)
}

#[tauri::command]
pub fn mini_player_open(
    app: AppHandle,
    mode: Option<String>,
    always_on_top: Option<bool>,
) -> Result<MiniPlayerStateDto, String> {
    let mode = mode.unwrap_or_else(|| "standard".into());
    let (w, h) = match mode.as_str() {
        "standard" => MINI_STANDARD,
        "compact" => MINI_COMPACT,
        other => return Err(format!("INVALID_MINI_MODE: {other}")),
    };
    let on_top = always_on_top.unwrap_or(true);
    if let Some(existing) = app.get_webview_window(MINI_LABEL) {
        existing.set_size(tauri::LogicalSize::new(w, h)).map_err(err)?;
        existing.set_always_on_top(on_top).map_err(err)?;
        existing.show().map_err(err)?;
        let _ = existing.set_focus();
        return Ok(mini_state(&app, &mode, on_top));
    }
    WebviewWindowBuilder::new(
        &app,
        MINI_LABEL,
        WebviewUrl::App("index.html?view=mini".into()),
    )
    .title("NỐT Mini")
    .inner_size(w, h)
    .transparent(true)
    .shadow(false)
    .resizable(false)
    .decorations(false)
    .always_on_top(on_top)
    .skip_taskbar(false)
    .position(
        app.primary_monitor()
            .ok()
            .flatten()
            .map(|m| {
                let s = m.size();
                let sf = m.scale_factor();
                ((s.width as f64 / sf) - w - 24.0).max(24.0)
            })
            .unwrap_or(880.0),
        app.primary_monitor()
            .ok()
            .flatten()
            .map(|m| {
                let s = m.size();
                let sf = m.scale_factor();
                ((s.height as f64 / sf) - h - 64.0).max(24.0)
            })
            .unwrap_or(540.0),
    )
    .build()
    .map_err(err)?;
    Ok(mini_state(&app, &mode, on_top))
}

#[tauri::command]
pub fn mini_player_close(app: AppHandle) -> Result<MiniPlayerStateDto, String> {
    if let Some(w) = app.get_webview_window(MINI_LABEL) {
        w.destroy().map_err(err)?;
    }
    Ok(mini_state(&app, "standard", true))
}

#[tauri::command]
pub fn mini_player_set_mode(app: AppHandle, mode: String) -> Result<MiniPlayerStateDto, String> {
    let (w, h) = match mode.as_str() {
        "standard" => MINI_STANDARD,
        "compact" => MINI_COMPACT,
        other => return Err(format!("INVALID_MINI_MODE: {other}")),
    };
    let win = app
        .get_webview_window(MINI_LABEL)
        .ok_or("MINI_NOT_OPEN")?;
    win.set_size(tauri::LogicalSize::new(w, h)).map_err(err)?;
    Ok(mini_state(&app, &mode, win.is_always_on_top().unwrap_or(true)))
}

#[tauri::command]
pub fn mini_player_set_always_on_top(
    app: AppHandle,
    always_on_top: bool,
) -> Result<MiniPlayerStateDto, String> {
    let win = app
        .get_webview_window(MINI_LABEL)
        .ok_or("MINI_NOT_OPEN")?;
    win.set_always_on_top(always_on_top).map_err(err)?;
    let size = win.inner_size().ok();
    let mode = match size {
        Some(s) if s.height <= 90 => "compact",
        _ => "standard",
    };
    Ok(mini_state(&app, mode, always_on_top))
}

#[tauri::command]
pub fn mini_player_publish_state(app: AppHandle, snapshot: serde_json::Value) -> Result<(), String> {
    app.emit("mini-player:state", &snapshot).map_err(err)
}

#[tauri::command]
pub fn mini_player_dispatch_action(app: AppHandle, action: serde_json::Value) -> Result<(), String> {
    app.emit("mini-player:action", &action).map_err(err)
}

#[tauri::command]
pub fn shell_set_window_theme(app: AppHandle, theme: String) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let color = if theme == "light" {
            tauri::window::Color(246, 247, 251, 255)
        } else {
            tauri::window::Color(8, 10, 15, 255)
        };
        let _ = win.set_background_color(Some(color));
    }
    Ok(())
}

#[tauri::command]
pub fn mini_player_focus_main(app: AppHandle) -> Result<MiniPlayerStateDto, String> {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.unminimize();
        let _ = main.show();
        let _ = main.set_focus();
    }
    if let Some(mini) = app.get_webview_window(MINI_LABEL) {
        let _ = mini.destroy();
    }
    Ok(mini_state(&app, "standard", true))
}

// ---- System Appearance & Isolated Shell State Persistence ----

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemAppearanceDto {
    pub theme: String,
    pub apps_use_light_theme: bool,
}

#[tauri::command]
pub fn system_get_appearance() -> SystemAppearanceDto {
    let mut value: u32 = 0;
    let mut size = std::mem::size_of::<u32>() as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"),
            w!("AppsUseLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some((&mut value as *mut u32).cast()),
            Some(&mut size),
        )
    };
    let light = status.is_ok() && value != 0;
    SystemAppearanceDto {
        theme: if light { "light".into() } else { "dark".into() },
        apps_use_light_theme: light,
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ShellPreferencesDto {
    pub width: u32,
    pub height: u32,
    pub maximized: bool,
    pub theme_mode: String,
    pub theme_follow_system: bool,
    pub mini_player_mode: String,
    pub mini_player_always_on_top: bool,
}

impl Default for ShellPreferencesDto {
    fn default() -> Self {
        Self {
            width: 1280,
            height: 820,
            maximized: false,
            theme_mode: "dark".into(),
            theme_follow_system: false,
            mini_player_mode: "standard".into(),
            mini_player_always_on_top: true,
        }
    }
}

pub fn load_shell_preferences_from_dir(config_dir: &Path) -> Result<ShellPreferencesDto, String> {
    let path = config_dir.join("shell-state.json");
    assert_path_isolated(&path)?;
    if !path.exists() {
        return Ok(ShellPreferencesDto::default());
    }
    let raw = fs::read_to_string(&path).map_err(|e| format!("SHELL_PREFS_READ_FAILED: {e}"))?;
    Ok(serde_json::from_str(&raw).unwrap_or_default())
}

pub fn save_shell_preferences_to_dir(
    config_dir: &Path,
    prefs: &ShellPreferencesDto,
) -> Result<ShellPreferencesDto, String> {
    let path = config_dir.join("shell-state.json");
    assert_path_isolated(&path)?;
    let normalized = ShellPreferencesDto {
        width: prefs.width.clamp(960, 3840),
        height: prefs.height.clamp(640, 2160),
        maximized: prefs.maximized,
        theme_mode: if prefs.theme_mode == "light" {
            "light".into()
        } else {
            "dark".into()
        },
        theme_follow_system: prefs.theme_follow_system,
        mini_player_mode: if prefs.mini_player_mode == "compact" {
            "compact".into()
        } else {
            "standard".into()
        },
        mini_player_always_on_top: prefs.mini_player_always_on_top,
    };
    let json = serde_json::to_string_pretty(&normalized).map_err(err)?;
    fs::write(&path, json).map_err(|e| format!("SHELL_PREFS_WRITE_FAILED: {e}"))?;
    Ok(normalized)
}

#[tauri::command]
pub fn shell_get_preferences(state: State<'_, AppRuntimeState>) -> Result<ShellPreferencesDto, String> {
    load_shell_preferences_from_dir(&state.profile.config_dir)
}

#[tauri::command]
pub fn shell_save_preferences(
    prefs: ShellPreferencesDto,
    state: State<'_, AppRuntimeState>,
) -> Result<ShellPreferencesDto, String> {
    save_shell_preferences_to_dir(&state.profile.config_dir, &prefs)
}

#[tauri::command]
pub fn shell_consume_external_files(state: State<'_, AppRuntimeState>) -> Vec<String> {
    let mut pending = state.pending_external_files.lock().unwrap();
    std::mem::take(&mut *pending)
}

// ---- Feature Freeze & Domain Boundary Contracts ----

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FeatureDomainStatusDto {
    pub domain: String,
    pub status: String,
    pub milestone: String,
    pub note: String,
}

#[tauri::command]
pub fn feature_get_domain_status() -> Vec<FeatureDomainStatusDto> {
    vec![
        FeatureDomainStatusDto {
            domain: "native-audio-playback".into(),
            status: "IMPLEMENTED_M03".into(),
            milestone: "M03".into(),
            note: "Rust PlaybackEngine + Symphonia + rusty-opus + WASAPI".into(),
        },
        FeatureDomainStatusDto {
            domain: "dsp-eq-waveform-telemetry".into(),
            status: "IMPLEMENTED_M03".into(),
            milestone: "M03".into(),
            note: "10-band Graphic EQ A/B, ReplayGain, Signal Path, 256-pt FFT, ACRA".into(),
        },
        FeatureDomainStatusDto {
            domain: "desktop-shell-smtc-miniplayer".into(),
            status: "IMPLEMENTED_M03".into(),
            milestone: "M03".into(),
            note: "Tray, Single-instance, Media Keys, SMTC, NỐT Mini secondary window".into(),
        },
        FeatureDomainStatusDto {
            domain: "sqlite-library-queue-persistence".into(),
            status: "IMPLEMENTED_M04".into(),
            milestone: "M04".into(),
            note: "Pure-Rust rusqlite + lofty library, incremental scanner, QueueAuthority & Backup/Restore".into(),
        },
        FeatureDomainStatusDto {
            domain: "host-client-lan".into(),
            status: "DEFERRED_M05".into(),
            milestone: "M05".into(),
            note: "Full Host–Client migration scheduled for M05".into(),
        },
        FeatureDomainStatusDto {
            domain: "wan-google-drive-recap".into(),
            status: "FEATURE_FROZEN".into(),
            milestone: "FROZEN".into(),
            note: "Explicitly blocked by M03 governance freeze".into(),
        },
    ]
}

pub fn check_feature_not_frozen(feature_id: &str) -> Result<(), String> {
    let norm = feature_id.trim().to_ascii_lowercase();
    if matches!(
        norm.as_str(),
        "wan" | "google-drive" | "gdrive" | "recap" | "cloud-drive"
    ) {
        return Err(format!(
            "FEATURE_FROZEN: '{feature_id}' is frozen during M03 and cannot be invoked"
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn feature_assert_not_frozen(feature_id: String) -> Result<String, String> {
    check_feature_not_frozen(&feature_id)?;
    Ok("ALLOWED".into())
}

#[tauri::command]
pub fn shell_report_render_ready(
    report: serde_json::Value,
    state: State<'_, AppRuntimeState>,
) -> Result<(), String> {
    let out = state.profile.artifacts_dir.join("render-smoke-report.json");
    assert_path_isolated(&out)?;
    let body = serde_json::to_string_pretty(&report).map_err(err)?;
    fs::write(&out, body).map_err(|e| format!("RENDER_REPORT_WRITE_FAILED: {e}"))?;
    println!("NOT_M03_RENDER_READY {}", report);
    Ok(())
}

#[tauri::command]
pub fn security_probe_audio_path(path: String, state: State<'_, AppRuntimeState>) -> Result<String, String> {
    let clean = crate::commands::selected_audio_file(&state, &path)?;
    assert_path_isolated(Path::new(&clean))?;
    Ok("ALLOWED".into())
}

#[cfg(test)]
mod m03_tests {
    use super::*;
    use not_windows_audio::PlaybackEngine;

    #[test]
    fn feature_freeze_blocks_wan_drive_recap() {
        assert!(check_feature_not_frozen("wan").is_err());
        assert!(check_feature_not_frozen("google-drive").is_err());
        assert!(check_feature_not_frozen("recap").is_err());
        assert!(check_feature_not_frozen("native-audio-playback").is_ok());
    }

    #[test]
    fn shell_preferences_roundtrip_inside_isolated_dir() {
        let dir = tempfile::tempdir().unwrap();
        let prefs = ShellPreferencesDto {
            width: 1440,
            height: 900,
            maximized: false,
            theme_mode: "light".into(),
            theme_follow_system: true,
            mini_player_mode: "compact".into(),
            mini_player_always_on_top: false,
        };
        let saved = save_shell_preferences_to_dir(dir.path(), &prefs).unwrap();
        assert_eq!(saved, prefs);
        let loaded = load_shell_preferences_from_dir(dir.path()).unwrap();
        assert_eq!(loaded, prefs);
    }

    #[test]
    fn waveform_and_analyze_jobs_cancel_previous_flag() {
        let w = WaveformJobs::default();
        let f1 = w.begin();
        assert!(!f1.load(Ordering::Acquire));
        let f2 = w.begin();
        assert!(f1.load(Ordering::Acquire));
        assert!(!f2.load(Ordering::Acquire));
        assert!(w.cancel());
        assert!(f2.load(Ordering::Acquire));

        let a = AnalyzeJobs::default();
        let af1 = a.begin();
        let af2 = a.begin();
        assert!(af1.load(Ordering::Acquire));
        assert!(!af2.load(Ordering::Acquire));
        assert!(a.cancel());
        assert!(af2.load(Ordering::Acquire));
    }

    #[test]
    fn acra_spectrum_analyzes_real_flac_fixture() {
        let fixture = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("qa")
            .join("fixtures")
            .join("not-2.0-m03-codecs")
            .join("flac-16-48000-mono.flac");
        assert!(fixture.exists(), "missing fixture {}", fixture.display());
        let cancel = AtomicBool::new(false);
        let opts = SpectrumAnalyzeOptions::default();
        let report = analyze_spectrum_file("flac-test", &fixture, &opts, &cancel, |_, _| {})
            .expect("ACRA spectrum analysis");
        assert_eq!(report.codec, "flac");
        assert_eq!(report.sample_rate_hz, 48000);
        assert!(!report.spectrum_bins_db.is_empty());
        assert!(!report.spectrogram_matrix_db.is_empty());
    }

    #[test]
    fn playback_engine_rejects_stale_request_id() {
        let mut engine = PlaybackEngine::spawn(None, None).expect("spawn engine");
        let _ = engine.play_with_request(Some(10));
        let stale = engine.pause_with_request(Some(9));
        assert!(stale.is_err());
        engine.shutdown();
    }
}
