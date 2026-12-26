use std::{
    fs::File,
    os::windows::io::AsRawHandle,
    path::Path,
    sync::atomic::AtomicBool,
};

use not_audio::{
    AdaptiveBufferPolicy, BufferState, DecodeError, DecodeState, LocalDecoder, PcmConsumer,
    PcmFormat, PcmProducer, SOURCE_CACHE_BYTES, encoding_details, pcm_ring,
};
pub use not_audio::ReferenceDecodeReport;
use not_core::resource::{
    BudgetEntry, Mode as ResourceMode, ResourceBudgetManager, SOURCE_READ_AHEAD_BYTES,
};
use serde::{Deserialize, Serialize};
use windows::{
    Win32::{
        Foundation::HANDLE,
        Storage::FileSystem::{GetDriveTypeW, GetFinalPathNameByHandleW, VOLUME_NAME_DOS},
    },
    core::PCWSTR,
};

use crate::{
    AudioError,
    dsp::{AudioDspInput, AudioDspTarget, AudioVisualization, DspSettings},
    output::{Mode, Output, RenderSource},
};

const _: () = assert!(SOURCE_CACHE_BYTES == SOURCE_READ_AHEAD_BYTES);

pub fn audio_error(error: DecodeError) -> AudioError {
    match error {
        DecodeError::SourceIo => AudioError::new("SOURCE_IO", "Failed to read audio source"),
        DecodeError::Unsupported => {
            AudioError::new("UNSUPPORTED_FORMAT", "Audio format or codec is unsupported")
        }
        DecodeError::Corrupt => AudioError::new("CORRUPT_SOURCE", "Audio file is corrupt"),
        DecodeError::SeekFailed => AudioError::new("SEEK_FAILED", "Failed to seek audio stream"),
        DecodeError::Cancelled => AudioError::new("STALE_GENERATION", "Decode generation cancelled"),
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTrackInfo {
    pub codec: String,
    pub is_lossless: bool,
    pub sample_rate_hz: u32,
    pub channels: u32,
    pub channel_mask: u32,
    pub sample_type: String,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub duration_seconds: Option<f64>,
    pub total_frames: Option<u64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputInfo {
    pub device_id: String,
    pub device_name: Option<String>,
    pub mode: String,
    pub fallback_reason: Option<String>,
    pub sample_rate_hz: u32,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub channels: u32,
    pub buffer_frames: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTick {
    pub position_seconds: f64,
    pub ended: bool,
    pub buffering: bool,
    pub underruns: u64,
}

#[derive(Clone, Debug)]
pub struct TrackRawMetrics {
    pub generation: u64,
    pub revision: u64,
    pub state: &'static str,
    pub occupancy_frames: u32,
    pub capacity_frames: u32,
    pub low_watermark_frames: u32,
    pub high_watermark_frames: u32,
    pub underruns: u64,
    pub seek_cancellations: u64,
    pub bytes_read: u64,
    pub bytes_reused: u64,
    pub budgets: Vec<BudgetEntry>,
}

pub struct AudioTrack {
    decoder: LocalDecoder,
    dsp: DspSettings,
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

impl AudioTrack {
    pub fn open(path: &str, generation: u64) -> Result<Self, AudioError> {
        Self::open_with_policy(path, generation, ResourceMode::Balanced)
    }

    pub fn open_with_policy(
        path: &str,
        generation: u64,
        policy: ResourceMode,
    ) -> Result<Self, AudioError> {
        if generation == 0 {
            return Err(AudioError::new("INVALID_REQUEST", "Generation must be >= 1"));
        }
        let decoder =
            LocalDecoder::from_file(open_local(path)?, generation).map_err(audio_error)?;
        Ok(Self {
            decoder,
            dsp: DspSettings::default(),
            pure: false,
            producer: None,
            output: None,
            cursor: 0,
            anchor: 0,
            eof: false,
            policy,
            buffer: AdaptiveBufferPolicy::default(),
            state: BufferState::Empty,
            refilling: false,
            underruns: 0,
            seek_cancellations: 0,
        })
    }

    pub fn format(&self) -> PcmFormat {
        self.decoder.format()
    }

    pub fn is_playing(&self) -> bool {
        self.output.is_some()
    }

    pub fn position_seconds(&self) -> f64 {
        let played = self.output.as_ref().map_or(0, Output::played);
        self.seconds(self.anchor + played)
    }

    pub fn info(&self) -> AudioTrackInfo {
        let format = self.decoder.format();
        let codec = self.decoder.codec();
        let (sample_type, valid_bits, container_bits) = encoding_details(format.encoding());
        AudioTrackInfo {
            codec: codec.as_str().into(),
            is_lossless: codec.is_lossless(),
            sample_rate_hz: format.sample_rate_hz(),
            channels: u32::from(format.channels()),
            channel_mask: format.channel_mask(),
            sample_type: sample_type.into(),
            valid_bits,
            container_bits,
            duration_seconds: self.decoder.total_frames().map(|f| self.seconds(f)),
            total_frames: self.decoder.total_frames(),
        }
    }

    pub fn play(
        &mut self,
        mode: Mode,
        device: Option<String>,
        fallback: bool,
        pure: bool,
    ) -> Result<AudioOutputInfo, AudioError> {
        if self.output.is_some() {
            return Err(AudioError::new("INVALID_STATE", "Track is already playing"));
        }
        if matches!(self.state, BufferState::Cancelled | BufferState::Error) {
            return Err(AudioError::new(
                "INVALID_STATE",
                "Track is closed or in error state",
            ));
        }
        self.pure = pure;
        if self.pure && (mode != Mode::Exclusive || fallback) {
            return Err(AudioError::new(
                "PURE_AUDIO_CONFLICT",
                "Pure audio requires WASAPI Exclusive with fallback disabled",
            ));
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

    pub fn set_dsp(&mut self, input: AudioDspInput) -> Result<AudioDspTarget, AudioError> {
        self.dsp
            .update(input, self.decoder.format().sample_rate_hz())
    }

    pub fn next_dsp_revision(&self) -> u64 {
        self.dsp.revision().saturating_add(1)
    }

    pub fn set_volume(
        &mut self,
        volume: f64,
        muted: bool,
        spectrum_enabled: bool,
    ) -> Result<AudioDspTarget, AudioError> {
        let next_rev = self.next_dsp_revision();
        let input = AudioDspInput::flat(next_rev, volume, muted, spectrum_enabled);
        self.set_dsp(input)
    }

    pub fn dsp_bypassed(&self) -> bool {
        self.pure || self.dsp.is_bypassed()
    }

    pub fn digital_gain(&self) -> f64 {
        if self.pure {
            1.0
        } else {
            self.dsp.digital_gain()
        }
    }

    pub fn visualization(&self) -> Option<AudioVisualization> {
        if self.pure || self.output.is_none() {
            return None;
        }
        self.dsp
            .visualization(self.decoder.format().sample_rate_hz())
    }

    pub fn set_resource_mode(&mut self, mode: ResourceMode) {
        self.policy = mode;
        if self.policy == ResourceMode::Recovery && self.output.is_none() {
            self.decoder.reclaim_scratch();
            self.cursor = 0;
        }
    }

    pub fn raw_metrics(&self) -> Result<TrackRawMetrics, AudioError> {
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
            .ok_or_else(|| AudioError::new("OUTPUT_FAILED", "Budget metrics unavailable"))?;
        Ok(TrackRawMetrics {
            generation: token.generation,
            revision: token.revision(),
            state: self.state.name(),
            occupancy_frames: occupancy as u32,
            capacity_frames: self.buffer.capacity_frames as u32,
            low_watermark_frames: self.buffer.low_watermark_frames as u32,
            high_watermark_frames: self.buffer.high_watermark_frames as u32,
            underruns,
            seek_cancellations: self.seek_cancellations,
            bytes_read: self.decoder.bytes_read(),
            bytes_reused: self.decoder.bytes_reused(),
            budgets: budgets.to_vec(),
        })
    }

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

    pub fn close(&mut self) {
        self.release_output();
        self.decoder.stop();
        self.state = BufferState::Cancelled;
    }

    pub fn seek(&mut self, seconds: f64, superseded: u32) -> Result<f64, AudioError> {
        if !seconds.is_finite() || seconds < 0.0 {
            return Err(AudioError::new(
                "INVALID_REQUEST",
                "Seek position must be finite and >= 0",
            ));
        }
        if matches!(self.state, BufferState::Cancelled | BufferState::Error) {
            return Err(AudioError::new(
                "INVALID_STATE",
                "Cannot seek a closed or errored track",
            ));
        }
        self.release_output();
        self.seek_cancellations = self.seek_cancellations.saturating_add(u64::from(superseded));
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

    pub fn tick(&mut self) -> Result<AudioTick, AudioError> {
        let output = self
            .output
            .as_ref()
            .ok_or_else(|| AudioError::new("INVALID_STATE", "Output is not active"))?;
        if let Some(error) = output.failure() {
            self.release_output();
            self.state = BufferState::Error;
            return Err(AudioError::new(error.code(), "WASAPI render error"));
        }
        let ended = output.drained();
        let buffering = output.buffering();
        let position_seconds = self.seconds(self.anchor + output.played());
        let underruns = self.underruns.saturating_add(output.underruns());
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
            underruns,
        })
    }

    fn start_output(
        &mut self,
        device: Option<String>,
        mode: Mode,
        fallback: bool,
    ) -> Result<AudioOutputInfo, AudioError> {
        let consumer = self.prepare()?;
        self.state = BufferState::Ready;
        let format = self.decoder.format();
        let dsp = (!self.pure).then(|| {
            self.dsp
                .render(format, self.anchor, self.decoder.total_frames())
        });
        let output = Output::start(
            RenderSource {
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
        .map_err(|error| AudioError::new(error.code(), "Failed to start WASAPI output"))?;
        let (_, valid_bits, container_bits) = encoding_details(format.encoding());
        let info = AudioOutputInfo {
            mode: if output.mode == Mode::Exclusive {
                "exclusive"
            } else {
                "shared"
            }
            .into(),
            device_id: output.device.clone(),
            device_name: output.device_name.clone(),
            fallback_reason: output.fallback.map(|error| error.code().into()),
            sample_rate_hz: format.sample_rate_hz(),
            valid_bits,
            container_bits,
            channels: u32::from(format.channels()),
            buffer_frames: output.buffer_frames,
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

    fn seek_decoder(&mut self) -> Result<(), AudioError> {
        self.decoder
            .seek(self.decoder.token(), self.anchor)
            .map(|_| ())
            .map_err(|error| {
                self.state = BufferState::Error;
                audio_error(error)
            })
    }

    fn seconds(&self, frames: u64) -> f64 {
        frames as f64 / f64::from(self.decoder.format().sample_rate_hz())
    }

    fn budget(&self) -> Result<ResourceBudgetManager, AudioError> {
        ResourceBudgetManager::new(
            self.policy,
            self.decoder.format().frame_bytes(),
            self.decoder.scratch_limit(),
        )
        .ok_or_else(|| AudioError::new("UNSUPPORTED_FORMAT", "Unsupported buffer budget format"))
    }

    fn prepare(&mut self) -> Result<PcmConsumer, AudioError> {
        self.state = BufferState::Priming;
        let format = self.decoder.format();
        self.buffer = AdaptiveBufferPolicy::calculate(
            format,
            self.policy.buffer_ms(),
            self.budget()?.ring_target(),
        )
        .ok_or_else(|| AudioError::new("UNSUPPORTED_FORMAT", "Unsupported adaptive buffer format"))?;
        let (producer, consumer) = pcm_ring(self.buffer.capacity_frames, format.frame_bytes())
            .ok_or_else(|| AudioError::new("UNSUPPORTED_FORMAT", "Invalid PCM ring parameters"))?;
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

    fn fill(&mut self) -> Result<(), AudioError> {
        let producer = self
            .producer
            .as_mut()
            .expect("producer exists while filling");
        let width = self.decoder.format().frame_bytes();
        let token = self.decoder.token();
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

fn is_local_drive(path: &[u16]) -> bool {
    let [letter, 58, 92, ..] = path else {
        return false;
    };
    if !matches!(*letter, 65..=90 | 97..=122) {
        return false;
    }
    let root = [*letter, 58, 92, 0];
    matches!(
        unsafe { GetDriveTypeW(PCWSTR(root.as_ptr())) },
        2 | 3 | 5 | 6
    )
}

pub fn open_local(path: &str) -> Result<File, AudioError> {
    let utf16 = path.replace('/', "\\").encode_utf16().collect::<Vec<_>>();
    if !is_local_drive(&utf16) {
        return Err(AudioError::new(
            "SOURCE_NOT_LOCAL",
            "Only local drive paths are allowed",
        ));
    }
    let file = File::open(path)
        .map_err(|err| AudioError::new("SOURCE_IO", format!("Unable to open file: {err}")))?;
    let mut resolved = vec![0; 32_768];
    let length = unsafe {
        GetFinalPathNameByHandleW(HANDLE(file.as_raw_handle()), &mut resolved, VOLUME_NAME_DOS)
    } as usize;
    if length >= resolved.len() || length <= 4 || !is_local_drive(&resolved[4..length]) {
        return Err(AudioError::new(
            "SOURCE_NOT_LOCAL",
            "Resolved target is not on a local drive",
        ));
    }
    Ok(file)
}

/// Delegates directly to `not_audio::waveform::decode_reference_pcm_sha256` after validating
/// local drive safety via `open_local`.
pub fn decode_reference_pcm_sha256(path: &Path) -> Result<ReferenceDecodeReport, AudioError> {
    let _guard = open_local(&path.to_string_lossy())?;
    not_audio::decode_reference_pcm_sha256(path).map_err(audio_error)
}

/// Delegates directly to `not_audio::waveform::compute_waveform_peaks` after local drive validation.
pub fn compute_waveform_peaks(path: &Path, bins: usize) -> Result<Vec<f32>, AudioError> {
    let _guard = open_local(&path.to_string_lossy())?;
    not_audio::compute_waveform_peaks(path, bins).map_err(audio_error)
}

/// Cancellable static waveform computation delegated to `not_audio::waveform`.
pub fn compute_waveform_peaks_cancellable(
    path: &Path,
    bins: usize,
    cancel: &AtomicBool,
) -> Result<Vec<f32>, AudioError> {
    let _guard = open_local(&path.to_string_lossy())?;
    not_audio::compute_waveform_peaks_cancellable(path, bins, cancel).map_err(audio_error)
}
