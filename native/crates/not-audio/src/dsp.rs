use crate::{PcmFormat, SampleEncoding};
use std::f64::consts::TAU;

const BANDS: usize = 10;
const CHANNELS: usize = 32;

#[derive(Clone, Copy, PartialEq)]
pub enum Filter {
    Peaking,
    LowShelf,
    HighShelf,
    LowPass,
    HighPass,
    Notch,
}

#[derive(Clone, Copy)]
pub struct Band {
    pub filter: Filter,
    pub hz: f64,
    pub db: f64,
    pub q: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Biquad([f64; 5]);

impl Biquad {
    const UNITY: Self = Self([1., 0., 0., 0., 0.]);

    fn new(band: Band, rate: u32) -> Option<Self> {
        if !(20. ..=20_000.).contains(&band.hz)
            || !(-12. ..=12.).contains(&band.db)
            || !(0.1..=18.).contains(&band.q)
        {
            return None;
        }
        let gain_filter = matches!(
            band.filter,
            Filter::Peaking | Filter::LowShelf | Filter::HighShelf
        );
        if gain_filter && band.db.abs() < 0.0001 {
            return Some(Self::UNITY);
        }
        let hz = band.hz.min((f64::from(rate) * 0.48).floor().max(0.48));
        let (s, c) = (TAU * hz / f64::from(rate)).sin_cos();
        let alpha = s / (2. * band.q);
        let a = 10_f64.powf(band.db / 40.);
        let p = a + 1.;
        let m = a - 1.;
        let shelf = (2. * a).sqrt() * s;
        let [b0, b1, b2, a0, a1, a2] = match band.filter {
            Filter::Peaking => [
                1. + alpha * a,
                -2. * c,
                1. - alpha * a,
                1. + alpha / a,
                -2. * c,
                1. - alpha / a,
            ],
            Filter::LowShelf => [
                a * (p - m * c + shelf),
                2. * a * (m - p * c),
                a * (p - m * c - shelf),
                p + m * c + shelf,
                -2. * (m + p * c),
                p + m * c - shelf,
            ],
            Filter::HighShelf => [
                a * (p + m * c + shelf),
                -2. * a * (m + p * c),
                a * (p + m * c - shelf),
                p - m * c + shelf,
                2. * (m - p * c),
                p - m * c - shelf,
            ],
            Filter::LowPass => [
                (1. - c) * 0.5,
                1. - c,
                (1. - c) * 0.5,
                1. + alpha,
                -2. * c,
                1. - alpha,
            ],
            Filter::HighPass => [
                (1. + c) * 0.5,
                -(1. + c),
                (1. + c) * 0.5,
                1. + alpha,
                -2. * c,
                1. - alpha,
            ],
            Filter::Notch => [1., -2. * c, 1., 1. + alpha, -2. * c, 1. - alpha],
        };
        Some(Self([b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]))
    }

    fn db(self, w: f64) -> f64 {
        let (s, c) = w.sin_cos();
        let (s2, c2) = (2. * w).sin_cos();
        let [b0, b1, b2, a1, a2] = self.0;
        let num = (b0 + b1 * c + b2 * c2).powi(2) + (b1 * s + b2 * s2).powi(2);
        let den = (1. + a1 * c + a2 * c2).powi(2) + (a1 * s + a2 * s2).powi(2);
        if den <= 1e-18 || num / den <= 1e-12 {
            return -60.;
        }
        (10. * (num / den).log10()).clamp(-48., 36.)
    }
}

pub struct ReplayGain;

impl ReplayGain {
    pub fn multiplier(gain_db: Option<f64>, peak: Option<f64>, prevent_clipping: bool) -> f64 {
        let Some(db) = gain_db.filter(|db| (-40. ..=40.).contains(db)) else {
            return 1.;
        };
        let peak = peak.filter(|p| (0. ..=4.).contains(p));
        let cap = if prevent_clipping {
            peak.filter(|p| *p > 0.).map_or(1., |p| 0.9885 / p)
        } else if peak.is_none() {
            2.
        } else {
            3.981
        };
        (10_f64.powf(db / 20.).min(cap).clamp(0.063, 3.981) * 1e6).round() / 1e6
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Plan {
    filters: [Biquad; BANDS],
    count: usize,
    gain: f64,
    fade: u32,
}

impl Default for Plan {
    fn default() -> Self {
        Self {
            filters: [Biquad::UNITY; BANDS],
            count: 0,
            gain: 1.,
            fade: 0,
        }
    }
}

impl Plan {
    pub fn new(
        rate: u32,
        bands: &[Band],
        preamp_db: f64,
        auto_headroom: bool,
        gain: f64,
        fade: u32,
    ) -> Option<Self> {
        if rate == 0
            || bands.len() > BANDS
            || !(-12. ..=12.).contains(&preamp_db)
            || !(0. ..=3.981).contains(&gain)
            || fade > rate.saturating_mul(3)
        {
            return None;
        }
        let mut plan = Self {
            fade,
            ..Self::default()
        };
        for band in bands {
            let filter = Biquad::new(*band, rate)?;
            if filter != Biquad::UNITY {
                plan.filters[plan.count] = filter;
                plan.count += 1;
            }
        }
        let offset = if auto_headroom && plan.count > 0 {
            let max = (f64::from(rate) * 0.48).floor().clamp(30., 20_000.);
            let boost = (0..120)
                .map(|i| plan.response_db(rate, 20. * (max / 20.).powf(f64::from(i) / 119.)))
                .fold(0., f64::max);
            (-boost.min(12.) * 10. + 0.5).floor() / 10.
        } else {
            0.
        };
        let preamp = ((preamp_db + offset).clamp(-18., 12.) * 100. + 0.5).floor() / 100.;
        plan.gain = gain * 10_f64.powf(preamp / 20.);
        Some(plan)
    }

    pub fn response_db(self, rate: u32, hz: f64) -> f64 {
        self.filters[..self.count]
            .iter()
            .map(|b| b.db(TAU * hz / f64::from(rate)))
            .sum()
    }

    pub fn gain(self) -> f64 {
        self.gain
    }

    pub fn bypassed(self) -> bool {
        self == Self::default()
    }

    fn envelope(self, frame: u64, end: Option<u64>) -> f64 {
        if self.fade == 0 {
            return 1.;
        }
        let remaining = end.map_or(u64::MAX, |end| end.saturating_sub(frame.saturating_add(1)));
        frame.min(remaining).min(u64::from(self.fade)) as f64 / f64::from(self.fade)
    }

    pub const WORDS: usize = BANDS * 5 + 3;

    /// Wire representation for a mailbox carrying plans from a trusted producer.
    pub fn words(self) -> [u64; Self::WORDS] {
        let mut words = [0; Self::WORDS];
        words[0] = self.count as u64;
        words[1] = self.gain.to_bits();
        words[2] = u64::from(self.fade);
        for (out, filter) in words[3..]
            .as_chunks_mut::<5>()
            .0
            .iter_mut()
            .zip(self.filters)
        {
            for (word, coefficient) in out.iter_mut().zip(filter.0) {
                *word = coefficient.to_bits();
            }
        }
        words
    }

    pub fn from_words(words: [u64; Self::WORDS]) -> Self {
        let mut plan = Self {
            count: (words[0] as usize).min(BANDS),
            gain: f64::from_bits(words[1]),
            fade: words[2] as u32,
            ..Self::default()
        };
        for (filter, input) in plan.filters.iter_mut().zip(words[3..].as_chunks::<5>().0) {
            for (out, word) in filter.0.iter_mut().zip(input) {
                *out = f64::from_bits(*word);
            }
        }
        plan
    }
}

struct Bank {
    plan: Plan,
    delay: [[[f64; 2]; CHANNELS]; BANDS],
}

impl Bank {
    fn new(plan: Plan) -> Self {
        Self {
            plan,
            delay: [[[0.; 2]; CHANNELS]; BANDS],
        }
    }

    fn filter(&mut self, channel: usize, mut sample: f64) -> f64 {
        for (biquad, states) in self.plan.filters[..self.plan.count]
            .iter()
            .zip(&mut self.delay)
        {
            let [b0, b1, b2, a1, a2] = biquad.0;
            let [z1, z2] = &mut states[channel];
            let next = b0 * sample + *z1;
            *z1 = flush(b1 * sample - a1 * next + *z2);
            *z2 = flush(b2 * sample - a2 * next);
            sample = next;
        }
        sample
    }
}

fn flush(value: f64) -> f64 {
    if value.abs() < 1e-30 { 0. } else { value }
}

/// Fixed storage, with a single coalesced pending update and at most two running banks.
pub struct Processor {
    format: PcmFormat,
    position: u64,
    end: Option<u64>,
    current: Bank,
    previous: Bank,
    next: Plan,
    remaining: u32,
    smoothing: u32,
    meter: bool,
}

impl Processor {
    pub fn new(format: PcmFormat, position: u64, end: Option<u64>, plan: Plan) -> Self {
        Self {
            format,
            position,
            end,
            current: Bank::new(plan),
            previous: Bank::new(plan),
            next: plan,
            remaining: 0,
            smoothing: (format.sample_rate_hz() / 50).max(1),
            meter: false,
        }
    }

    pub fn update(&mut self, plan: Plan, meter: bool) {
        self.next = plan;
        self.meter = meter;
        self.start_transition();
    }

    fn start_transition(&mut self) {
        if self.remaining == 0 && self.next != self.current.plan {
            // Preserve filter history on scalar-only changes.
            if self.next.filters == self.current.plan.filters {
                self.previous.plan = self.current.plan;
                self.previous.delay = self.current.delay;
                self.current.plan = self.next;
            } else {
                self.previous = std::mem::replace(&mut self.current, Bank::new(self.next));
            }
            self.remaining = self.smoothing;
        }
    }

    pub fn bypassed(&self) -> bool {
        self.remaining == 0 && self.current.plan.bypassed() && self.next.bypassed()
    }

    pub fn process(&mut self, bytes: &mut [u8], mut observe: impl FnMut(MeterSample)) {
        let frame_bytes = self.format.frame_bytes();
        if self.bypassed() && !self.meter {
            self.position = self
                .position
                .saturating_add((bytes.len() / frame_bytes) as u64);
            return;
        }
        let channels = usize::from(self.format.channels());
        let encoding = self.format.encoding();
        for frame in bytes.chunks_exact_mut(frame_bytes) {
            let active = !self.bypassed();
            let current_gain =
                self.current.plan.gain * self.current.plan.envelope(self.position, self.end);
            let phase = 1. - f64::from(self.remaining) / f64::from(self.smoothing);
            let previous_gain =
                self.previous.plan.gain * self.previous.plan.envelope(self.position, self.end);
            let mut meter = MeterSample::default();
            for (channel, data) in frame.chunks_exact_mut(frame_bytes / channels).enumerate() {
                let mut value = read(encoding, data);
                if active {
                    let next = self.current.filter(channel, value) * current_gain;
                    value = if self.remaining > 0 {
                        let old = self.previous.filter(channel, value) * previous_gain;
                        old * (1. - phase) + next * phase
                    } else {
                        next
                    };
                    write(encoding, data, value);
                    if self.meter {
                        value = read(encoding, data);
                    }
                }
                if self.meter {
                    meter.peak = meter.peak.max(value.abs());
                    meter.square += value * value / channels as f64;
                    meter.mono += value / channels as f64;
                }
            }
            if self.meter {
                observe(meter);
            }
            self.position = self.position.saturating_add(1);
            if self.remaining > 0 {
                self.remaining -= 1;
                if self.remaining == 0 {
                    self.start_transition();
                }
            }
        }
    }
}

#[derive(Default)]
pub struct MeterSample {
    pub peak: f64,
    pub square: f64,
    pub mono: f64,
}

fn read(encoding: SampleEncoding, data: &[u8]) -> f64 {
    let value = match encoding {
        SampleEncoding::Int16 => f64::from(i16::from_le_bytes([data[0], data[1]])) / 32768.,
        SampleEncoding::Int24Packed => {
            f64::from(i32::from_le_bytes([0, data[0], data[1], data[2]])) / 2147483648.
        }
        SampleEncoding::Int24In32 | SampleEncoding::Int32 => {
            f64::from(i32::from_le_bytes(data.try_into().unwrap())) / 2147483648.
        }
        SampleEncoding::Float32 => f64::from(f32::from_le_bytes(data.try_into().unwrap())),
    };
    if value.is_finite() { value } else { 0. }
}

fn write(encoding: SampleEncoding, data: &mut [u8], value: f64) {
    let value = value.clamp(-1., 1.);
    match encoding {
        SampleEncoding::Int16 => {
            data.copy_from_slice(&((value * 32768.).round() as i16).to_le_bytes())
        }
        SampleEncoding::Int24Packed | SampleEncoding::Int24In32 => {
            let sample = ((value * 8388608.).round() as i32).clamp(-8388608, 8388607);
            let bytes = (sample << 8).to_le_bytes();
            if encoding == SampleEncoding::Int24Packed {
                data.copy_from_slice(&bytes[1..]);
            } else {
                data.copy_from_slice(&bytes);
            }
        }
        SampleEncoding::Int32 => {
            data.copy_from_slice(&((value * 2147483648.).round() as i32).to_le_bytes())
        }
        SampleEncoding::Float32 => data.copy_from_slice(&(value as f32).to_le_bytes()),
    }
}
