//! Native PCM transport primitives.

pub mod acra;
mod adaptive;
mod decoder;
pub mod dsp;
pub mod opus_adapter;
mod ring;
pub mod waveform;

pub use adaptive::{AdaptiveBufferPolicy, BufferState};
pub use decoder::{
    AlacPacketDecoder, Codec, DecodeError, DecodeState, DecodeToken, LocalDecoder,
    SOURCE_CACHE_BYTES, normalize_alac_magic_cookie,
};
pub use ring::{PcmConsumer, PcmProducer, pcm_ring};
pub use waveform::{
    ReferenceDecodeReport, codec_label_upper, compute_waveform_peaks,
    compute_waveform_peaks_cancellable, decode_reference_pcm_sha256, encoding_details,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SampleEncoding {
    Int16,
    Int24Packed,
    /// Signed 24-bit PCM in the upper bits, with the low eight bits set to zero.
    Int24In32,
    Int32,
    Float32,
}

/// Interleaved little-endian PCM. A zero channel mask denotes an unknown layout.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PcmFormat {
    sample_rate_hz: u32,
    channels: u16,
    channel_mask: u32,
    encoding: SampleEncoding,
}

impl PcmFormat {
    pub fn new(
        sample_rate_hz: u32,
        channels: u16,
        channel_mask: u32,
        encoding: SampleEncoding,
    ) -> Option<Self> {
        if sample_rate_hz == 0
            || !(1..=32).contains(&channels)
            || (channel_mask != 0 && channel_mask.count_ones() != u32::from(channels))
        {
            return None;
        }
        Some(Self {
            sample_rate_hz,
            channels,
            channel_mask,
            encoding,
        })
    }

    pub fn frame_bytes(self) -> usize {
        let sample_bytes = match self.encoding {
            SampleEncoding::Int16 => 2,
            SampleEncoding::Int24Packed => 3,
            SampleEncoding::Int24In32 | SampleEncoding::Int32 | SampleEncoding::Float32 => 4,
        };
        usize::from(self.channels) * sample_bytes
    }

    pub fn sample_rate_hz(self) -> u32 {
        self.sample_rate_hz
    }
    pub fn channels(self) -> u16 {
        self.channels
    }
    pub fn channel_mask(self) -> u32 {
        self.channel_mask
    }
    pub fn encoding(self) -> SampleEncoding {
        self.encoding
    }
}
