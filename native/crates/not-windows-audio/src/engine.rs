use std::{
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

use not_core::{
    playback::{
        DecoderSignalStage, DspSignalStage, EqSlotId, OutputSignalStage, PlaybackRequestId,
        RepeatMode, SignalPathReport, SleepTimerMode, SleepTimerStatus, SourceSignalStage,
        TransportQueueItem,
    },
    resource::Mode as ResourceMode,
};
use serde::{Deserialize, Serialize};

use crate::{
    AudioError,
    dsp::{
        AudioDspInput, AudioVisualization, FFT_SPECTRUM_BARS_32, FFT_SPECTRUM_BARS_64,
        LIVE_WAVEFORM_BARS, PersistentDspState,
    },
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
    pub last_request_id: PlaybackRequestId,
    pub state: PlaybackState,
    pub track_id: Option<String>,
    pub track_path: Option<String>,
    pub current_item: Option<TransportQueueItem>,
    pub queue: Vec<String>,
    pub queue_items: Vec<TransportQueueItem>,
    pub queue_index: Option<usize>,
    pub repeat_mode: RepeatMode,
    pub remaining_replays: u8,
    pub sleep_timer: SleepTimerStatus,
    pub track_info: Option<AudioTrackInfo>,
    pub output_info: Option<AudioOutputInfo>,
    pub requested_mode: Mode,
    pub selected_device_id: Option<String>,
    pub allow_fallback: bool,
    pub pure_audio: bool,
    pub dsp_bypassed: bool,
    pub digital_gain: f64,
    pub dsp_state: PersistentDspState,
    pub signal_path: Option<SignalPathReport>,
    pub resource_mode: String,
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
    pub track_id: Option<String>,
    pub sequence: u64,
    pub position_seconds: f64,
    pub duration_seconds: Option<f64>,
    pub codec: String,
    pub sample_rate_hz: u32,
    pub valid_bits: u32,
    pub channels: u32,
    pub output_mode: String,
    pub dsp_bypassed: bool,
    pub peak: f64,
    pub rms: f64,
    /// 32-band FFT magnitudes (M02 / legacy compatible).
    pub spectrum: Vec<f64>,
    /// 64-band perceptual log-frequency FFT magnitudes [0.0..=1.0] for Focus Vinyl (260) & Orbital (360°).
    pub spectrum_64: Vec<f64>,
    /// 24-bar real time-domain envelope [0.0..=1.0] for MiniPlayer & NỐT Mini live waveform.
    pub live_waveform: Vec<f64>,
    pub buffering: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum PlaybackEvent {
    StateChanged { snapshot: PlaybackSnapshot },
    TrackEnded {
        generation: u64,
        track_id: String,
        track_path: String,
    },
    DeviceChanged { devices: Vec<AudioEndpointInfo> },
    SleepTimerTriggered { mode: SleepTimerMode },
    Error { generation: u64, error: AudioError },
}

enum Cmd {
    LoadQueue {
        items: Vec<TransportQueueItem>,
        start_index: usize,
        autoplay: bool,
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Play {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Pause {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Resume {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Stop {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Seek {
        seconds: f64,
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Next {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    Previous {
        request_id: Option<PlaybackRequestId>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetVolume {
        volume: f64,
        muted: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetDspInput {
        input: AudioDspInput,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetDspState {
        state: PersistentDspState,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetEqEnabled {
        enabled: bool,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetActiveEqSlot {
        slot: EqSlotId,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    ApplyEqPreset {
        preset_id: String,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetFadeSeconds {
        fade_seconds: f64,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetReplayGain {
        mode: String,
        prevent_clipping: bool,
        track_gain_db: Option<f64>,
        track_peak: Option<f64>,
        album_gain_db: Option<f64>,
        album_peak: Option<f64>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetRepeatMode {
        repeat_mode: RepeatMode,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetSleepTimer {
        mode: SleepTimerMode,
        duration_seconds: Option<u64>,
        reply: mpsc::SyncSender<Result<PlaybackSnapshot, AudioError>>,
    },
    SetResourceMode {
        mode: ResourceMode,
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
        let items = paths.into_iter().map(TransportQueueItem::from_path).collect();
        self.load_transport_queue(items, start_index, autoplay, None)
    }

    pub fn load_transport_queue(
        &self,
        items: Vec<TransportQueueItem>,
        start_index: usize,
        autoplay: bool,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::LoadQueue {
            items,
            start_index,
            autoplay,
            request_id,
            reply,
        })
    }

    pub fn play(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.play_with_request(None)
    }

    pub fn play_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Play { request_id, reply })
    }

    pub fn pause(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.pause_with_request(None)
    }

    pub fn pause_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Pause { request_id, reply })
    }

    pub fn resume(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.resume_with_request(None)
    }

    pub fn resume_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Resume { request_id, reply })
    }

    pub fn stop(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.stop_with_request(None)
    }

    pub fn stop_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Stop { request_id, reply })
    }

    pub fn seek(&self, seconds: f64) -> Result<PlaybackSnapshot, AudioError> {
        self.seek_with_request(seconds, None)
    }

    pub fn seek_with_request(
        &self,
        seconds: f64,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Seek {
            seconds,
            request_id,
            reply,
        })
    }

    pub fn next(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.next_with_request(None)
    }

    pub fn next_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Next { request_id, reply })
    }

    pub fn previous(&self) -> Result<PlaybackSnapshot, AudioError> {
        self.previous_with_request(None)
    }

    pub fn previous_with_request(
        &self,
        request_id: Option<PlaybackRequestId>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::Previous { request_id, reply })
    }

    pub fn set_volume(&self, volume: f64, muted: bool) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetVolume {
            volume,
            muted,
            reply,
        })
    }

    pub fn set_dsp(&self, input: AudioDspInput) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetDspInput { input, reply })
    }

    pub fn set_dsp_state(&self, state: PersistentDspState) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetDspState { state, reply })
    }

    pub fn set_eq_enabled(&self, enabled: bool) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetEqEnabled { enabled, reply })
    }

    pub fn set_active_eq_slot(&self, slot: EqSlotId) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetActiveEqSlot { slot, reply })
    }

    pub fn apply_eq_preset(&self, preset_id: impl Into<String>) -> Result<PlaybackSnapshot, AudioError> {
        let preset_id = preset_id.into();
        self.send_cmd(|reply| Cmd::ApplyEqPreset { preset_id, reply })
    }

    pub fn set_fade_seconds(&self, fade_seconds: f64) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetFadeSeconds {
            fade_seconds,
            reply,
        })
    }

    pub fn set_replay_gain(
        &self,
        mode: impl Into<String>,
        prevent_clipping: bool,
        track_gain_db: Option<f64>,
        track_peak: Option<f64>,
        album_gain_db: Option<f64>,
        album_peak: Option<f64>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        let mode = mode.into();
        self.send_cmd(|reply| Cmd::SetReplayGain {
            mode,
            prevent_clipping,
            track_gain_db,
            track_peak,
            album_gain_db,
            album_peak,
            reply,
        })
    }

    pub fn set_repeat_mode(&self, repeat_mode: RepeatMode) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetRepeatMode { repeat_mode, reply })
    }

    pub fn set_sleep_timer(
        &self,
        mode: SleepTimerMode,
        duration_seconds: Option<u64>,
    ) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetSleepTimer {
            mode,
            duration_seconds,
            reply,
        })
    }

    pub fn set_resource_mode(&self, mode: ResourceMode) -> Result<PlaybackSnapshot, AudioError> {
        self.send_cmd(|reply| Cmd::SetResourceMode { mode, reply })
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

    pub fn signal_path(&self) -> Result<Option<SignalPathReport>, AudioError> {
        Ok(self.snapshot()?.signal_path)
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
    last_request_id: PlaybackRequestId,
    telemetry_seq: u64,
    state: PlaybackState,
    queue_items: Vec<TransportQueueItem>,
    queue_index: Option<usize>,
    repeat_mode: RepeatMode,
    remaining_replays: u8,
    sleep_timer_mode: SleepTimerMode,
    sleep_timer_deadline: Option<Instant>,
    resource_mode: ResourceMode,
    dsp_state: PersistentDspState,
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
    last_default_device_id: Option<String>,
    on_event: Option<EventCallback>,
    on_telemetry: Option<TelemetryCallback>,
}

impl Controller {
    fn new(on_event: Option<EventCallback>, on_telemetry: Option<TelemetryCallback>) -> Self {
        let monitor = EndpointMonitor::new().ok();
        let last_default_device_id = monitor.as_ref().and_then(EndpointMonitor::default_id);
        Self {
            generation: 0,
            last_request_id: 0,
            telemetry_seq: 0,
            state: PlaybackState::Idle,
            queue_items: Vec::new(),
            queue_index: None,
            repeat_mode: RepeatMode::Off,
            remaining_replays: 0,
            sleep_timer_mode: SleepTimerMode::Off,
            sleep_timer_deadline: None,
            resource_mode: ResourceMode::Balanced,
            dsp_state: PersistentDspState::default(),
            track: None,
            track_info: None,
            output_info: None,
            requested_mode: Mode::Shared,
            selected_device_id: None,
            allow_fallback: true,
            pure_audio: false,
            volume: 0.85,
            muted: false,
            telemetry_enabled: true,
            position_seconds: 0.0,
            buffering: false,
            underruns: 0,
            last_error: None,
            monitor,
            last_default_device_id,
            on_event,
            on_telemetry,
        }
    }

    fn record_request_id(&mut self, request_id: Option<PlaybackRequestId>) -> Result<(), AudioError> {
        if let Some(req_id) = request_id {
            if req_id > 0 && req_id < self.last_request_id {
                return Err(AudioError::new(
                    "STALE_REQUEST",
                    format!(
                        "Rejected out-of-order request_id {} < {}",
                        req_id, self.last_request_id
                    ),
                ));
            }
            if req_id > self.last_request_id {
                self.last_request_id = req_id;
            }
        }
        Ok(())
    }

    fn emit(&self, event: PlaybackEvent) {
        if let Some(cb) = &self.on_event {
            cb(event);
        }
    }

    fn current_item(&self) -> Option<TransportQueueItem> {
        self.queue_index
            .and_then(|idx| self.queue_items.get(idx).cloned())
    }

    fn current_path(&self) -> Option<String> {
        self.current_item().map(|item| item.path)
    }

    fn current_track_id(&self) -> Option<String> {
        self.current_item().map(|item| item.track_id)
    }

    fn sleep_timer_status(&self) -> SleepTimerStatus {
        let remaining_seconds = match (self.sleep_timer_mode, self.sleep_timer_deadline) {
            (SleepTimerMode::Duration, Some(deadline)) => {
                Some(deadline.saturating_duration_since(Instant::now()).as_secs())
            }
            _ => None,
        };
        SleepTimerStatus {
            mode: self.sleep_timer_mode,
            remaining_seconds,
        }
    }

    fn build_signal_path(&self) -> Option<SignalPathReport> {
        let info = self.track_info.as_ref()?;
        let dsp_bypassed = self.track.as_ref().map_or(true, AudioTrack::dsp_bypassed);
        let digital_gain = self.track.as_ref().map_or(1.0, AudioTrack::digital_gain);
        let slot = self.dsp_state.active_slot_config();

        let source_stage = SourceSignalStage {
            codec: info.codec.clone(),
            quality_tier: if info.is_lossless {
                "lossless".into()
            } else {
                "lossy".into()
            },
            sample_rate_hz: info.sample_rate_hz,
            channels: info.channels,
            source_bits: info.valid_bits,
        };

        let decoder_stage = DecoderSignalStage {
            engine: if info.codec == "OPUS" {
                "not-audio (Symphonia + rusty-opus)".into()
            } else {
                "not-audio (Symphonia)".into()
            },
            sample_type: info.sample_type.clone(),
            valid_bits: info.valid_bits,
            container_bits: info.container_bits,
            lossless_pcm_preserved: info.is_lossless,
        };

        let dsp_stage = DspSignalStage {
            bypassed: dsp_bypassed,
            pure_audio: self.pure_audio,
            eq_enabled: !self.pure_audio && self.dsp_state.eq_enabled,
            active_slot: self.dsp_state.active_slot,
            active_preset_id: slot.active_preset_id.clone(),
            replay_gain_mode: self.dsp_state.replay_gain_mode.clone(),
            digital_gain,
            fade_seconds: if self.pure_audio {
                0.0
            } else {
                self.dsp_state.fade_seconds
            },
        };

        let req_mode_str = if self.requested_mode == Mode::Exclusive {
            "exclusive"
        } else {
            "shared"
        };

        let output_stage = if let Some(out) = &self.output_info {
            OutputSignalStage {
                backend: "WASAPI".into(),
                requested_mode: req_mode_str.into(),
                actual_mode: out.mode.clone(),
                device_id: out.device_id.clone(),
                device_name: out.device_name.clone(),
                fallback_reason: out.fallback_reason.clone(),
                sample_rate_hz: out.sample_rate_hz,
                container_bits: out.container_bits,
                channels: out.channels,
            }
        } else {
            OutputSignalStage {
                backend: "WASAPI (Standby)".into(),
                requested_mode: req_mode_str.into(),
                actual_mode: "standby".into(),
                device_id: self
                    .selected_device_id
                    .clone()
                    .unwrap_or_else(|| "default".into()),
                device_name: None,
                fallback_reason: None,
                sample_rate_hz: info.sample_rate_hz,
                container_bits: info.container_bits,
                channels: info.channels,
            }
        };

        let dsp_label = if self.pure_audio {
            "Pure Audio Bypass".to_string()
        } else if dsp_bypassed {
            "Unity Bypass".to_string()
        } else if self.dsp_state.eq_enabled {
            format!("EQ ({:?})", self.dsp_state.active_slot)
        } else {
            format!("Gain {:.2}x", digital_gain)
        };

        let out_label = if let Some(out) = &self.output_info {
            format!("WASAPI {}", out.mode.to_uppercase())
        } else {
            "WASAPI Standby".to_string()
        };

        let summary_label = format!(
            "{} {}kHz/{}bit → {} → {}",
            info.codec,
            info.sample_rate_hz / 1000,
            info.valid_bits,
            dsp_label,
            out_label
        );

        Some(SignalPathReport {
            generation: self.generation,
            track_id: self.current_track_id(),
            source_stage,
            decoder_stage,
            dsp_stage,
            output_stage,
            hardware_bit_perfect_verified: false,
            summary_label,
        })
    }

    fn snapshot(&self) -> PlaybackSnapshot {
        let queue_paths: Vec<String> = self.queue_items.iter().map(|i| i.path.clone()).collect();
        PlaybackSnapshot {
            generation: self.generation,
            last_request_id: self.last_request_id,
            state: self.state,
            track_id: self.current_track_id(),
            track_path: self.current_path(),
            current_item: self.current_item(),
            queue: queue_paths,
            queue_items: self.queue_items.clone(),
            queue_index: self.queue_index,
            repeat_mode: self.repeat_mode,
            remaining_replays: self.remaining_replays,
            sleep_timer: self.sleep_timer_status(),
            track_info: self.track_info.clone(),
            output_info: self.output_info.clone(),
            requested_mode: self.requested_mode,
            selected_device_id: self.selected_device_id.clone(),
            allow_fallback: self.allow_fallback,
            pure_audio: self.pure_audio,
            dsp_bypassed: self.track.as_ref().map_or(true, AudioTrack::dsp_bypassed),
            digital_gain: self.track.as_ref().map_or(1.0, AudioTrack::digital_gain),
            dsp_state: self.dsp_state.clone(),
            signal_path: self.build_signal_path(),
            resource_mode: self.resource_mode.name().into(),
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

    fn sync_active_track_dsp(&mut self) -> Result<(), AudioError> {
        let Some(track) = &mut self.track else {
            return Ok(());
        };
        let rev = track.next_dsp_revision();
        let input = if self.pure_audio {
            AudioDspInput::flat(rev, 1.0, false, false)
        } else {
            self.dsp_state
                .to_dsp_input(rev, self.volume, self.muted, self.telemetry_enabled)
        };
        track.set_dsp(input).map(|_| ())
    }

    fn open_index(
        &mut self,
        idx: usize,
        autoplay: bool,
        reset_repeat_counter: bool,
    ) -> Result<PlaybackSnapshot, AudioError> {
        let Some(item) = self.queue_items.get(idx).cloned() else {
            return Err(AudioError::new("INVALID_REQUEST", "Queue index out of bounds"));
        };
        if let Some(mut old) = self.track.take() {
            old.close();
        }
        self.generation = self.generation.saturating_add(1);
        self.queue_index = Some(idx);
        if reset_repeat_counter {
            self.remaining_replays = self.repeat_mode.initial_remaining_replays();
        }
        self.position_seconds = 0.0;
        self.output_info = None;
        self.buffering = false;
        self.underruns = 0;

        let mut track =
            match AudioTrack::open_with_policy(&item.path, self.generation, self.resource_mode) {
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

        let rev = track.next_dsp_revision();
        let dsp_input = if self.pure_audio {
            AudioDspInput::flat(rev, 1.0, false, false)
        } else {
            self.dsp_state
                .to_dsp_input(rev, self.volume, self.muted, self.telemetry_enabled)
        };
        let _ = track.set_dsp(dsp_input);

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

    fn handle_track_eof(&mut self) {
        let ended_path = self.current_path().unwrap_or_default();
        let ended_id = self.current_track_id().unwrap_or_else(|| ended_path.clone());
        let ended_gen = self.generation;
        self.emit(PlaybackEvent::TrackEnded {
            generation: ended_gen,
            track_id: ended_id,
            track_path: ended_path,
        });

        // 1. Sleep timer EndOfTrack stops auto-advance cleanly
        if self.sleep_timer_mode == SleepTimerMode::EndOfTrack {
            self.sleep_timer_mode = SleepTimerMode::Off;
            self.sleep_timer_deadline = None;
            self.state = PlaybackState::Ended;
            self.emit(PlaybackEvent::SleepTimerTriggered {
                mode: SleepTimerMode::EndOfTrack,
            });
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
            return;
        }

        let Some(idx) = self.queue_index else {
            self.state = PlaybackState::Ended;
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
            return;
        };

        // 2. Evaluate Protected RepeatMode contract (One / Once / Twice / All / Off)
        match self.repeat_mode {
            RepeatMode::One => {
                let _ = self.open_index(idx, true, false);
                return;
            }
            RepeatMode::Once | RepeatMode::Twice if self.remaining_replays > 0 => {
                self.remaining_replays -= 1;
                let _ = self.open_index(idx, true, false);
                return;
            }
            _ => {}
        }

        if idx + 1 < self.queue_items.len() {
            let _ = self.open_index(idx + 1, true, true);
        } else if self.repeat_mode == RepeatMode::All && !self.queue_items.is_empty() {
            let _ = self.open_index(0, true, true);
        } else {
            self.state = PlaybackState::Ended;
            self.emit(PlaybackEvent::StateChanged {
                snapshot: self.snapshot(),
            });
        }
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

            // Duration Sleep Timer check
            if self.sleep_timer_mode == SleepTimerMode::Duration
                && let Some(deadline) = self.sleep_timer_deadline
                && Instant::now() >= deadline
            {
                self.sleep_timer_mode = SleepTimerMode::Off;
                self.sleep_timer_deadline = None;
                if self.state == PlaybackState::Playing {
                    let _ = self.pause_playback();
                }
                self.emit(PlaybackEvent::SleepTimerTriggered {
                    mode: SleepTimerMode::Duration,
                });
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: self.snapshot(),
                });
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
                            self.handle_track_eof();
                        } else if self.telemetry_enabled
                            && !self.pure_audio
                            && last_telemetry.elapsed() >= Duration::from_millis(33)
                        {
                            last_telemetry = Instant::now();
                            self.emit_telemetry();
                        }
                    }
                    Some(Err(err)) => {
                        // Graceful hotplug / invalidated device fallback to system default Shared output
                        if matches!(err.code.as_str(), "DEVICE_INVALIDATED" | "DEVICE_NOT_FOUND")
                            && self.allow_fallback
                        {
                            self.selected_device_id = None;
                            self.requested_mode = Mode::Shared;
                            if self.start_playback().is_ok() {
                                if let Some(out) = &mut self.output_info {
                                    out.fallback_reason = Some(err.code.clone());
                                }
                                self.emit(PlaybackEvent::StateChanged {
                                    snapshot: self.snapshot(),
                                });
                                continue;
                            }
                        }
                        self.state = PlaybackState::Error;
                        self.last_error = Some(err.clone());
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

            // Periodic non-blocking audio endpoint hotplug & default-device transition check (every 500ms)
            if last_device_check.elapsed() >= Duration::from_millis(500) {
                last_device_check = Instant::now();
                let mut changed_devices: Option<Vec<AudioEndpointInfo>> = None;
                let mut next_default: Option<String> = None;
                if let Some(monitor) = &self.monitor
                    && monitor.changed()
                {
                    next_default = monitor.default_id();
                    changed_devices = monitor.list().ok();
                }
                if let Some(devices) = changed_devices {
                    let default_switched = self.selected_device_id.is_none()
                        && next_default.is_some()
                        && next_default != self.last_default_device_id;
                    let selected_removed = self
                        .selected_device_id
                        .as_ref()
                        .is_some_and(|sel| !devices.iter().any(|d| &d.id == sel));

                    self.last_default_device_id = next_default;
                    self.emit(PlaybackEvent::DeviceChanged { devices });

                    if self.state == PlaybackState::Playing && (default_switched || selected_removed)
                    {
                        if selected_removed && self.allow_fallback {
                            self.selected_device_id = None;
                        }
                        let _ = self.pause_playback();
                        let _ = self.start_playback();
                    }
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
        let dsp_bypassed = track.dsp_bypassed();
        let viz: Option<AudioVisualization> = track.visualization();
        let (peak, rms, spectrum, spectrum_64, live_waveform) = match viz {
            Some(v) => (v.peak, v.rms, v.spectrum, v.spectrum_64, v.live_waveform),
            None => (
                0.0,
                0.0,
                vec![0.0; FFT_SPECTRUM_BARS_32],
                vec![0.0; FFT_SPECTRUM_BARS_64],
                vec![0.0; LIVE_WAVEFORM_BARS],
            ),
        };
        cb(TelemetryFrame {
            generation: self.generation,
            track_id: self.current_track_id(),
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
            dsp_bypassed,
            peak,
            rms,
            spectrum,
            spectrum_64,
            live_waveform,
            buffering: self.buffering,
        });
    }

    fn handle_cmd(&mut self, cmd: Cmd) {
        match cmd {
            Cmd::LoadQueue {
                items,
                start_index,
                autoplay,
                request_id,
                reply,
            } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                if items.is_empty() {
                    let _ = reply.send(Err(AudioError::new(
                        "INVALID_REQUEST",
                        "Queue cannot be empty",
                    )));
                    return;
                }
                self.queue_items = items;
                let idx = start_index.min(self.queue_items.len() - 1);
                let _ = reply.send(self.open_index(idx, autoplay, true));
            }
            Cmd::Play { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let res = if self.track.is_some() {
                    self.start_playback().map(|_| self.snapshot())
                } else if let Some(idx) = self.queue_index {
                    self.open_index(idx, true, true)
                } else {
                    Err(AudioError::new("INVALID_STATE", "No track loaded"))
                };
                let _ = reply.send(res);
            }
            Cmd::Pause { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let _ = reply.send(self.pause_playback());
            }
            Cmd::Resume { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let res = self.start_playback().map(|_| self.snapshot());
                let _ = reply.send(res);
            }
            Cmd::Stop { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let _ = reply.send(self.stop_playback());
            }
            Cmd::Seek {
                seconds,
                request_id,
                reply,
            } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let _ = reply.send(self.seek_to(seconds));
            }
            Cmd::Next { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let res = match self.queue_index {
                    Some(idx) if idx + 1 < self.queue_items.len() => {
                        self.open_index(idx + 1, true, true)
                    }
                    Some(_) if self.repeat_mode == RepeatMode::All && !self.queue_items.is_empty() => {
                        self.open_index(0, true, true)
                    }
                    _ => Err(AudioError::new("END_OF_QUEUE", "No next track in queue")),
                };
                let _ = reply.send(res);
            }
            Cmd::Previous { request_id, reply } => {
                if let Err(err) = self.record_request_id(request_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let res = if self.position_seconds > 3.0 && self.track.is_some() {
                    self.seek_to(0.0)
                } else {
                    match self.queue_index {
                        Some(idx) if idx > 0 => self.open_index(idx - 1, true, true),
                        Some(0) if self.repeat_mode == RepeatMode::All && self.queue_items.len() > 1 => {
                            self.open_index(self.queue_items.len() - 1, true, true)
                        }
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
                let _ = self.sync_active_track_dsp();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetDspInput { input, reply } => {
                let mut candidate_state = self.dsp_state.clone();
                candidate_state.ingest_dsp_input(&input);
                if let Some(track) = &mut self.track {
                    let mut adjusted = input.clone();
                    adjusted.revision = track.next_dsp_revision();
                    if let Err(err) = track.set_dsp(adjusted) {
                        let _ = reply.send(Err(err));
                        return;
                    }
                }
                self.dsp_state = candidate_state;
                self.volume = input.volume.clamp(0.0, 1.0);
                self.muted = input.muted;
                self.telemetry_enabled = input.spectrum_enabled;
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetDspState { state, reply } => {
                let prev = self.dsp_state.clone();
                self.dsp_state = state;
                if let Err(err) = self.sync_active_track_dsp() {
                    self.dsp_state = prev;
                    let _ = reply.send(Err(err));
                    return;
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetEqEnabled { enabled, reply } => {
                self.dsp_state.eq_enabled = enabled;
                let _ = self.sync_active_track_dsp();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetActiveEqSlot { slot, reply } => {
                self.dsp_state.active_slot = slot;
                let _ = self.sync_active_track_dsp();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::ApplyEqPreset { preset_id, reply } => {
                if let Err(err) = self.dsp_state.apply_preset(&preset_id) {
                    let _ = reply.send(Err(err));
                    return;
                }
                let _ = self.sync_active_track_dsp();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetFadeSeconds {
                fade_seconds,
                reply,
            } => {
                if !matches!(fade_seconds, 0.0 | 0.5 | 1.0 | 2.0 | 3.0) {
                    let _ = reply.send(Err(AudioError::new(
                        "INVALID_REQUEST",
                        "Fade seconds must be one of 0, 0.5, 1, 2, 3",
                    )));
                    return;
                }
                self.dsp_state.fade_seconds = fade_seconds;
                let _ = self.sync_active_track_dsp();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetReplayGain {
                mode,
                prevent_clipping,
                track_gain_db,
                track_peak,
                album_gain_db,
                album_peak,
                reply,
            } => {
                let prev = self.dsp_state.clone();
                self.dsp_state.replay_gain_mode = mode;
                self.dsp_state.prevent_clipping = prevent_clipping;
                self.dsp_state.track_gain_db = track_gain_db;
                self.dsp_state.track_peak = track_peak;
                self.dsp_state.album_gain_db = album_gain_db;
                self.dsp_state.album_peak = album_peak;
                if let Err(err) = self.sync_active_track_dsp() {
                    self.dsp_state = prev;
                    let _ = reply.send(Err(err));
                    return;
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetRepeatMode { repeat_mode, reply } => {
                self.repeat_mode = repeat_mode;
                self.remaining_replays = repeat_mode.initial_remaining_replays();
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetSleepTimer {
                mode,
                duration_seconds,
                reply,
            } => {
                match mode {
                    SleepTimerMode::Off => {
                        self.sleep_timer_mode = SleepTimerMode::Off;
                        self.sleep_timer_deadline = None;
                    }
                    SleepTimerMode::EndOfTrack => {
                        self.sleep_timer_mode = SleepTimerMode::EndOfTrack;
                        self.sleep_timer_deadline = None;
                    }
                    SleepTimerMode::Duration => {
                        let Some(secs) = duration_seconds.filter(|&s| s > 0 && s <= 86_400) else {
                            let _ = reply.send(Err(AudioError::new(
                                "INVALID_REQUEST",
                                "Sleep timer duration must be 1..=86400 seconds",
                            )));
                            return;
                        };
                        self.sleep_timer_mode = SleepTimerMode::Duration;
                        self.sleep_timer_deadline =
                            Some(Instant::now() + Duration::from_secs(secs));
                    }
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetResourceMode { mode, reply } => {
                self.resource_mode = mode;
                if let Some(track) = &mut self.track {
                    track.set_resource_mode(mode);
                }
                let snap = self.snapshot();
                self.emit(PlaybackEvent::StateChanged {
                    snapshot: snap.clone(),
                });
                let _ = reply.send(Ok(snap));
            }
            Cmd::SetOutputConfig {
                mode,
                device_id,
                allow_fallback,
                pure_audio,
                reply,
            } => {
                if pure_audio && (mode != Mode::Exclusive || allow_fallback) {
                    let _ = reply.send(Err(AudioError::new(
                        "PURE_AUDIO_CONFLICT",
                        "Pure Audio requires WASAPI Exclusive with fallback disabled",
                    )));
                    return;
                }
                let was_playing = self.state == PlaybackState::Playing;
                if was_playing {
                    let _ = self.pause_playback();
                }
                self.requested_mode = mode;
                self.selected_device_id = device_id;
                self.allow_fallback = allow_fallback;
                self.pure_audio = pure_audio;
                let _ = self.sync_active_track_dsp();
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
                let _ = self.sync_active_track_dsp();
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
