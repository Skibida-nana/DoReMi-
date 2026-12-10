use std::{
    fs::File,
    io::{self, ErrorKind, Read, Seek, SeekFrom},
    path::Path,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
};

use symphonia::core::{
    audio::{AudioBuffer, AudioBufferRef, Signal},
    codecs::{
        CODEC_TYPE_ALAC, CODEC_TYPE_FLAC, CODEC_TYPE_PCM_F32LE, CODEC_TYPE_PCM_S16LE,
        CODEC_TYPE_PCM_S24LE, CODEC_TYPE_PCM_S32LE, Decoder, DecoderOptions,
    },
    errors::Error,
    formats::{FormatOptions, FormatReader, SeekMode, SeekTo},
    io::{MediaSource, MediaSourceStream, MediaSourceStreamOptions},
    probe::Hint,
    sample::Sample,
    units::TimeBase,
};
use symphonia::default::{get_codecs, get_probe};

use crate::{PcmFormat, SampleEncoding};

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
        // MediaSourceStream owns this reader, so there is just one writer.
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

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Codec {
    Flac,
    Alac,
    WavPcm,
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
        let bytes_read = Arc::new(AtomicU64::new(0));
        let source = CountedFile {
            file,
            length: metadata.len(),
            bytes_read: Arc::clone(&bytes_read),
        };
        Self::from_source(Box::new(source), generation, bytes_read)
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
        let reader = get_probe()
            .format(
                &Hint::new(),
                stream,
                &FormatOptions::default(),
                &Default::default(),
            )
            .map_err(map_error)?
            .format;
        let track = reader.default_track().ok_or(DecodeError::Unsupported)?;
        let track_id = track.id;
        let params = &track.codec_params;
        let codec = match params.codec {
            CODEC_TYPE_ALAC => Codec::Alac,
            CODEC_TYPE_FLAC => Codec::Flac,
            CODEC_TYPE_PCM_S16LE | CODEC_TYPE_PCM_S24LE | CODEC_TYPE_PCM_S32LE
            | CODEC_TYPE_PCM_F32LE => Codec::WavPcm,
            _ => return Err(DecodeError::Unsupported),
        };
        // ALAC's maximum frame size is declared in its codec configuration.
        let alac = params
            .extra_data
            .as_deref()
            .filter(|_| codec == Codec::Alac)
            .and_then(|extra| extra.get(..24));
        let alac_frames =
            alac.map(|extra| u64::from(u32::from_be_bytes(extra[..4].try_into().unwrap())));
        if params
            .max_frames_per_packet
            .or(alac_frames)
            .is_some_and(|n| n == 0 || n > MAX_PACKET_FRAMES)
        {
            return Err(DecodeError::Unsupported);
        }
        let decoder = get_codecs()
            .make(params, &DecoderOptions::default())
            .map_err(map_error)?;
        let decoded = decoder.codec_params();
        // ALAC exposes the cookie's sample rate and channel order through
        // its allocated audio buffer even before the first packet.
        let spec = *decoder.last_decoded().spec();
        let rate = spec.rate;
        let channels = spec.channels;
        let bits = alac
            .map(|extra| u32::from(extra[5]))
            .or(decoded.bits_per_sample)
            .or(params.bits_per_sample);
        let encoding = match (params.codec, bits) {
            (CODEC_TYPE_PCM_F32LE, None | Some(32)) => SampleEncoding::Float32,
            (CODEC_TYPE_PCM_S32LE, Some(24)) => SampleEncoding::Int24In32,
            (_, Some(16)) => SampleEncoding::Int16,
            (_, Some(24)) => SampleEncoding::Int24Packed,
            (_, Some(32)) => SampleEncoding::Int32,
            _ => return Err(DecodeError::Unsupported),
        };
        let format = PcmFormat::new(rate, channels.count() as u16, channels.bits(), encoding)
            .ok_or(DecodeError::Unsupported)?;
        let time_base = params.time_base.unwrap_or_else(|| TimeBase::new(1, rate));
        let total = params
            .n_frames
            .map(|ticks| to_frame(ticks, time_base, rate));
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
            next_frame: 0,
            token: DecodeToken {
                generation,
                revision: 0,
            },
            state: DecodeState::Ready,
            pcm: Vec::new(),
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
        self.pcm = Vec::new();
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
        self.reclaim_scratch();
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
        self.pcm.clear();
        self.next_frame = self.total.map_or(frame, |total| frame.min(total));
        if self.total == Some(self.next_frame) {
            self.state = DecodeState::Eof;
            return Ok(self.token);
        }
        let ticks = u128::from(self.next_frame) * u128::from(self.time_base.denom)
            / (u128::from(self.format.sample_rate_hz()) * u128::from(self.time_base.numer));
        let ts = self
            .start_ts
            .saturating_add(u64::try_from(ticks).unwrap_or(u64::MAX));
        let reader = self.reader.as_mut().ok_or(DecodeError::Cancelled)?;
        let result = reader.seek(
            SeekMode::Accurate,
            SeekTo::TimeStamp {
                ts,
                track_id: self.track,
            },
        );
        if !matches!(result, Ok(seeked) if seeked.actual_ts <= ts) {
            self.state = DecodeState::Error;
            return Err(DecodeError::SeekFailed);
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
        let reader = self.reader.as_mut().ok_or(DecodeError::Cancelled)?;
        let decoder = self.decoder.as_mut().ok_or(DecodeError::Cancelled)?;
        loop {
            let packet = match reader.next_packet() {
                Ok(packet) => packet,
                Err(Error::IoError(error)) if error.kind() == ErrorKind::UnexpectedEof => {
                    return if self.total.is_some_and(|frames| self.next_frame < frames) {
                        Err(DecodeError::Corrupt)
                    } else {
                        Ok(false)
                    };
                }
                Err(error) => return Err(map_error(error)),
            };
            if packet.track_id() != self.track {
                continue;
            }
            let first = to_frame(
                packet.ts().saturating_sub(self.start_ts),
                self.time_base,
                rate,
            );
            if to_frame(packet.dur(), self.time_base, rate) > MAX_PACKET_FRAMES
                || packet.data.len() > 4 * 1024 * 1024
                || first > self.next_frame
            {
                return Err(DecodeError::Corrupt);
            }
            let audio = decoder.decode(&packet).map_err(map_error)?;
            if audio.frames() as u64 > MAX_PACKET_FRAMES
                || audio.spec().rate != rate
                || audio.spec().channels.bits() != self.format.channel_mask()
            {
                return Err(DecodeError::Corrupt);
            }
            let skip = self.next_frame.saturating_sub(first);
            if skip >= audio.frames() as u64 {
                continue;
            }
            self.pcm.clear();
            let bytes = (audio.frames() - skip as usize) * self.format.frame_bytes();
            let reused = self.pcm.capacity() >= bytes;
            if !reused {
                self.pcm = Vec::new();
                self.pcm
                    .try_reserve_exact(bytes)
                    .map_err(|_| DecodeError::SourceIo)?;
            }
            self.next_frame = first + audio.frames() as u64;
            let skip = skip as usize;
            let pcm = &mut self.pcm;
            match (self.format.encoding(), audio) {
                (SampleEncoding::Int16, AudioBufferRef::S16(a)) => {
                    interleave(&a, skip, |s| pcm.extend(s.to_le_bytes()))
                }
                (SampleEncoding::Int16, AudioBufferRef::S32(a)) => interleave(&a, skip, |s| {
                    pcm.extend_from_slice(&(s >> 16).to_le_bytes()[..2])
                }),
                (SampleEncoding::Int24Packed, AudioBufferRef::S24(a)) => {
                    interleave(&a, skip, |s| {
                        pcm.extend_from_slice(&s.inner().to_le_bytes()[..3])
                    })
                }
                (SampleEncoding::Int24Packed, AudioBufferRef::S32(a)) => {
                    interleave(&a, skip, |s| pcm.extend_from_slice(&s.to_le_bytes()[1..]))
                }
                (SampleEncoding::Int24In32 | SampleEncoding::Int32, AudioBufferRef::S32(a)) => {
                    interleave(&a, skip, |s| pcm.extend(s.to_le_bytes()))
                }
                (SampleEncoding::Float32, AudioBufferRef::F32(a)) => {
                    interleave(&a, skip, |s| pcm.extend(s.to_le_bytes()))
                }
                _ => return Err(DecodeError::Unsupported),
            }
            if reused {
                self.bytes_reused = self.bytes_reused.saturating_add(bytes as u64);
            }
            return Ok(true);
        }
    }
}

fn to_frame(ts: u64, tb: TimeBase, rate: u32) -> u64 {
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

#[cfg(test)]
mod source_eval;
