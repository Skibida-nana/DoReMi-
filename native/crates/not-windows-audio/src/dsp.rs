use std::sync::{
    Arc,
    atomic::{AtomicU64, Ordering::SeqCst},
};

use not_audio::{
    PcmFormat,
    dsp::{Band, Filter, MeterSample, Plan, Processor, ReplayGain},
};
use serde::{Deserialize, Serialize};

use crate::AudioError;

const GRAPHIC_HZ: [f64; 10] = [
    31., 62., 125., 250., 500., 1000., 2000., 4000., 8000., 16000.,
];
const WINDOW: usize = 256;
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

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDspBand {
    pub enabled: bool,
    pub filter: String,
    pub hz: f64,
    pub db: f64,
    pub q: f64,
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
        Self {
            revision,
            mode: "graphic".into(),
            eq_enabled: false,
            graphic: vec![0.0; 10],
            parametric: (0..8)
                .map(|_| AudioDspBand {
                    enabled: false,
                    filter: "peaking".into(),
                    hz: 1000.0,
                    db: 0.0,
                    q: 1.0,
                })
                .collect(),
            preamp_db: 0.0,
            auto_headroom: false,
            replay_gain_mode: "off".into(),
            prevent_clipping: true,
            track_gain_db: None,
            track_peak: None,
            album_gain_db: None,
            album_peak: None,
            volume: volume.clamp(0.0, 1.0),
            muted,
            fade_seconds: 0.0,
            spectrum_enabled,
        }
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
    pub spectrum: Vec<f64>,
}

pub struct DspSettings {
    plan: Plan,
    revision: u64,
    spectrum: bool,
    bus: Arc<Bus>,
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
            interval: (format.sample_rate_hz() / 15).max(WINDOW as u32) as usize,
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
        let samples = &words[4..];
        let spectrum = (0..32)
            .map(|band| {
                let bin = 2 + 4 * band;
                let (re, im) =
                    samples
                        .iter()
                        .enumerate()
                        .fold((0., 0.), |(re, im), (i, sample)| {
                            let phase = std::f64::consts::TAU * i as f64 / WINDOW as f64;
                            let weight = 0.5 - 0.5 * phase.cos();
                            let (s, c) = (phase * f64::from(bin)).sin_cos();
                            let sample = f64::from_bits(*sample) * weight;
                            (re + sample * c, im + sample * s)
                        });
                re.hypot(im) * (4. / WINDOW as f64)
            })
            .collect();
        Some(AudioVisualization {
            sequence: seq / 2,
            sample_rate_hz: rate,
            peak: f64::from_bits(words[1]),
            rms: f64::from_bits(words[2]),
            spectrum,
        })
    }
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
}
