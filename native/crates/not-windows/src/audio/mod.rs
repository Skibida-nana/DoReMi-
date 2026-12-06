mod dsp;
mod endpoint;
mod output;

use std::{fs::File, os::windows::io::AsRawHandle};

use napi::bindgen_prelude::{Error, Result};
use napi_derive::napi;
use not_audio::{
    AdaptiveBufferPolicy, BufferState, Codec, DecodeError, DecodeState, LocalDecoder, PcmConsumer,
    PcmProducer, SOURCE_CACHE_BYTES, SampleEncoding, pcm_ring,
};
use not_core::resource::{Mode as ResourceMode, ResourceBudgetManager, SOURCE_READ_AHEAD_BYTES};
use windows::{
    Win32::{
        Foundation::HANDLE,
        Storage::FileSystem::{GetDriveTypeW, GetFinalPathNameByHandleW, VOLUME_NAME_DOS},
    },
    core::PCWSTR,
};

use crate::resource::{NativeBufferTelemetry, NativeTrackMetrics, counter};
use endpoint::{AudioEndpointInfo, EndpointMonitor};
use output::{Mode, Output};

const _: () = assert!(SOURCE_CACHE_BYTES == SOURCE_READ_AHEAD_BYTES);

fn audio_error(error: DecodeError) -> Error {
    Error::from_reason(match error {
        DecodeError::SourceIo => "SOURCE_IO",
        DecodeError::Unsupported => "UNSUPPORTED_FORMAT",
        DecodeError::Corrupt => "CORRUPT_SOURCE",
        DecodeError::SeekFailed => "SEEK_FAILED",
        DecodeError::Cancelled => "STALE_GENERATION",
    })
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
            .map_err(|_| Error::from_reason("OUTPUT_FAILED"))
    }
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
pub struct AudioTrack {
    decoder: LocalDecoder,
    dsp: dsp::DspSettings,
    pure: bool,
    producer: Option<PcmProducer>,
    output: Option<Output>,
    cursor: usize,
    anchor: u64,
    eof: bool,
    policy: ResourceMode,
    buffer: AdaptiveBufferPolicy,
    state: BufferState,
    refilling: bool,
    underruns: u64,
    seek_cancellations: u64,
}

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
        let decoder =
            LocalDecoder::from_file(open_local(&path)?, generation as u64).map_err(audio_error)?;
        Ok(Self {
            decoder,
            dsp: dsp::DspSettings::default(),
            pure: false,
            producer: None,
            output: None,
            cursor: 0,
            anchor: 0,
            eof: false,
            policy: ResourceMode::Conservative,
            buffer: AdaptiveBufferPolicy::default(),
            state: BufferState::Empty,
            refilling: false,
            underruns: 0,
            seek_cancellations: 0,
        })
    }

    #[napi]
    pub fn info(&self) -> AudioTrackInfo {
        let format = self.decoder.format();
        let (sample_type, valid_bits, container_bits) = match format.encoding() {
            SampleEncoding::Int16 => ("signed-int", 16, 16),
            SampleEncoding::Int24Packed => ("signed-int", 24, 24),
            SampleEncoding::Int24In32 => ("signed-int", 24, 32),
            SampleEncoding::Int32 => ("signed-int", 32, 32),
            SampleEncoding::Float32 => ("float", 32, 32),
        };
        AudioTrackInfo {
            codec: match self.decoder.codec() {
                Codec::Flac => "FLAC",
                Codec::Alac => "ALAC",
                Codec::WavPcm => "WAV_PCM",
            }
            .into(),
            sample_rate_hz: format.sample_rate_hz(),
            channels: u32::from(format.channels()),
            channel_mask: format.channel_mask(),
            sample_type: sample_type.into(),
            valid_bits,
            container_bits,
            duration_seconds: self
                .decoder
                .total_frames()
                .map(|frames| self.seconds(frames)),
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
        if self.output.is_some() {
            return Err(Error::from_reason("INVALID_STATE"));
        }
        let mode = match mode.as_str() {
            "shared" => Mode::Shared,
            "exclusive" => Mode::Exclusive,
            _ => return Err(Error::from_reason("INVALID_REQUEST")),
        };
        if matches!(self.state, BufferState::Cancelled | BufferState::Error) {
            return Err(Error::from_reason("INVALID_STATE"));
        }
        self.pure = pure.unwrap_or(false);
        if self.pure && (mode != Mode::Exclusive || fallback) {
            return Err(Error::from_reason("PURE_AUDIO_CONFLICT"));
        }
        let prepared = self.start_output(device, mode, fallback);
        if prepared.is_err() {
            if self.state == BufferState::Priming {
                self.state = BufferState::Error;
            }
            self.release_output();
        }
        prepared
    }

    #[napi]
    pub fn set_dsp(&mut self, input: dsp::AudioDspInput) -> Result<dsp::AudioDspTarget> {
        self.dsp
            .update(input, self.decoder.format().sample_rate_hz())
    }

    #[napi]
    pub fn dsp_bypassed(&self) -> bool {
        self.pure || self.dsp.is_bypassed()
    }

    #[napi]
    pub fn visualization(&self) -> Option<dsp::AudioVisualization> {
        if self.pure || self.output.is_none() {
            return None;
        }
        self.dsp
            .visualization(self.decoder.format().sample_rate_hz())
    }

    #[napi]
    pub fn set_resource_mode(&mut self, mode: String) -> Result<()> {
        self.policy = match mode.as_str() {
            "conservative" => ResourceMode::Conservative,
            "balanced" => ResourceMode::Balanced,
            "expanded" => ResourceMode::Expanded,
            "pressure-recovery" => ResourceMode::Recovery,
            _ => return Err(Error::from_reason("INVALID_REQUEST")),
        };
        if self.policy == ResourceMode::Recovery && self.output.is_none() {
            self.decoder.reclaim_scratch();
            self.cursor = 0;
        }
        Ok(())
    }

    #[napi]
    pub fn metrics(&self) -> Result<NativeTrackMetrics> {
        let token = self.decoder.token();
        let occupancy = self.producer.as_ref().map_or(0, PcmProducer::occupancy);
        let ring_bytes = self.buffer.capacity_frames * self.decoder.format().frame_bytes();
        let underruns = self
            .underruns
            .saturating_add(self.output.as_ref().map_or(0, Output::underruns));
        let budgets = self
            .budget()?
            .entries(
                ring_bytes,
                self.decoder.scratch_capacity(),
                self.decoder.state() != DecodeState::Stopped,
            )
            .ok_or_else(|| Error::from_reason("OUTPUT_FAILED"))?;
        Ok(NativeTrackMetrics {
            buffer: NativeBufferTelemetry {
                generation: counter(token.generation),
                revision: counter(token.revision()),
                state: self.state.name().into(),
                occupancy_frames: occupancy as u32,
                capacity_frames: self.buffer.capacity_frames as u32,
                low_watermark_frames: self.buffer.low_watermark_frames as u32,
                high_watermark_frames: self.buffer.high_watermark_frames as u32,
                underruns: counter(underruns),
                rebuffer_count: counter(underruns),
                seek_cancellations: counter(self.seek_cancellations),
                stale_rejections: counter(self.seek_cancellations),
                bytes_read: counter(self.decoder.bytes_read()),
                bytes_reused: counter(self.decoder.bytes_reused()),
            },
            budgets: budgets.into_iter().map(Into::into).collect(),
        })
    }

    #[napi]
    pub fn pause(&mut self) -> f64 {
        self.release_output();
        if matches!(
            self.state,
            BufferState::Playing
                | BufferState::LowWatermark
                | BufferState::Rebuffering
                | BufferState::Draining
        ) {
            self.state = BufferState::Ready;
        }
        self.seconds(self.anchor)
    }

    #[napi]
    pub fn close(&mut self) {
        self.release_output();
        self.decoder.stop();
        self.state = BufferState::Cancelled;
    }

    #[napi]
    pub fn seek(&mut self, seconds: f64, superseded: Option<u32>) -> Result<f64> {
        if !seconds.is_finite() || seconds < 0.0 {
            return Err(Error::from_reason("INVALID_REQUEST"));
        }
        if matches!(self.state, BufferState::Cancelled | BufferState::Error) {
            return Err(Error::from_reason("INVALID_STATE"));
        }
        self.release_output();
        self.seek_cancellations = self
            .seek_cancellations
            .saturating_add(u64::from(superseded.unwrap_or(0)));
        self.state = BufferState::Seeking;
        let frame = (seconds * f64::from(self.decoder.format().sample_rate_hz())).round() as u64;
        self.anchor = self
            .decoder
            .total_frames()
            .map_or(frame, |total| frame.min(total));
        self.seek_decoder()?;
        self.state = BufferState::Ready;
        Ok(self.seconds(self.anchor))
    }

    #[napi]
    pub fn tick(&mut self) -> Result<AudioTick> {
        let output = self
            .output
            .as_ref()
            .ok_or_else(|| Error::from_reason("INVALID_STATE"))?;
        if let Some(error) = output.failure() {
            self.release_output();
            self.state = BufferState::Error;
            return Err(Error::from_reason(error.code()));
        }
        let ended = output.drained();
        let buffering = output.buffering();
        let position_seconds = self.seconds(self.anchor + output.played());
        if ended {
            self.release_output();
            self.state = BufferState::Eof;
        } else {
            let occupancy = self.producer.as_ref().map_or(0, PcmProducer::occupancy);
            if occupancy <= self.buffer.low_watermark_frames {
                self.refilling = true;
            }
            self.state = if self.eof {
                BufferState::Draining
            } else if buffering {
                BufferState::Rebuffering
            } else if self.refilling {
                BufferState::LowWatermark
            } else {
                BufferState::Playing
            };
            if self.refilling
                && let Err(error) = self.fill()
            {
                self.release_output();
                self.state = BufferState::Error;
                return Err(error);
            }
        }
        Ok(AudioTick {
            position_seconds,
            ended,
            buffering,
        })
    }
}

impl AudioTrack {
    fn start_output(
        &mut self,
        device: Option<String>,
        mode: Mode,
        fallback: bool,
    ) -> Result<AudioOutputInfo> {
        let consumer = self.prepare()?;
        self.state = BufferState::Ready;
        let format = self.decoder.format();
        let dsp = (!self.pure).then(|| {
            self.dsp
                .render(format, self.anchor, self.decoder.total_frames())
        });
        let output = Output::start(
            output::RenderSource {
                consumer,
                format,
                dsp,
            },
            device,
            mode,
            fallback,
            self.eof,
            self.buffer.high_watermark_frames,
        )
        .map_err(|error| Error::from_reason(error.code()))?;
        let info = AudioOutputInfo {
            mode: if output.mode == Mode::Exclusive {
                "exclusive"
            } else {
                "shared"
            }
            .into(),
            device_id: output.device.clone(),
            fallback_reason: output.fallback.map(|error| error.code().into()),
        };
        self.output = Some(output);
        self.state = if self.eof {
            BufferState::Draining
        } else {
            BufferState::Playing
        };
        Ok(info)
    }

    fn release_output(&mut self) {
        if let Some(mut output) = self.output.take() {
            self.anchor += output.stop();
            self.underruns = self.underruns.saturating_add(output.underruns());
        }
        self.producer = None;
        self.buffer = AdaptiveBufferPolicy::default();
        self.cursor = 0;
        if self.policy == ResourceMode::Recovery {
            self.decoder.reclaim_scratch();
        }
    }

    fn seek_decoder(&mut self) -> Result<()> {
        self.decoder
            .seek(self.decoder.token(), self.anchor)
            .map(|_| ())
            .map_err(|error| {
                self.state = BufferState::Error;
                audio_error(error)
            })
    }
}

fn is_local_drive(path: &[u16]) -> bool {
    let [letter, 58, 92, ..] = path else {
        return false;
    };
    if !matches!(*letter, 65..=90 | 97..=122) {
        return false;
    }
    let root = [*letter, 58, 92, 0];
    // Removable, fixed, CD-ROM and RAM disk are local. Mapped drives are DRIVE_REMOTE (4).
    matches!(
        unsafe { GetDriveTypeW(PCWSTR(root.as_ptr())) },
        2 | 3 | 5 | 6
    )
}

fn open_local(path: &str) -> Result<File> {
    let utf16 = path.replace('/', "\\").encode_utf16().collect::<Vec<_>>();
    if !is_local_drive(&utf16) {
        return Err(Error::from_reason("SOURCE_NOT_LOCAL"));
    }
    let file = File::open(path).map_err(|_| Error::from_reason("SOURCE_IO"))?;
    let mut resolved = vec![0; 32_768];
    let length = unsafe {
        GetFinalPathNameByHandleW(HANDLE(file.as_raw_handle()), &mut resolved, VOLUME_NAME_DOS)
    } as usize;
    if length >= resolved.len() || length <= 4 || !is_local_drive(&resolved[4..length]) {
        return Err(Error::from_reason("SOURCE_NOT_LOCAL"));
    }
    Ok(file)
}

impl AudioTrack {
    fn seconds(&self, frames: u64) -> f64 {
        frames as f64 / f64::from(self.decoder.format().sample_rate_hz())
    }

    fn budget(&self) -> Result<ResourceBudgetManager> {
        ResourceBudgetManager::new(
            self.policy,
            self.decoder.format().frame_bytes(),
            self.decoder.scratch_limit(),
        )
        .ok_or_else(|| Error::from_reason("UNSUPPORTED_FORMAT"))
    }

    fn prepare(&mut self) -> Result<PcmConsumer> {
        self.state = BufferState::Priming;
        let format = self.decoder.format();
        self.buffer = AdaptiveBufferPolicy::calculate(
            format,
            self.policy.buffer_ms(),
            self.budget()?.ring_target(),
        )
        .ok_or_else(|| Error::from_reason("UNSUPPORTED_FORMAT"))?;
        let (producer, consumer) = pcm_ring(self.buffer.capacity_frames, format.frame_bytes())
            .ok_or_else(|| Error::from_reason("UNSUPPORTED_FORMAT"))?;
        if !matches!(self.decoder.state(), DecodeState::Ready | DecodeState::Eof)
            || self.state_needs_rewind()
        {
            self.seek_decoder()?;
        }
        self.producer = Some(producer);
        self.eof = false;
        self.cursor = 0;
        self.refilling = true;
        self.fill()?;
        Ok(consumer)
    }

    fn state_needs_rewind(&self) -> bool {
        self.decoder.state() == DecodeState::Eof && self.decoder.total_frames() != Some(self.anchor)
    }

    fn fill(&mut self) -> Result<()> {
        let producer = self
            .producer
            .as_mut()
            .expect("producer exists while filling");
        let width = self.decoder.format().frame_bytes();
        let token = self.decoder.token();
        // Bound work per timer tick and keep at most one packet outside the ring.
        for _ in 0..64 {
            let needed = self
                .buffer
                .high_watermark_frames
                .saturating_sub(producer.occupancy());
            if needed == 0 || self.eof {
                self.refilling = false;
                break;
            }
            if self.cursor == self.decoder.current_pcm(token).map_err(audio_error)?.len() {
                if self.decoder.next_pcm(token).map_err(audio_error)?.is_none() {
                    self.eof = true;
                    self.refilling = false;
                    if let Some(output) = &self.output {
                        output.finish_input();
                    }
                    break;
                }
                self.cursor = 0;
            }
            let pcm = self.decoder.current_pcm(token).map_err(audio_error)?;
            let end = (self.cursor + needed * width).min(pcm.len());
            self.cursor += producer.write(&pcm[self.cursor..end]) * width;
        }
        Ok(())
    }
}
