use std::sync::{
    Arc, Mutex,
    atomic::{AtomicU64, Ordering::SeqCst},
};

use not_audio::{
    PcmFormat,
    acra::spectrum::radix2_fft_magnitudes,
    dsp::{Band, Filter, MeterSample, Plan, Processor, ReplayGain},
};
use not_core::playback::EqSlotId;
use serde::{Deserialize, Serialize};

use crate::AudioError;

pub const GRAPHIC_HZ: [f64; 10] = [
    31., 62., 125., 250., 500., 1000., 2000., 4000., 8000., 16000.,
];
pub const LIVE_WAVEFORM_BARS: usize = 24;
pub const FFT_SPECTRUM_BARS_32: usize = 32;
pub const FFT_SPECTRUM_BARS_64: usize = 64;

const WINDOW: usize = 1024;
const PLAN_WORDS: usize = Plan::WORDS + 2;
const METER_WORDS: usize = WINDOW + 4;

struct Mailbox<const N: usize> {
    stamp: AtomicU64,
    words: [AtomicU64; N],
}

impl<const N: usize> Mailbox<N> {
    fn new() -> Self {
        Self {
            stamp: AtomicU64::new(0),
            words: std::array::from_fn(|_| AtomicU64::new(0)),
        }
    }

    fn publish(&self, words: [u64; N]) {
        let stamp = self.stamp.load(SeqCst);
        self.stamp.store(stamp.wrapping_add(1), SeqCst);
        for (slot, word) in self.words.iter().zip(words) {
            slot.store(word, SeqCst);
        }
        self.stamp.store(stamp.wrapping_add(2), SeqCst);
    }

    fn read(&self, last: u64) -> Option<(u64, [u64; N])> {
        let stamp = self.stamp.load(SeqCst);
        if stamp == last || !stamp.is_multiple_of(2) {
            return None;
        }
        let words = std::array::from_fn(|i| self.words[i].load(SeqCst));
        (self.stamp.load(SeqCst) == stamp).then_some((stamp, words))
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDspBand {
    pub enabled: bool,
    pub filter: String,
    pub hz: f64,
    pub db: f64,
    pub q: f64,
}

impl AudioDspBand {
    pub fn default_flat(hz: f64) -> Self {
        Self {
            enabled: false,
            filter: "peaking".into(),
            hz,
            db: 0.0,
            q: 1.0,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EqPresetDefinition {
    pub id: String,
    pub name: String,
    pub graphic: [f64; 10],
    pub preamp_db: f64,
}

pub fn builtin_eq_presets() -> Vec<EqPresetDefinition> {
    vec![
        EqPresetDefinition {
            id: "flat".into(),
            name: "Phẳng (Flat)".into(),
            graphic: [0.0; 10],
            preamp_db: 0.0,
        },
        EqPresetDefinition {
            id: "bass-boost".into(),
            name: "Tăng trầm (Bass Boost)".into(),
            graphic: [5.0, 4.2, 3.0, 1.4, 0.0, -0.4, 0.0, 0.6, 1.0, 1.2],
            preamp_db: -2.0,
        },
        EqPresetDefinition {
            id: "vocal-clarity".into(),
            name: "Giọng hát (Vocal Clarity)".into(),
            graphic: [-1.5, -1.0, -0.4, 1.2, 2.8, 3.6, 3.0, 1.6, 0.8, 0.2],
            preamp_db: -1.5,
        },
        EqPresetDefinition {
            id: "acoustic".into(),
            name: "Mộc (Acoustic)".into(),
            graphic: [2.5, 2.2, 1.2, 0.4, 1.0, 1.4, 2.2, 2.6, 2.2, 1.4],
            preamp_db: -1.5,
        },
        EqPresetDefinition {
            id: "warm-vinyl".into(),
            name: "Đĩa than ấm (Warm Vinyl)".into(),
            graphic: [3.0, 3.4, 2.2, 1.2, 0.4, -0.2, -0.8, -1.4, -2.0, -2.8],
            preamp_db: -1.2,
        },
        EqPresetDefinition {
            id: "treble-air".into(),
            name: "Sáng dải cao (Treble Air)".into(),
            graphic: [0.0, 0.0, 0.0, 0.0, 0.4, 1.2, 2.4, 3.6, 4.4, 4.8],
            preamp_db: -2.0,
        },
        EqPresetDefinition {
            id: "late-night".into(),
            name: "Đêm khuya (Late Night)".into(),
            graphic: [-2.5, -1.8, 0.5, 1.8, 2.2, 2.0, 1.2, 0.0, -1.0, -1.8],
            preamp_db: 0.0,
        },
    ]
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EqSlotConfig {
    pub mode: String,
    pub active_preset_id: Option<String>,
    pub graphic: Vec<f64>,
    pub parametric: Vec<AudioDspBand>,
    pub preamp_db: f64,
}

impl Default for EqSlotConfig {
    fn default() -> Self {
        let default_freqs = [60.0, 150.0, 400.0, 1000.0, 2400.0, 6000.0, 12000.0, 16000.0];
        Self {
            mode: "graphic".into(),
            active_preset_id: Some("flat".into()),
            graphic: vec![0.0; 10],
            parametric: default_freqs.into_iter().map(AudioDspBand::default_flat).collect(),
            preamp_db: 0.0,
        }
    }
}

/// Persistent DSP & Quick EQ A/B state owned by `PlaybackEngine` so volume, mute, telemetry,
/// device switch, and track transitions preserve active EQ/ReplayGain/Fade seamlessly.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PersistentDspState {
    pub eq_enabled: bool,
    pub active_slot: EqSlotId,
    pub slot_a: EqSlotConfig,
    pub slot_b: EqSlotConfig,
    pub auto_headroom: bool,
    pub replay_gain_mode: String,
    pub prevent_clipping: bool,
    pub track_gain_db: Option<f64>,
    pub track_peak: Option<f64>,
    pub album_gain_db: Option<f64>,
    pub album_peak: Option<f64>,
    pub fade_seconds: f64,
}

impl Default for PersistentDspState {
    fn default() -> Self {
        Self {
            eq_enabled: false,
            active_slot: EqSlotId::A,
            slot_a: EqSlotConfig::default(),
            slot_b: EqSlotConfig::default(),
            auto_headroom: true,
            replay_gain_mode: "off".into(),
            prevent_clipping: true,
            track_gain_db: None,
            track_peak: None,
            album_gain_db: None,
            album_peak: None,
            fade_seconds: 0.0,
        }
    }
}

impl PersistentDspState {
    pub fn active_slot_config(&self) -> &EqSlotConfig {
        match self.active_slot {
            EqSlotId::A => &self.slot_a,
            EqSlotId::B => &self.slot_b,
        }
    }

    pub fn active_slot_config_mut(&mut self) -> &mut EqSlotConfig {
        match self.active_slot {
            EqSlotId::A => &mut self.slot_a,
            EqSlotId::B => &mut self.slot_b,
        }
    }

    pub fn apply_preset(&mut self, preset_id: &str) -> Result<(), AudioError> {
        let presets = builtin_eq_presets();
        let Some(preset) = presets.into_iter().find(|p| p.id == preset_id) else {
            return Err(AudioError::new(
                "INVALID_REQUEST",
                format!("Unknown EQ preset '{preset_id}'"),
            ));
        };
        let slot = self.active_slot_config_mut();
        slot.mode = "graphic".into();
        slot.active_preset_id = Some(preset.id);
        slot.graphic = preset.graphic.to_vec();
        slot.preamp_db = preset.preamp_db;
        Ok(())
    }

    pub fn to_dsp_input(
        &self,
        revision: u64,
        volume: f64,
        muted: bool,
        spectrum_enabled: bool,
    ) -> AudioDspInput {
        let slot = self.active_slot_config();
        AudioDspInput {
            revision,
            mode: slot.mode.clone(),
            eq_enabled: self.eq_enabled,
            graphic: slot.graphic.clone(),
            parametric: slot.parametric.clone(),
            preamp_db: slot.preamp_db,
            auto_headroom: self.auto_headroom,
            replay_gain_mode: self.replay_gain_mode.clone(),
            prevent_clipping: self.prevent_clipping,
            track_gain_db: self.track_gain_db,
            track_peak: self.track_peak,
            album_gain_db: self.album_gain_db,
            album_peak: self.album_peak,
            volume: volume.clamp(0.0, 1.0),
            muted,
            fade_seconds: self.fade_seconds,
            spectrum_enabled,
        }
    }

    pub fn ingest_dsp_input(&mut self, input: &AudioDspInput) {
        self.eq_enabled = input.eq_enabled;
        self.auto_headroom = input.auto_headroom;
        self.replay_gain_mode = input.replay_gain_mode.clone();
        self.prevent_clipping = input.prevent_clipping;
        self.track_gain_db = input.track_gain_db;
        self.track_peak = input.track_peak;
        self.album_gain_db = input.album_gain_db;
        self.album_peak = input.album_peak;
        self.fade_seconds = input.fade_seconds;
        let slot = self.active_slot_config_mut();
        slot.mode = input.mode.clone();
        slot.graphic = input.graphic.clone();
        slot.parametric = input.parametric.clone();
        slot.preamp_db = input.preamp_db;
        slot.active_preset_id = None;
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDspInput {
    pub revision: u64,
    pub mode: String,
    pub eq_enabled: bool,
    pub graphic: Vec<f64>,
    pub parametric: Vec<AudioDspBand>,
    pub preamp_db: f64,
    pub auto_headroom: bool,
    pub replay_gain_mode: String,
    pub prevent_clipping: bool,
    pub track_gain_db: Option<f64>,
    pub track_peak: Option<f64>,
    pub album_gain_db: Option<f64>,
    pub album_peak: Option<f64>,
    pub volume: f64,
    pub muted: bool,
    pub fade_seconds: f64,
    pub spectrum_enabled: bool,
}

impl AudioDspInput {
    pub fn flat(revision: u64, volume: f64, muted: bool, spectrum_enabled: bool) -> Self {
        PersistentDspState::default().to_dsp_input(revision, volume, muted, spectrum_enabled)
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDspTarget {
    pub digital_gain: f64,
    pub dsp_bypassed: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioVisualization {
    pub sequence: u64,
    pub sample_rate_hz: u32,
    pub peak: f64,
    pub rms: f64,
    /// 32-band FFT spectrum magnitudes (backward-compatible with M02 & Electron `not-windows`).
    pub spectrum: Vec<f64>,
    /// 64-band perceptual log-frequency FFT spectrum magnitudes [0.0..=1.0] for Focus Vinyl (260) & Orbital (360°).
    pub spectrum_64: Vec<f64>,
    /// 24-bar real time-domain envelope [0.0..=1.0] for MiniPlayer & NỐT Mini live waveform.
    pub live_waveform: Vec<f64>,
}

pub struct DspSettings {
    plan: Plan,
    revision: u64,
    spectrum: bool,
    bus: Arc<Bus>,
    smoothed_mags_32: Mutex<[f64; FFT_SPECTRUM_BARS_32]>,
    smoothed_mags_64: Mutex<[f64; FFT_SPECTRUM_BARS_64]>,
}

struct Bus {
    plan: Mailbox<PLAN_WORDS>,
    meter: Mailbox<METER_WORDS>,
    rendered: AtomicU64,
}

impl Default for DspSettings {
    fn default() -> Self {
        Self {
            plan: Plan::default(),
            revision: 0,
            spectrum: false,
            bus: Arc::new(Bus {
                plan: Mailbox::new(),
                meter: Mailbox::new(),
                rendered: AtomicU64::new(1),
            }),
            smoothed_mags_32: Mutex::new([0.0; FFT_SPECTRUM_BARS_32]),
            smoothed_mags_64: Mutex::new([0.0; FFT_SPECTRUM_BARS_64]),
        }
    }
}

impl DspSettings {
    pub fn revision(&self) -> u64 {
        self.revision
    }

    pub fn update(&mut self, input: AudioDspInput, rate: u32) -> Result<AudioDspTarget, AudioError> {
        let invalid = || AudioError::new("INVALID_REQUEST", "Invalid DSP parameters");
        if input.revision == 0
            || !(0. ..=1.).contains(&input.volume)
            || !matches!(input.fade_seconds, 0. | 0.5 | 1. | 2. | 3.)
            || !(-12. ..=12.).contains(&input.preamp_db)
            || [input.album_gain_db, input.track_gain_db]
                .into_iter()
                .flatten()
                .any(|d| !(-40. ..=40.).contains(&d))
            || [input.album_peak, input.track_peak]
                .into_iter()
                .flatten()
                .any(|p| !(0. ..=4.).contains(&p))
        {
            return Err(invalid());
        }
        let rev = input.revision;
        if rev <= self.revision {
            return Err(AudioError::new("STALE_GENERATION", "Stale DSP revision"));
        }

        let graphic = input.mode == "graphic";
        if !matches!(input.mode.as_str(), "graphic" | "parametric")
            || input.graphic.len() != GRAPHIC_HZ.len()
            || input.parametric.len() != 8
            || input.graphic.iter().any(|db| !(-12. ..=12.).contains(db))
        {
            return Err(invalid());
        }
        let mut bands = Vec::with_capacity(10);
        for item in input.parametric {
            let filter = match item.filter.as_str() {
                "peaking" => Filter::Peaking,
                "lowshelf" => Filter::LowShelf,
                "highshelf" => Filter::HighShelf,
                "lowpass" => Filter::LowPass,
                "highpass" => Filter::HighPass,
                "notch" => Filter::Notch,
                _ => return Err(invalid()),
            };
            if !(20. ..=20_000.).contains(&item.hz)
                || !(-12. ..=12.).contains(&item.db)
                || !(0.1..=18.).contains(&item.q)
            {
                return Err(invalid());
            }
            if input.eq_enabled && !graphic && item.enabled {
                bands.push(Band {
                    filter,
                    hz: item.hz,
                    db: item.db,
                    q: item.q,
                });
            }
        }
        if graphic && input.eq_enabled {
            bands.extend(GRAPHIC_HZ.into_iter().zip(input.graphic).enumerate().map(
                |(i, (hz, db))| Band {
                    filter: match i {
                        0 => Filter::LowShelf,
                        9 => Filter::HighShelf,
                        _ => Filter::Peaking,
                    },
                    hz,
                    db,
                    q: 1.41,
                },
            ));
        }
        let (db, peak) = match input.replay_gain_mode.as_str() {
            "off" => (None, None),
            "album" if input.album_gain_db.is_some() => {
                (input.album_gain_db, input.album_peak.or(input.track_peak))
            }
            "album" | "track" => (input.track_gain_db, input.track_peak),
            _ => return Err(invalid()),
        };
        let gain = if input.muted {
            0.
        } else {
            input.volume * ReplayGain::multiplier(db, peak, input.prevent_clipping)
        };
        let preamp = if input.eq_enabled {
            input.preamp_db
        } else {
            0.
        };
        let fade = (f64::from(rate) * input.fade_seconds).round() as u32;
        let plan =
            Plan::new(rate, &bands, preamp, input.auto_headroom, gain, fade).ok_or_else(invalid)?;
        let mut words = [0; PLAN_WORDS];
        words[0] = rev;
        words[1] = u64::from(input.spectrum_enabled);
        words[2..].copy_from_slice(&plan.words());
        self.bus.plan.publish(words);
        self.plan = plan;
        self.revision = rev;
        self.spectrum = input.spectrum_enabled;
        Ok(AudioDspTarget {
            digital_gain: plan.gain(),
            dsp_bypassed: plan.bypassed(),
        })
    }

    pub fn render(&mut self, format: PcmFormat, anchor: u64, end: Option<u64>) -> RenderDsp {
        if let Ok(mut m32) = self.smoothed_mags_32.lock() {
            m32.fill(0.0);
        }
        if let Ok(mut m64) = self.smoothed_mags_64.lock() {
            m64.fill(0.0);
        }
        let bus = Arc::new(Bus {
            plan: Mailbox::new(),
            meter: Mailbox::new(),
            rendered: AtomicU64::new((self.revision << 1) | u64::from(self.plan.bypassed())),
        });
        self.bus = Arc::clone(&bus);
        let mut processor = Processor::new(format, anchor, end, self.plan);
        processor.update(self.plan, self.spectrum);
        RenderDsp {
            processor,
            bus,
            revision: self.revision,
            spectrum: self.spectrum,
            last_plan: 0,
            window: [0.; WINDOW],
            count: 0,
            peak: 0.,
            squares: 0.,
            interval: (format.sample_rate_hz() / 30).max(WINDOW as u32) as usize,
        }
    }

    pub fn is_bypassed(&self) -> bool {
        self.plan.bypassed() && self.bus.rendered.load(SeqCst) == ((self.revision << 1) | 1)
    }

    pub fn digital_gain(&self) -> f64 {
        self.plan.gain()
    }

    pub fn visualization(&self, rate: u32) -> Option<AudioVisualization> {
        if !self.spectrum {
            return None;
        }
        let (seq, words) = self.bus.meter.read(0)?;
        if words[0] != self.revision {
            return None;
        }
        let raw_words = &words[4..];
        let mut time_samples = [0.0f64; WINDOW];
        for (dst, &w) in time_samples.iter_mut().zip(raw_words.iter()) {
            let v = f64::from_bits(w);
            *dst = if v.is_finite() { v } else { 0.0 };
        }

        // 1. Live time-domain waveform envelope (24 bars, 0.0 for silence)
        let mut live_waveform = Vec::with_capacity(LIVE_WAVEFORM_BARS);
        for bar in 0..LIVE_WAVEFORM_BARS {
            let start = (bar * WINDOW) / LIVE_WAVEFORM_BARS;
            let end = (((bar + 1) * WINDOW) / LIVE_WAVEFORM_BARS)
                .max(start + 1)
                .min(WINDOW);
            let max_abs = time_samples[start..end]
                .iter()
                .fold(0.0f64, |acc, &x| acc.max(x.abs()));
            live_waveform.push(if max_abs < 1e-5 {
                0.0
            } else {
                max_abs.clamp(0.0, 1.0)
            });
        }

        // 2. Real 1024-point Hann-windowed radix-2 FFT magnitudes (bins 0..=512)
        // Calibrated to v1.2.0 WebAudio AnalyserNode ([-88..-8 dBFS], linear smoothing)
        let fft_mags = radix2_fft_magnitudes(&time_samples);
        let spectrum = if let Ok(mut prev32) = self.smoothed_mags_32.lock() {
            map_fft_to_bands_smoothed(&fft_mags, rate, FFT_SPECTRUM_BARS_32, &mut *prev32)
        } else {
            map_fft_to_bands(&fft_mags, rate, FFT_SPECTRUM_BARS_32)
        };
        let spectrum_64 = if let Ok(mut prev64) = self.smoothed_mags_64.lock() {
            map_fft_to_bands_smoothed(&fft_mags, rate, FFT_SPECTRUM_BARS_64, &mut *prev64)
        } else {
            map_fft_to_bands(&fft_mags, rate, FFT_SPECTRUM_BARS_64)
        };

        let peak = f64::from_bits(words[1]);
        let rms = f64::from_bits(words[2]);

        Some(AudioVisualization {
            sequence: seq / 2,
            sample_rate_hz: rate,
            peak: if peak.is_finite() { peak } else { 0.0 },
            rms: if rms.is_finite() { rms } else { 0.0 },
            spectrum,
            spectrum_64,
            live_waveform,
        })
    }
}

fn map_fft_to_bands(fft_mags: &[f64], rate: u32, band_count: usize) -> Vec<f64> {
    let mut fresh = vec![0.0; band_count];
    map_fft_to_bands_smoothed(fft_mags, rate, band_count, &mut fresh)
}

fn map_fft_to_bands_smoothed(
    fft_mags: &[f64],
    rate: u32,
    band_count: usize,
    prev_mags: &mut [f64],
) -> Vec<f64> {
    if fft_mags.len() < 2 || band_count == 0 {
        return vec![0.0; band_count];
    }
    let max_bin = fft_mags.len() - 1;
    let nyquist = (f64::from(rate).max(8_000.0)) * 0.5;
    let min_hz = 36.0_f64.max(nyquist / (max_bin as f64 * 1.5));
    let max_hz = nyquist.min(14_000.0).max(min_hz * 2.0);
    let bin_hz = nyquist / max_bin as f64;

    let mut out = Vec::with_capacity(band_count);
    for b in 0..band_count {
        let t0 = b as f64 / band_count as f64;
        let t1 = (b + 1) as f64 / band_count as f64;
        let f0 = min_hz * (max_hz / min_hz).powf(t0);
        let f1 = min_hz * (max_hz / min_hz).powf(t1);
        let exact0 = (f0 / bin_hz).clamp(0.5, max_bin as f64);
        let exact1 = (f1 / bin_hz).clamp(exact0, max_bin as f64);
        let mag = if exact1 - exact0 < 1.5 {
            let center = (exact0 + exact1) * 0.5;
            let lo = (center.floor() as usize).clamp(1, max_bin);
            let hi = (lo + 1).min(max_bin);
            let frac = (center - lo as f64).clamp(0.0, 1.0);
            fft_mags[lo] + (fft_mags[hi] - fft_mags[lo]) * frac
        } else {
            let k0 = (exact0.floor() as usize).clamp(1, max_bin);
            let k1 = (exact1.ceil() as usize).clamp(k0, max_bin);
            let mut peak = 0.0f64;
            let mut sum_sq = 0.0f64;
            let count = (k1 - k0 + 1) as f64;
            for &v in &fft_mags[k0..=k1] {
                if v > peak {
                    peak = v;
                }
                sum_sq += v * v;
            }
            let rms = (sum_sq / count).sqrt();
            0.70 * peak + 0.30 * rms
        };
        // Scale from Hann 2/N to W3C 1/N and apply linear-domain attack/release before [-88..-8 dBFS]
        let w3c_mag = mag * 0.5;
        let prev = prev_mags.get(b).copied().unwrap_or(0.0);
        let smoothed = if w3c_mag <= 1e-6 && prev <= 1e-6 {
            0.0
        } else if w3c_mag > prev {
            prev * 0.35 + w3c_mag * 0.65
        } else {
            prev * 0.62 + w3c_mag * 0.38
        };
        if let Some(slot) = prev_mags.get_mut(b) {
            *slot = if smoothed < 1e-7 { 0.0 } else { smoothed };
        }
        let val = if smoothed <= 3.98e-5 {
            0.0
        } else {
            let db = 20.0 * smoothed.log10();
            ((db + 88.0) / 80.0).clamp(0.0, 1.0)
        };
        out.push(val);
    }
    out
}

pub struct RenderDsp {
    processor: Processor,
    bus: Arc<Bus>,
    revision: u64,
    spectrum: bool,
    last_plan: u64,
    window: [f64; WINDOW],
    count: usize,
    peak: f64,
    squares: f64,
    interval: usize,
}

impl RenderDsp {
    pub fn process(&mut self, bytes: &mut [u8]) {
        if let Some((stamp, words)) = self.bus.plan.read(self.last_plan) {
            self.last_plan = stamp;
            self.revision = words[0];
            self.spectrum = words[1] == 1;
            self.processor.update(
                Plan::from_words(words[2..].try_into().unwrap()),
                self.spectrum,
            );
            self.count = 0;
            self.peak = 0.;
            self.squares = 0.;
        }
        let Self {
            processor,
            bus,
            revision,
            window,
            count,
            peak,
            squares,
            interval,
            ..
        } = self;
        processor.process(
            bytes,
            |MeterSample {
                 peak: next_peak,
                 square,
                 mono,
             }| {
                *peak = peak.max(next_peak);
                *squares += square;
                window[*count % WINDOW] = mono;
                *count += 1;
                if *count == *interval {
                    let mut words = [0; METER_WORDS];
                    words[0] = *revision;
                    words[1] = peak.to_bits();
                    words[2] = (*squares / *count as f64).sqrt().to_bits();
                    for (i, word) in words[4..].iter_mut().enumerate() {
                        *word = window[(*count + i) % WINDOW].to_bits();
                    }
                    bus.meter.publish(words);
                    *count = 0;
                    *peak = 0.;
                    *squares = 0.;
                }
            },
        );
        let rendered = (*revision << 1) | u64::from(processor.bypassed());
        if bus.rendered.load(SeqCst) != rendered {
            bus.rendered.store(rendered, SeqCst);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mailbox_reads_complete_publications_under_contention() {
        let mailbox = Mailbox::<32>::new();
        std::thread::scope(|scope| {
            let writer = scope.spawn(|| {
                for value in 1..=5_000 {
                    mailbox.publish([value; 32]);
                }
            });
            let mut last = 0;
            while !writer.is_finished() {
                if let Some((stamp, words)) = mailbox.read(last) {
                    assert_eq!(words, [stamp / 2; 32]);
                    last = stamp;
                }
            }
            writer.join().unwrap();
            assert_eq!(mailbox.read(0), Some((10_000, [5_000; 32])));
        });
    }

    #[test]
    fn builtin_presets_and_slot_switching_produce_valid_dsp_plans() {
        let mut state = PersistentDspState::default();
        state.eq_enabled = true;
        state.apply_preset("bass-boost").expect("bass-boost");
        assert_eq!(
            state.slot_a.active_preset_id.as_deref(),
            Some("bass-boost")
        );
        state.active_slot = EqSlotId::B;
        state.apply_preset("vocal-clarity").expect("vocal-clarity");

        let mut settings = DspSettings::default();
        let target_b = settings
            .update(state.to_dsp_input(1, 0.85, false, true), 48_000)
            .expect("slot B plan");
        assert!(!target_b.dsp_bypassed);

        state.active_slot = EqSlotId::A;
        let target_a = settings
            .update(state.to_dsp_input(2, 0.85, false, true), 48_000)
            .expect("slot A plan");
        assert!(!target_a.dsp_bypassed);
        assert!((target_a.digital_gain - target_b.digital_gain).abs() > 1e-4);
    }

    #[test]
    fn map_fft_to_bands_preserves_silence_and_musical_contrast() {
        let silent = vec![0.0f64; 513];
        let sil_bands = map_fft_to_bands(&silent, 48_000, 64);
        assert_eq!(sil_bands.len(), 64);
        assert!(sil_bands.iter().all(|&v| v == 0.0));

        let mut tone = vec![0.0f64; 513];
        tone[4] = 0.30; // w3c=0.15, smoothed=0.0975 (-20.2 dBFS)
        tone[120] = 0.015; // w3c=0.0075, smoothed=0.004875 (-46.2 dBFS)
        let bands = map_fft_to_bands(&tone, 48_000, 64);
        let peak_band = bands.iter().copied().fold(0.0f64, f64::max);
        let min_band = bands.iter().copied().fold(1.0f64, f64::min);
        assert!(peak_band > 0.72 && peak_band < 0.98, "expected non-saturated peak band, got {peak_band}");
        assert!(min_band == 0.0, "expected silent bands at 0.0, got {min_band}");
        assert!(bands.iter().any(|&v| v > 0.30 && v < 0.70), "expected mid-level harmonic contrast");
    }
}
