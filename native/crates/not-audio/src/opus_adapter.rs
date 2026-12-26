//! Pure-Rust RFC 6716 / RFC 7845 / RFC 8251 Opus decoder adapter for Symphonia 0.5,
//! backed by `rusty-opus` (BSD-3-Clause, zero C/FFI dependencies).

use std::sync::OnceLock;

use rusty_opus::{
    OpusDecoder as RustyOpusDecoder,
    multistream::{ChannelLayout, OpusMSDecoder},
};
use symphonia::core::{
    audio::{AsAudioBufferRef, AudioBuffer, AudioBufferRef, Channels, Signal, SignalSpec},
    codecs::{
        CODEC_TYPE_OPUS, CodecDescriptor, CodecParameters, CodecRegistry, Decoder, DecoderOptions,
        FinalizeResult,
    },
    errors::{Error, Result, unsupported_error},
    formats::Packet,
    support_codec,
};

const OPUS_SAMPLE_RATE: u32 = 48_000;
/// Maximum legal Opus packet duration is 120 ms = 5,760 samples per channel at 48 kHz.
const MAX_OPUS_PACKET_FRAMES: usize = 5_760;

enum OpusBackend {
    Single(RustyOpusDecoder),
    MultiStream {
        decoder: OpusMSDecoder,
        channels: usize,
    },
}

pub struct SymphoniaOpusDecoder {
    params: CodecParameters,
    backend: OpusBackend,
    channels: usize,
    pre_skip_initial: usize,
    pre_skip_remaining: usize,
    gain_linear: f32,
    interleaved: Vec<f32>,
    buf: AudioBuffer<f32>,
}

fn channel_layout_for_count(channels: usize) -> Option<Channels> {
    match channels {
        1 => Some(Channels::FRONT_LEFT),
        2 => Some(Channels::FRONT_LEFT | Channels::FRONT_RIGHT),
        3 => Some(Channels::FRONT_LEFT | Channels::FRONT_CENTRE | Channels::FRONT_RIGHT),
        4 => Some(
            Channels::FRONT_LEFT
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT,
        ),
        5 => Some(
            Channels::FRONT_LEFT
                | Channels::FRONT_CENTRE
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT,
        ),
        6 => Some(
            Channels::FRONT_LEFT
                | Channels::FRONT_CENTRE
                | Channels::FRONT_RIGHT
                | Channels::REAR_LEFT
                | Channels::REAR_RIGHT
                | Channels::LFE1,
        ),
        _ => None,
    }
}

struct ParsedOpusHead {
    channels: usize,
    pre_skip: usize,
    gain_linear: f32,
    mapping_family: u8,
    stream_count: usize,
    coupled_count: usize,
    mapping: Vec<u8>,
}

fn parse_opus_head(params: &CodecParameters) -> Result<ParsedOpusHead> {
    if let Some(extra) = params.extra_data.as_deref() {
        if extra.starts_with(b"OpusHead") {
            if extra.len() < 19 {
                return Err(Error::DecodeError("Truncated OpusHead identification header"));
            }
            let version = extra[8];
            if (version >> 4) != 0 {
                return unsupported_error("Unsupported OpusHead major version");
            }
            let channels = usize::from(extra[9]);
            if channels == 0 || channels > 6 {
                return unsupported_error("Unsupported Opus channel count");
            }
            let pre_skip = usize::from(u16::from_le_bytes([extra[10], extra[11]]));
            let gain_q7_8 = i16::from_le_bytes([extra[16], extra[17]]);
            let gain_linear = if gain_q7_8 == 0 {
                1.0
            } else {
                10.0_f32.powf(f32::from(gain_q7_8) / (20.0 * 256.0))
            };
            let mapping_family = extra[18];
            return match mapping_family {
                0 => {
                    if channels > 2 {
                        return Err(Error::DecodeError(
                            "Opus mapping family 0 only allows 1 or 2 channels",
                        ));
                    }
                    Ok(ParsedOpusHead {
                        channels,
                        pre_skip,
                        gain_linear,
                        mapping_family: 0,
                        stream_count: 1,
                        coupled_count: usize::from(channels == 2),
                        mapping: if channels == 2 { vec![0, 1] } else { vec![0] },
                    })
                }
                1 => {
                    if extra.len() < 21 + channels {
                        return Err(Error::DecodeError(
                            "Truncated OpusHead channel mapping table",
                        ));
                    }
                    let stream_count = usize::from(extra[19]);
                    let coupled_count = usize::from(extra[20]);
                    if stream_count == 0 || coupled_count > stream_count {
                        return Err(Error::DecodeError("Invalid OpusHead multistream counts"));
                    }
                    let mapping = extra[21..21 + channels].to_vec();
                    Ok(ParsedOpusHead {
                        channels,
                        pre_skip,
                        gain_linear,
                        mapping_family: 1,
                        stream_count,
                        coupled_count,
                        mapping,
                    })
                }
                _ => unsupported_error("Unsupported Opus channel mapping family"),
            };
        }
        // Reject corrupt extra_data that claims Opus but isn't valid OpusHead
        if !extra.is_empty() {
            return Err(Error::DecodeError("Invalid Opus CodecPrivate / OpusHead magic"));
        }
    }

    let fallback_channels = params
        .channels
        .map(|c| c.count())
        .unwrap_or(2);
    if !(1..=2).contains(&fallback_channels) {
        return unsupported_error("Opus stream without OpusHead only supports 1..=2 channels");
    }
    Ok(ParsedOpusHead {
        channels: fallback_channels,
        pre_skip: 0,
        gain_linear: 1.0,
        mapping_family: 0,
        stream_count: 1,
        coupled_count: usize::from(fallback_channels == 2),
        mapping: if fallback_channels == 2 {
            vec![0, 1]
        } else {
            vec![0]
        },
    })
}

impl Decoder for SymphoniaOpusDecoder {
    fn try_new(params: &CodecParameters, _options: &DecoderOptions) -> Result<Self> {
        let head = parse_opus_head(params)?;
        let layout = channel_layout_for_count(head.channels)
            .ok_or(Error::Unsupported("Unsupported Opus channel layout"))?;

        let backend = if head.mapping_family == 0 {
            let dec = RustyOpusDecoder::new(OPUS_SAMPLE_RATE as i32, head.channels)
                .map_err(|_| Error::DecodeError("Failed to initialize OpusDecoder"))?;
            OpusBackend::Single(dec)
        } else {
            let ms_layout = ChannelLayout::new(
                head.channels,
                head.stream_count,
                head.coupled_count,
                head.mapping,
            )
            .map_err(|_| Error::DecodeError("Invalid OpusHead multistream layout"))?;
            let dec = OpusMSDecoder::with_layout(OPUS_SAMPLE_RATE as i32, ms_layout)
                .map_err(|_| Error::DecodeError("Failed to initialize OpusMSDecoder"))?;
            OpusBackend::MultiStream {
                decoder: dec,
                channels: head.channels,
            }
        };

        let mut normalized_params = params.clone();
        normalized_params
            .with_sample_rate(OPUS_SAMPLE_RATE)
            .with_channels(layout);

        let spec = SignalSpec::new(OPUS_SAMPLE_RATE, layout);
        let buf = AudioBuffer::new(MAX_OPUS_PACKET_FRAMES as u64, spec);

        Ok(Self {
            params: normalized_params,
            backend,
            channels: head.channels,
            pre_skip_initial: head.pre_skip,
            pre_skip_remaining: head.pre_skip,
            gain_linear: head.gain_linear,
            interleaved: vec![0.0; MAX_OPUS_PACKET_FRAMES * head.channels],
            buf,
        })
    }

    fn supported_codecs() -> &'static [CodecDescriptor] {
        &[support_codec!(
            CODEC_TYPE_OPUS,
            "opus",
            "Pure-Rust RFC 6716 / RFC 7845 Opus Audio Decoder"
        )]
    }

    fn reset(&mut self) {
        self.pre_skip_remaining = self.pre_skip_initial;
        match &mut self.backend {
            OpusBackend::Single(dec) => {
                if let Ok(fresh) = RustyOpusDecoder::new(OPUS_SAMPLE_RATE as i32, self.channels) {
                    *dec = fresh;
                }
            }
            OpusBackend::MultiStream { .. } => {
                if let Ok(head) = parse_opus_head(&self.params)
                    && let Ok(ms_layout) = ChannelLayout::new(
                        head.channels,
                        head.stream_count,
                        head.coupled_count,
                        head.mapping,
                    )
                    && let Ok(fresh) =
                        OpusMSDecoder::with_layout(OPUS_SAMPLE_RATE as i32, ms_layout)
                {
                    self.backend = OpusBackend::MultiStream {
                        decoder: fresh,
                        channels: head.channels,
                    };
                }
            }
        }
    }

    fn codec_params(&self) -> &CodecParameters {
        &self.params
    }

    fn decode(&mut self, packet: &Packet) -> Result<AudioBufferRef<'_>> {
        if packet.data.is_empty() {
            return Err(Error::DecodeError("Empty Opus packet"));
        }
        let decoded_frames = match &mut self.backend {
            OpusBackend::Single(dec) => dec
                .decode(&packet.data, MAX_OPUS_PACKET_FRAMES, &mut self.interleaved)
                .map_err(|_| Error::DecodeError("Malformed Opus packet"))?,
            OpusBackend::MultiStream { decoder, channels } => {
                if self.interleaved.len() < MAX_OPUS_PACKET_FRAMES * *channels {
                    self.interleaved
                        .resize(MAX_OPUS_PACKET_FRAMES * *channels, 0.0);
                }
                decoder
                    .decode(&packet.data, MAX_OPUS_PACKET_FRAMES, &mut self.interleaved)
                    .map_err(|_| Error::DecodeError("Malformed multistream Opus packet"))?
            }
        };

        let skip = decoded_frames.min(self.pre_skip_remaining);
        self.pre_skip_remaining = self.pre_skip_remaining.saturating_sub(skip);
        let out_frames = decoded_frames.saturating_sub(skip);

        self.buf.clear();
        if out_frames > 0 {
            self.buf.render_reserved(Some(out_frames));
            let ch_count = self.channels;
            let gain = self.gain_linear;
            for ch in 0..ch_count {
                let plane = self.buf.chan_mut(ch);
                for frame_idx in 0..out_frames {
                    let sample = self.interleaved[(skip + frame_idx) * ch_count + ch] * gain;
                    plane[frame_idx] = if sample.is_finite() {
                        sample.clamp(-1.0, 1.0)
                    } else {
                        0.0
                    };
                }
            }
        }

        Ok(self.buf.as_audio_buffer_ref())
    }

    fn finalize(&mut self) -> FinalizeResult {
        FinalizeResult::default()
    }

    fn last_decoded(&self) -> AudioBufferRef<'_> {
        self.buf.as_audio_buffer_ref()
    }
}

/// Shared Symphonia codec registry including all enabled first-party Symphonia codecs
/// plus `SymphoniaOpusDecoder` (`CODEC_TYPE_OPUS`).
pub fn shared_codec_registry() -> &'static CodecRegistry {
    static REGISTRY: OnceLock<CodecRegistry> = OnceLock::new();
    REGISTRY.get_or_init(|| {
        let mut registry = CodecRegistry::new();
        symphonia::default::register_enabled_codecs(&mut registry);
        registry.register_all::<SymphoniaOpusDecoder>();
        registry
    })
}
