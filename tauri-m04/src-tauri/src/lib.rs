pub mod commands;
pub mod isolation;
pub mod m03;
pub mod m04;
pub mod m05;
pub mod smtc;

use std::{
    env,
    path::PathBuf,
    sync::{Arc, Mutex, OnceLock},
    time::Instant,
};

use not_windows_audio::{PlaybackEngine, PlaybackEvent, TelemetryFrame};
use tauri::{
    Emitter, Manager, RunEvent,
    ipc::Channel,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use commands::AppRuntimeState;

struct CliFlags {
    smoke: bool,
    smoke_hold_ms: u64,
    data_dir: Option<PathBuf>,
    fixtures_dir: Option<PathBuf>,
    viewport: Option<(u32, u32)>,
    fullscreen: bool,
    migrate_m00: bool,
    url_query: Option<String>,
    open_mini: Option<String>,
    external_files: Vec<String>,
    headless_host: bool,
    host_port: Option<u16>,
    auto_start_host: bool,
    host_fixtures_only: bool,
}

fn parse_cli_flags() -> CliFlags {
    let args: Vec<String> = env::args().collect();
    let mut flags = CliFlags {
        smoke: env::var("NOT_M03_SMOKE").is_ok_and(|v| v == "1"),
        smoke_hold_ms: 0,
        data_dir: None,
        fixtures_dir: None,
        viewport: None,
        fullscreen: false,
        migrate_m00: false,
        url_query: None,
        open_mini: None,
        external_files: Vec::new(),
        headless_host: false,
        host_port: None,
        auto_start_host: false,
        host_fixtures_only: false,
    };
    for arg in args.iter().skip(1) {
        if arg == "--smoke" {
            flags.smoke = true;
        } else if arg == "--fullscreen" {
            flags.fullscreen = true;
        } else if arg == "--migrate-m00" {
            flags.migrate_m00 = true;
        } else if arg == "--headless-host" {
            flags.headless_host = true;
        } else if arg == "--auto-start-host" {
            flags.auto_start_host = true;
        } else if arg == "--host-fixtures-only" {
            flags.host_fixtures_only = true;
        } else if let Some(v) = arg.strip_prefix("--host-port=") {
            flags.host_port = v.parse().ok();
        } else if let Some(v) = arg.strip_prefix("--smoke-hold-ms=") {
            flags.smoke_hold_ms = v.parse().unwrap_or(0);
        } else if let Some(v) = arg.strip_prefix("--data-dir=") {
            flags.data_dir = Some(PathBuf::from(v));
        } else if let Some(v) = arg.strip_prefix("--fixtures-dir=") {
            flags.fixtures_dir = Some(PathBuf::from(v));
        } else if let Some(v) = arg.strip_prefix("--url-query=") {
            flags.url_query = Some(v.to_string());
        } else if let Some(v) = arg.strip_prefix("--open-mini=") {
            flags.open_mini = Some(v.to_string());
        } else if let Some(v) = arg.strip_prefix("--viewport=") {
            if let Some((w, h)) = v.split_once('x')
                && let (Ok(pw), Ok(ph)) = (w.parse::<u32>(), h.parse::<u32>())
            {
                flags.viewport = Some((pw.clamp(960, 3840), ph.clamp(640, 2160)));
            }
        } else if !arg.starts_with("--") {
            if let Ok(clean) = commands::validate_audio_path(arg) {
                flags.external_files.push(clean);
            }
        }
    }
    flags
}

fn find_repo_root() -> Option<PathBuf> {
    let mut cur = env::current_exe().ok()?.parent()?.to_path_buf();
    for _ in 0..8 {
        if cur.join("qa").join("fixtures").join("not-2.0-m03-codecs").exists()
            || cur.join("qa").join("fixtures").join("not-2.0-m02-audio").exists()
        {
            return Some(cur);
        }
        if !cur.pop() {
            break;
        }
    }
    let cwd = env::current_dir().ok()?;
    let mut cur = cwd;
    for _ in 0..5 {
        if cur.join("qa").join("fixtures").join("not-2.0-m03-codecs").exists()
            || cur.join("qa").join("fixtures").join("not-2.0-m02-audio").exists()
        {
            return Some(cur);
        }
        if !cur.pop() {
            break;
        }
    }
    None
}

pub fn run() {
    let boot_started = Instant::now();
    let flags = parse_cli_flags();

    // MANDATORY PREFLIGHT ISOLATION GUARD BEFORE ANY TAURI / SQLITE / FILE INIT
    let profile = match isolation::init_isolated_profile(flags.data_dir.clone()) {
        Ok(p) => p,
        Err(err) => {
            eprintln!("FATAL PREFLIGHT GUARD FAILURE: {err}");
            std::process::exit(91);
        }
    };

    let repo_root = find_repo_root();
    let default_fixtures_dir = flags.fixtures_dir.clone().unwrap_or_else(|| {
        repo_root
            .as_ref()
            .map(|r| {
                let m03_dir = r.join("qa").join("fixtures").join("not-2.0-m03-codecs");
                if m03_dir.exists() {
                    m03_dir
                } else {
                    r.join("qa").join("fixtures").join("not-2.0-m02-audio")
                }
            })
            .unwrap_or_else(|| profile.data_dir.join("fixtures"))
    });
    let m02_fixtures_dir = repo_root
        .as_ref()
        .map(|r| r.join("qa").join("fixtures").join("not-2.0-m02-audio"))
        .unwrap_or_else(|| profile.data_dir.join("fixtures-m02"));
    let m00_backup_path = repo_root
        .as_ref()
        .map(|r| r.join("backups").join("m00-consistent-backup-20261226").join("library.db"))
        .filter(|p| p.is_file());
    let storage_db = Arc::new(
        not_storage::connection::StorageDb::open_isolated(&profile.db_dir.join("library.db"))
            .expect("open isolated M04 StorageDb"),
    );
    if flags.migrate_m00
        && let Some(src) = m00_backup_path.as_ref()
    {
        let bk_dir = profile.artifacts_dir.join("m04-migration-backup");
        let _ = storage_db.replace_with_migrated_source(src, &bk_dir);
    }
    let queue_authority = Arc::new(Mutex::new(not_storage::queue::QueueAuthority::new()));
    let session_store = Arc::new(Mutex::new(
        not_storage::session::SessionStore::new(&profile.data_dir)
            .expect("open isolated M04 SessionStore"),
    ));
    let telemetry_channels: Arc<Mutex<std::collections::HashMap<String, Channel<TelemetryFrame>>>> =
        Arc::new(Mutex::new(std::collections::HashMap::new()));
    let telemetry_channel_cb = Arc::clone(&telemetry_channels);
    let app_handle_slot: Arc<Mutex<Option<tauri::AppHandle>>> = Arc::new(Mutex::new(None));
    let app_handle_for_events = Arc::clone(&app_handle_slot);
    let smtc_slot: Arc<OnceLock<Arc<smtc::SmtcController>>> = Arc::new(OnceLock::new());
    let smtc_for_events = Arc::clone(&smtc_slot);

    let engine = PlaybackEngine::spawn(
        Some(Arc::new(move |ev| {
            if let PlaybackEvent::StateChanged { ref snapshot } = ev
                && let Some(controller) = smtc_for_events.get()
            {
                controller.update_from_snapshot(snapshot);
            }
            if let Some(handle) = app_handle_for_events.lock().unwrap().as_ref() {
                if matches!(ev, PlaybackEvent::TrackEnded { .. }) {
                    let h_clone = handle.clone();
                    let _ = tauri::async_runtime::spawn(async move {
                        let _ = m04::advance_queue_and_play(&h_clone, true);
                    });
                }
                let _ = handle.emit("playback:event", &ev);
            }
        })),
        Some(Arc::new(move |frame| {
            for ch in telemetry_channel_cb.lock().unwrap().values() {
                let _ = ch.send(frame.clone());
            }
        })),
    )
    .expect("spawn native Rust PlaybackEngine");

    let initial_selected: std::collections::HashSet<PathBuf> = flags
        .external_files
        .iter()
        .map(PathBuf::from)
        .collect();

    let connect_host = Arc::new(m05::ConnectHostManager::new(
        profile.config_dir.join("host-identity.json"),
        "NỐT Desktop Host".to_string(),
        flags.host_port.unwrap_or(48620),
        storage_db.clone(),
        default_fixtures_dir.clone(),
    ));

    if flags.headless_host {
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("tokio runtime for headless host");
        let status_file = profile.root_dir.join("host-status.json");
        let audit_file = profile.root_dir.join("host-audit.json");
        let control_file = profile.root_dir.join("host-control.cmd");
        rt.block_on(async move {
            let status = connect_host
                .start_host(flags.host_port, None, Some(false), flags.host_fixtures_only)
                .await
                .expect("start headless ConnectHostServer");
            let json_str = serde_json::to_string_pretty(&status).unwrap();
            let _ = std::fs::write(&status_file, &json_str);
            println!("{json_str}");
            loop {
                tokio::select! {
                    _ = tokio::signal::ctrl_c() => break,
                    _ = tokio::time::sleep(std::time::Duration::from_millis(200)) => {
                        if let Ok(cmd_raw) = std::fs::read_to_string(&control_file) {
                            let _ = std::fs::remove_file(&control_file);
                            let cmd = cmd_raw.trim();
                            if cmd == "STOP" {
                                break;
                            } else if let Some(dev_id) = cmd.strip_prefix("REVOKE:") {
                                let _ = connect_host.revoke_device(dev_id.trim()).await;
                            } else if let Some(ips_raw) = cmd.strip_prefix("REFRESH_NET:") {
                                let ips: Vec<String> = ips_raw
                                    .split(',')
                                    .map(|s| s.trim().to_string())
                                    .filter(|s| !s.is_empty())
                                    .collect();
                                let _ = connect_host.refresh_network(if ips.is_empty() { None } else { Some(ips) }).await;
                            } else if cmd == "REFRESH_NET" {
                                let _ = connect_host.refresh_network(None).await;
                            }
                            let snap_now = connect_host.status_snapshot().await;
                            if let Some(st) = snap_now.status.as_ref()
                                && let Ok(s) = serde_json::to_string_pretty(st)
                            {
                                let _ = std::fs::write(&status_file, s);
                            }
                        }
                        let snap = connect_host.status_snapshot().await;
                        let audit = connect_host.get_audit().await;
                        let payload = serde_json::json!({
                            "status": snap.status,
                            "audit": audit,
                        });
                        if let Ok(s) = serde_json::to_string_pretty(&payload) {
                            let _ = std::fs::write(&audit_file, s);
                        }
                    }
                }
            }
            connect_host.stop_host().await;
        });
        return;
    }

    let runtime_state = AppRuntimeState {
        selected_audio_paths: Mutex::new(initial_selected),
        pending_external_files: Mutex::new(flags.external_files.clone()),
        profile: profile.clone(),
        engine: Mutex::new(engine),
        storage: storage_db,
        queue: queue_authority,
        session: session_store,
        scan_jobs: m04::ScanJobs::default(),
        m00_backup_path,
        smtc: smtc_slot.clone(),
        telemetry_channels,
        user_telemetry_wanted: Mutex::new(true),
        waveform_jobs: m03::WaveformJobs::default(),
        analyze_jobs: m03::AnalyzeJobs::default(),
        shortcuts_registered: Mutex::new(Vec::new()),
        tray_ready: Mutex::new(false),
        default_fixtures_dir: default_fixtures_dir.clone(),
        m02_fixtures_dir,
        connect_host: connect_host.clone(),
        startup_url_query: flags.url_query.clone(),
        experimental_gates: Mutex::new(commands::ExperimentalGatesState {
            moments_mvp: env::var("NOT_ENABLE_MOMENTS_MVP").is_ok_and(|v| v == "1"),
            adaptive_library_mvp: env::var("NOT_ENABLE_ADAPTIVE_LIBRARY_MVP").is_ok_and(|v| v == "1"),
        }),
    };

    if flags.auto_start_host {
        let ch = connect_host.clone();
        let port = flags.host_port;
        let fixtures_only = flags.host_fixtures_only;
        tauri::async_runtime::spawn(async move {
            let _ = ch.start_host(port, None, Some(true), fixtures_only).await;
        });
    }

    let smoke_mode = flags.smoke;
    let smoke_hold_ms = flags.smoke_hold_ms;
    let cli_viewport = flags.viewport;
    let cli_fullscreen = flags.fullscreen;
    let _cli_url_query = flags.url_query;
    let cli_open_mini = flags.open_mini;

    let builder = tauri::Builder::default()
        .manage(runtime_state)
        .register_uri_scheme_protocol("lossless-media", |ctx, request| {
            let uri = request.uri();
            let raw_host = uri.host().unwrap_or("");
            let raw_path = uri.path().trim_start_matches('/');
            let (host, path) = if raw_host == "localhost" || raw_host == "lossless-media.localhost" || raw_host.is_empty() {
                let mut parts = raw_path.splitn(2, '/');
                (parts.next().unwrap_or(""), parts.next().unwrap_or(""))
            } else {
                (raw_host, raw_path)
            };
            let resp = |status: u16, mime: &str, body: Vec<u8>| {
                tauri::http::Response::builder()
                    .status(status)
                    .header("Content-Type", mime)
                    .header("Access-Control-Allow-Origin", "*")
                    .body(body)
                    .unwrap()
            };
            if path.contains("..") || path.contains('\\') || path.contains('\0') {
                return resp(403, "text/plain", b"FORBIDDEN".to_vec());
            }
            let state = ctx.app_handle().state::<AppRuntimeState>();
            match host {
                "artwork" => {
                    let id = path.split('/').next().unwrap_or("").to_ascii_lowercase();
                    let custom = state
                        .profile
                        .data_dir
                        .join("media")
                        .join("artwork")
                        .join(format!("{id}.img"));
                    if custom.is_file()
                        && let Ok(bytes) = std::fs::read(&custom)
                    {
                        return resp(200, "image/jpeg", bytes);
                    }
                    if let Ok(resolved) = not_storage::identity::resolve_track_source(&state.storage, &id)
                        && let Some(file_path) = resolved.local_path
                        && let Some((bytes, mime)) =
                            not_storage::metadata::extract_track_artwork_bytes(std::path::Path::new(&file_path))
                    {
                        return resp(200, &mime, bytes);
                    }
                    const FALLBACK_ARTWORK_SVG: &[u8] = br##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1E1B2E"/><stop offset="100%" stop-color="#0E1016"/></linearGradient></defs><rect width="256" height="256" rx="24" fill="url(#g)"/><circle cx="128" cy="128" r="82" fill="#171923" stroke="#8B5CF6" stroke-opacity="0.35" stroke-width="2"/><circle cx="128" cy="128" r="56" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.5"/><circle cx="128" cy="128" r="24" fill="#8B5CF6"/><circle cx="128" cy="128" r="6" fill="#0E1016"/></svg>"##;
                    resp(200, "image/svg+xml", FALLBACK_ARTWORK_SVG.to_vec())
                }
                "profile" => {
                    let sub = path.split('/').next().unwrap_or("");
                    let target = match sub {
                        "avatar" => Some(state.profile.data_dir.join("media").join("profile").join("avatar.bin")),
                        "background" => Some(state.profile.data_dir.join("media").join("profile").join("background.bin")),
                        _ => None,
                    };
                    if let Some(p) = target
                        && p.is_file()
                        && let Ok(bytes) = std::fs::read(&p)
                    {
                        return resp(200, "application/octet-stream", bytes);
                    }
                    resp(404, "text/plain", b"NOT_FOUND".to_vec())
                }
                _ => resp(403, "text/plain", b"FORBIDDEN".to_vec()),
            }
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.unminimize();
                let _ = win.set_focus();
            }
            let mut opened = Vec::new();
            let state = app.state::<AppRuntimeState>();
            for arg in argv.iter().skip(1) {
                if !arg.starts_with("--")
                    && let Ok(clean) = commands::validate_audio_path(arg)
                {
                    state.selected_audio_paths.lock().unwrap().insert(PathBuf::from(&clean));
                    opened.push(clean);
                }
            }
            if !opened.is_empty() {
                state.pending_external_files.lock().unwrap().extend(opened.clone());
                let _ = app.emit("shell:external-files", &opened);
            }
            let _ = app.emit(
                "shell:single-instance",
                serde_json::json!({ "argv": argv, "cwd": cwd }),
            );
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        let key = shortcut.to_string();
                        let state = app.state::<AppRuntimeState>();
                        if key.contains("MediaPlayPause") {
                            let engine = state.engine.lock().unwrap();
                            if let Ok(snap) = engine.snapshot() {
                                if snap.state == not_windows_audio::PlaybackState::Playing {
                                    let _ = engine.pause();
                                } else {
                                    let _ = engine.resume();
                                }
                            }
                        } else if key.contains("MediaTrackNext") {
                            if state.queue.lock().unwrap().snapshot().current.is_some() {
                                let _ = m04::advance_queue_and_play(app, false);
                            } else {
                                let _ = state.engine.lock().unwrap().next();
                            }
                        } else if key.contains("MediaTrackPrevious") {
                            if state.queue.lock().unwrap().snapshot().current.is_some() {
                                let _ = m04::previous_queue_and_play(app);
                            } else {
                                let _ = state.engine.lock().unwrap().previous();
                            }
                        }
                        let _ = app.emit("shell:media-shortcut", key);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            *app_handle_slot.lock().unwrap() = Some(app.handle().clone());
            app.state::<AppRuntimeState>()
                .connect_host
                .attach_app_handle(app.handle().clone());

            if let Some(main_win) = app.get_webview_window("main") {
                if let Some((w, h)) = cli_viewport {
                    let _ = main_win.set_size(tauri::LogicalSize::new(w, h));
                }
                if cli_fullscreen {
                    let _ = main_win.set_fullscreen(true);
                }
                if let Ok(hwnd) = main_win.hwnd() {
                    let controller = smtc::SmtcController::attach(app.handle(), hwnd.0 as isize);
                    let _ = smtc_slot.set(controller);
                }
            }
            if let Some(mini_mode) = cli_open_mini {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(std::time::Duration::from_millis(350)).await;
                    let _ = m03::mini_player_open(handle, Some(mini_mode), Some(true));
                });
            }

            // 1. Tray Integration
            if let Ok(show_i) = MenuItem::with_id(app, "tray_show", "Show / Hide NỐT POC", true, None::<&str>)
                && let Ok(pp_i) = MenuItem::with_id(app, "tray_play_pause", "Play / Pause", true, None::<&str>)
                && let Ok(next_i) = MenuItem::with_id(app, "tray_next", "Next Track", true, None::<&str>)
                && let Ok(quit_i) = MenuItem::with_id(app, "tray_quit", "Quit", true, None::<&str>)
                && let Ok(menu) = Menu::with_items(app, &[&show_i, &pp_i, &next_i, &quit_i])
            {
                let mut tb = TrayIconBuilder::with_id("not-m03-tray")
                    .menu(&menu)
                    .tooltip("NỐT 2.0 M03 Native Reference");
                if let Some(icon) = app.default_window_icon().cloned() {
                    tb = tb.icon(icon);
                }
                if tb
                    .on_menu_event(|app, event| {
                        let id = event.id.as_ref();
                        let _ = app.emit("shell:tray-action", id);
                        match id {
                            "tray_show" => {
                                if let Some(w) = app.get_webview_window("main") {
                                    if w.is_visible().unwrap_or(true) {
                                        let _ = w.hide();
                                    } else {
                                        let _ = w.show();
                                        let _ = w.set_focus();
                                    }
                                }
                            }
                            "tray_play_pause" => {
                                let state = app.state::<AppRuntimeState>();
                                let engine = state.engine.lock().unwrap();
                                if let Ok(s) = engine.snapshot() {
                                    if s.state == not_windows_audio::PlaybackState::Playing {
                                        let _ = engine.pause();
                                    } else {
                                        let _ = engine.resume();
                                    }
                                }
                            }
                            "tray_next" => {
                                let state = app.state::<AppRuntimeState>();
                                let _ = state.engine.lock().unwrap().next();
                            }
                            "tray_quit" => {
                                app.exit(0);
                            }
                            _ => {}
                        }
                    })
                    .build(app)
                    .is_ok()
                {
                    *app.state::<AppRuntimeState>().tray_ready.lock().unwrap() = true;
                }
            }

            // 2. Media global shortcuts (best-effort non-fatal if held by another app)
            let mut reg = Vec::new();
            for key in ["MediaPlayPause", "MediaTrackNext", "MediaTrackPrevious"] {
                if app.global_shortcut().register(key).is_ok() {
                    reg.push(key.to_string());
                }
            }
            *app.state::<AppRuntimeState>()
                .shortcuts_registered
                .lock()
                .unwrap() = reg;

            // 4. Optional smoke mode: emit deterministic readiness JSON and exit after hold_ms
            if smoke_mode {
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    // Wait briefly for WebView2 initial navigation/render settle
                    tokio::time::sleep(std::time::Duration::from_millis(120)).await;
                    let startup_ms = boot_started.elapsed().as_secs_f64() * 1000.0;
                    let devices = handle
                        .state::<AppRuntimeState>()
                        .engine
                        .lock()
                        .unwrap()
                        .list_devices()
                        .map(|d| d.len())
                        .unwrap_or(0);
                    let report = serde_json::json!({
                        "status": "NOT_M03_TAURI_SMOKE_OK",
                        "startupMs": startup_ms,
                        "identifier": isolation::POC_APP_IDENTIFIER,
                        "profileRoot": handle.state::<AppRuntimeState>().profile.root_dir,
                        "electronPresent": false,
                        "nodeRuntimePresent": false,
                        "napiPresent": false,
                        "wasapiDeviceCount": devices,
                        "trayReady": *handle.state::<AppRuntimeState>().tray_ready.lock().unwrap(),
                        "smtcReady": handle.state::<AppRuntimeState>().smtc.get().is_some_and(|s| s.is_ready()),
                    });
                    println!("NOT_M03_TAURI_SMOKE_OK {}", report);
                    if smoke_hold_ms > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(smoke_hold_ms)).await;
                    }
                    handle.exit(0);
                });
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                let state = window.state::<AppRuntimeState>();
                state.telemetry_channels.lock().unwrap().remove(window.label());
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_startup_url_query,
            commands::get_shell_info,
            commands::window_action,
            commands::shutdown_app,
            commands::list_fixture_files,
            commands::pick_audio_path,
            commands::audio_list_devices,
            commands::audio_get_snapshot,
            commands::audio_load_queue,
            commands::audio_play,
            commands::audio_pause,
            commands::audio_resume,
            commands::audio_stop,
            commands::audio_seek,
            commands::audio_next,
            commands::audio_previous,
            commands::audio_set_volume,
            commands::audio_set_output_config,
            commands::audio_set_telemetry_enabled,
            commands::audio_subscribe_telemetry,
            commands::audio_unsubscribe_telemetry,
            commands::audio_verify_reference,
            commands::audio_get_waveform,
            commands::security_probe_isolation_guard,
            commands::get_experimental_gates,
            commands::set_experimental_gates,
            commands::moments_list,
            commands::moments_create,
            commands::moments_update,
            commands::moments_delete,
            commands::resolve_track_content_hash,
            m03::audio_transport,
            m03::audio_list_eq_presets,
            m03::audio_set_eq_enabled,
            m03::audio_set_eq_slot,
            m03::audio_apply_eq_preset,
            m03::audio_set_dsp_state,
            m03::audio_set_fade,
            m03::audio_set_replay_gain,
            m03::audio_set_repeat_mode,
            m03::audio_set_sleep_timer,
            m03::audio_set_resource_mode,
            m03::audio_get_signal_path,
            m03::audio_get_waveform_cancellable,
            m03::audio_cancel_waveform,
            m03::audio_analyze_spectrum,
            m03::audio_cancel_analyze,
            m03::mini_player_get_state,
            m03::mini_player_open,
            m03::mini_player_close,
            m03::mini_player_set_mode,
            m03::mini_player_set_always_on_top,
            m03::mini_player_focus_main,
            m03::mini_player_publish_state,
            m03::mini_player_dispatch_action,
            m03::shell_set_window_theme,
            m03::system_get_appearance,
            m03::shell_get_preferences,
            m03::shell_save_preferences,
            m03::shell_consume_external_files,
            m03::feature_get_domain_status,
            m03::feature_assert_not_frozen,
            m03::shell_report_render_ready,
            m03::security_probe_audio_path,
            m04::library_migrate_m00_clone,
            m04::library_get_summary,
            m04::library_query_tracks,
            m04::library_query_albums,
            m04::library_get_album_tracks,
            m04::library_query_artists,
            m04::library_get_artist_tracks,
            m04::library_list_roots,
            m04::library_add_root,
            m04::library_scan_root,
            m04::library_cancel_scan,
            m04::library_remove_root,
            m04::library_remove_tracks,
            m04::library_relink_track,
            m04::library_update_metadata_override,
            m04::library_restore_metadata_original,
            m04::library_resolve_source,
            m04::library_find_exact_copies,
            m04::playlists_list,
            m04::playlists_create,
            m04::playlists_rename,
            m04::playlists_delete,
            m04::playlists_add_tracks,
            m04::playlists_reorder,
            m04::favorites_list,
            m04::favorites_toggle,
            m04::history_record_session,
            m04::history_list_recent,
            m04::queue_get_state,
            m04::queue_play_context,
            m04::queue_enqueue_play_next,
            m04::queue_enqueue_manual,
            m04::queue_remove_upcoming,
            m04::queue_reorder_upcoming,
            m04::queue_clear_upcoming,
            m04::queue_set_shuffle,
            m04::queue_set_repeat_mode,
            m04::queue_next,
            m04::queue_previous,
            m04::session_load,
            m04::session_save,
            m04::backup_create_isolated,
            m04::backup_verify,
            m04::backup_restore_isolated,
            m04::library_get_full_snapshot,
            m04::library_get_track_lyrics,
            m04::library_save_custom_lyrics,
            m04::library_remove_custom_lyrics,
            m04::lyrics_import_file,
            m04::artwork_import_custom,
            m04::artwork_remove_custom,
            m04::playlists_update,
            m04::playlists_remove_entries,
            m04::statistics_get,
            m04::profile_get,
            m04::profile_update_display_name,
            m04::profile_import_media,
            m04::profile_remove_media,
            m04::preferences_get,
            m04::preferences_update,
            m04::shell_open_folder_picker,
            m04::shell_open_files_picker,
            m04::shell_show_in_folder,
            m05::connect_host_get_status,
            m05::connect_host_start,
            m05::connect_host_stop,
            m05::connect_host_regenerate_invite,
            m05::connect_host_set_pairing_mode,
            m05::connect_host_approve_enrollment,
            m05::connect_host_reject_enrollment,
            m05::connect_host_revoke_device,
            m05::connect_host_get_audit,
            m05::connect_host_refresh_network,
            m05::connect_host_revoke_invitation,
            m05::connect_host_disconnect_device,
        ])
        .build(tauri::generate_context!())
        .expect("error while building NỐT 2.0 M05 Ecosystem Reference");

    builder.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<AppRuntimeState>();
            tauri::async_runtime::block_on(state.connect_host.stop_host());
            state.engine.lock().unwrap().shutdown();
            let _ = state.telemetry_channels.lock().unwrap().clear();
        }
    });
}
