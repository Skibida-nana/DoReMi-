pub mod dsp;
pub mod endpoint;
pub mod engine;
pub mod output;
pub mod track;

use std::fmt;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioError {
    pub code: String,
    pub message: String,
}

impl AudioError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}

impl fmt::Display for AudioError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for AudioError {}

pub use dsp::{AudioDspBand, AudioDspInput, AudioDspTarget, AudioVisualization, DspSettings};
pub use endpoint::{AudioEndpointInfo, EndpointMonitor};
pub use engine::{
    PlaybackEngine, PlaybackEvent, PlaybackSnapshot, PlaybackState, TelemetryFrame,
};
pub use output::{Mode as OutputMode, Output, OutputError};
pub use track::{
    AudioOutputInfo, AudioTick, AudioTrack, AudioTrackInfo, ReferenceDecodeReport, TrackRawMetrics,
    compute_waveform_peaks, compute_waveform_peaks_cancellable, decode_reference_pcm_sha256,
};
