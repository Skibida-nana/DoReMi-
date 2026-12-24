use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU8, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use napi::bindgen_prelude::AsyncTask;
use napi::{Env, Error, Result, Status, Task};
use napi_derive::napi;
use not_audio::acra::{SpectrumAnalysisReport, SpectrumAnalyzeOptions, analyze_spectrum_file};

use crate::resource::counter;

const STAGE_IDLE: u8 = 0;
const STAGE_STARTING: u8 = 1;
const STAGE_METRICS: u8 = 2;
const STAGE_SPECTRAL: u8 = 3;
const STAGE_DONE: u8 = 4;

static ANALYZER_PROGRESS_PCT: AtomicU8 = AtomicU8::new(0);
static ANALYZER_STAGE: AtomicU8 = AtomicU8::new(STAGE_IDLE);
static ANALYZER_TASK_SEQ: AtomicU64 = AtomicU64::new(0);
static ANALYZER_ACTIVE_TASK_ID: AtomicU64 = AtomicU64::new(0);
static ANALYZER_INFLIGHT: Mutex<Vec<(u64, Arc<AtomicBool>)>> = Mutex::new(Vec::new());

fn register_inflight_task() -> (u64, Arc<AtomicBool>) {
    let task_id = ANALYZER_TASK_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    let cancel_token = Arc::new(AtomicBool::new(false));
    {
        let mut guard = ANALYZER_INFLIGHT
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        guard.push((task_id, Arc::clone(&cancel_token)));
    }
    ANALYZER_ACTIVE_TASK_ID.store(task_id, Ordering::SeqCst);
    ANALYZER_STAGE.store(STAGE_STARTING, Ordering::SeqCst);
    ANALYZER_PROGRESS_PCT.store(0, Ordering::SeqCst);
    (task_id, cancel_token)
}

fn unregister_inflight_task(task_id: u64) {
    let mut guard = ANALYZER_INFLIGHT
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    guard.retain(|(id, _)| *id != task_id);
}

fn update_task_progress(task_id: u64, cancel_token: &AtomicBool, stage_code: u8, pct: u8) {
    if cancel_token.load(Ordering::SeqCst) {
        return;
    }
    if ANALYZER_ACTIVE_TASK_ID.load(Ordering::SeqCst) == task_id {
        ANALYZER_STAGE.store(stage_code, Ordering::SeqCst);
        ANALYZER_PROGRESS_PCT.store(pct, Ordering::SeqCst);
    }
}

fn finish_task_success(task_id: u64, cancel_token: &AtomicBool) {
    if cancel_token.load(Ordering::SeqCst) {
        reset_task_on_abort(task_id);
        return;
    }
    if ANALYZER_ACTIVE_TASK_ID
        .compare_exchange(task_id, 0, Ordering::SeqCst, Ordering::SeqCst)
        .is_ok()
    {
        ANALYZER_STAGE.store(STAGE_DONE, Ordering::SeqCst);
        ANALYZER_PROGRESS_PCT.store(100, Ordering::SeqCst);
    }
}

fn reset_task_on_abort(task_id: u64) {
    if ANALYZER_ACTIVE_TASK_ID
        .compare_exchange(task_id, 0, Ordering::SeqCst, Ordering::SeqCst)
        .is_ok()
    {
        ANALYZER_STAGE.store(STAGE_IDLE, Ordering::SeqCst);
        ANALYZER_PROGRESS_PCT.store(0, Ordering::SeqCst);
    }
}

struct InflightTaskGuard {
    task_id: u64,
    completed_ok: bool,
}

impl Drop for InflightTaskGuard {
    fn drop(&mut self) {
        unregister_inflight_task(self.task_id);
        if !self.completed_ok {
            reset_task_on_abort(self.task_id);
        }
    }
}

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
        source_file_size_bytes: counter(r.source_file_size_bytes),
        codec: r.codec,
        sample_rate_hz: r.sample_rate_hz,
        nyquist_hz: r.nyquist_hz,
        valid_bit_depth: u32::from(r.valid_bit_depth),
        channels: u32::from(r.channels),
        total_frames: counter(r.total_frames),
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
        clipped_samples: counter(r.clipped_samples),
        clipped_segments: counter(r.clipped_segments),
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
    task_id: u64,
    cancel_token: Arc<AtomicBool>,
    track_id: String,
    source_path: PathBuf,
    fft_size: usize,
    channel_mode: String,
}

impl AnalyzeSpectrumTask {
    pub fn new(
        track_id: String,
        source_path: PathBuf,
        fft_size: usize,
        channel_mode: String,
    ) -> Self {
        let (task_id, cancel_token) = register_inflight_task();
        Self {
            task_id,
            cancel_token,
            track_id,
            source_path,
            fft_size,
            channel_mode,
        }
    }
}

impl Drop for AnalyzeSpectrumTask {
    fn drop(&mut self) {
        unregister_inflight_task(self.task_id);
    }
}

impl Task for AnalyzeSpectrumTask {
    type Output = SpectrumAnalysisReport;
    type JsValue = NapiSpectrumAnalysisReport;

    fn compute(&mut self) -> Result<Self::Output> {
        let mut guard = InflightTaskGuard {
            task_id: self.task_id,
            completed_ok: false,
        };

        if self.cancel_token.load(Ordering::SeqCst) {
            return Err(Error::new(Status::GenericFailure, "ANALYSIS_CANCELLED"));
        }
        if self.source_path.as_os_str().is_empty() {
            return Err(Error::new(
                Status::GenericFailure,
                "Source path must not be empty.",
            ));
        }

        update_task_progress(self.task_id, &self.cancel_token, STAGE_METRICS, 5);

        let opts = SpectrumAnalyzeOptions {
            fft_size: self.fft_size,
            channel_mode: self.channel_mode.clone(),
        };
        let task_id = self.task_id;
        let cancel_ref = &self.cancel_token;
        let res = analyze_spectrum_file(
            &self.track_id,
            &self.source_path,
            &opts,
            cancel_ref,
            |stage, pct| {
                let stage_code = match stage {
                    "metrics" => STAGE_METRICS,
                    "spectral" => STAGE_SPECTRAL,
                    "done" => STAGE_DONE,
                    _ => STAGE_STARTING,
                };
                update_task_progress(task_id, cancel_ref, stage_code, pct);
            },
        );

        match res {
            Ok(report) => {
                if self.cancel_token.load(Ordering::SeqCst) {
                    return Err(Error::new(Status::GenericFailure, "ANALYSIS_CANCELLED"));
                }
                guard.completed_ok = true;
                finish_task_success(self.task_id, &self.cancel_token);
                Ok(report)
            }
            Err(msg) => Err(Error::new(Status::GenericFailure, msg)),
        }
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
    AsyncTask::new(AnalyzeSpectrumTask::new(
        track_id,
        PathBuf::from(source_path),
        fft_size.unwrap_or(4096) as usize,
        channel_mode.unwrap_or_else(|| "combined".to_string()),
    ))
}

#[napi]
pub fn cancel_track_spectrum_analysis() -> bool {
    {
        let mut guard = ANALYZER_INFLIGHT
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        for (_, token) in guard.iter() {
            token.store(true, Ordering::SeqCst);
        }
        guard.clear();
    }
    ANALYZER_ACTIVE_TASK_ID.store(0, Ordering::SeqCst);
    ANALYZER_STAGE.store(STAGE_IDLE, Ordering::SeqCst);
    ANALYZER_PROGRESS_PCT.store(0, Ordering::SeqCst);
    true
}

#[napi]
pub fn get_analyzer_progress() -> NapiAnalyzerProgress {
    let stage = match ANALYZER_STAGE.load(Ordering::SeqCst) {
        STAGE_STARTING => "starting",
        STAGE_METRICS => "metrics",
        STAGE_SPECTRAL => "spectral",
        STAGE_DONE => "done",
        _ => "idle",
    }
    .to_string();
    NapiAnalyzerProgress {
        stage,
        percent: u32::from(ANALYZER_PROGRESS_PCT.load(Ordering::SeqCst)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;
    use std::fs;
    use std::path::Path;
    use std::thread;

    static TEST_SERIAL_LOCK: Mutex<()> = Mutex::new(());

    fn write_stereo_wav(path: &Path, sample_rate: u32, left_hz: f64, right_hz: f64, frames: usize) {
        let channels: u16 = 2;
        let data_bytes = (frames * usize::from(channels) * 2) as u32;
        let mut buf = Vec::with_capacity(44 + data_bytes as usize);
        buf.extend_from_slice(b"RIFF");
        buf.extend_from_slice(&(36 + data_bytes).to_le_bytes());
        buf.extend_from_slice(b"WAVEfmt ");
        buf.extend_from_slice(&16u32.to_le_bytes());
        buf.extend_from_slice(&1u16.to_le_bytes());
        buf.extend_from_slice(&channels.to_le_bytes());
        buf.extend_from_slice(&sample_rate.to_le_bytes());
        buf.extend_from_slice(&(sample_rate * u32::from(channels) * 2).to_le_bytes());
        buf.extend_from_slice(&(channels * 2).to_le_bytes());
        buf.extend_from_slice(&16u16.to_le_bytes());
        buf.extend_from_slice(b"data");
        buf.extend_from_slice(&data_bytes.to_le_bytes());

        for i in 0..frames {
            let t = (i as f64) / f64::from(sample_rate);
            let l = (0.5 * 32767.0 * (2.0 * PI * left_hz * t).sin()).round() as i16;
            let r = (0.5 * 32767.0 * (2.0 * PI * right_hz * t).sin()).round() as i16;
            buf.extend_from_slice(&l.to_le_bytes());
            buf.extend_from_slice(&r.to_le_bytes());
        }
        fs::write(path, buf).unwrap();
    }

    #[test]
    fn to_napi_report_preserves_all_fields_and_clamps_safe_integers() {
        let _lock = TEST_SERIAL_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let src = SpectrumAnalysisReport {
            track_id: "trk-42".to_string(),
            source_path: "C:\\music\\demo.flac".to_string(),
            source_file_size_bytes: u64::MAX,
            codec: "flac".to_string(),
            sample_rate_hz: 96_000,
            nyquist_hz: 48_000.0,
            valid_bit_depth: 24,
            channels: 2,
            total_frames: 960_000,
            duration_sec: 10.0,
            fft_size: 4096,
            channel_mode: "combined".to_string(),
            sample_peak_dbfs: -3.01,
            true_peak_dbtp: -2.85,
            rms_dbfs: -12.4,
            crest_factor_db: 9.39,
            integrated_loudness_lufs: Some(-14.2),
            short_term_max_lufs: Some(-11.0),
            loudness_range_lu: Some(6.5),
            dc_offset_per_channel: vec![0.0001, -0.0001],
            channel_balance_db: Some(0.05),
            clipped_samples: 12,
            clipped_segments: 2,
            silence_duration_sec: 0.25,
            bandwidth_indicator: "FULL_BAND".to_string(),
            waveform_bins: vec![not_audio::acra::analyzer::WaveformBin {
                min: -0.7,
                max: 0.72,
                rms: 0.45,
            }],
            spectrum_bins_db: vec![-60.0; 2049],
            peak_spectrum_bins_db: vec![-48.0; 2049],
            spectrogram_frames: 256,
            spectrogram_bins: 128,
            spectrogram_matrix_db: vec![vec![-80.0; 128]; 256],
        };

        let napi = to_napi_report(src);
        assert_eq!(napi.track_id, "trk-42");
        assert_eq!(napi.source_file_size_bytes, 9_007_199_254_740_991.0);
        assert_eq!(napi.sample_rate_hz, 96_000);
        assert_eq!(napi.valid_bit_depth, 24);
        assert_eq!(napi.channels, 2);
        assert_eq!(napi.fft_size, 4096);
        assert_eq!(napi.integrated_loudness_lufs, Some(-14.2));
        assert_eq!(napi.short_term_max_lufs, Some(-11.0));
        assert_eq!(napi.loudness_range_lu, Some(6.5));
        assert_eq!(napi.channel_balance_db, Some(0.05));
        assert_eq!(napi.waveform_bins.len(), 1);
        assert!((napi.waveform_bins[0].max - 0.72).abs() < 1e-9);
        assert_eq!(napi.spectrum_bins_db.len(), 2049);
        assert_eq!(napi.peak_spectrum_bins_db.len(), 2049);
        assert_eq!(napi.spectrogram_frames, 256);
        assert_eq!(napi.spectrogram_bins, 128);
        assert!(!napi.cached);
    }

    #[test]
    fn task_lifecycle_tracks_progress_and_resets_on_cancel_and_errors() {
        let _lock = TEST_SERIAL_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        assert!(cancel_track_spectrum_analysis());
        let idle = get_analyzer_progress();
        assert_eq!(idle.stage, "idle");
        assert_eq!(idle.percent, 0);

        let dir =
            std::env::temp_dir().join(format!("not-win-analyzer-unit-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let wav_path = dir.join("stereo-1k-4k.wav");
        write_stereo_wav(&wav_path, 44_100, 1000.0, 4000.0, 44_100);

        // 1. Queuing transitions state to "starting" (0%), compute() transitions to "done" (100%)
        let mut task = AnalyzeSpectrumTask::new(
            "unit-1".to_string(),
            wav_path.clone(),
            2048,
            "left".to_string(),
        );
        let queued = get_analyzer_progress();
        assert_eq!(queued.stage, "starting");
        assert_eq!(queued.percent, 0);

        let output = task.compute().expect("valid stereo WAV must succeed");
        let napi_report = to_napi_report(output);
        assert_eq!(napi_report.spectrum_bins_db.len(), 1025);
        assert!(!napi_report.waveform_bins.is_empty());
        let done = get_analyzer_progress();
        assert_eq!(done.stage, "done");
        assert_eq!(done.percent, 100);

        // 2. Immediate pre-compute cancellation is NOT overwritten by compute()
        let async_wrapper = analyze_track_spectrum(
            "unit-cancel".to_string(),
            wav_path.to_string_lossy().to_string(),
            Some(4096),
            Some("combined".to_string()),
        );
        drop(async_wrapper);
        let mut pre_cancelled = AnalyzeSpectrumTask::new(
            "unit-pre-cancel".to_string(),
            wav_path.clone(),
            4096,
            "combined".to_string(),
        );
        assert!(cancel_track_spectrum_analysis());
        let cancel_err = pre_cancelled
            .compute()
            .expect_err("pre-cancelled task must abort");
        assert_eq!(cancel_err.reason, "ANALYSIS_CANCELLED");
        let after_cancel = get_analyzer_progress();
        assert_eq!(after_cancel.stage, "idle");
        assert_eq!(after_cancel.percent, 0);

        // 3. Error handling (empty path & unsupported file) resets progress to idle/0%
        let mut empty_task = AnalyzeSpectrumTask::new(
            "unit-empty".to_string(),
            PathBuf::new(),
            4096,
            "combined".to_string(),
        );
        assert!(empty_task.compute().is_err());
        assert_eq!(get_analyzer_progress().stage, "idle");
        assert_eq!(get_analyzer_progress().percent, 0);

        let bad_file = dir.join("unsupported.mp3");
        fs::write(&bad_file, b"ID3-not-a-supported-lossless-stream").unwrap();
        let mut unsupported_task = AnalyzeSpectrumTask::new(
            "unit-unsupported".to_string(),
            bad_file,
            4096,
            "combined".to_string(),
        );
        assert!(unsupported_task.compute().is_err());
        assert_eq!(get_analyzer_progress().stage, "idle");
        assert_eq!(get_analyzer_progress().percent, 0);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn concurrent_tasks_isolate_cancellation_and_run_cleanly() {
        let _lock = TEST_SERIAL_LOCK
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        cancel_track_spectrum_analysis();

        let dir = std::env::temp_dir().join(format!(
            "not-win-analyzer-concurrent-{}",
            std::process::id()
        ));
        let _ = fs::create_dir_all(&dir);
        let wav_a = dir.join("tone-a.wav");
        let wav_b = dir.join("tone-b.wav");
        write_stereo_wav(&wav_a, 44_100, 800.0, 800.0, 44_100);
        write_stereo_wav(&wav_b, 44_100, 3200.0, 3200.0, 44_100);

        // Task A queued and cancelled, then Task B immediately queued before Task A computes
        let mut task_a = AnalyzeSpectrumTask::new(
            "task-a".to_string(),
            wav_a.clone(),
            2048,
            "combined".to_string(),
        );
        cancel_track_spectrum_analysis();
        let mut task_b = AnalyzeSpectrumTask::new(
            "task-b".to_string(),
            wav_b.clone(),
            2048,
            "combined".to_string(),
        );

        let handle_a = thread::spawn(move || task_a.compute());
        let handle_b = thread::spawn(move || task_b.compute());
        let res_a = handle_a.join().unwrap();
        let res_b = handle_b.join().unwrap();

        assert!(res_a.is_err(), "cancelled task A must abort");
        let rep_b = res_b.expect("subsequent task B must complete unaffected");
        assert_eq!(rep_b.track_id, "task-b");
        assert_eq!(get_analyzer_progress().stage, "done");
        assert_eq!(get_analyzer_progress().percent, 100);

        // Two genuinely concurrent uncancelled tasks both succeed
        let mut c1 =
            AnalyzeSpectrumTask::new("c1".to_string(), wav_a, 2048, "combined".to_string());
        let mut c2 =
            AnalyzeSpectrumTask::new("c2".to_string(), wav_b, 4096, "combined".to_string());
        let h1 = thread::spawn(move || c1.compute());
        let h2 = thread::spawn(move || c2.compute());
        let o1 = h1.join().unwrap().expect("concurrent task 1 must succeed");
        let o2 = h2.join().unwrap().expect("concurrent task 2 must succeed");
        assert_eq!(o1.spectrum_bins_db.len(), 1025);
        assert_eq!(o2.spectrum_bins_db.len(), 2049);

        let _ = fs::remove_dir_all(&dir);
    }
}
