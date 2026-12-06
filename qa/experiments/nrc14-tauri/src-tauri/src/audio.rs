use crate::fixture_audio;
use not_audio::{
    LocalDecoder,
    dsp::{Band, Filter, Plan, ReplayGain},
};
use serde::{Deserialize, Serialize};

pub const MAX_SAFE: u64 = 9_007_199_254_740_991;
pub type AudioResult<T> = Result<T, &'static str>;
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Open {
    pub track_id: String,
    pub generation: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    generation: Option<u64>,
    status: &'static str,
    position_seconds: f64,
    duration_seconds: Option<f64>,
}
#[derive(Default)]
pub struct Audio {
    pub generation: u64,
    paused: bool,
    decoder: Option<LocalDecoder>,
    position: f64,
    revision: u64,
    plan: Plan,
    failed: bool,
}
impl Audio {
    pub fn snapshot(&self) -> Snapshot {
        Snapshot {
            generation: self.decoder.as_ref().map(|_| self.generation),
            status: if self.failed {
                "error"
            } else if self.paused {
                "paused"
            } else if self.decoder.is_some() {
                "ready"
            } else {
                "idle"
            },
            position_seconds: self.position,
            duration_seconds: self.decoder.as_ref().and_then(|d| {
                d.total_frames()
                    .map(|n| n as f64 / f64::from(d.format().sample_rate_hz()))
            }),
        }
    }
    pub fn active(&self, g: u64) -> AudioResult<()> {
        if g != self.generation {
            Err("STALE_GENERATION")
        } else if self.decoder.is_none() {
            Err("INVALID_STATE")
        } else {
            Ok(())
        }
    }
    pub fn open(&mut self, g: u64) -> AudioResult<Snapshot> {
        if g > MAX_SAFE || g == 0 {
            return Err("INVALID_REQUEST");
        }
        if g <= self.generation {
            return Err("STALE_GENERATION");
        }
        *self = Self {
            generation: g,
            decoder: Some(fixture_audio::open(
                tempfile::tempfile().map_err(|_| "SOURCE_IO")?,
                g,
            )?),
            ..Self::default()
        };
        Ok(self.snapshot())
    }
    pub fn seek(&mut self, g: u64, position: f64) -> AudioResult<Snapshot> {
        self.active(g)?;
        if !position.is_finite() || position < 0. {
            return Err("INVALID_REQUEST");
        }
        let decoder = self.decoder.as_mut().ok_or("INVALID_STATE")?;
        let rate = f64::from(decoder.format().sample_rate_hz());
        let frame = ((position * rate) as u64).min(decoder.total_frames().unwrap_or(u64::MAX));
        self.failed = decoder.seek(decoder.token(), frame).is_err();
        if self.failed {
            return Err("SEEK_FAILED");
        }
        self.paused = true;
        self.position = frame as f64 / rate;
        Ok(self.snapshot())
    }
    pub fn pause(&mut self, g: u64) -> AudioResult<Snapshot> {
        self.active(g)?;
        self.paused = true;
        Ok(self.snapshot())
    }
    pub fn stop(&mut self, g: u64) -> AudioResult<Snapshot> {
        self.active(g)?;
        if let Some(mut decoder) = self.decoder.take() {
            decoder.stop();
        }
        *self = Self {
            generation: g,
            ..Self::default()
        };
        Ok(self.snapshot())
    }
    pub fn dsp(&mut self, g: u64, s: Dsp) -> AudioResult<DspState> {
        self.active(g)?;
        if s.version != 1 || s.revision == 0 || s.revision > MAX_SAFE {
            return Err("INVALID_REQUEST");
        }
        if s.revision <= self.revision {
            return Err("STALE_GENERATION");
        }
        let rate = self
            .decoder
            .as_ref()
            .ok_or("INVALID_STATE")?
            .format()
            .sample_rate_hz();
        self.plan = s.plan(rate).ok_or("INVALID_REQUEST")?;
        self.revision = s.revision;
        Ok(DspState {
            version: 1,
            generation: g,
            revision: s.revision,
            digital_gain: self.plan.gain(),
            dsp_bypassed: self.plan.bypassed(),
            pure_audio: false,
        })
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DspState {
    version: u32,
    generation: u64,
    revision: u64,
    digital_gain: f64,
    dsp_bypassed: bool,
    pure_audio: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Dsp {
    version: u32,
    revision: u64,
    audio_lab: Lab,
    replay_gain: Gain,
    track_replay_gain: Option<Metadata>,
    muted: bool,
    volume: f64,
    transition: Transition,
}
#[derive(Deserialize)]
struct Lab {
    enabled: bool,
    slot: Slot,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Slot {
    mode: String,
    graphic_gains_db: [f64; 10],
    parametric_bands: [Param; 8],
    preamp_db: f64,
    auto_headroom: bool,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Param {
    enabled: bool,
    r#type: String,
    frequency_hz: f64,
    gain_db: f64,
    q: f64,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Gain {
    mode: String,
    prevent_clipping: bool,
}
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Metadata {
    album_gain_db: Option<f64>,
    track_gain_db: Option<f64>,
    album_peak: Option<f64>,
    track_peak: Option<f64>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Transition {
    enabled: bool,
    duration_sec: f64,
}
impl Dsp {
    fn plan(&self, rate: u32) -> Option<Plan> {
        let slot = &self.audio_lab.slot;
        if !(0.0..=1.).contains(&self.volume)
            || !matches!(self.transition.duration_sec, 0.5 | 1. | 2. | 3.)
            || !(-12.0..=12.).contains(&slot.preamp_db)
            || !matches!(slot.mode.as_str(), "graphic" | "parametric")
        {
            return None;
        }
        let mut bands = Vec::new();
        for (i, (hz, db)) in [
            31., 62., 125., 250., 500., 1000., 2000., 4000., 8000., 16000.,
        ]
        .into_iter()
        .zip(slot.graphic_gains_db)
        .enumerate()
        {
            if !(-12.0..=12.).contains(&db) {
                return None;
            }
            if self.audio_lab.enabled && slot.mode == "graphic" {
                bands.push(Band {
                    filter: match i {
                        0 => Filter::LowShelf,
                        9 => Filter::HighShelf,
                        _ => Filter::Peaking,
                    },
                    hz,
                    db,
                    q: 1.41,
                });
            }
        }
        for p in &slot.parametric_bands {
            let filter = match p.r#type.as_str() {
                "peaking" => Filter::Peaking,
                "lowshelf" => Filter::LowShelf,
                "highshelf" => Filter::HighShelf,
                "lowpass" => Filter::LowPass,
                "highpass" => Filter::HighPass,
                "notch" => Filter::Notch,
                _ => return None,
            };
            if !(20.0..=20000.).contains(&p.frequency_hz)
                || !(-12.0..=12.).contains(&p.gain_db)
                || !(0.1..=18.).contains(&p.q)
            {
                return None;
            }
            if self.audio_lab.enabled && slot.mode == "parametric" && p.enabled {
                bands.push(Band {
                    filter,
                    hz: p.frequency_hz,
                    db: p.gain_db,
                    q: p.q,
                });
            }
        }
        let empty = Metadata::default();
        let m = self.track_replay_gain.as_ref().unwrap_or(&empty);
        if [m.album_gain_db, m.track_gain_db]
            .into_iter()
            .flatten()
            .any(|x| !(-40.0..=40.).contains(&x))
            || [m.album_peak, m.track_peak]
                .into_iter()
                .flatten()
                .any(|x| !(0.0..=4.).contains(&x))
        {
            return None;
        }
        let (db, peak) = match self.replay_gain.mode.as_str() {
            "off" => (None, None),
            "album" if m.album_gain_db.is_some() => {
                (m.album_gain_db, m.album_peak.or(m.track_peak))
            }
            "track" | "album" => (m.track_gain_db, m.track_peak),
            _ => return None,
        };
        let gain = if self.muted {
            0.
        } else {
            self.volume * ReplayGain::multiplier(db, peak, self.replay_gain.prevent_clipping)
        };
        let fade = if self.transition.enabled {
            (rate as f64 * self.transition.duration_sec).round() as u32
        } else {
            0
        };
        Plan::new(
            rate,
            &bands,
            if self.audio_lab.enabled {
                slot.preamp_db
            } else {
                0.
            },
            slot.auto_headroom,
            gain,
            fade,
        )
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fixture_seek_stop_and_retired_generation() {
        let mut a = Audio::default();
        assert_eq!(a.open(1).unwrap().duration_seconds, Some(2.));
        assert_eq!(a.seek(1, 1.).unwrap().position_seconds, 1.);
        assert_eq!(a.stop(1).unwrap().status, "idle");
        assert!(matches!(a.open(1), Err("STALE_GENERATION")));
    }

    #[test]
    fn dsp_uses_the_active_generation_and_rejects_replayed_revisions() {
        let band = serde_json::json!({"enabled":false,"type":"peaking","frequencyHz":1000,"gainDb":0,"q":1});
        let settings = serde_json::json!({
            "version":1,"revision":1,"volume":0.5,"muted":false,
            "audioLab":{"enabled":false,"spectrumEnabled":false,"slot":{
                "mode":"graphic","graphicGainsDb":[0,0,0,0,0,0,0,0,0,0],
                "parametricBands":vec![band;8],"preampDb":0,"autoHeadroom":true}},
            "replayGain":{"mode":"off","preventClipping":true},"trackReplayGain":null,
            "transition":{"enabled":false,"durationSec":1}
        });
        let request = || serde_json::from_value(settings.clone()).unwrap();
        let mut audio = Audio::default();
        audio.open(2).unwrap();
        assert!(matches!(audio.dsp(1, request()), Err("STALE_GENERATION")));
        let target = audio.dsp(2, request()).unwrap();
        assert_eq!(target.digital_gain, 0.5);
        assert!(!target.dsp_bypassed);
        assert!(matches!(audio.dsp(2, request()), Err("STALE_GENERATION")));
    }
}
