use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};

use napi::bindgen_prelude::AsyncTask;
use napi::{Env, Error, Result, Status, Task};
use napi_derive::napi;
use not_audio::acra::{SpectrumAnalysisReport, SpectrumAnalyzeOptions, analyze_spectrum_file};

static ANALYZER_CANCEL: AtomicBool = AtomicBool::new(false);
static ANALYZER_PROGRESS_PCT: AtomicU8 = AtomicU8::new(0);
// 0 = idle, 1 = metrics, 2 = spectral, 3 = done
static ANALYZER_STAGE: AtomicU8 = AtomicU8::new(0);

#[napi(object)]
pub struct NapiWaveformBin {
    pub min: f64,
    pub max: f64,
    pub rms: f64,
}

#[napi(object)]
pub struct NapiSpectrumAnalysisReport {
    pub track_id: String,
    pub source_path: String,
    pub source_file_size_bytes: f64,
    pub codec: String,
    pub sample_rate_hz: u32,
    pub nyquist_hz: f64,
    pub valid_bit_depth: u32,
    pub channels: u32,
    pub total_frames: f64,
    pub duration_sec: f64,
    pub fft_size: u32,
    pub channel_mode: String,
    pub sample_peak_dbfs: f64,
    pub true_peak_dbtp: f64,
    pub rms_dbfs: f64,
    pub crest_factor_db: f64,
    pub integrated_loudness_lufs: Option<f64>,
    pub short_term_max_lufs: Option<f64>,
    pub loudness_range_lu: Option<f64>,
    pub dc_offset_per_channel: Vec<f64>,
    pub channel_balance_db: Option<f64>,
    pub clipped_samples: f64,
    pub clipped_segments: f64,
    pub silence_duration_sec: f64,
    pub bandwidth_indicator: String,
    pub waveform_bins: Vec<NapiWaveformBin>,
    pub spectrum_bins_db: Vec<f64>,
    pub peak_spectrum_bins_db: Vec<f64>,
    pub spectrogram_frames: u32,
    pub spectrogram_bins: u32,
    pub spectrogram_matrix_db: Vec<Vec<f64>>,
    pub cached: bool,
}

#[napi(object)]
pub struct NapiAnalyzerProgress {
    pub stage: String,
    pub percent: u32,
}

fn to_napi_report(r: SpectrumAnalysisReport) -> NapiSpectrumAnalysisReport {
    NapiSpectrumAnalysisReport {
        track_id: r.track_id,
        source_path: r.source_path,
        source_file_size_bytes: r.source_file_size_bytes as f64,
        codec: r.codec,
        sample_rate_hz: r.sample_rate_hz,
        nyquist_hz: r.nyquist_hz,
        valid_bit_depth: u32::from(r.valid_bit_depth),
        channels: u32::from(r.channels),
        total_frames: r.total_frames as f64,
        duration_sec: r.duration_sec,
        fft_size: r.fft_size as u32,
        channel_mode: r.channel_mode,
        sample_peak_dbfs: r.sample_peak_dbfs,
        true_peak_dbtp: r.true_peak_dbtp,
        rms_dbfs: r.rms_dbfs,
        crest_factor_db: r.crest_factor_db,
        integrated_loudness_lufs: r.integrated_loudness_lufs,
        short_term_max_lufs: r.short_term_max_lufs,
        loudness_range_lu: r.loudness_range_lu,
        dc_offset_per_channel: r.dc_offset_per_channel,
        channel_balance_db: r.channel_balance_db,
        clipped_samples: r.clipped_samples as f64,
        clipped_segments: r.clipped_segments as f64,
        silence_duration_sec: r.silence_duration_sec,
        bandwidth_indicator: r.bandwidth_indicator,
        waveform_bins: r
            .waveform_bins
            .into_iter()
            .map(|b| NapiWaveformBin {
                min: b.min,
                max: b.max,
                rms: b.rms,
            })
            .collect(),
        spectrum_bins_db: r.spectrum_bins_db,
        peak_spectrum_bins_db: r.peak_spectrum_bins_db,
        spectrogram_frames: r.spectrogram_frames as u32,
        spectrogram_bins: r.spectrogram_bins as u32,
        spectrogram_matrix_db: r.spectrogram_matrix_db,
        cached: false,
    }
}

pub struct AnalyzeSpectrumTask {
    track_id: String,
    source_path: PathBuf,
    fft_size: usize,
    channel_mode: String,
}

impl Task for AnalyzeSpectrumTask {
    type Output = SpectrumAnalysisReport;
    type JsValue = NapiSpectrumAnalysisReport;

    fn compute(&mut self) -> Result<Self::Output> {
        ANALYZER_CANCEL.store(false, Ordering::SeqCst);
        ANALYZER_PROGRESS_PCT.store(5, Ordering::Relaxed);
        ANALYZER_STAGE.store(1, Ordering::Relaxed);

        let opts = SpectrumAnalyzeOptions {
            fft_size: self.fft_size,
            channel_mode: self.channel_mode.clone(),
        };
        let res = analyze_spectrum_file(
            &self.track_id,
            &self.source_path,
            &opts,
            &ANALYZER_CANCEL,
            |stage, pct| {
                let stage_code = match stage {
                    "metrics" => 1,
                    "spectral" => 2,
                    "done" => 3,
                    _ => 0,
                };
                ANALYZER_STAGE.store(stage_code, Ordering::Relaxed);
                ANALYZER_PROGRESS_PCT.store(pct, Ordering::Relaxed);
            },
        );
        res.map_err(|msg| Error::new(Status::GenericFailure, msg))
    }

    fn resolve(&mut self, _env: Env, output: Self::Output) -> Result<Self::JsValue> {
        Ok(to_napi_report(output))
    }
}

#[napi]
pub fn analyze_track_spectrum(
    track_id: String,
    source_path: String,
    fft_size: Option<u32>,
    channel_mode: Option<String>,
) -> AsyncTask<AnalyzeSpectrumTask> {
    AsyncTask::new(AnalyzeSpectrumTask {
        track_id,
        source_path: PathBuf::from(source_path),
        fft_size: fft_size.unwrap_or(4096) as usize,
        channel_mode: channel_mode.unwrap_or_else(|| "combined".to_string()),
    })
}

#[napi]
pub fn cancel_track_spectrum_analysis() -> bool {
    ANALYZER_CANCEL.store(true, Ordering::SeqCst);
    true
}

#[napi]
pub fn get_analyzer_progress() -> NapiAnalyzerProgress {
    let stage = match ANALYZER_STAGE.load(Ordering::Relaxed) {
        1 => "metrics",
        2 => "spectral",
        3 => "done",
        _ => "starting",
    }
    .to_string();
    NapiAnalyzerProgress {
        stage,
        percent: u32::from(ANALYZER_PROGRESS_PCT.load(Ordering::Relaxed)),
    }
}
