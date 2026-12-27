//! Windows System Media Transport Controls (SMTC) integration bound to the single
//! `PlaybackEngine` authority. Zero duplicate media sessions.

use std::sync::{Arc, Mutex};

use not_windows_audio::{PlaybackEngine, PlaybackSnapshot, PlaybackState};
use tauri::{AppHandle, Emitter, Manager};
use windows::{
    Foundation::TypedEventHandler,
    Media::{
        MediaPlaybackStatus, MediaPlaybackType, SystemMediaTransportControls,
        SystemMediaTransportControlsButton, SystemMediaTransportControlsButtonPressedEventArgs,
    },
    Win32::{
        Foundation::HWND,
        System::WinRT::ISystemMediaTransportControlsInterop,
    },
    core::HSTRING,
};

use crate::commands::AppRuntimeState;

pub struct SmtcController {
    controls: Option<SystemMediaTransportControls>,
    last_track_key: Mutex<Option<String>>,
}

// `SystemMediaTransportControls` is an agile WinRT COM object safe to call across MTA/STA via WinRT proxy.
unsafe impl Send for SmtcController {}
unsafe impl Sync for SmtcController {}

impl SmtcController {
    pub fn disabled() -> Self {
        Self {
            controls: None,
            last_track_key: Mutex::new(None),
        }
    }

    pub fn is_ready(&self) -> bool {
        self.controls.is_some()
    }

    /// Binds SMTC to the main Tauri window HWND (best-effort non-fatal if OS/headless rejects).
    pub fn attach(app: &AppHandle, hwnd_raw: isize) -> Arc<Self> {
        if hwnd_raw == 0 {
            return Arc::new(Self::disabled());
        }
        let Ok(interop) = windows::core::factory::<
            SystemMediaTransportControls,
            ISystemMediaTransportControlsInterop,
        >() else {
            return Arc::new(Self::disabled());
        };
        let hwnd = HWND(hwnd_raw as *mut core::ffi::c_void);
        let controls: SystemMediaTransportControls =
            match unsafe { interop.GetForWindow(hwnd) } {
                Ok(c) => c,
                Err(_) => return Arc::new(Self::disabled()),
            };

        let _ = controls.SetIsEnabled(true);
        let _ = controls.SetIsPlayEnabled(true);
        let _ = controls.SetIsPauseEnabled(true);
        let _ = controls.SetIsNextEnabled(true);
        let _ = controls.SetIsPreviousEnabled(true);
        let _ = controls.SetIsStopEnabled(true);
        let _ = controls.SetPlaybackStatus(MediaPlaybackStatus::Stopped);

        let app_handle = app.clone();
        let handler = TypedEventHandler::<
            SystemMediaTransportControls,
            SystemMediaTransportControlsButtonPressedEventArgs,
        >::new(move |_sender, args| {
            let Some(args) = args.as_ref() else {
                return Ok(());
            };
            let Ok(button) = args.Button() else {
                return Ok(());
            };
            let state = app_handle.state::<AppRuntimeState>();
            let has_queue_track = state.queue.lock().unwrap().snapshot().current.is_some();
            if button == SystemMediaTransportControlsButton::Next && has_queue_track {
                let _ = crate::m04::advance_queue_and_play(&app_handle, false);
            } else if button == SystemMediaTransportControlsButton::Previous && has_queue_track {
                let _ = crate::m04::previous_queue_and_play(&app_handle);
            } else {
                let engine: &Mutex<PlaybackEngine> = &state.engine;
                if let Ok(guard) = engine.lock() {
                    if button == SystemMediaTransportControlsButton::Play {
                        let _ = guard.resume().or_else(|_| guard.play());
                    } else if button == SystemMediaTransportControlsButton::Pause {
                        let _ = guard.pause();
                    } else if button == SystemMediaTransportControlsButton::Stop {
                        let _ = guard.stop();
                    } else if button == SystemMediaTransportControlsButton::Next {
                        let _ = guard.next();
                    } else if button == SystemMediaTransportControlsButton::Previous {
                        let _ = guard.previous();
                    }
                }
            }
            let _ = app_handle.emit("shell:smtc-button", format!("{button:?}"));
            Ok(())
        });

        let _ = controls.ButtonPressed(&handler);

        Arc::new(Self {
            controls: Some(controls),
            last_track_key: Mutex::new(None),
        })
    }

    pub fn update_from_snapshot(&self, snap: &PlaybackSnapshot) {
        let Some(controls) = self.controls.as_ref() else {
            return;
        };

        let status = match snap.state {
            PlaybackState::Playing => MediaPlaybackStatus::Playing,
            PlaybackState::Paused => MediaPlaybackStatus::Paused,
            PlaybackState::Idle | PlaybackState::Ended | PlaybackState::Error => {
                MediaPlaybackStatus::Stopped
            }
        };
        let _ = controls.SetPlaybackStatus(status);

        let title = snap
            .current_item_title()
            .unwrap_or_else(|| fallback_name(snap.track_path.as_deref()));
        let artist = snap
            .current_item
            .as_ref()
            .and_then(|item| item.artist.clone())
            .unwrap_or_else(|| "NỐT 2.0 Native Audio".to_string());
        let album = snap
            .current_item
            .as_ref()
            .and_then(|item| item.album.clone())
            .unwrap_or_default();

        let track_key = format!(
            "{}|{}|{}|{}",
            snap.track_id.as_deref().unwrap_or(""),
            title,
            artist,
            album
        );
        {
            let mut last = self.last_track_key.lock().unwrap();
            if last.as_deref() == Some(track_key.as_str()) {
                return;
            }
            *last = Some(track_key);
        }

        if let Ok(updater) = controls.DisplayUpdater() {
            let _ = updater.SetType(MediaPlaybackType::Music);
            if let Ok(music) = updater.MusicProperties() {
                let _ = music.SetTitle(&HSTRING::from(title));
                let _ = music.SetArtist(&HSTRING::from(artist));
                let _ = music.SetAlbumTitle(&HSTRING::from(album));
            }
            let _ = updater.Update();
        }
    }
}

trait SnapshotTitleExt {
    fn current_item_title(&self) -> Option<String>;
}

impl SnapshotTitleExt for PlaybackSnapshot {
    fn current_item_title(&self) -> Option<String> {
        self.current_item
            .as_ref()
            .and_then(|item| item.title.clone())
            .filter(|s| !s.trim().is_empty())
    }
}

fn fallback_name(path: Option<&str>) -> String {
    let Some(p) = path else {
        return "NỐT 2.0".to_string();
    };
    std::path::Path::new(p)
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("NỐT 2.0")
        .to_string()
}
