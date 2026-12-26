use std::{
    fs::File,
    io::{self, ErrorKind, Read, Seek, SeekFrom},
    path::Path,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
};

use serde::{Deserialize, Serialize};
use symphonia::core::{
    audio::{AudioBuffer, AudioBufferRef, Channels, Signal},
    codecs::{
        CODEC_TYPE_AAC, CODEC_TYPE_ADPCM_IMA_WAV, CODEC_TYPE_ADPCM_MS, CODEC_TYPE_ALAC,
        CODEC_TYPE_FLAC, CODEC_TYPE_MP1, CODEC_TYPE_MP2, CODEC_TYPE_MP3, CODEC_TYPE_OPUS,
        CODEC_TYPE_PCM_F32BE, CODEC_TYPE_PCM_F32LE, CODEC_TYPE_PCM_F64BE, CODEC_TYPE_PCM_F64LE,
        CODEC_TYPE_PCM_S16BE, CODEC_TYPE_PCM_S16LE, CODEC_TYPE_PCM_S24BE, CODEC_TYPE_PCM_S24LE,
        CODEC_TYPE_PCM_S32BE, CODEC_TYPE_PCM_S32LE, CODEC_TYPE_PCM_U8, CODEC_TYPE_VORBIS,
        CodecParameters, CodecType, Decoder, DecoderOptions,
    },
    errors::Error,
    formats::{FormatOptions, FormatReader, Packet, SeekMode, SeekTo},
    io::{MediaSource, MediaSourceStream, MediaSourceStreamOptions},
    probe::Hint,
    sample::Sample,
    units::TimeBase,
};
use symphonia::default::get_probe;

use crate::{PcmFormat, SampleEncoding, opus_adapter::shared_codec_registry};

const MAX_PACKET_FRAMES: u64 = 65_536;
pub const SOURCE_CACHE_BYTES: usize = 64 * 1024;

struct CountedFile {
    file: File,
    length: u64,
    bytes_read: Arc<AtomicU64>,
}

impl Read for CountedFile {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        let count = self.file.read(bytes)?;
        let total = self.bytes_read.load(Ordering::Relaxed);
        self.bytes_read
            .store(total.saturating_add(count as u64), Ordering::Relaxed);
        Ok(count)
    }
}

impl Seek for CountedFile {
    fn seek(&mut self, from: SeekFrom) -> io::Result<u64> {
        self.file.seek(from)
    }
}

impl MediaSource for CountedFile {
    fn is_seekable(&self) -> bool {
        true
    }

    fn byte_len(&self) -> Option<u64> {
        Some(self.length)
    }
}

struct OffsetCountedFile {
    file: File,
    base_offset: u64,
    logical_len: u64,
    logical_pos: u64,
    bytes_read: Arc<AtomicU64>,
}

impl Read for OffsetCountedFile {
    fn read(&mut self, bytes: &mut [u8]) -> io::Result<usize> {
        let remaining = self.logical_len.saturating_sub(self.logical_pos);
        if remaining == 0 {
            return Ok(0);
        }
        let cap = bytes.len().min(remaining as usize);
        let count = self.file.read(&mut bytes[..cap])?;
        self.logical_pos = self.logical_pos.saturating_add(count as u64);
        let total = self.bytes_read.load(Ordering::Relaxed);
        self.bytes_read
            .store(total.saturating_add(count as u64), Ordering::Relaxed);
        Ok(count)
    }
}

impl Seek for OffsetCountedFile {
    fn seek(&mut self, from: SeekFrom) -> io::Result<u64> {
        let target: i128 = match from {
            SeekFrom::Start(off) => i128::from(off),
            SeekFrom::Current(delta) => i128::from(self.logical_pos) + i128::from(delta),
            SeekFrom::End(delta) => i128::from(self.logical_len) + i128::from(delta),
        };
        if target < 0 {
            return Err(io::Error::new(
                ErrorKind::InvalidInput,
                "Negative seek before stripped metadata boundary",
            ));
        }
        let clamped = u64::try_from(target).unwrap_or(u64::MAX);
        let phys = self.base_offset.saturating_add(clamped);
        self.file.seek(SeekFrom::Start(phys))?;
        self.logical_pos = clamped;
        Ok(self.logical_pos)
    }
}

impl MediaSource for OffsetCountedFile {
    fn is_seekable(&self) -> bool {
        true
    }

    fn byte_len(&self) -> Option<u64> {
        Some(self.logical_len)
    }
}

fn detect_leading_id3v2_end(file: &mut File, total_len: u64) -> Option<u64> {
    let mut offset = 0u64;
    for _ in 0..3 {
        if offset.saturating_add(10) >= total_len {
            break;
        }
        file.seek(SeekFrom::Start(offset)).ok()?;
        let mut hdr = [0u8; 10];
        file.read_exact(&mut hdr).ok()?;
        if &hdr[0..3] != b"ID3"
            || hdr[3] == 0xFF
            || hdr[4] == 0xFF
            || ((hdr[6] | hdr[7] | hdr[8] | hdr[9]) & 0x80) != 0
        {
            break;
        }
        let body = (u64::from(hdr[6]) << 21)
            | (u64::from(hdr[7]) << 14)
            | (u64::from(hdr[8]) << 7)
            | u64::from(hdr[9]);
        let footer = if (hdr[5] & 0x10) != 0 { 10 } else { 0 };
        let next = offset.saturating_add(10).saturating_add(body).saturating_add(footer);
        if next >= total_len {
            break;
        }
        offset = next;
    }
    (offset > 0).then_some(offset)
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum Codec {
    Flac,
    Alac,
    WavPcm,
    Mp3,
    Aac,
    Vorbis,
    Opus,
}

impl Codec {
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Flac => "FLAC",
            Self::Alac => "ALAC",
            Self::WavPcm => "WAV_PCM",
            Self::Mp3 => "MP3",
            Self::Aac => "AAC",
            Self::Vorbis => "VORBIS",
            Self::Opus => "OPUS",
        }
    }

    pub const fn is_lossless(self) -> bool {
        matches!(self, Self::Flac | Self::Alac | Self::WavPcm)
    }
}

fn classify_codec_type(codec_type: CodecType) -> Option<Codec> {
    match codec_type {
        CODEC_TYPE_ALAC => Some(Codec::Alac),
        CODEC_TYPE_FLAC => Some(Codec::Flac),
        CODEC_TYPE_PCM_S16LE
        | CODEC_TYPE_PCM_S24LE
        | CODEC_TYPE_PCM_S32LE
        | CODEC_TYPE_PCM_F32LE
        | CODEC_TYPE_PCM_S16BE
        | CODEC_TYPE_PCM_S24BE
        | CODEC_TYPE_PCM_S32BE
        | CODEC_TYPE_PCM_F32BE
        | CODEC_TYPE_PCM_F64LE
        | CODEC_TYPE_PCM_F64BE
        | CODEC_TYPE_PCM_U8
        | CODEC_TYPE_ADPCM_IMA_WAV
        | CODEC_TYPE_ADPCM_MS => Some(Codec::WavPcm),
        CODEC_TYPE_MP1 | CODEC_TYPE_MP2 | CODEC_TYPE_MP3 => Some(Codec::Mp3),
        CODEC_TYPE_AAC => Some(Codec::Aac),
        CODEC_TYPE_VORBIS => Some(Codec::Vorbis),
        CODEC_TYPE_OPUS => Some(Codec::Opus),
        _ => None,
    }
}

fn default_channel_mask_for_count(count: usize) -> u32 {
    match count {
        1 => Channels::FRONT_LEFT.bits(),
        2 => (Channels::FRONT_LEFT | Channels::FRONT_RIGHT).bits(),
        3 => (Channels::FRONT_LEFT | Channels::FRONT_CENTRE | Channels::FRONT_RIGHT).bits(),
        4 => {
            (Channels::FRONT_LEFT
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT)
                .bits()
        }
        5 => {
            (Channels::FRONT_LEFT
                | Channels::FRONT_CENTRE
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT)
                .bits()
        }
        6 => {
            (Channels::FRONT_LEFT
                | Channels::FRONT_CENTRE
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT
                | Channels::LFE1)
                .bits()
        }
        _ => 0,
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DecodeError {
    SourceIo,
    Unsupported,
    Corrupt,
    SeekFailed,
    Cancelled,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum DecodeState {
    Uninitialized,
    Opening,
    Ready,
    Decoding,
    Seeking,
    Eof,
    Stopping,
    Stopped,
    Error,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct DecodeToken {
    pub generation: u64,
    revision: u64,
}

impl DecodeToken {
    pub fn revision(self) -> u64 {
        self.revision
    }
}

pub struct LocalDecoder {
    reader: Option<Box<dyn FormatReader>>,
    decoder: Option<Box<dyn Decoder>>,
    track: u32,
    codec: Codec,
    format: PcmFormat,
    time_base: TimeBase,
    start_ts: u64,
    total: Option<u64>,
    next_frame: u64,
    seek_target_frame: Option<u64>,
    primed_ready: bool,
    token: DecodeToken,
    state: DecodeState,
    pcm: Vec<u8>,
    bytes_read: Arc<AtomicU64>,
    bytes_reused: u64,
}

impl LocalDecoder {
    pub fn open(path: &Path, generation: u64) -> Result<Self, DecodeError> {
        let file = File::open(path).map_err(|_| DecodeError::SourceIo)?;
        Self::from_file(file, generation)
    }

    pub fn from_file(file: File, generation: u64) -> Result<Self, DecodeError> {
        let metadata = file.metadata().map_err(|_| DecodeError::SourceIo)?;
        if !metadata.is_file() {
            return Err(DecodeError::SourceIo);
        }
        let len = metadata.len();
        if len == 0 {
            return Err(DecodeError::Corrupt);
        }
        let fallback_file = file.try_clone().ok();
        let bytes_read = Arc::new(AtomicU64::new(0));
        let source = CountedFile {
            file,
            length: len,
            bytes_read: Arc::clone(&bytes_read),
        };
        match Self::from_source(Box::new(source), generation, Arc::clone(&bytes_read)) {
            Ok(dec) => Ok(dec),
            Err(DecodeError::Corrupt) => {
                // Resilient recovery when a leading ID3v2 metadata tag is malformed
                // while the underlying audio frames remain intact.
                if let Some(mut retry_file) = fallback_file
                    && let Some(base_offset) = detect_leading_id3v2_end(&mut retry_file, len)
                    && retry_file.seek(SeekFrom::Start(base_offset)).is_ok()
                {
                    let offset_source = OffsetCountedFile {
                        file: retry_file,
                        base_offset,
                        logical_len: len - base_offset,
                        logical_pos: 0,
                        bytes_read: Arc::clone(&bytes_read),
                    };
                    return Self::from_source(Box::new(offset_source), generation, bytes_read);
                }
                Err(DecodeError::Corrupt)
            }
            Err(other) => Err(other),
        }
    }

    fn from_source(
        source: Box<dyn MediaSource>,
        generation: u64,
        bytes_read: Arc<AtomicU64>,
    ) -> Result<Self, DecodeError> {
        let stream = MediaSourceStream::new(
            source,
            MediaSourceStreamOptions {
                buffer_len: SOURCE_CACHE_BYTES,
            },
        );
        let mut reader = get_probe()
            .format(
                &Hint::new(),
                stream,
                &FormatOptions::default(),
                &Default::default(),
            )
            .map_err(map_error)?
            .format;

        // Prefer default_track if it is a supported audio codec; otherwise find the first supported
        // audio track (e.g., when an MP4/MKV carries an attached cover-art picture track at track 0).
        let selected_track = reader
            .default_track()
            .filter(|t| classify_codec_type(t.codec_params.codec).is_some())
            .or_else(|| {
                reader
                    .tracks()
                    .iter()
                    .find(|t| classify_codec_type(t.codec_params.codec).is_some())
            })
            .cloned()
            .ok_or(DecodeError::Unsupported)?;

        let track_id = selected_track.id;
        let params = &selected_track.codec_params;
        let codec = classify_codec_type(params.codec).ok_or(DecodeError::Unsupported)?;

        // ALAC's maximum frame size is declared in its 24-byte magic cookie.
        let alac_cookie = params
            .extra_data
            .as_deref()
            .filter(|_| codec == Codec::Alac)
            .and_then(normalize_alac_magic_cookie);
        let alac_frames =
            alac_cookie.map(|extra| u64::from(u32::from_be_bytes(extra[..4].try_into().unwrap())));
        if params
            .max_frames_per_packet
            .or(alac_frames)
            .is_some_and(|n| n == 0 || n > MAX_PACKET_FRAMES)
        {
            return Err(DecodeError::Unsupported);
        }

        let mut normalized_params = params.clone();
        if codec == Codec::Alac
            && let Some(cookie) = alac_cookie
            && params.extra_data.as_ref().is_some_and(|raw| raw.len() != 24)
        {
            normalized_params.with_extra_data(cookie.to_vec().into_boxed_slice());
        }

        let mut decoder = shared_codec_registry()
            .make(&normalized_params, &DecoderOptions::default())
            .map_err(map_error)?;

        let decoded = decoder.codec_params().clone();
        let last_spec = *decoder.last_decoded().spec();

        let mut rate = if last_spec.rate > 0 {
            last_spec.rate
        } else {
            decoded
                .sample_rate
                .or(params.sample_rate)
                .unwrap_or(0)
        };

        let mut channel_count = if !last_spec.channels.is_empty() {
            last_spec.channels.count()
        } else {
            decoded
                .channels
                .or(params.channels)
                .map(|c| c.count())
                .unwrap_or(0)
        };

        let mut channel_mask = if !last_spec.channels.is_empty() {
            last_spec.channels.bits()
        } else {
            decoded
                .channels
                .or(params.channels)
                .map(|c| c.bits())
                .unwrap_or_else(|| default_channel_mask_for_count(channel_count))
        };

        let bits = alac_cookie
            .map(|extra| u32::from(extra[5]))
            .or(decoded.bits_per_sample)
            .or(params.bits_per_sample);

        let encoding = resolve_sample_encoding(codec, params.codec, bits)?;

        let mut primed_pcm = Vec::new();
        let mut primed_frames = 0u64;
        let mut primed_ready = false;

        // Lossy streams (such as raw ADTS AAC or headerless MP3) may not populate sample_rate or
        // channel layout until the first audio packet is decoded. Prime 1 packet if needed so format
        // comes strictly from real decoded audio samples and zero audio frames are lost.
        if rate == 0 || channel_count == 0 {
            loop {
                let packet = match reader.next_packet() {
                    Ok(pkt) => pkt,
                    Err(Error::IoError(err)) if err.kind() == ErrorKind::UnexpectedEof => {
                        return Err(DecodeError::Corrupt);
                    }
                    Err(err) => return Err(map_error(err)),
                };
                if packet.track_id() != track_id {
                    continue;
                }
                if packet.data.len() > 4 * 1024 * 1024 {
                    return Err(DecodeError::Corrupt);
                }
                let audio = decoder.decode(&packet).map_err(map_error)?;
                let spec = *audio.spec();
                if spec.rate == 0 || spec.channels.is_empty() {
                    return Err(DecodeError::Corrupt);
                }
                if audio.frames() == 0 {
                    continue;
                }
                rate = spec.rate;
                channel_count = spec.channels.count();
                channel_mask = spec.channels.bits();
                let fmt = PcmFormat::new(
                    rate,
                    channel_count as u16,
                    channel_mask,
                    encoding,
                )
                .ok_or(DecodeError::Unsupported)?;
                primed_frames = audio.frames() as u64;
                write_audio_buffer_to_pcm(fmt.encoding(), audio, 0, &mut primed_pcm)?;
                primed_ready = true;
                break;
            }
        }

        if channel_mask == 0 {
            channel_mask = default_channel_mask_for_count(channel_count);
        }

        let format = PcmFormat::new(rate, channel_count as u16, channel_mask, encoding)
            .ok_or(DecodeError::Unsupported)?;
        let time_base = params.time_base.unwrap_or_else(|| TimeBase::new(1, rate));
        let total = params
            .n_frames
            .map(|ticks| to_frame(ticks, time_base, rate))
            .filter(|&frames| frames > 0);
        let start_ts = params.start_ts;

        Ok(Self {
            reader: Some(reader),
            decoder: Some(decoder),
            track: track_id,
            codec,
            format,
            time_base,
            start_ts,
            total,
            next_frame: primed_frames,
            seek_target_frame: None,
            primed_ready,
            token: DecodeToken {
                generation,
                revision: 0,
            },
            state: DecodeState::Ready,
            pcm: primed_pcm,
            bytes_read,
            bytes_reused: 0,
        })
    }

    pub fn codec(&self) -> Codec {
        self.codec
    }
    pub fn format(&self) -> PcmFormat {
        self.format
    }
    pub fn total_frames(&self) -> Option<u64> {
        self.total
    }
    pub fn token(&self) -> DecodeToken {
        self.token
    }
    pub fn state(&self) -> DecodeState {
        self.state
    }

    pub fn scratch_limit(&self) -> usize {
        MAX_PACKET_FRAMES as usize * self.format.frame_bytes()
    }

    pub fn scratch_capacity(&self) -> usize {
        self.pcm.capacity()
    }

    pub fn reclaim_scratch(&mut self) {
        if !self.primed_ready {
            self.pcm = Vec::new();
        }
    }

    pub fn bytes_read(&self) -> u64 {
        self.bytes_read.load(Ordering::Relaxed)
    }

    pub fn bytes_reused(&self) -> u64 {
        self.bytes_reused
    }

    /// This slice is valid only for the current, successfully decoded packet.
    pub fn current_pcm(&self, token: DecodeToken) -> Result<&[u8], DecodeError> {
        self.check(token)?;
        Ok(&self.pcm)
    }

    pub fn stop(&mut self) {
        self.state = DecodeState::Stopping;
        self.decoder = None;
        self.reader = None;
        self.primed_ready = false;
        self.pcm = Vec::new();
        self.state = DecodeState::Stopped;
    }

    pub fn seek(&mut self, token: DecodeToken, frame: u64) -> Result<DecodeToken, DecodeError> {
        self.check(token)?;
        self.token.revision = self
            .token
            .revision
            .checked_add(1)
            .ok_or(DecodeError::SeekFailed)?;
        self.state = DecodeState::Seeking;
        self.primed_ready = false;
        self.pcm.clear();
        self.next_frame = self.total.map_or(frame, |total| frame.min(total));
        if self.total == Some(self.next_frame) {
            self.state = DecodeState::Eof;
            return Ok(self.token);
        }
        let rate = self.format.sample_rate_hz();
        let ticks = u128::from(self.next_frame) * u128::from(self.time_base.denom)
            / (u128::from(rate) * u128::from(self.time_base.numer));
        let ts = self
            .start_ts
            .saturating_add(u64::try_from(ticks).unwrap_or(u64::MAX));
        let reader = self.reader.as_mut().ok_or(DecodeError::Cancelled)?;

        let result = match reader.seek(
            SeekMode::Accurate,
            SeekTo::TimeStamp {
                ts,
                track_id: self.track,
            },
        ) {
            Ok(seeked) => Ok(seeked),
            Err(_) if !self.codec.is_lossless() => reader.seek(
                SeekMode::Coarse,
                SeekTo::TimeStamp {
                    ts,
                    track_id: self.track,
                },
            ),
            Err(err) => Err(err),
        };

        match result {
            Ok(seeked) if self.codec.is_lossless() && seeked.actual_ts > ts => {
                self.state = DecodeState::Error;
                return Err(DecodeError::SeekFailed);
            }
            Ok(seeked) => {
                if !self.codec.is_lossless() {
                    let actual_frame = to_frame(
                        seeked.actual_ts.saturating_sub(self.start_ts),
                        self.time_base,
                        rate,
                    );
                    self.seek_target_frame = Some(self.next_frame);
                    self.next_frame = actual_frame;
                } else {
                    self.seek_target_frame = None;
                }
            }
            Err(_) => {
                self.state = DecodeState::Error;
                return Err(DecodeError::SeekFailed);
            }
        }

        self.decoder.as_mut().ok_or(DecodeError::Cancelled)?.reset();
        self.state = DecodeState::Ready;
        Ok(self.token)
    }

    pub fn next_pcm(&mut self, token: DecodeToken) -> Result<Option<&[u8]>, DecodeError> {
        self.check(token)?;
        if self.state == DecodeState::Eof {
            return Ok(None);
        }
        if self.primed_ready {
            self.primed_ready = false;
            self.state = DecodeState::Decoding;
            return Ok(Some(&self.pcm));
        }
        self.state = DecodeState::Decoding;
        match self.decode_packet() {
            Ok(true) => Ok(Some(&self.pcm)),
            Ok(false) => {
                self.pcm.clear();
                self.state = DecodeState::Eof;
                self.total = Some(self.next_frame);
                Ok(None)
            }
            Err(error) => {
                self.pcm.clear();
                self.state = DecodeState::Error;
                Err(error)
            }
        }
    }

    fn check(&self, token: DecodeToken) -> Result<(), DecodeError> {
        if self.token != token || self.state == DecodeState::Stopped {
            return Err(DecodeError::Cancelled);
        }
        if self.state == DecodeState::Error {
            return Err(DecodeError::Corrupt);
        }
        Ok(())
    }

    fn decode_packet(&mut self) -> Result<bool, DecodeError> {
        let rate = self.format.sample_rate_hz();
        let is_lossless = self.codec.is_lossless();
        let reader = self.reader.as_mut().ok_or(DecodeError::Cancelled)?;
        let decoder = self.decoder.as_mut().ok_or(DecodeError::Cancelled)?;
        loop {
            let packet = match reader.next_packet() {
                Ok(packet) => packet,
                Err(Error::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => {
                    if self.next_frame == 0 {
                        return Err(DecodeError::Corrupt);
                    }
                    if is_lossless && self.total.is_some_and(|frames| self.next_frame < frames) {
                        return Err(DecodeError::Corrupt);
                    }
                    // For lossy streams with container-declared duration, reject severely truncated
                    // streams (< 90% of declared frames when not seeked, accounting for encoder padding).
                    if !is_lossless
                        && self.seek_target_frame.is_none()
                        && self.total.is_some_and(|frames| {
                            frames > u64::from(rate) && self.next_frame.saturating_mul(10) < frames.saturating_mul(9)
                        })
                    {
                        return Err(DecodeError::Corrupt);
                    }
                    return Ok(false);
                }
                Err(error) => return Err(map_error(error)),
            };
            if packet.track_id() != self.track {
                continue;
            }
            if packet.data.len() > 4 * 1024 * 1024 {
                return Err(DecodeError::Corrupt);
            }

            let first = if is_lossless {
                let ts_frame = to_frame(
                    packet.ts().saturating_sub(self.start_ts),
                    self.time_base,
                    rate,
                );
                if to_frame(packet.dur(), self.time_base, rate) > MAX_PACKET_FRAMES
                    || ts_frame > self.next_frame
                {
                    return Err(DecodeError::Corrupt);
                }
                ts_frame
            } else {
                self.next_frame
            };

            let audio = decoder.decode(&packet).map_err(map_error)?;
            if audio.frames() == 0 {
                // E.g. Opus pre-skip packet completely trimmed cleanly
                continue;
            }
            if audio.frames() as u64 > MAX_PACKET_FRAMES
                || audio.spec().rate != rate
                || audio.spec().channels.count() != usize::from(self.format.channels())
            {
                return Err(DecodeError::Corrupt);
            }
            if is_lossless && audio.spec().channels.bits() != self.format.channel_mask() {
                return Err(DecodeError::Corrupt);
            }

            let skip = if is_lossless {
                self.next_frame.saturating_sub(first)
            } else if let Some(target) = self.seek_target_frame {
                let delta = target.saturating_sub(self.next_frame);
                if delta >= audio.frames() as u64 {
                    self.next_frame = self.next_frame.saturating_add(audio.frames() as u64);
                    continue;
                }
                self.seek_target_frame = None;
                delta
            } else {
                0
            };

            if skip >= audio.frames() as u64 {
                continue;
            }

            let out_frames = audio.frames() - skip as usize;
            let bytes = out_frames * self.format.frame_bytes();
            let reused = self.pcm.capacity() >= bytes;
            self.pcm.clear();
            if !reused {
                self.pcm = Vec::new();
                self.pcm
                    .try_reserve_exact(bytes)
                    .map_err(|_| DecodeError::SourceIo)?;
            }

            if is_lossless {
                self.next_frame = first + audio.frames() as u64;
            } else {
                self.next_frame = self.next_frame.saturating_add(audio.frames() as u64);
            }

            write_audio_buffer_to_pcm(
                self.format.encoding(),
                audio,
                skip as usize,
                &mut self.pcm,
            )?;

            if reused {
                self.bytes_reused = self.bytes_reused.saturating_add(bytes as u64);
            }
            return Ok(true);
        }
    }
}

fn resolve_sample_encoding(
    codec: Codec,
    codec_type: CodecType,
    bits: Option<u32>,
) -> Result<SampleEncoding, DecodeError> {
    if !codec.is_lossless() {
        return Ok(SampleEncoding::Float32);
    }
    match (codec_type, bits) {
        (
            CODEC_TYPE_PCM_F32LE
            | CODEC_TYPE_PCM_F32BE
            | CODEC_TYPE_PCM_F64LE
            | CODEC_TYPE_PCM_F64BE,
            _,
        ) => Ok(SampleEncoding::Float32),
        (CODEC_TYPE_PCM_S32LE | CODEC_TYPE_PCM_S32BE, Some(24)) => Ok(SampleEncoding::Int24In32),
        (CODEC_TYPE_PCM_U8 | CODEC_TYPE_ADPCM_IMA_WAV | CODEC_TYPE_ADPCM_MS, _) => {
            Ok(SampleEncoding::Int16)
        }
        (_, Some(16)) => Ok(SampleEncoding::Int16),
        (_, Some(24)) => Ok(SampleEncoding::Int24Packed),
        (_, Some(32)) => Ok(SampleEncoding::Int32),
        _ => Err(DecodeError::Unsupported),
    }
}

fn write_audio_buffer_to_pcm(
    encoding: SampleEncoding,
    audio: AudioBufferRef<'_>,
    skip: usize,
    pcm: &mut Vec<u8>,
) -> Result<(), DecodeError> {
    match (encoding, audio) {
        (SampleEncoding::Int16, AudioBufferRef::S16(a)) => {
            interleave(&a, skip, |s| pcm.extend_from_slice(&s.to_le_bytes()));
        }
        (SampleEncoding::Int16, AudioBufferRef::S32(a)) => {
            interleave(&a, skip, |s| {
                pcm.extend_from_slice(&(s >> 16).to_le_bytes()[..2]);
            });
        }
        (SampleEncoding::Int16, AudioBufferRef::U8(a)) => {
            interleave(&a, skip, |s| {
                let s16 = (i16::from(s) - 128) << 8;
                pcm.extend_from_slice(&s16.to_le_bytes());
            });
        }
        (SampleEncoding::Int24Packed, AudioBufferRef::S24(a)) => {
            interleave(&a, skip, |s| {
                pcm.extend_from_slice(&s.inner().to_le_bytes()[..3]);
            });
        }
        (SampleEncoding::Int24Packed, AudioBufferRef::S32(a)) => {
            interleave(&a, skip, |s| pcm.extend_from_slice(&s.to_le_bytes()[1..]));
        }
        (SampleEncoding::Int24In32 | SampleEncoding::Int32, AudioBufferRef::S32(a)) => {
            interleave(&a, skip, |s| pcm.extend_from_slice(&s.to_le_bytes()));
        }
        (SampleEncoding::Float32, AudioBufferRef::F32(a)) => {
            interleave(&a, skip, |s| {
                let clean = if s.is_finite() { s } else { 0.0 };
                pcm.extend_from_slice(&clean.to_le_bytes());
            });
        }
        (SampleEncoding::Float32, AudioBufferRef::F64(a)) => {
            interleave(&a, skip, |s| {
                let clean = if s.is_finite() { s as f32 } else { 0.0 };
                pcm.extend_from_slice(&clean.to_le_bytes());
            });
        }
        (SampleEncoding::Float32, AudioBufferRef::S16(a)) => {
            interleave(&a, skip, |s| {
                let f = f32::from(s) / 32768.0;
                pcm.extend_from_slice(&f.to_le_bytes());
            });
        }
        (SampleEncoding::Float32, AudioBufferRef::S24(a)) => {
            interleave(&a, skip, |s| {
                let f = (s.inner() as f32) / 8_388_608.0;
                pcm.extend_from_slice(&f.to_le_bytes());
            });
        }
        (SampleEncoding::Float32, AudioBufferRef::S32(a)) => {
            interleave(&a, skip, |s| {
                let f = (s as f64 / 2_147_483_648.0) as f32;
                pcm.extend_from_slice(&f.to_le_bytes());
            });
        }
        _ => return Err(DecodeError::Unsupported),
    }
    Ok(())
}

fn to_frame(ts: u64, tb: TimeBase, rate: u32) -> u64 {
    if tb.denom == 0 {
        return 0;
    }
    let value = u128::from(ts) * u128::from(tb.numer) * u128::from(rate) / u128::from(tb.denom);
    u64::try_from(value).unwrap_or(u64::MAX)
}

fn interleave<T: Sample>(audio: &AudioBuffer<T>, skip: usize, mut put: impl FnMut(T)) {
    let channels = audio.spec().channels.count();
    for frame in skip..audio.frames() {
        for channel in 0..channels {
            put(audio.chan(channel)[frame]);
        }
    }
}

fn map_error(error: Error) -> DecodeError {
    match error {
        Error::Unsupported(_) => DecodeError::Unsupported,
        Error::IoError(error) if error.kind() != ErrorKind::UnexpectedEof => DecodeError::SourceIo,
        _ => DecodeError::Corrupt,
    }
}

/// Normalizes an ALAC `alac` magic cookie to the raw 24-byte `ALACSpecificConfig`
/// expected by Symphonia, stripping any leading MP4 atom/fullbox headers.
/// Shared across Windows and Android Media3 JNI (`AlacPacketDecoder`).
pub fn normalize_alac_magic_cookie(extra_data: &[u8]) -> Option<&[u8]> {
    if extra_data.len() == 24 {
        return Some(extra_data);
    }
    if extra_data.len() >= 36 && &extra_data[4..8] == b"alac" {
        return Some(&extra_data[12..36]);
    }
    if extra_data.len() >= 28 && extra_data[0..4] == [0, 0, 0, 0] {
        return Some(&extra_data[4..28]);
    }
    if extra_data.len() > 24 {
        return Some(&extra_data[..24]);
    }
    None
}

/// Streaming packet-by-packet lossless ALAC decoder backed by Symphonia,
/// shared with Android Media3 `NotSymphoniaAlacRenderer`.
pub struct AlacPacketDecoder {
    decoder: Box<dyn Decoder>,
    encoding: SampleEncoding,
    sample_rate_hz: u32,
    channels: u16,
    pcm: Vec<u8>,
}

impl AlacPacketDecoder {
    pub fn new(
        extra_data: &[u8],
        sample_rate_hz: u32,
        channels: u16,
        bits_per_sample: u8,
    ) -> Result<Self, DecodeError> {
        let cookie = normalize_alac_magic_cookie(extra_data).ok_or(DecodeError::Unsupported)?;
        let cookie_bits = cookie[5];
        let cookie_channels = u16::from(cookie[9]);
        let cookie_rate = u32::from_be_bytes([cookie[20], cookie[21], cookie[22], cookie[23]]);

        let eff_rate = if cookie_rate > 0 {
            cookie_rate
        } else {
            sample_rate_hz
        };
        let eff_channels = if cookie_channels > 0 {
            cookie_channels
        } else {
            channels
        };
        let eff_bits = if cookie_bits > 0 {
            cookie_bits
        } else {
            bits_per_sample
        };
        if eff_rate == 0 || eff_channels == 0 {
            return Err(DecodeError::Unsupported);
        }

        let encoding = match eff_bits {
            16 => SampleEncoding::Int16,
            24 => SampleEncoding::Int24Packed,
            32 => SampleEncoding::Int32,
            _ => return Err(DecodeError::Unsupported),
        };

        let mut params = CodecParameters::new();
        params
            .for_codec(CODEC_TYPE_ALAC)
            .with_extra_data(cookie.to_vec().into_boxed_slice())
            .with_sample_rate(eff_rate)
            .with_bits_per_sample(u32::from(eff_bits));

        let decoder = shared_codec_registry()
            .make(&params, &DecoderOptions::default())
            .map_err(map_error)?;

        Ok(Self {
            decoder,
            encoding,
            sample_rate_hz: eff_rate,
            channels: eff_channels,
            pcm: Vec::new(),
        })
    }

    pub fn sample_rate_hz(&self) -> u32 {
        self.sample_rate_hz
    }

    pub fn channels(&self) -> u16 {
        self.channels
    }

    pub fn encoding(&self) -> SampleEncoding {
        self.encoding
    }

    pub fn reset(&mut self) {
        self.pcm.clear();
        self.decoder.reset();
    }

    pub fn decode_packet(&mut self, packet_bytes: &[u8]) -> Result<&[u8], DecodeError> {
        if packet_bytes.is_empty() {
            self.pcm.clear();
            return Ok(&self.pcm);
        }
        let packet = Packet::new_from_slice(0, 0, 0, packet_bytes);
        let audio = self.decoder.decode(&packet).map_err(map_error)?;
        let frames = audio.frames();
        if frames == 0 {
            self.pcm.clear();
            return Ok(&self.pcm);
        }
        let sample_bytes = match self.encoding {
            SampleEncoding::Int16 => 2,
            SampleEncoding::Int24Packed => 3,
            SampleEncoding::Int24In32 | SampleEncoding::Int32 | SampleEncoding::Float32 => 4,
        };
        let total_bytes = frames * usize::from(self.channels) * sample_bytes;
        self.pcm.clear();
        if self.pcm.capacity() < total_bytes {
            self.pcm
                .try_reserve_exact(total_bytes - self.pcm.len())
                .map_err(|_| DecodeError::SourceIo)?;
        }
        write_audio_buffer_to_pcm(self.encoding, audio, 0, &mut self.pcm)?;
        Ok(&self.pcm)
    }
}

#[cfg(test)]
mod source_eval;
