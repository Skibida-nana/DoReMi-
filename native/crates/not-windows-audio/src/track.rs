use std::{fs::File, os::windows::io::AsRawHandle, path::Path};

use not_audio::{
    AdaptiveBufferPolicy, BufferState, Codec, DecodeError, DecodeState, LocalDecoder, PcmConsumer,
    PcmFormat, PcmProducer, SOURCE_CACHE_BYTES, SampleEncoding,
    dsp::{Plan, Processor},
    pcm_ring,
};
use not_core::resource::{Mode as ResourceMode, ResourceBudgetManager, SOURCE_READ_AHEAD_BYTES};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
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

fn audio_error(error: DecodeError) -> AudioError {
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
    pub mode: String,
    pub fallback_reason: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTick {
    pub position_seconds: f64,
    pub ended: bool,
    pub buffering: bool,
    pub underruns: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceDecodeReport {
    pub codec: String,
    pub sample_rate_hz: u32,
    pub channels: u16,
    pub sample_type: String,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub total_frames: Option<u64>,
    pub decoded_frames: u64,
    pub decoded_bytes: u64,
    pub pcm_sha256: String,
    pub dsp_bypass_sha256: String,
    pub dsp_bypass_bit_exact: bool,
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
            policy: ResourceMode::Balanced,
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
        let (sample_type, valid_bits, container_bits) = encoding_details(format.encoding());
        AudioTrackInfo {
            codec: codec_name(self.decoder.codec()).into(),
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

    pub fn set_volume(
        &mut self,
        volume: f64,
        muted: bool,
        spectrum_enabled: bool,
    ) -> Result<AudioDspTarget, AudioError> {
        let next_rev = self.dsp.revision().saturating_add(1);
        let input = AudioDspInput::flat(next_rev, volume, muted, spectrum_enabled);
        self.set_dsp(input)
    }

    pub fn dsp_bypassed(&self) -> bool {
        self.pure || self.dsp.is_bypassed()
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

fn codec_name(codec: Codec) -> &'static str {
    match codec {
        Codec::Flac => "FLAC",
        Codec::Alac => "ALAC",
        Codec::WavPcm => "WAV_PCM",
    }
}

fn encoding_details(encoding: SampleEncoding) -> (&'static str, u32, u32) {
    match encoding {
        SampleEncoding::Int16 => ("signed-int", 16, 16),
        SampleEncoding::Int24Packed => ("signed-int", 24, 24),
        SampleEncoding::Int24In32 => ("signed-int", 24, 32),
        SampleEncoding::Int32 => ("signed-int", 32, 32),
        SampleEncoding::Float32 => ("float", 32, 32),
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

/// Decodes a file end-to-end via `not_audio::LocalDecoder`, hashes canonical PCM bytes,
/// and verifies DSP unity-bypass produces bit-exact identical output.
pub fn decode_reference_pcm_sha256(path: &Path) -> Result<ReferenceDecodeReport, AudioError> {
    let mut decoder = LocalDecoder::open(path, 1).map_err(audio_error)?;
    let format = decoder.format();
    let total_frames = decoder.total_frames();
    let frame_bytes = format.frame_bytes();
    let token = decoder.token();

    let mut raw_hasher = Sha256::new();
    let mut dsp_hasher = Sha256::new();
    let mut processor = Processor::new(format, 0, total_frames, Plan::default());
    let mut scratch = Vec::new();
    let mut decoded_bytes = 0u64;

    while let Some(pcm) = decoder.next_pcm(token).map_err(audio_error)? {
        raw_hasher.update(pcm);
        decoded_bytes += pcm.len() as u64;

        scratch.clear();
        scratch.extend_from_slice(pcm);
        processor.process(&mut scratch, |_| {});
        dsp_hasher.update(&scratch);
    }

    let pcm_sha256 = hex_upper(&raw_hasher.finalize());
    let dsp_bypass_sha256 = hex_upper(&dsp_hasher.finalize());
    let (sample_type, valid_bits, container_bits) = encoding_details(format.encoding());

    Ok(ReferenceDecodeReport {
        codec: codec_name(decoder.codec()).into(),
        sample_rate_hz: format.sample_rate_hz(),
        channels: format.channels(),
        sample_type: sample_type.into(),
        valid_bits,
        container_bits,
        total_frames,
        decoded_frames: if frame_bytes > 0 {
            decoded_bytes / frame_bytes as u64
        } else {
            0
        },
        decoded_bytes,
        dsp_bypass_bit_exact: pcm_sha256 == dsp_bypass_sha256 && processor.bypassed(),
        pcm_sha256,
        dsp_bypass_sha256,
    })
}

/// Computes normalized static waveform peaks `[0.04..1.0]` directly via `not_audio::LocalDecoder`
/// with zero FFmpeg dependency.
pub fn compute_waveform_peaks(path: &Path, bins: usize) -> Result<Vec<f32>, AudioError> {
    let bins = bins.clamp(16, 512);
    let mut decoder = LocalDecoder::open(path, 1).map_err(audio_error)?;
    let format = decoder.format();
    let channels = usize::from(format.channels()).max(1);
    let frame_bytes = format.frame_bytes();
    let token = decoder.token();

    let mut frame_peaks: Vec<f32> = Vec::with_capacity(
        decoder
            .total_frames()
            .map(|f| (f as usize / 256).min(131_072))
            .unwrap_or(4096),
    );
    let mut block_peak = 0.0f32;
    let mut block_frames = 0usize;

    while let Some(pcm) = decoder.next_pcm(token).map_err(audio_error)? {
        for frame in pcm.chunks_exact(frame_bytes) {
            let sample_peak = frame_abs_peak(frame, channels, format.encoding());
            if sample_peak > block_peak {
                block_peak = sample_peak;
            }
            block_frames += 1;
            if block_frames >= 256 {
                frame_peaks.push(block_peak);
                block_peak = 0.0;
                block_frames = 0;
            }
        }
    }
    if block_frames > 0 {
        frame_peaks.push(block_peak);
    }
    if frame_peaks.is_empty() {
        return Ok(vec![0.04; bins]);
    }
    let global_max = frame_peaks
        .iter()
        .copied()
        .fold(0.0f32, f32::max);
    let scale = if global_max > 1e-5 { 1.0 / global_max } else { 1.0 };
    let mut out = vec![0.04f32; bins];
    let n = frame_peaks.len();
    for (i, slot) in out.iter_mut().enumerate() {
        let start = (i * n) / bins;
        let end = (((i + 1) * n) / bins).max(start + 1).min(n);
        let max_p = frame_peaks[start..end]
            .iter()
            .copied()
            .fold(0.0f32, f32::max);
        *slot = (max_p * scale).clamp(0.04, 1.0);
    }
    Ok(out)
}

fn frame_abs_peak(frame: &[u8], channels: usize, encoding: SampleEncoding) -> f32 {
    let mut peak = 0.0f32;
    let bps = frame.len() / channels;
    for ch in 0..channels {
        let slice = &frame[ch * bps..(ch + 1) * bps];
        let val = match encoding {
            SampleEncoding::Int16 => {
                let s = i16::from_le_bytes([slice[0], slice[1]]) as f32;
                (s / 32768.0).abs()
            }
            SampleEncoding::Int24Packed => {
                let sign = if slice[2] & 0x80 != 0 { 0xFF } else { 0x00 };
                let s = i32::from_le_bytes([slice[0], slice[1], slice[2], sign]) as f32;
                (s / 8_388_608.0).abs()
            }
            SampleEncoding::Int24In32 => {
                let s = (i32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]) >> 8) as f32;
                (s / 8_388_608.0).abs()
            }
            SampleEncoding::Int32 => {
                let s = i32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]) as f32;
                (s / 2_147_483_648.0).abs()
            }
            SampleEncoding::Float32 => {
                f32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]]).abs()
            }
        };
        if val > peak {
            peak = val;
        }
    }
    peak
}

fn hex_upper(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}
