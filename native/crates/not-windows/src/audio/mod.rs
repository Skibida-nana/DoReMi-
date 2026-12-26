//! Thin legacy N-API adapter for Electron (`addon.node`), delegating 100% of WASAPI,
//! endpoint monitoring, lock-free DSP mailbox, and decoding logic to `not-windows-audio`.

use napi::bindgen_prelude::{Error, Result};
use napi_derive::napi;
use not_core::resource::Mode as ResourceMode;
use not_windows_audio::{
    AudioDspBand as CoreDspBand, AudioDspInput as CoreDspInput, AudioTrack as CoreAudioTrack,
    EndpointMonitor, OutputMode,
};

use crate::resource::{NativeBufferTelemetry, NativeTrackMetrics, counter};

fn napi_err(err: not_windows_audio::AudioError) -> Error {
    Error::from_reason(err.code)
}

#[napi(object)]
pub struct AudioEndpointInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[napi]
pub struct AudioDevices(EndpointMonitor);

#[napi]
impl AudioDevices {
    #[napi(constructor)]
    pub fn new() -> Result<Self> {
        EndpointMonitor::new()
            .map(Self)
            .map_err(|_| Error::from_reason("OUTPUT_FAILED"))
    }

    #[napi]
    pub fn changed(&self) -> bool {
        self.0.changed()
    }

    #[napi]
    pub fn list(&self) -> Result<Vec<AudioEndpointInfo>> {
        self.0
            .list()
            .map(|items| {
                items
                    .into_iter()
                    .map(|item| AudioEndpointInfo {
                        id: item.id,
                        name: item.name,
                        is_default: item.is_default,
                    })
                    .collect()
            })
            .map_err(|_| Error::from_reason("OUTPUT_FAILED"))
    }
}

#[napi(object)]
pub struct AudioDspBand {
    pub enabled: bool,
    pub filter: String,
    pub hz: f64,
    pub db: f64,
    pub q: f64,
}

#[napi(object)]
pub struct AudioDspInput {
    pub revision: f64,
    pub mode: String,
    pub eq_enabled: bool,
    pub graphic: Vec<f64>,
    pub parametric: Vec<AudioDspBand>,
    pub preamp_db: f64,
    pub auto_headroom: bool,
    pub replay_gain_mode: String,
    pub prevent_clipping: bool,
    pub track_gain_db: Option<f64>,
    pub track_peak: Option<f64>,
    pub album_gain_db: Option<f64>,
    pub album_peak: Option<f64>,
    pub volume: f64,
    pub muted: bool,
    pub fade_seconds: f64,
    pub spectrum_enabled: bool,
}

#[napi(object)]
pub struct AudioDspTarget {
    pub digital_gain: f64,
    pub dsp_bypassed: bool,
}

#[napi(object)]
pub struct AudioVisualization {
    pub sequence: f64,
    pub sample_rate_hz: u32,
    pub peak: f64,
    pub rms: f64,
    pub spectrum: Vec<f64>,
}

#[napi(object)]
pub struct AudioTrackInfo {
    pub codec: String,
    pub sample_rate_hz: u32,
    pub channels: u32,
    pub channel_mask: u32,
    pub sample_type: String,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub duration_seconds: Option<f64>,
}

#[napi(object)]
pub struct AudioOutputInfo {
    pub device_id: String,
    pub mode: String,
    pub fallback_reason: Option<String>,
}

#[napi(object)]
pub struct AudioTick {
    pub position_seconds: f64,
    pub ended: bool,
    pub buffering: bool,
}

#[napi]
pub struct AudioTrack(CoreAudioTrack);

#[napi]
impl AudioTrack {
    #[napi(constructor)]
    pub fn new(path: String, generation: f64) -> Result<Self> {
        if !generation.is_finite()
            || generation.fract() != 0.0
            || !(1.0..=9_007_199_254_740_991.0).contains(&generation)
        {
            return Err(Error::from_reason("INVALID_REQUEST"));
        }
        CoreAudioTrack::open_with_policy(&path, generation as u64, ResourceMode::Conservative)
            .map(Self)
            .map_err(napi_err)
    }

    #[napi]
    pub fn info(&self) -> AudioTrackInfo {
        let info = self.0.info();
        AudioTrackInfo {
            codec: info.codec,
            sample_rate_hz: info.sample_rate_hz,
            channels: info.channels,
            channel_mask: info.channel_mask,
            sample_type: info.sample_type,
            valid_bits: info.valid_bits,
            container_bits: info.container_bits,
            duration_seconds: info.duration_seconds,
        }
    }

    #[napi]
    pub fn play(
        &mut self,
        mode: String,
        device: Option<String>,
        fallback: bool,
        pure: Option<bool>,
    ) -> Result<AudioOutputInfo> {
        let mode = match mode.as_str() {
            "shared" => OutputMode::Shared,
            "exclusive" => OutputMode::Exclusive,
            _ => return Err(Error::from_reason("INVALID_REQUEST")),
        };
        let out = self
            .0
            .play(mode, device, fallback, pure.unwrap_or(false))
            .map_err(napi_err)?;
        Ok(AudioOutputInfo {
            device_id: out.device_id,
            mode: out.mode,
            fallback_reason: out.fallback_reason,
        })
    }

    #[napi]
    pub fn set_dsp(&mut self, input: AudioDspInput) -> Result<AudioDspTarget> {
        if !input.revision.is_finite()
            || input.revision.fract() != 0.0
            || !(1.0..=9_007_199_254_740_991.0).contains(&input.revision)
        {
            return Err(Error::from_reason("INVALID_REQUEST"));
        }
        let core_input = CoreDspInput {
            revision: input.revision as u64,
            mode: input.mode,
            eq_enabled: input.eq_enabled,
            graphic: input.graphic,
            parametric: input
                .parametric
                .into_iter()
                .map(|b| CoreDspBand {
                    enabled: b.enabled,
                    filter: b.filter,
                    hz: b.hz,
                    db: b.db,
                    q: b.q,
                })
                .collect(),
            preamp_db: input.preamp_db,
            auto_headroom: input.auto_headroom,
            replay_gain_mode: input.replay_gain_mode,
            prevent_clipping: input.prevent_clipping,
            track_gain_db: input.track_gain_db,
            track_peak: input.track_peak,
            album_gain_db: input.album_gain_db,
            album_peak: input.album_peak,
            volume: input.volume,
            muted: input.muted,
            fade_seconds: input.fade_seconds,
            spectrum_enabled: input.spectrum_enabled,
        };
        let target = self.0.set_dsp(core_input).map_err(napi_err)?;
        Ok(AudioDspTarget {
            digital_gain: target.digital_gain,
            dsp_bypassed: target.dsp_bypassed,
        })
    }

    #[napi]
    pub fn dsp_bypassed(&self) -> bool {
        self.0.dsp_bypassed()
    }

    #[napi]
    pub fn visualization(&self) -> Option<AudioVisualization> {
        self.0.visualization().map(|v| AudioVisualization {
            sequence: counter(v.sequence),
            sample_rate_hz: v.sample_rate_hz,
            peak: v.peak,
            rms: v.rms,
            spectrum: v.spectrum,
        })
    }

    #[napi]
    pub fn set_resource_mode(&mut self, mode: String) -> Result<()> {
        let policy = match mode.as_str() {
            "conservative" => ResourceMode::Conservative,
            "balanced" => ResourceMode::Balanced,
            "expanded" => ResourceMode::Expanded,
            "pressure-recovery" => ResourceMode::Recovery,
            _ => return Err(Error::from_reason("INVALID_REQUEST")),
        };
        self.0.set_resource_mode(policy);
        Ok(())
    }

    #[napi]
    pub fn metrics(&self) -> Result<NativeTrackMetrics> {
        let raw = self.0.raw_metrics().map_err(napi_err)?;
        Ok(NativeTrackMetrics {
            buffer: NativeBufferTelemetry {
                generation: counter(raw.generation),
                revision: counter(raw.revision),
                state: raw.state.into(),
                occupancy_frames: raw.occupancy_frames,
                capacity_frames: raw.capacity_frames,
                low_watermark_frames: raw.low_watermark_frames,
                high_watermark_frames: raw.high_watermark_frames,
                underruns: counter(raw.underruns),
                rebuffer_count: counter(raw.underruns),
                seek_cancellations: counter(raw.seek_cancellations),
                stale_rejections: counter(raw.seek_cancellations),
                bytes_read: counter(raw.bytes_read),
                bytes_reused: counter(raw.bytes_reused),
            },
            budgets: raw.budgets.into_iter().map(Into::into).collect(),
        })
    }

    #[napi]
    pub fn pause(&mut self) -> f64 {
        self.0.pause()
    }

    #[napi]
    pub fn close(&mut self) {
        self.0.close()
    }

    #[napi]
    pub fn seek(&mut self, seconds: f64, superseded: Option<u32>) -> Result<f64> {
        self.0
            .seek(seconds, superseded.unwrap_or(0))
            .map_err(napi_err)
    }

    #[napi]
    pub fn tick(&mut self) -> Result<AudioTick> {
        let tick = self.0.tick().map_err(napi_err)?;
        Ok(AudioTick {
            position_seconds: tick.position_seconds,
            ended: tick.ended,
            buffering: tick.buffering,
        })
    }
}
