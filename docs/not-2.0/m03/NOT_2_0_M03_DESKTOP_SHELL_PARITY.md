# NỐT 2.0 — M03 Desktop Shell Parity (`NOT_2_0_M03_DESKTOP_SHELL_PARITY.md`)

- **Checkpoint:** `M03-R08` (`tauri-m03/src-tauri/src/{lib.rs,commands.rs,m03.rs,smtc.rs}`)

## 1. Electron Shell Features Replaced by Tauri 2 + Rust

| Capability | M03 Implementation | Status |
|---|---|---|
| **Window Lifecycle** | Startup, minimize, maximize, restore, fullscreen, resize (`960×640` min), clean `RunEvent::Exit` engine shutdown | **PASS** |
| **Single-Instance & File Open** | `tauri-plugin-single-instance` forwards CLI audio paths to `main`, focuses window, emits `shell:external-files` | **PASS** |
| **System Tray** | `TrayIconBuilder` (`not-m03-tray`) with Show/Hide, Play/Pause, Next Track, Quit | **PASS** |
| **Native File & Folder Picker** | `tauri-plugin-dialog` (`pick_audio_path`) with extension + `assert_path_isolated` + `selected_audio_paths` allowlist | **PASS** |
| **Global Media Shortcuts** | `tauri-plugin-global-shortcut` (`MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`) routed to single `PlaybackEngine` | **PASS** |
| **Windows SMTC Integration** | `smtc.rs` (`ISystemMediaTransportControlsInterop::GetForWindow` on `main` HWND) updates `PlaybackStatus` & `MusicProperties` (`Title`, `Artist`, `AlbumTitle`) and routes SMTC button events to the same `PlaybackEngine` | **PASS** (zero duplicate session) |
| **OS Theme Sync & Shell Prefs** | `system_get_appearance` reads `HKCU\...\Personalize\AppsUseLightTheme`; `shell_get/save_preferences` persists inside `%LOCALAPPDATA%\NOT-2.0-M03\config\shell-state.json` | **PASS** |
| **NỐT Mini Secondary Window** | `WebviewWindowBuilder` (`mini-player`, `index.html?view=mini`) rendering `DesktopMiniPlayerApp` in `standard` (`364×136`) and `compact` (`260×60`), frameless, always-on-top pin, dragging, single-engine sync | **PASS** |
| **Zero Residual Processes** | Verified `0` leftover `not-2-m03-native.exe` processes after exit | **PASS** |
