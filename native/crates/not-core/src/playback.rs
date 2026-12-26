//! Shared playback domain contracts, authority identifiers, and honest 4-layer signal path models.
//! Pure Rust (zero OS, Electron, or WebView dependencies) — shared across Windows Tauri,
//! legacy Windows Electron N-API, and Android JNI.

use serde::{Deserialize, Serialize};

/// Monotonic client/UI command correlation identifier paired with engine `generation`.
pub type PlaybackRequestId = u64;

/// Repeat modes defined by NỐT Windows Protected Contract (`F06`):
/// `off`, `once` (replay current track 1 extra time), `twice` (replay 2 extra times),
/// `one` (infinite single-track loop), and `all` (wrap entire queue).
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RepeatMode {
    #[default]
    Off,
    Once,
    Twice,
    One,
    All,
}

impl RepeatMode {
    /// Initial extra replays scheduled when entering a track under bounded repeat (`Once`/`Twice`).
    pub const fn initial_remaining_replays(self) -> u8 {
        match self {
            Self::Once => 1,
            Self::Twice => 2,
            Self::Off | Self::One | Self::All => 0,
        }
    }
}

/// Active Quick EQ comparison slot (`Slot A` vs `Slot B`).
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
pub enum EqSlotId {
    #[default]
    A,
    B,
}

/// Sleep Timer mode (`F10`).
#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum SleepTimerMode {
    #[default]
    Off,
    Duration,
    EndOfTrack,
}

#[derive(Clone, Copy, Debug, Default, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SleepTimerStatus {
    pub mode: SleepTimerMode,
    pub remaining_seconds: Option<u64>,
}

/// Queue item contract carried by the transport engine in M03 before M04 SQLite queue persistence.
#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransportQueueItem {
    pub track_id: String,
    pub path: String,
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub artwork_url: Option<String>,
}

impl TransportQueueItem {
    pub fn from_path(path: impl Into<String>) -> Self {
        let p = path.into();
        let file_stem = std::path::Path::new(&p)
            .file_stem()
            .and_then(|s| s.to_str())
            .map(ToOwned::to_owned);
        Self {
            track_id: p.clone(),
            path: p,
            title: file_stem,
            artist: None,
            album: None,
            artwork_url: None,
        }
    }
}

/// Honest 4-layer Signal Path report derived strictly from live engine state (never mocked from tags).
/// Explicitly separates Decoder, DSP, OS Output API, and Physical Hardware DAC verification.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignalPathReport {
    pub generation: u64,
    pub track_id: Option<String>,
    pub source_stage: SourceSignalStage,
    pub decoder_stage: DecoderSignalStage,
    pub dsp_stage: DspSignalStage,
    pub output_stage: OutputSignalStage,
    /// Always `false` in software unless an external hardware DAC bit-perfect probe is physically verified.
    pub hardware_bit_perfect_verified: bool,
    pub summary_label: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceSignalStage {
    pub codec: String,
    pub quality_tier: String,
    pub sample_rate_hz: u32,
    pub channels: u32,
    pub source_bits: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecoderSignalStage {
    pub engine: String,
    pub sample_type: String,
    pub valid_bits: u32,
    pub container_bits: u32,
    pub lossless_pcm_preserved: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DspSignalStage {
    pub bypassed: bool,
    pub pure_audio: bool,
    pub eq_enabled: bool,
    pub active_slot: EqSlotId,
    pub active_preset_id: Option<String>,
    pub replay_gain_mode: String,
    pub digital_gain: f64,
    pub fade_seconds: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OutputSignalStage {
    pub backend: String,
    pub requested_mode: String,
    pub actual_mode: String,
    pub device_id: String,
    pub device_name: Option<String>,
    pub fallback_reason: Option<String>,
    pub sample_rate_hz: u32,
    pub container_bits: u32,
    pub channels: u32,
}
