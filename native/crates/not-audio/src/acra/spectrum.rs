use std::f64::consts::PI;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use crate::{LocalDecoder, PcmFormat, SampleEncoding};

use super::analyzer::{WaveformBin, analyze_file};

pub const SPECTROGRAM_FRAMES: usize = 256;
pub const SPECTROGRAM_BINS: usize = 128;

#[derive(Debug, Clone)]
pub struct SpectrumAnalyzeOptions {
    pub fft_size: usize,
    pub channel_mode: String,
}

impl Default for SpectrumAnalyzeOptions {
    fn default() -> Self {
        Self {
            fft_size: 4096,
            channel_mode: "combined".to_string(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct SpectrumAnalysisReport {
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
    pub waveform_bins: Vec<WaveformBin>,
    pub spectrum_bins_db: Vec<f64>,
    pub peak_spectrum_bins_db: Vec<f64>,
    pub spectrogram_frames: usize,
    pub spectrogram_bins: usize,
    pub spectrogram_matrix_db: Vec<Vec<f64>>,
}

fn to_db(linear: f64) -> f64 {
    if linear <= 1e-12 {
        -120.0
    } else {
        20.0 * linear.log10()
    }
}

pub fn radix2_fft_magnitudes(samples: &[f64]) -> Vec<f64> {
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
            for frame in bytes.chunks_exact(2 * ch) {
                for c in 0..ch {
                    let raw = i16::from_le_bytes([frame[c * 2], frame[c * 2 + 1]]);
                    out.push(f64::from(raw) / 32768.0);
                }
            }
        }
        SampleEncoding::Int24Packed => {
            for frame in bytes.chunks_exact(3 * ch) {
                for c in 0..ch {
                    let b0 = i32::from(frame[c * 3]);
                    let b1 = i32::from(frame[c * 3 + 1]);
                    let b2 = i32::from(frame[c * 3 + 2] as i8);
                    let raw = b0 | (b1 << 8) | (b2 << 16);
                    out.push(f64::from(raw) / 8_388_608.0);
                }
            }
        }
        SampleEncoding::Int24In32 | SampleEncoding::Int32 => {
            for frame in bytes.chunks_exact(4 * ch) {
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
            for frame in bytes.chunks_exact(4 * ch) {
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
    on_progress: &mut impl FnMut(u8),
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
                for (k, &m) in mags.iter().enumerate() {
                    let p = m * m;
                    avg_power[k] += p;
                    if m > peak_mag[k] {
                        peak_mag[k] = m;
                    }
                    let sb = (k * SPECTROGRAM_BINS) / num_bins;
                    if sb < SPECTROGRAM_BINS && p > spec_power[frame_idx][sb] {
                        spec_power[frame_idx][sb] = p;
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

pub fn analyze_spectrum_file(
    track_id: &str,
    source_path: &Path,
    opts: &SpectrumAnalyzeOptions,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(&str, u8),
) -> Result<SpectrumAnalysisReport, String> {
    let meta = fs::metadata(source_path).map_err(|e| format!("Source file not found: {e}"))?;
    if !meta.is_file() {
        return Err("Source path is not a regular file.".to_string());
    }
    let file_size = meta.len();

    let fft_size = match opts.fft_size {
        1024 | 2048 | 4096 | 8192 => opts.fft_size,
        _ => 4096,
    };
    let channel_mode = match opts.channel_mode.as_str() {
        "left" => "left",
        "right" => "right",
        _ => "combined",
    }
    .to_string();

    on_progress("metrics", 10);
    let base = analyze_file(source_path, cancel).map_err(|e| format!("Analysis failed: {e:?}"))?;
    on_progress("spectral", 50);

    let (spectrum_bins_db, peak_spectrum_bins_db, spectrogram_matrix_db) =
        compute_detailed_spectral(
            source_path,
            fft_size,
            &channel_mode,
            base.total_frames,
            cancel,
            &mut |pct| on_progress("spectral", pct),
        )?;

    on_progress("done", 100);
    Ok(SpectrumAnalysisReport {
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
        waveform_bins: base.waveform_bins,
        spectrum_bins_db,
        peak_spectrum_bins_db,
        spectrogram_frames: SPECTROGRAM_FRAMES,
        spectrogram_bins: SPECTROGRAM_BINS,
        spectrogram_matrix_db,
    })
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
        let peak_hz = (peak_idx as f64) * rate / (n as f64);
        assert!(
            (peak_hz - freq).abs() < 25.0,
            "expected ~{freq} Hz, got {peak_hz} Hz"
        );
    }
}
