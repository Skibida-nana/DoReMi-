use crate::{PcmFormat, ring::MAX_BYTES};

#[derive(Clone, Copy, Debug, Default)]
pub struct AdaptiveBufferPolicy {
    pub low_watermark_frames: usize,
    pub high_watermark_frames: usize,
    pub capacity_frames: usize,
}

impl AdaptiveBufferPolicy {
    pub fn calculate(format: PcmFormat, milliseconds: u32, budget: usize) -> Option<Self> {
        let limit = budget.min(MAX_BYTES) / format.frame_bytes();
        if limit < 4096 {
            return None;
        }
        let frames = u64::from(format.sample_rate_hz()) * u64::from(milliseconds) / 1000;
        let desired = (frames.clamp(4096, 65_536) as usize).next_power_of_two();
        let capacity = 1 << (usize::BITS - limit.min(desired).leading_zeros() - 1);
        Some(Self {
            low_watermark_frames: capacity / 2,
            high_watermark_frames: capacity * 3 / 4,
            capacity_frames: capacity,
        })
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BufferState {
    Empty,
    Priming,
    Ready,
    Playing,
    LowWatermark,
    Rebuffering,
    Seeking,
    Draining,
    Eof,
    Cancelled,
    Error,
}

impl BufferState {
    pub fn name(self) -> &'static str {
        match self {
            Self::Empty => "EMPTY",
            Self::Priming => "PRIMING",
            Self::Ready => "READY",
            Self::Playing => "PLAYING",
            Self::LowWatermark => "LOW_WATERMARK",
            Self::Rebuffering => "REBUFFERING",
            Self::Seeking => "SEEKING",
            Self::Draining => "DRAINING",
            Self::Eof => "EOF",
            Self::Cancelled => "CANCELLED",
            Self::Error => "ERROR",
        }
    }
}
