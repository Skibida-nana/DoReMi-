use std::{
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};

use crate::{
    AudioError,
    dsp::{AudioDspInput, AudioVisualization},
    endpoint::{AudioEndpointInfo, EndpointMonitor},
    output::Mode,
    track::{AudioOutputInfo, AudioTrack, AudioTrackInfo},
};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaybackState {
    Idle,
    Playing,
    Paused,
    Ended,
    Error,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackSnapshot {
    pub generation: u64,
    pub state: PlaybackState,
    pub track_path: Option<String>,
    pub queue: Vec<String>,
    pub queue_index: Option<usize>,
    pub track_info: Option<AudioTrackInfo>,
    pub output_info: Option<AudioOutputInfo>,
    pub requested_mode: Mode,
    pub selected_device_id: Option<String>,
    pub allow_fallback: bool,
    pub pure_audio: bool,
    pub dsp_bypassed: bool,
    pub position_seconds: f64,
    pub duration_seconds: Option<f64>,
    pub volume: f64,
    pub muted: bool,
    pub telemetry_enabled: bool,
    pub buffering: bool,
    pub underruns: u64,
    pub last_error: Option<AudioError>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryFrame {
    pub generation: u64,
    pub sequence: u64,
    pub position_seconds: f64,
    pub duration_seconds: Option<f64>,
    pub codec: String,
    pub sample_rate_hz: u32,
    pub valid_bits: u32,
    pub channels: u32,
    pub output_mode: String,
    pub peak: f64,
    pub rms: f64,
    pub spectrum: Vec<f64>,
    pub buffering: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PlaybackEvent {
    StateChanged { snapshot: PlaybackSnapshot },
    TrackEnded { generation: u64, track_path: String },
    DeviceChanged { devices: Vec<AudioEndpointInfo> },
    Error { generation: u64, error: AudioError },
}

enum Cmd {
    LoadQueue {
        paths: Vec<String>,
        start_index: usize,
        autoplay: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Play {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Pause {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Resume {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Stop {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Seek {
        seconds: f64,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Next {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Previous {
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetVolume {
        volume: f64,
        muted: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetDsp {
        input: AudioDspInput,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetOutputConfig {
        mode: Mode,
        device_id: Option<String>,
        allow_fallback: bool,
        pure_audio: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetTelemetryEnabled {
        enabled: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    ListDevices {
        reply: mpsc::SyncSender<Result<Vec<AudioEndpointInfo>, AudioError>>,
    },
    Snapshot {
        reply: mpsc::SyncSender<PlaybackSnapshot>,
    },
    Shutdown,
}

pub type EventCallback = Arc<dyn Fn(PlaybackEvent) + Send + Sync>;
pub type TelemetryCallback = Arc<dyn Fn(TelemetryFrame) + Send + Sync>;

pub struct PlaybackEngine {
    tx: mpsc::SyncSender<Cmd>,
    alive: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

impl PlaybackEngine {
    pub fn spawn(
        on_event: Option<EventCallback>,
        on_telemetry: Option<TelemetryCallback>,
    ) -> Result<Self, AudioError> {
        let (tx, rx) = mpsc::sync_channel::<Cmd>(64);
        let alive = Arc::new(AtomicBool::new(true));
        let alive_worker = Arc::clone(&alive);

        let handle = thread::Builder::new()
            .name("not-audio-controller".into())
            .spawn(move || {
                let mut runner = Controller::new(on_event, on_telemetry);
                runner.run(rx);
                alive_worker.store(false, Ordering::Release);
            })
            .map_err(|err| {
                AudioError::new("ENGINE_START_FAILED", format!("Failed to spawn thread: {err}"))
            })?;

        Ok(Self {
            tx,
            alive,
            handle: Some(handle),
        })
    }

    pub fn is_alive(&self) -> bool {
        self.alive.load(Ordering::Acquire)
    }

    fn send_cmd<T>(
        &self,
        make: impl FnOnce(mpsc::SyncSender<Result<T, AudioError>>) -> Cmd,
    ) -> Result<T, AudioError> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.tx
            .send(make(reply_tx))
            .map_err(|_| AudioError::new("ENGINE_STOPPED", "Audio controller stopped"))?;
        reply_rx
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| AudioError::new("ENGINE_TIMEOUT", "Audio controller command timed out"))?
    }

    pub fn load_queue(
        &self,
        paths: Vec<String>,
        start_index: usize,
        autoplay: bool,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::LoadQueue {
            paths,
            start_index,
            autoplay,
            reply,
        })
    }

    pub fn play(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Play { reply })
    }

    pub fn pause(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Pause { reply })
    }

    pub fn resume(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Resume { reply })
    }

    pub fn stop(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Stop { reply })
    }

    pub fn seek(&self, seconds: f64) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Seek { seconds, reply })
    }

    pub fn next(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Next { reply })
    }

    pub fn previous(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Previous { reply })
    }

    pub fn set_volume(&self, volume: f64, muted: bool) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetVolume {
            volume,
            muted,
            reply,
        })
    }

    pub fn set_dsp(&self, input: AudioDspInput) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetDsp { input, reply })
    }

    pub fn set_output_config(
        &self,
        mode: Mode,
        device_id: Option<String>,
        allow_fallback: bool,
        pure_audio: bool,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetOutputConfig {
            mode,
            device_id,
            allow_fallback,
            pure_audio,
            reply,
        })
    }

    pub fn set_telemetry_enabled(&self, enabled: bool) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetTelemetryEnabled { enabled, reply })
    }

    pub fn list_devices(&self) -> Result<Vec<AudioEndpointInfo>, AudioError> {
        self.send_cmd(|reply| Cmd::ListDevices { reply })
    }

    pub fn snapshot(&self) -> Result<PlaybackSnapshot, AudioError> {
        let (reply_tx, reply_rx) = mpsc::sync_channel(1);
        self.tx
            .send(Cmd::Snapshot { reply: reply_tx })
            .map_err(|_| AudioError::new("ENGINE_STOPPED", "Audio controller stopped"))?;
        reply_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| AudioError::new("ENGINE_TIMEOUT", "Snapshot timed out"))
    }

    pub fn shutdown(&mut self) {
        let _ = self.tx.send(Cmd::Shutdown);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

impl Drop for PlaybackEngine {
    fn drop(&mut self) {
        self.shutdown();
    }
}

struct Controller {
    generation: u64,
    telemetry_seq: u64,
    state: PlaybackState,
    queue: Vec<String>,
    queue_index: Option<usize>,
    track: Option<AudioTrack>,
    track_info: Option<AudioTrackInfo>,
    output_info: Option<AudioOutputInfo>,
    requested_mode: Mode,
    selected_device_id: Option<String>,
    allow_fallback: bool,
    pure_audio: bool,
    volume: f64,
    muted: bool,
    telemetry_enabled: bool,
    position_seconds: f64,
    buffering: bool,
    underruns: u64,
    last_error: Option<AudioError>,
    monitor: Option<EndpointMonitor>,
    on_event: Option<EventCallback>,
    on_telemetry: Option<TelemetryCallback>,
}

impl Controller {
    fn new(on_event: Option<EventCallback>, on_telemetry: Option<TelemetryCallback>) -> Self {
        Self {
            generation: 0,
            telemetry_seq: 0,
            state: PlaybackState::Idle,
            queue: Vec::new(),
            queue_index: None,
            track: None,
            track_info: None,
            output_info: None,
            requested_mode: Mode::Shared,
            selected_device_id: None,
            allow_fallback: true,
            pure_audio: false,
            volume: 0.8,
            muted: false,
            telemetry_enabled: true,
            position_seconds: 0.0,
            buffering: false,
            underruns: 0,
            last_error: None,
            monitor: EndpointMonitor::new().ok(),
            on_event,
            on_telemetry,
        }
    }

    fn emit(&self, event: PlaybackEvent) {
        if let Some(cb) = &self.on_event {
            cb(event);
        }
    }

    fn current_path(&self) -> Option<String> {
        self.queue_index.and_then(|idx| self.queue.get(idx).cloned())
    }

    fn snapshot(&self) -> PlaybackSnapshot {
        PlaybackSnapshot {
            generation: self.generation,
            state: self.state,
            track_path: self.current_path(),
            queue: self.queue.clone(),
            queue_index: self.queue_index,
            track_info: self.track_info.clone(),
            output_info: self.output_info.clone(),
            requested_mode: self.requested_mode,
            selected_device_id: self.selected_device_id.clone(),
            allow_fallback: self.allow_fallback,
            pure_audio: self.pure_audio,
            dsp_bypassed: self.track.as_ref().map_or(true, AudioTrack::dsp_bypassed),
            position_seconds: self.position_seconds,
            duration_seconds: self.track_info.as_ref().and_then(|i| i.duration_seconds),
            volume: self.volume,
            muted: self.muted,
            telemetry_enabled: self.telemetry_enabled,
            buffering: self.buffering,
            underruns: self.underruns,
            last_error: self.last_error.clone(),
        }
    }

    fn open_index(&mut self, idx: usize, autoplay: bool) -> Result<PlaybackSnapshot, AudioError> {
        let Some(path) = self.queue.get(idx).cloned() else {
            return Err(AudioError::new("INVALID_REQUEST", "Queue index out of bounds"));
        };
        if let Some(mut old) = self.track.take() {
            old.close();
        }
        self.generation = self.generation.saturating_add(1);
        self.queue_index = Some(idx);
        self.position_seconds = 0.0;
        self.output_info = None;
        self.buffering = false;
        self.underruns = 0;

        let mut track = match AudioTrack::open(&path, self.generation) {
            Ok(t) => t,
            Err(err) => {
                self.state = PlaybackState::Error;
                self.track_info = None;
                self.last_error = Some(err.clone());
                self.emit(PlaybackEvent::Error {
                    generation: self.generation,
                    error: err.clone(),
                });
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: self.snapshot(),
                });
                return Err(err);
            }
        };

        let _ = track.set_volume(self.volume, self.muted, self.telemetry_enabled);
        self.track_info = Some(track.info());
        self.last_error = None;
        self.track = Some(track);

        if autoplay {
            self.start_playback()?;
        } else {
            self.state = PlaybackState::Paused;
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
        }
        Ok(self.snapshot())
    }

    fn start_playback(&mut self) -> Result<(), AudioError> {
        let track = self
            .track
            .as_mut()
            .ok_or_else(|| AudioError::new("INVALID_STATE", "No track loaded"))?;
        if track.is_playing() {
            return Ok(());
        }
        let info = track.play(
            self.requested_mode,
            self.selected_device_id.clone(),
            self.allow_fallback,
            self.pure_audio,
        )?;
        self.output_info = Some(info);
        self.state = PlaybackState::Playing;
        self.last_error = None;
        self.emit(PlaybackEvent::StateChanged {
            snapshot: self.snapshot(),
        });
        Ok(())
    }

    fn pause_playback(&mut self) -> Result<PlaybackSnapshot, AudioError> {
        if let Some(track) = &mut self.track {
            self.position_seconds = track.pause();
            self.state = PlaybackState::Paused;
            self.buffering = false;
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
        }
        Ok(self.snapshot())
    }

    fn stop_playback(&mut self) -> Result<PlaybackSnapshot, AudioError> {
        if let Some(mut track) = self.track.take() {
            track.close();
        }
        self.output_info = None;
        self.position_seconds = 0.0;
        self.buffering = false;
        self.state = PlaybackState::Idle;
        self.emit(PlaybackEvent::StateChanged {
            snapshot: self.snapshot(),
        });
        Ok(self.snapshot())
    }

    fn seek_to(&mut self, seconds: f64) -> Result<PlaybackSnapshot, AudioError> {
        let was_playing = self.state == PlaybackState::Playing;
        let track = self
            .track
            .as_mut()
            .ok_or_else(|| AudioError::new("INVALID_STATE", "No track loaded"))?;
        self.position_seconds = track.seek(seconds, 0)?;
        if was_playing {
            self.start_playback()?;
        } else {
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
        }
        Ok(self.snapshot())
    }

    fn run(&mut self, rx: mpsc::Receiver<Cmd>) {
        let mut last_telemetry = Instant::now();
        let mut last_device_check = Instant::now();

        loop {
            let timeout = if self.state == PlaybackState::Playing {
                Duration::from_millis(18)
            } else {
                Duration::from_millis(100)
            };

            match rx.recv_timeout(timeout) {
                Ok(Cmd::Shutdown) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                    if let Some(mut track) = self.track.take() {
                        track.close();
                    }
                    break;
                }
                Ok(cmd) => self.handle_cmd(cmd),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
            }

            // Pump active WASAPI playback ring & check end-of-track
            if self.state == PlaybackState::Playing {
                let tick_res = self.track.as_mut().map(AudioTrack::tick);
                match tick_res {
                    Some(Ok(tick)) => {
                        self.position_seconds = tick.position_seconds;
                        self.buffering = tick.buffering;
                        self.underruns = tick.underruns;

                        if tick.ended {
                            let ended_path = self.current_path().unwrap_or_default();
                            let ended_gen = self.generation;
                            self.emit(PlaybackEvent::TrackEnded {
                                generation: ended_gen,
                                track_path: ended_path,
                            });
                            if let Some(idx) = self.queue_index {
                                if idx + 1 < self.queue.len() {
                                    let _ = self.open_index(idx + 1, true);
                                } else {
                                    self.state = PlaybackState::Ended;
                                    self.emit(PlaybackEvent::StateChanged {
                                        snapshot: self.snapshot(),
                                    });
                                }
                            } else {
                                self.state = PlaybackState::Ended;
                                self.emit(PlaybackEvent::StateChanged {
                                    snapshot: self.snapshot(),
                                });
                            }
                        } else if self.telemetry_enabled
                            && last_telemetry.elapsed() >= Duration::from_millis(66)
                        {
                            last_telemetry = Instant::now();
                            self.emit_telemetry();
                        }
                    }
                    Some(Err(err)) => {
                        self.state = PlaybackState::Error;
                        self.last_error = Some(err.clone());
                        // Attempt graceful fallback to default device if endpoint invalidated
                        if err.code == "DEVICE_INVALIDATED" && self.selected_device_id.is_some() {
                            self.selected_device_id = None;
                            if self.start_playback().is_ok() {
                                continue;
                            }
                        }
                        self.emit(PlaybackEvent::Error {
                            generation: self.generation,
                            error: err,
                        });
                        self.emit(PlaybackEvent::StateChanged {
                            snapshot: self.snapshot(),
                        });
                    }
                    None => {
                        self.state = PlaybackState::Idle;
                    }
                }
            }

            // Periodic non-blocking audio endpoint hotplug check (every 500ms)
            if last_device_check.elapsed() >= Duration::from_millis(500) {
                last_device_check = Instant::now();
                if let Some(monitor) = &self.monitor
                    && monitor.changed()
                    && let Ok(devices) = monitor.list()
                {
                    self.emit(PlaybackEvent::DeviceChanged { devices });
                }
            }
        }
    }

    fn emit_telemetry(&mut self) {
        let Some(cb) = &self.on_telemetry else {
            return;
        };
        let (Some(track), Some(info)) = (&self.track, &self.track_info) else {
            return;
        };
        self.telemetry_seq = self.telemetry_seq.saturating_add(1);
        let viz: Option<AudioVisualization> = track.visualization();
        let (peak, rms, spectrum) = match viz {
            Some(v) => (v.peak, v.rms, v.spectrum),
            None => (0.0, 0.0, vec![0.0; 32]),
        };
        cb(TelemetryFrame {
            generation: self.generation,
            sequence: self.telemetry_seq,
            position_seconds: self.position_seconds,
            duration_seconds: info.duration_seconds,
            codec: info.codec.clone(),
            sample_rate_hz: info.sample_rate_hz,
            valid_bits: info.valid_bits,
            channels: info.channels,
            output_mode: self
                .output_info
                .as_ref()
                .map(|o| o.mode.clone())
                .unwrap_or_else(|| "shared".into()),
            peak,
            rms,
            spectrum,
            buffering: self.buffering,
        });
    }

    fn handle_cmd(&mut self, cmd: Cmd) {
        match cmd {
            Cmd::LoadQueue {
                paths,
                start_index,
                autoplay,
                reply,
            } => {
                if paths.is_empty() {
                    let _ = reply.send(Err(AudioError::new(
                        "INVALID_REQUEST",
                        "Queue cannot be empty",
                    )));
                    return;
                }
                self.queue = paths;
                let idx = start_index.min(self.queue.len() - 1);
                let _ = reply.send(self.open_index(idx, autoplay));
            }
            Cmd::Play { reply } => {
                let res = if self.track.is_some() {
                    self.start_playback().map(|_| self.snapshot())
                } else if let Some(idx) = self.queue_index {
                    self.open_index(idx, true)
                } else {
                    Err(AudioError::new("INVALID_STATE", "No track loaded"))
                };
                let _ = reply.send(res);
            }
            Cmd::Pause { reply } => {
                let _ = reply.send(self.pause_playback());
            }
            Cmd::Resume { reply } => {
                let res = self.start_playback().map(|_| self.snapshot());
                let _ = reply.send(res);
            }
            Cmd::Stop { reply } => {
                let _ = reply.send(self.stop_playback());
            }
            Cmd::Seek { seconds, reply } => {
                let _ = reply.send(self.seek_to(seconds));
            }
            Cmd::Next { reply } => {
                let res = match self.queue_index {
                    Some(idx) if idx + 1 < self.queue.len() => self.open_index(idx + 1, true),
                    _ => Err(AudioError::new("END_OF_QUEUE", "No next track in queue")),
                };
                let _ = reply.send(res);
            }
            Cmd::Previous { reply } => {
                let res = if self.position_seconds > 3.0 && self.track.is_some() {
                    self.seek_to(0.0)
                } else {
                    match self.queue_index {
                        Some(idx) if idx > 0 => self.open_index(idx - 1, true),
                        Some(0) => self.seek_to(0.0),
                        _ => Err(AudioError::new("START_OF_QUEUE", "No previous track")),
                    }
                };
                let _ = reply.send(res);
            }
            Cmd::SetVolume {
                volume,
                muted,
                reply,
            } => {
                if !volume.is_finite() || !(0.0..=1.0).contains(&volume) {
                    let _ = reply.send(Err(AudioError::new(
                        "INVALID_REQUEST",
                        "Volume must be between 0.0 and 1.0",
                    )));
                    return;
                }
                self.volume = volume;
                self.muted = muted;
                if let Some(track) = &mut self.track {
                    let _ = track.set_volume(self.volume, self.muted, self.telemetry_enabled);
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetDsp { input, reply } => {
                let res = if let Some(track) = &mut self.track {
                    track.set_dsp(input).map(|_| self.snapshot())
                } else {
                    Err(AudioError::new("INVALID_STATE", "No track loaded"))
                };
                let _ = reply.send(res);
            }
            Cmd::SetOutputConfig {
                mode,
                device_id,
                allow_fallback,
                pure_audio,
                reply,
            } => {
                let was_playing = self.state == PlaybackState::Playing;
                if was_playing {
                    let _ = self.pause_playback();
                }
                self.requested_mode = mode;
                self.selected_device_id = device_id;
                self.allow_fallback = allow_fallback;
                self.pure_audio = pure_audio;
                let res = if was_playing {
                    self.start_playback().map(|_| self.snapshot())
                } else {
                    let snap = self.snapshot();
                    self.emit(PlaybackEvent::StateChanged {
                        snapshot: snap.clone(),
                    });
                    Ok(snap)
                };
                let _ = reply.send(res);
            }
            Cmd::SetTelemetryEnabled { enabled, reply } => {
                self.telemetry_enabled = enabled;
                if let Some(track) = &mut self.track {
                    let _ = track.set_volume(self.volume, self.muted, self.telemetry_enabled);
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::ListDevices { reply } => {
                let res = match &self.monitor {
                    Some(m) => m
                        .list()
                        .map_err(|e| AudioError::new("OUTPUT_FAILED", e.to_string())),
                    None => EndpointMonitor::new()
                        .and_then(|m| m.list())
                        .map_err(|e| AudioError::new("OUTPUT_FAILED", e.to_string())),
                };
                let _ = reply.send(res);
            }
            Cmd::Snapshot { reply } => {
                let _ = reply.send(self.snapshot());
            }
            Cmd::Shutdown => {}
        }
    }
}
