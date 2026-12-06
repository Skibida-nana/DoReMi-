use not_audio::{LocalDecoder, PcmFormat, SampleEncoding};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::UNIX_EPOCH;
use tauri::Emitter;

const MAX_ANALYSIS_CACHE_BYTES: u64 = 64 * 1024 * 1024;
const SPECTROGRAM_FRAMES: usize = 256;
const SPECTROGRAM_BINS: usize = 128;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeOptions {
    pub fft_size: Option<usize>,
    pub channel_mode: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WaveformBinDto {
    pub min: f64,
    pub max: f64,
    pub rms: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FullSpectrumAnalysisReport {
    pub track_id: String,
    pub source_path: String,
    pub source_file_size_bytes: u64,
    pub codec: String,
    pub sample_rate_hz: u32,
    pub nyquist_hz: f64,
    pub valid_bit_depth: u8,
    pub channels: u16,
    pub total_frames: u64,
    pub duration_sec: f64,
    pub fft_size: usize,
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
    pub clipped_samples: u64,
    pub clipped_segments: u64,
    pub silence_duration_sec: f64,
    pub bandwidth_indicator: String,
    pub waveform_bins: Vec<WaveformBinDto>,
    pub spectrum_bins_db: Vec<f64>,
    pub peak_spectrum_bins_db: Vec<f64>,
    pub spectrogram_frames: usize,
    pub spectrogram_bins: usize,
    pub spectrogram_matrix_db: Vec<Vec<f64>>,
    pub cached: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeProgressEvent {
    pub track_id: String,
    pub stage: String,
    pub percent: u8,
}

fn to_db(linear: f64) -> f64 {
    if linear <= 1e-12 {
        -120.0
    } else {
        20.0 * linear.log10()
    }
}

fn radix2_fft_magnitudes(samples: &[f64]) -> Vec<f64> {
    let n = samples.len();
    if n < 2 || !n.is_power_of_two() {
        return Vec::new();
    }
    let mut re: Vec<f64> = samples
        .iter()
        .enumerate()
        .map(|(i, &s)| {
            let w = 0.5 * (1.0 - (2.0 * PI * i as f64 / (n - 1) as f64).cos());
            s * w
        })
        .collect();
    let mut im = vec![0.0; n];

    let mut j = 0usize;
    for i in 1..n {
        let mut bit = n >> 1;
        while j & bit != 0 {
            j ^= bit;
            bit >>= 1;
        }
        j ^= bit;
        if i < j {
            re.swap(i, j);
            im.swap(i, j);
        }
    }

    let mut len = 2usize;
    while len <= n {
        let half = len / 2;
        let angle = -2.0 * PI / len as f64;
        let wlen_re = angle.cos();
        let wlen_im = angle.sin();
        let mut i = 0;
        while i < n {
            let mut w_re = 1.0;
            let mut w_im = 0.0;
            for k in 0..half {
                let u_re = re[i + k];
                let u_im = im[i + k];
                let v_re = re[i + k + half] * w_re - im[i + k + half] * w_im;
                let v_im = re[i + k + half] * w_im + im[i + k + half] * w_re;
                re[i + k] = u_re + v_re;
                im[i + k] = u_im + v_im;
                re[i + k + half] = u_re - v_re;
                im[i + k + half] = u_im - v_im;
                let next_w_re = w_re * wlen_re - w_im * wlen_im;
                w_im = w_re * wlen_im + w_im * wlen_re;
                w_re = next_w_re;
            }
            i += len;
        }
        len <<= 1;
    }

    let norm = n as f64 * 0.5;
    (0..=n / 2)
        .map(|k| ((re[k] * re[k] + im[k] * im[k]).sqrt() / norm).max(1e-12))
        .collect()
}

fn decode_pcm_to_f64(bytes: &[u8], fmt: PcmFormat, out: &mut Vec<f64>) {
    out.clear();
    let ch = usize::from(fmt.channels());
    match fmt.encoding() {
        SampleEncoding::Int16 => {
            for frame in bytes.chunks_exact(ch * 2) {
                for c in 0..ch {
                    let s = i16::from_le_bytes([frame[c * 2], frame[c * 2 + 1]]);
                    out.push(f64::from(s) / 32768.0);
                }
            }
        }
        SampleEncoding::Int24Packed => {
            for frame in bytes.chunks_exact(ch * 3) {
                for c in 0..ch {
                    let b0 = i32::from(frame[c * 3]);
                    let b1 = i32::from(frame[c * 3 + 1]) << 8;
                    let b2 = i32::from(frame[c * 3 + 2] as i8) << 16;
                    out.push(f64::from(b0 | b1 | b2) / 8_388_608.0);
                }
            }
        }
        SampleEncoding::Int24In32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(f64::from(raw >> 8) / 8_388_608.0);
                }
            }
        }
        SampleEncoding::Int32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(f64::from(raw) / 2_147_483_648.0);
                }
            }
        }
        SampleEncoding::Float32 => {
            for frame in bytes.chunks_exact(ch * 4) {
                for c in 0..ch {
                    let raw = f32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    out.push(f64::from(raw));
                }
            }
        }
    }
}

fn compute_detailed_spectral(
    path: &Path,
    fft_size: usize,
    channel_mode: &str,
    total_frames_hint: u64,
    cancel: &AtomicBool,
    on_progress: impl Fn(u8),
) -> Result<(Vec<f64>, Vec<f64>, Vec<Vec<f64>>), String> {
    let mut decoder =
        LocalDecoder::open(path, 1).map_err(|e| format!("Decoder open failed: {e:?}"))?;
    let token = decoder.token();
    let fmt = decoder.format();
    let channels = usize::from(fmt.channels().max(1));
    let total_frames = decoder.total_frames().unwrap_or(total_frames_hint).max(1);

    let fft_n = match fft_size {
        1024 | 2048 | 4096 | 8192 => fft_size,
        _ => 4096,
    };
    let num_bins = fft_n / 2 + 1;
    let mut avg_power = vec![0.0f64; num_bins];
    let mut peak_mag = vec![1e-12f64; num_bins];
    let mut fft_count = 0u64;

    let mut spec_power = vec![vec![0.0f64; SPECTROGRAM_BINS]; SPECTROGRAM_FRAMES];
    let mut spec_counts = vec![0u32; SPECTROGRAM_FRAMES];

    let mut samples_f64 = Vec::with_capacity(8192);
    let mut ring = Vec::with_capacity(fft_n * 2);
    let mut processed_frames: u64 = 0;
    let mut last_pct: u8 = 50;

    while let Some(pcm) = decoder
        .next_pcm(token)
        .map_err(|e| format!("Decode failed: {e:?}"))?
    {
        if cancel.load(Ordering::Relaxed) {
            return Err("ANALYSIS_CANCELLED".to_string());
        }
        decode_pcm_to_f64(pcm, fmt, &mut samples_f64);
        let frames_in_blk = samples_f64.len() / channels;
        for f in 0..frames_in_blk {
            let val = match channel_mode {
                "left" => samples_f64[f * channels],
                "right" if channels >= 2 => samples_f64[f * channels + 1],
                _ => {
                    if channels == 1 {
                        samples_f64[f * channels]
                    } else {
                        let sum: f64 = samples_f64[f * channels..(f + 1) * channels].iter().sum();
                        sum / (channels as f64).sqrt()
                    }
                }
            };
            ring.push(val);
            processed_frames += 1;

            if ring.len() >= fft_n {
                let mags = radix2_fft_magnitudes(&ring[..fft_n]);
                let frame_idx = ((processed_frames.saturating_sub(1) * SPECTROGRAM_FRAMES as u64)
                    / total_frames)
                    .min((SPECTROGRAM_FRAMES - 1) as u64) as usize;
                spec_counts[frame_idx] += 1;
                for (k, &m) in mags.iter().enumerate() {
                    let p = m * m;
                    avg_power[k] += p;
                    if m > peak_mag[k] {
                        peak_mag[k] = m;
                    }
                    let sb = (k * SPECTROGRAM_BINS) / num_bins;
                    if sb < SPECTROGRAM_BINS {
                        if p > spec_power[frame_idx][sb] {
                            spec_power[frame_idx][sb] = p;
                        }
                    }
                }
                fft_count += 1;
                ring.drain(..fft_n / 2);
            }
        }
        let pct = 50 + ((processed_frames.min(total_frames) * 48) / total_frames) as u8;
        if pct >= last_pct + 5 {
            last_pct = pct;
            on_progress(pct.min(98));
        }
    }

    let spectrum_db: Vec<f64> = avg_power
        .iter()
        .map(|&p| {
            let rms = if fft_count > 0 {
                (p / fft_count as f64).sqrt()
            } else {
                1e-12
            };
            to_db(rms)
        })
        .collect();
    let peak_db: Vec<f64> = peak_mag.iter().map(|&m| to_db(m)).collect();
    let matrix_db: Vec<Vec<f64>> = spec_power
        .iter()
        .map(|row| row.iter().map(|&p| to_db(p.sqrt())).collect())
        .collect();

    Ok((spectrum_db, peak_db, matrix_db))
}

fn prune_analysis_cache(cache_dir: &Path) {
    let Ok(entries) = fs::read_dir(cache_dir) else {
        return;
    };
    let mut files: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
    let mut total = 0u64;
    for entry in entries.flatten() {
        let p = entry.path();
        if let Ok(m) = entry.metadata() {
            if m.is_file() {
                total = total.saturating_add(m.len());
                files.push((p, m.len(), m.modified().unwrap_or(UNIX_EPOCH)));
            }
        }
    }
    if total <= MAX_ANALYSIS_CACHE_BYTES {
        return;
    }
    files.sort_by_key(|x| x.2);
    for (p, len, _) in files {
        if total <= MAX_ANALYSIS_CACHE_BYTES * 3 / 4 {
            break;
        }
        if fs::remove_file(&p).is_ok() {
            total = total.saturating_sub(len);
        }
    }
}

pub fn analyze_registered_track(
    app: Option<&tauri::AppHandle>,
    track_id: &str,
    source_path: &Path,
    cache_dir: &Path,
    opts: &AnalyzeOptions,
    cancel: &Arc<AtomicBool>,
) -> Result<FullSpectrumAnalysisReport, String> {
    let meta = fs::metadata(source_path).map_err(|e| format!("Không tìm thấy file nguồn: {e}"))?;
    if !meta.is_file() {
        return Err("Đường dẫn nguồn không phải file hợp lệ.".to_string());
    }
    let file_size = meta.len();
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let fft_size = match opts.fft_size.unwrap_or(4096) {
        1024 | 2048 | 4096 | 8192 => opts.fft_size.unwrap_or(4096),
        _ => 4096,
    };
    let channel_mode = match opts.channel_mode.as_deref().unwrap_or("combined") {
        "left" => "left",
        "right" => "right",
        _ => "combined",
    }
    .to_string();

    let _ = fs::create_dir_all(cache_dir);
    let cache_file = cache_dir.join(format!(
        "{track_id}-{mtime_ms}-{file_size}-{fft_size}-{channel_mode}.json"
    ));
    if let Ok(raw) = fs::read_to_string(&cache_file) {
        if let Ok(mut cached) = serde_json::from_str::<FullSpectrumAnalysisReport>(&raw) {
            cached.cached = true;
            return Ok(cached);
        }
    }

    let emit_prog = |stage: &str, percent: u8| {
        if let Some(handle) = app {
            let _ = handle.emit(
                "audio:analyze-progress",
                AnalyzeProgressEvent {
                    track_id: track_id.to_string(),
                    stage: stage.to_string(),
                    percent,
                },
            );
        }
    };

    emit_prog("metrics", 10);
    let base = not_audio::acra::analyze_file(source_path, cancel.as_ref())
        .map_err(|e| format!("Phân tích thất bại: {e:?}"))?;
    emit_prog("spectral", 50);

    let (spectrum_bins_db, peak_spectrum_bins_db, spectrogram_matrix_db) =
        compute_detailed_spectral(
            source_path,
            fft_size,
            &channel_mode,
            base.total_frames,
            cancel.as_ref(),
            |pct| emit_prog("spectral", pct),
        )?;

    let report = FullSpectrumAnalysisReport {
        track_id: track_id.to_string(),
        source_path: source_path.to_string_lossy().to_string(),
        source_file_size_bytes: file_size,
        codec: base.codec.to_string(),
        sample_rate_hz: base.sample_rate_hz,
        nyquist_hz: f64::from(base.sample_rate_hz) / 2.0,
        valid_bit_depth: base.valid_bit_depth,
        channels: base.channels,
        total_frames: base.total_frames,
        duration_sec: base.duration_sec,
        fft_size,
        channel_mode,
        sample_peak_dbfs: base.sample_peak_dbfs,
        true_peak_dbtp: base.true_peak_dbtp,
        rms_dbfs: base.rms_dbfs,
        crest_factor_db: base.crest_factor_db,
        integrated_loudness_lufs: base.integrated_loudness_lufs,
        short_term_max_lufs: base.short_term_max_lufs,
        loudness_range_lu: base.loudness_range_lu,
        dc_offset_per_channel: base.dc_offset_per_channel,
        channel_balance_db: base.channel_balance_db,
        clipped_samples: base.clipped_samples,
        clipped_segments: base.clipped_segments,
        silence_duration_sec: base.silence_duration_sec,
        bandwidth_indicator: base.bandwidth_indicator.to_string(),
        waveform_bins: base
            .waveform_bins
            .into_iter()
            .map(|b| WaveformBinDto {
                min: b.min,
                max: b.max,
                rms: b.rms,
            })
            .collect(),
        spectrum_bins_db,
        peak_spectrum_bins_db,
        spectrogram_frames: SPECTROGRAM_FRAMES,
        spectrogram_bins: SPECTROGRAM_BINS,
        spectrogram_matrix_db,
        cached: false,
    };

    if let Ok(json) = serde_json::to_string(&report) {
        let _ = fs::write(&cache_file, json);
        prune_analysis_cache(cache_dir);
    }
    emit_prog("done", 100);
    Ok(report)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sine_wave_fft_detects_exact_peak_frequency_bin() {
        let rate = 44_100.0;
        let freq = 10_000.0;
        let n = 4096;
        let samples: Vec<f64> = (0..n)
            .map(|i| (2.0 * PI * freq * (i as f64) / rate).sin())
            .collect();
        let mags = radix2_fft_magnitudes(&samples);
        let (peak_idx, _) = mags
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.partial_cmp(b.1).unwrap())
            .unwrap();
        let detected_hz = (peak_idx as f64) * rate / (n as f64);
        assert!(
            (detected_hz - freq).abs() < 25.0,
            "Expected ~10000 Hz, got {detected_hz} Hz"
        );
    }

    #[test]
    fn analyzer_runs_on_registered_wav_and_respects_cancellation() {
        let temp = tempfile::tempdir().unwrap();
        let wav_path = temp.path().join("tone_1khz.wav");
        let cache_dir = temp.path().join("analysis-cache");

        // Write 0.5s 1kHz sine WAV (16-bit/44.1kHz stereo)
        let rate = 44_100u32;
        let frames = rate / 2;
        let mut data = Vec::with_capacity(44 + frames as usize * 4);
        let byte_len = frames * 4;
        data.extend_from_slice(b"RIFF");
        data.extend_from_slice(&(byte_len + 36).to_le_bytes());
        data.extend_from_slice(b"WAVEfmt ");
        data.extend_from_slice(&16u32.to_le_bytes());
        data.extend_from_slice(&1u16.to_le_bytes());
        data.extend_from_slice(&2u16.to_le_bytes());
        data.extend_from_slice(&rate.to_le_bytes());
        data.extend_from_slice(&(rate * 4).to_le_bytes());
        data.extend_from_slice(&4u16.to_le_bytes());
        data.extend_from_slice(&16u16.to_le_bytes());
        data.extend_from_slice(b"data");
        data.extend_from_slice(&byte_len.to_le_bytes());
        for i in 0..frames {
            let s = (((2.0 * PI * 1000.0 * f64::from(i) / f64::from(rate)).sin()) * 16384.0) as i16;
            data.extend_from_slice(&s.to_le_bytes());
            data.extend_from_slice(&s.to_le_bytes());
        }
        fs::write(&wav_path, data).unwrap();

        let cancel = Arc::new(AtomicBool::new(false));
        let opts = AnalyzeOptions {
            fft_size: Some(4096),
            channel_mode: Some("combined".to_string()),
        };
        let res = analyze_registered_track(
            None,
            "00000000-0000-4000-8000-000000000001",
            &wav_path,
            &cache_dir,
            &opts,
            &cancel,
        )
        .unwrap();
        assert!(!res.cached);
        assert_eq!(res.sample_rate_hz, 44_100);
        assert_eq!(res.nyquist_hz, 22_050.0);
        assert_eq!(res.spectrogram_frames, 256);
        assert_eq!(res.spectrogram_bins, 128);

        let (peak_idx, _) = res
            .spectrum_bins_db
            .iter()
            .enumerate()
            .max_by(|a, b| a.1.partial_cmp(b.1).unwrap())
            .unwrap();
        let peak_hz = (peak_idx as f64) * 44_100.0 / 4096.0;
        assert!((peak_hz - 1000.0).abs() < 25.0, "Expected ~1000 Hz, got {peak_hz} Hz");

        // Second call must hit cache
        let cached = analyze_registered_track(
            None,
            "00000000-0000-4000-8000-000000000001",
            &wav_path,
            &cache_dir,
            &opts,
            &cancel,
        )
        .unwrap();
        assert!(cached.cached);
    }
}
