pub mod commands;
pub mod host_poc;
pub mod isolation;
pub mod sqlite_poc;

use std::{
    env,
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Instant,
};

use not_windows_audio::{PlaybackEngine, TelemetryFrame};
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
    start_host_port: Option<u16>,
    invite_out: Option<PathBuf>,
    headless_host_only: bool,
}

fn parse_cli_flags() -> CliFlags {
    let args: Vec<String> = env::args().collect();
    let mut flags = CliFlags {
        smoke: env::var("NOT_M02_SMOKE").is_ok_and(|v| v == "1"),
        smoke_hold_ms: 0,
        data_dir: None,
        fixtures_dir: None,
        start_host_port: None,
        invite_out: None,
        headless_host_only: false,
    };
    for arg in args.iter().skip(1) {
        if arg == "--smoke" {
            flags.smoke = true;
        } else if arg == "--headless-host" {
            flags.headless_host_only = true;
        } else if let Some(v) = arg.strip_prefix("--smoke-hold-ms=") {
            flags.smoke_hold_ms = v.parse().unwrap_or(0);
        } else if let Some(v) = arg.strip_prefix("--data-dir=") {
            flags.data_dir = Some(PathBuf::from(v));
        } else if let Some(v) = arg.strip_prefix("--fixtures-dir=") {
            flags.fixtures_dir = Some(PathBuf::from(v));
        } else if let Some(v) = arg.strip_prefix("--start-host-port=") {
            flags.start_host_port = v.parse().ok();
        } else if let Some(v) = arg.strip_prefix("--invite-out=") {
            flags.invite_out = Some(PathBuf::from(v));
        }
    }
    flags
}

fn find_repo_root() -> Option<PathBuf> {
    let mut cur = env::current_exe().ok()?.parent()?.to_path_buf();
    for _ in 0..8 {
        if cur.join("qa").join("fixtures").join("not-2.0-m02-audio").exists() {
            return Some(cur);
        }
        if !cur.pop() {
            break;
        }
    }
    let cwd = env::current_dir().ok()?;
    let mut cur = cwd;
    for _ in 0..5 {
        if cur.join("qa").join("fixtures").join("not-2.0-m02-audio").exists() {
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
            .map(|r| r.join("qa").join("fixtures").join("not-2.0-m02-audio"))
            .unwrap_or_else(|| profile.data_dir.join("fixtures"))
    });
    let default_m00_clone_db = repo_root
        .as_ref()
        .map(|r| r.join("backups").join("m00-consistent-backup-20261226").join("library.db"))
        .unwrap_or_else(|| profile.db_dir.join("m00-clone.db"));

    // Optional headless Rust Host mode (pure packaged Rust binary without WebView2 for automated Android E2E)
    if flags.headless_host_only {
        let port = flags.start_host_port.unwrap_or(48620);
        let rt = tokio::runtime::Builder::new_multi_thread()
            .enable_all()
            .build()
            .expect("tokio runtime");
        rt.block_on(async move {
            let mut server =
                host_poc::HostPocServer::start(&profile.data_dir, &default_fixtures_dir, port)
                    .await
                    .expect("start headless rust host");
            let (_code, _payload) = server.create_invite();
            let status = server.status();
            let status_json = serde_json::to_string_pretty(&status).unwrap();
            if let Some(out) = &flags.invite_out {
                let _ = std::fs::write(out, &status_json);
            }
            println!("NOT_M02_RUST_HOST_READY {}", serde_json::to_string(&status).unwrap());

            // Poll stdin or control file for revoke / audit dump / shutdown commands
            let control_file = profile.data_dir.join("host-control.cmd");
            let audit_file = profile.data_dir.join("host-audit.json");
            let _ = std::fs::remove_file(&control_file);
            loop {
                tokio::time::sleep(std::time::Duration::from_millis(200)).await;
                let _ = std::fs::write(
                    &audit_file,
                    serde_json::to_string_pretty(&serde_json::json!({
                        "status": server.status(),
                        "audit": server.audit_log(),
                    }))
                    .unwrap_or_default(),
                );
                if let Ok(cmd) = std::fs::read_to_string(&control_file) {
                    let _ = std::fs::remove_file(&control_file);
                    let line = cmd.trim();
                    if line == "STOP" {
                        server.stop();
                        break;
                    } else if let Some(dev_id) = line.strip_prefix("REVOKE:") {
                        let _ = server.revoke_device(dev_id.trim());
                    } else if line == "NEW_INVITE" {
                        let _ = server.create_invite();
                        if let Some(out) = &flags.invite_out {
                            let _ = std::fs::write(
                                out,
                                serde_json::to_string_pretty(&server.status()).unwrap_or_default(),
                            );
                        }
                    }
                }
            }
        });
        return;
    }

    let telemetry_channel: Arc<Mutex<Option<Channel<TelemetryFrame>>>> = Arc::new(Mutex::new(None));
    let telemetry_channel_cb = Arc::clone(&telemetry_channel);
    let app_handle_slot: Arc<Mutex<Option<tauri::AppHandle>>> = Arc::new(Mutex::new(None));
    let app_handle_for_events = Arc::clone(&app_handle_slot);

    let engine = PlaybackEngine::spawn(
        Some(Arc::new(move |ev| {
            if let Some(handle) = app_handle_for_events.lock().unwrap().as_ref() {
                let _ = handle.emit("playback:event", &ev);
            }
        })),
        Some(Arc::new(move |frame| {
            if let Some(ch) = telemetry_channel_cb.lock().unwrap().as_ref() {
                let _ = ch.send(frame);
            }
        })),
    )
    .expect("spawn native Rust PlaybackEngine");

    let runtime_state = AppRuntimeState {
        profile: profile.clone(),
        engine: Mutex::new(engine),
        telemetry_channel,
        host: tokio::sync::Mutex::new(None),
        shortcuts_registered: Mutex::new(Vec::new()),
        tray_ready: Mutex::new(false),
        default_fixtures_dir: default_fixtures_dir.clone(),
        default_m00_clone_db: default_m00_clone_db.clone(),
    };

    let smoke_mode = flags.smoke;
    let smoke_hold_ms = flags.smoke_hold_ms;
    let start_host_port = flags.start_host_port;
    let invite_out = flags.invite_out.clone();

    let builder = tauri::Builder::default()
        .manage(runtime_state)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.unminimize();
                let _ = win.set_focus();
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
                            let _ = state.engine.lock().unwrap().next();
                        } else if key.contains("MediaTrackPrevious") {
                            let _ = state.engine.lock().unwrap().previous();
                        }
                        let _ = app.emit("shell:media-shortcut", key);
                    }
                })
                .build(),
        )
        .setup(move |app| {
            *app_handle_slot.lock().unwrap() = Some(app.handle().clone());

            // 1. Tray Integration
            if let Ok(show_i) = MenuItem::with_id(app, "tray_show", "Show / Hide NỐT POC", true, None::<&str>)
                && let Ok(pp_i) = MenuItem::with_id(app, "tray_play_pause", "Play / Pause", true, None::<&str>)
                && let Ok(next_i) = MenuItem::with_id(app, "tray_next", "Next Track", true, None::<&str>)
                && let Ok(quit_i) = MenuItem::with_id(app, "tray_quit", "Quit", true, None::<&str>)
                && let Ok(menu) = Menu::with_items(app, &[&show_i, &pp_i, &next_i, &quit_i])
            {
                let mut tb = TrayIconBuilder::with_id("not-m02-tray")
                    .menu(&menu)
                    .tooltip("NỐT 2.0 M02 Tauri POC");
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

            // 3. Optional auto-start embedded Rust Host POC
            if let Some(port) = start_host_port {
                let handle = app.handle().clone();
                let data_dir = profile.data_dir.clone();
                let fdir = default_fixtures_dir.clone();
                let out_file = invite_out.clone();
                tauri::async_runtime::spawn(async move {
                    if let Ok(server) = host_poc::HostPocServer::start(&data_dir, &fdir, port).await {
                        let _ = server.create_invite();
                        let status = server.status();
                        if let Some(path) = out_file {
                            let _ = std::fs::write(
                                path,
                                serde_json::to_string_pretty(&status).unwrap_or_default(),
                            );
                        }
                        let state = handle.state::<AppRuntimeState>();
                        *state.host.lock().await = Some(server);
                    }
                });
            }

            // 4. Optional smoke mode: emit deterministic readiness JSON and exit after hold_ms
            if smoke_mode {
                let handle = app.handle().clone();
                let db_path = default_m00_clone_db.clone();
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
                    let sqlite_tracks = if db_path.exists() {
                        sqlite_poc::inspect_readonly(&db_path)
                            .map(|r| r.counts.tracks)
                            .unwrap_or(-1)
                    } else {
                        -1
                    };
                    let report = serde_json::json!({
                        "status": "NOT_M02_TAURI_SMOKE_OK",
                        "startupMs": startup_ms,
                        "identifier": isolation::POC_APP_IDENTIFIER,
                        "profileRoot": handle.state::<AppRuntimeState>().profile.root_dir,
                        "electronPresent": false,
                        "nodeRuntimePresent": false,
                        "napiPresent": false,
                        "wasapiDeviceCount": devices,
                        "sqliteCloneTracks": sqlite_tracks,
                        "trayReady": *handle.state::<AppRuntimeState>().tray_ready.lock().unwrap(),
                    });
                    println!("NOT_M02_TAURI_SMOKE_OK {}", report);
                    if smoke_hold_ms > 0 {
                        tokio::time::sleep(std::time::Duration::from_millis(smoke_hold_ms)).await;
                    }
                    handle.exit(0);
                });
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_shell_info,
            commands::window_action,
            commands::shutdown_app,
            commands::list_fixture_files,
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
            commands::sqlite_inspect_readonly,
            commands::sqlite_query_tracks,
            commands::sqlite_get_playlists,
            commands::sqlite_get_albums,
            commands::sqlite_get_artists,
            commands::sqlite_run_tx_poc,
            commands::host_start,
            commands::host_stop,
            commands::host_status,
            commands::host_create_invite,
            commands::host_revoke_device,
            commands::host_get_audit_log,
            commands::security_probe_isolation_guard,
        ])
        .build(tauri::generate_context!())
        .expect("error while building NỐT 2.0 M02 Tauri POC");

    builder.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let state = app_handle.state::<AppRuntimeState>();
            state.engine.lock().unwrap().shutdown();
            let _ = state.telemetry_channel.lock().unwrap().take();
            if let Ok(mut host) = state.host.try_lock()
                && let Some(mut srv) = host.take()
            {
                srv.stop();
            }
        }
    });
}
