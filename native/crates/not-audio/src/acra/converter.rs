use std::{
    fs::{self, File},
    io::{self, BufWriter, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
    time::Instant,
};

use symphonia::core::checksum::{Crc8Ccitt, Crc16Ansi, Md5};
use symphonia::core::io::Monitor;

use crate::{Codec, DecodeError, LocalDecoder, PcmFormat, SampleEncoding};

const BLOCK_FRAMES: usize = 4096;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ConvertTargetFormat {
    Wav,
    Flac,
    Alac,
    Mp3,
    Aac,
    Opus,
}

impl ConvertTargetFormat {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Wav => "wav",
            Self::Flac => "flac",
            Self::Alac => "alac",
            Self::Mp3 => "mp3",
            Self::Aac => "aac",
            Self::Opus => "opus",
        }
    }
}

#[derive(Clone, Debug)]
pub struct ConvertProgress {
    pub phase: &'static str,
    pub processed_frames: u64,
    pub total_frames: Option<u64>,
    pub bytes_written: u64,
}

#[derive(Clone, Debug)]
pub struct ConvertResult {
    pub input_codec: &'static str,
    pub output_format: &'static str,
    pub sample_rate_hz: u32,
    pub channels: u16,
    pub valid_bits: u8,
    pub total_frames: u64,
    pub bytes_written: u64,
    pub duration_ms: f64,
    pub pcm_verified: bool,
}

#[derive(Debug)]
pub enum ConvertError {
    UnsupportedNativeEncoder(&'static str),
    SameInputOutput,
    OutputAlreadyExists,
    Cancelled,
    VerifyMismatch,
    Decode(DecodeError),
    Io(io::Error),
}

impl From<DecodeError> for ConvertError {
    fn from(value: DecodeError) -> Self {
        match value {
            DecodeError::Cancelled => Self::Cancelled,
            other => Self::Decode(other),
        }
    }
}

impl From<io::Error> for ConvertError {
    fn from(value: io::Error) -> Self {
        Self::Io(value)
    }
}

fn valid_bits_of(encoding: SampleEncoding) -> u8 {
    match encoding {
        SampleEncoding::Int16 => 16,
        SampleEncoding::Int24Packed | SampleEncoding::Int24In32 => 24,
        SampleEncoding::Int32 | SampleEncoding::Float32 => 32,
    }
}

fn codec_str(codec: Codec) -> &'static str {
    match codec {
        Codec::Flac => "flac",
        Codec::Alac => "alac",
        Codec::WavPcm => "wav-pcm",
        Codec::Mp3 => "mp3",
        Codec::Aac => "aac",
        Codec::Vorbis => "vorbis",
        Codec::Opus => "opus",
    }
}

fn make_temp_path(output: &Path) -> PathBuf {
    let pid = std::process::id();
    let file_name = output
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("output");
    output.with_file_name(format!("{file_name}.{pid}.acra.tmp"))
}

struct TempFileGuard {
    path: Option<PathBuf>,
}

impl TempFileGuard {
    fn new(path: PathBuf) -> Self {
        Self { path: Some(path) }
    }

    fn disarm(&mut self) {
        self.path = None;
    }
}

impl Drop for TempFileGuard {
    fn drop(&mut self) {
        if let Some(p) = self.path.take() {
            let _ = fs::remove_file(p);
        }
    }
}

pub fn convert_file(
    input: &Path,
    output: &Path,
    target: ConvertTargetFormat,
    overwrite: bool,
    cancel: &AtomicBool,
    mut on_progress: Option<&mut dyn FnMut(ConvertProgress)>,
) -> Result<ConvertResult, ConvertError> {
    let started = Instant::now();
    if cancel.load(Ordering::Relaxed) {
        return Err(ConvertError::Cancelled);
    }

    match target {
        ConvertTargetFormat::Wav | ConvertTargetFormat::Flac => {}
        ConvertTargetFormat::Alac => {
            return Err(ConvertError::UnsupportedNativeEncoder(
                "UNSUPPORTED_NATIVE_ENCODER: ALAC encoding requires FFmpeg/refalac",
            ));
        }
        ConvertTargetFormat::Mp3 | ConvertTargetFormat::Aac | ConvertTargetFormat::Opus => {
            return Err(ConvertError::UnsupportedNativeEncoder(
                "UNSUPPORTED_NATIVE_ENCODER: lossy encoding requires FFmpeg/external CLI",
            ));
        }
    }

    let real_input = fs::canonicalize(input)?;
    if output.exists() {
        if !overwrite {
            return Err(ConvertError::OutputAlreadyExists);
        }
        if let Ok(real_out) = fs::canonicalize(output)
            && real_out == real_input
        {
            return Err(ConvertError::SameInputOutput);
        }
    }

    let mut decoder = LocalDecoder::open(&real_input, 1)?;
    let fmt = decoder.format();
    let total_frames = decoder.total_frames();
    let input_codec = codec_str(decoder.codec());

    if target == ConvertTargetFormat::Flac && fmt.encoding() == SampleEncoding::Float32 {
        return Err(ConvertError::UnsupportedNativeEncoder(
            "UNSUPPORTED_NATIVE_ENCODER: FLAC supports integer PCM only (not Float32)",
        ));
    }

    let tmp_path = make_temp_path(output);
    let mut guard = TempFileGuard::new(tmp_path.clone());

    let (processed_frames, bytes_written, expected_md5) = match target {
        ConvertTargetFormat::Wav => write_wav_incremental(
            &mut decoder,
            fmt,
            total_frames,
            &tmp_path,
            cancel,
            &mut on_progress,
        )?,
        ConvertTargetFormat::Flac => write_flac_incremental(
            &mut decoder,
            fmt,
            total_frames,
            &tmp_path,
            cancel,
            &mut on_progress,
        )?,
        _ => unreachable!(),
    };

    if cancel.load(Ordering::Relaxed) {
        return Err(ConvertError::Cancelled);
    }

    if let Some(cb) = on_progress {
        cb(ConvertProgress {
            phase: "verifying",
            processed_frames,
            total_frames,
            bytes_written,
        });
    }

    let pcm_verified = verify_output_pcm(&tmp_path, fmt, processed_frames, &expected_md5, cancel)?;
    if !pcm_verified {
        return Err(ConvertError::VerifyMismatch);
    }

    if overwrite && output.exists() {
        fs::remove_file(output)?;
    }
    fs::rename(&tmp_path, output)?;
    guard.disarm();

    Ok(ConvertResult {
        input_codec,
        output_format: target.as_str(),
        sample_rate_hz: fmt.sample_rate_hz(),
        channels: fmt.channels(),
        valid_bits: valid_bits_of(fmt.encoding()),
        total_frames: processed_frames,
        bytes_written,
        duration_ms: started.elapsed().as_secs_f64() * 1000.0,
        pcm_verified,
    })
}

fn write_wav_incremental(
    decoder: &mut LocalDecoder,
    fmt: PcmFormat,
    total_frames: Option<u64>,
    tmp_path: &Path,
    cancel: &AtomicBool,
    on_progress: &mut Option<&mut dyn FnMut(ConvertProgress)>,
) -> Result<(u64, u64, [u8; 16]), ConvertError> {
    let file = File::create(tmp_path)?;
    let mut writer = BufWriter::new(file);
    let sample_bytes: u16 = match fmt.encoding() {
        SampleEncoding::Int16 => 2,
        SampleEncoding::Int24Packed => 3,
        SampleEncoding::Int24In32 | SampleEncoding::Int32 | SampleEncoding::Float32 => 4,
    };
    let audio_format: u16 = if fmt.encoding() == SampleEncoding::Float32 {
        3
    } else {
        1
    };
    let bits_per_sample = sample_bytes * 8;
    let block_align = fmt.channels() * sample_bytes;
    let byte_rate = fmt.sample_rate_hz() * u32::from(block_align);

    let mut header = [0u8; 44];
    header[0..4].copy_from_slice(b"RIFF");
    header[8..12].copy_from_slice(b"WAVE");
    header[12..16].copy_from_slice(b"fmt ");
    header[16..20].copy_from_slice(&16u32.to_le_bytes());
    header[20..22].copy_from_slice(&audio_format.to_le_bytes());
    header[22..24].copy_from_slice(&fmt.channels().to_le_bytes());
    header[24..28].copy_from_slice(&fmt.sample_rate_hz().to_le_bytes());
    header[28..32].copy_from_slice(&byte_rate.to_le_bytes());
    header[32..34].copy_from_slice(&block_align.to_le_bytes());
    header[34..36].copy_from_slice(&bits_per_sample.to_le_bytes());
    header[36..40].copy_from_slice(b"data");
    writer.write_all(&header)?;

    let token = decoder.token();
    let mut processed_frames: u64 = 0;
    let mut data_bytes: u64 = 0;
    let mut md5 = Md5::default();

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(ConvertError::Cancelled);
        }
        let Some(slice) = decoder.next_pcm(token)? else {
            break;
        };
        writer.write_all(slice)?;
        md5.process_buf_bytes(slice);
        data_bytes += slice.len() as u64;
        processed_frames += (slice.len() / fmt.frame_bytes()) as u64;
        if let Some(cb) = on_progress {
            cb(ConvertProgress {
                phase: "encoding",
                processed_frames,
                total_frames,
                bytes_written: 44 + data_bytes,
            });
        }
    }

    writer.flush()?;
    let mut inner = writer.into_inner().map_err(io::Error::from)?;
    let riff_size = u32::try_from(36 + data_bytes).unwrap_or(u32::MAX);
    let data_u32 = u32::try_from(data_bytes).unwrap_or(u32::MAX);
    inner.seek(SeekFrom::Start(4))?;
    inner.write_all(&riff_size.to_le_bytes())?;
    inner.seek(SeekFrom::Start(40))?;
    inner.write_all(&data_u32.to_le_bytes())?;
    inner.flush()?;

    Ok((processed_frames, 44 + data_bytes, md5.md5()))
}

fn write_flac_incremental(
    decoder: &mut LocalDecoder,
    fmt: PcmFormat,
    total_frames: Option<u64>,
    tmp_path: &Path,
    cancel: &AtomicBool,
    on_progress: &mut Option<&mut dyn FnMut(ConvertProgress)>,
) -> Result<(u64, u64, [u8; 16]), ConvertError> {
    let channels = usize::from(fmt.channels());
    if channels == 0 || channels > 8 {
        return Err(ConvertError::UnsupportedNativeEncoder(
            "UNSUPPORTED_NATIVE_ENCODER: FLAC supports 1..8 channels",
        ));
    }
    let bps = valid_bits_of(fmt.encoding());
    let file = File::create(tmp_path)?;
    let mut writer = BufWriter::new(file);

    // fLaC magic (4) + last-metadata-block STREAMINFO header (4) + 34-byte STREAMINFO
    writer.write_all(b"fLaC")?;
    let mut meta_hdr = [0u8; 4];
    meta_hdr[0] = 0x80; // is_last = 1, type = 0 (STREAMINFO)
    meta_hdr[1..4].copy_from_slice(&34u32.to_be_bytes()[1..4]);
    writer.write_all(&meta_hdr)?;
    writer.write_all(&[0u8; 34])?;
    let mut bytes_written: u64 = 42;

    let token = decoder.token();
    let mut channel_samples: Vec<Vec<i32>> = vec![Vec::with_capacity(BLOCK_FRAMES); channels];
    let mut frame_index: u32 = 0;
    let mut processed_frames: u64 = 0;
    let mut md5 = Md5::default();
    let mut encoded_frame = Vec::with_capacity(BLOCK_FRAMES * channels * 4 + 64);

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(ConvertError::Cancelled);
        }
        let Some(chunk) = decoder.next_pcm(token)? else {
            break;
        };
        md5.process_buf_bytes(chunk);
        let frames_in_chunk = chunk.len() / fmt.frame_bytes();
        unpack_interleaved_to_channels(chunk, fmt, &mut channel_samples);
        processed_frames += frames_in_chunk as u64;

        let mut offset = 0;
        while offset < channel_samples[0].len() {
            let take = (channel_samples[0].len() - offset).min(BLOCK_FRAMES);
            if take == BLOCK_FRAMES {
                encode_flac_frame(
                    &channel_samples,
                    offset,
                    take,
                    frame_index,
                    fmt.sample_rate_hz(),
                    bps,
                    &mut encoded_frame,
                );
                writer.write_all(&encoded_frame)?;
                bytes_written += encoded_frame.len() as u64;
                frame_index += 1;
                offset += take;
            } else {
                break;
            }
        }
        if offset > 0 {
            for ch in &mut channel_samples {
                ch.drain(..offset);
            }
        }

        if let Some(cb) = on_progress {
            cb(ConvertProgress {
                phase: "encoding",
                processed_frames,
                total_frames,
                bytes_written,
            });
        }
    }

    if !channel_samples[0].is_empty() {
        let rem = channel_samples[0].len();
        encode_flac_frame(
            &channel_samples,
            0,
            rem,
            frame_index,
            fmt.sample_rate_hz(),
            bps,
            &mut encoded_frame,
        );
        writer.write_all(&encoded_frame)?;
        bytes_written += encoded_frame.len() as u64;
    }

    let final_md5 = md5.md5();
    let streaminfo = build_flac_streaminfo(
        BLOCK_FRAMES as u16,
        fmt.sample_rate_hz(),
        channels as u8,
        bps,
        processed_frames,
        &final_md5,
    );

    writer.flush()?;
    let mut inner = writer.into_inner().map_err(io::Error::from)?;
    inner.seek(SeekFrom::Start(8))?;
    inner.write_all(&streaminfo)?;
    inner.flush()?;

    Ok((processed_frames, bytes_written, final_md5))
}

fn unpack_interleaved_to_channels(bytes: &[u8], fmt: PcmFormat, out: &mut [Vec<i32>]) {
    let ch_count = usize::from(fmt.channels());
    match fmt.encoding() {
        SampleEncoding::Int16 => {
            for frame in bytes.chunks_exact(ch_count * 2) {
                for (c, ch) in out.iter_mut().enumerate() {
                    let s = i16::from_le_bytes([frame[c * 2], frame[c * 2 + 1]]);
                    ch.push(i32::from(s));
                }
            }
        }
        SampleEncoding::Int24Packed => {
            for frame in bytes.chunks_exact(ch_count * 3) {
                for (c, ch) in out.iter_mut().enumerate() {
                    let b0 = i32::from(frame[c * 3]);
                    let b1 = i32::from(frame[c * 3 + 1]) << 8;
                    let b2 = i32::from(frame[c * 3 + 2] as i8) << 16;
                    ch.push(b0 | b1 | b2);
                }
            }
        }
        SampleEncoding::Int24In32 => {
            for frame in bytes.chunks_exact(ch_count * 4) {
                for (c, ch) in out.iter_mut().enumerate() {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    ch.push(raw >> 8);
                }
            }
        }
        SampleEncoding::Int32 => {
            for frame in bytes.chunks_exact(ch_count * 4) {
                for (c, ch) in out.iter_mut().enumerate() {
                    let raw = i32::from_le_bytes([
                        frame[c * 4],
                        frame[c * 4 + 1],
                        frame[c * 4 + 2],
                        frame[c * 4 + 3],
                    ]);
                    ch.push(raw);
                }
            }
        }
        SampleEncoding::Float32 => {}
    }
}

fn build_flac_streaminfo(
    block_size: u16,
    sample_rate_hz: u32,
    channels: u8,
    bps: u8,
    total_samples: u64,
    md5: &[u8; 16],
) -> [u8; 34] {
    let mut si = [0u8; 34];
    si[0..2].copy_from_slice(&block_size.to_be_bytes());
    si[2..4].copy_from_slice(&block_size.to_be_bytes());
    // min/max frame size unknown = 0 (bytes 4..10)
    // bytes 10..18: sample_rate (20 bits) | channels-1 (3 bits) | bps-1 (5 bits) | total_samples (36 bits)
    let packed: u64 = (u64::from(sample_rate_hz & 0xF_FFFF) << 44)
        | (u64::from((channels - 1) & 0x7) << 41)
        | (u64::from((bps - 1) & 0x1F) << 36)
        | (total_samples & 0xF_FFFF_FFFF);
    si[10..18].copy_from_slice(&packed.to_be_bytes());
    si[18..34].copy_from_slice(md5);
    si
}

struct BitWriter<'a> {
    out: &'a mut Vec<u8>,
    acc: u64,
    bits: u8,
}

impl<'a> BitWriter<'a> {
    fn new(out: &'a mut Vec<u8>) -> Self {
        Self {
            out,
            acc: 0,
            bits: 0,
        }
    }

    fn write_bits(&mut self, val: u64, count: u8) {
        if count == 0 {
            return;
        }
        let masked = if count == 64 {
            val
        } else {
            val & ((1u64 << count) - 1)
        };
        self.acc = (self.acc << count) | masked;
        self.bits += count;
        while self.bits >= 8 {
            self.bits -= 8;
            self.out.push((self.acc >> self.bits) as u8);
        }
    }

    fn write_signed(&mut self, val: i32, count: u8) {
        self.write_bits(val as i64 as u64, count);
    }

    fn align_to_byte(&mut self) {
        if self.bits > 0 {
            self.write_bits(0, 8 - self.bits);
        }
    }
}

fn encode_utf8_frame_number(n: u32, out: &mut Vec<u8>) {
    if n < 0x80 {
        out.push(n as u8);
    } else if n < 0x800 {
        out.push(0xC0 | ((n >> 6) as u8));
        out.push(0x80 | ((n & 0x3F) as u8));
    } else if n < 0x1_0000 {
        out.push(0xE0 | ((n >> 12) as u8));
        out.push(0x80 | (((n >> 6) & 0x3F) as u8));
        out.push(0x80 | ((n & 0x3F) as u8));
    } else if n < 0x20_0000 {
        out.push(0xF0 | ((n >> 18) as u8));
        out.push(0x80 | (((n >> 12) & 0x3F) as u8));
        out.push(0x80 | (((n >> 6) & 0x3F) as u8));
        out.push(0x80 | ((n & 0x3F) as u8));
    } else {
        out.push(0xF8 | ((n >> 24) as u8));
        out.push(0x80 | (((n >> 18) & 0x3F) as u8));
        out.push(0x80 | (((n >> 12) & 0x3F) as u8));
        out.push(0x80 | (((n >> 6) & 0x3F) as u8));
        out.push(0x80 | ((n & 0x3F) as u8));
    }
}

fn crc8_flac(data: &[u8]) -> u8 {
    let mut crc = Crc8Ccitt::new(0);
    crc.process_buf_bytes(data);
    crc.crc()
}

fn crc16_flac(data: &[u8]) -> u16 {
    let mut crc = Crc16Ansi::new(0);
    crc.process_buf_bytes(data);
    crc.crc()
}

fn encode_flac_frame(
    channels: &[Vec<i32>],
    offset: usize,
    block_size: usize,
    frame_number: u32,
    sample_rate_hz: u32,
    bps: u8,
    out: &mut Vec<u8>,
) {
    out.clear();
    // Sync code 0xFFF8 (fixed blocksize strategy = 0)
    out.push(0xFF);
    out.push(0xF8);

    let bs_code: u8 = if block_size == 4096 { 0b1100 } else { 0b0111 }; // 0b0111 = 16-bit (block_size-1) at end
    let sr_code: u8 = match sample_rate_hz {
        44_100 => 0b1001,
        48_000 => 0b1010,
        96_000 => 0b1011,
        _ => 0b1110, // 16-bit sample_rate / 10 or 24-bit? Use 0b1100 8-bit kHz or 0b1101 16-bit Hz
    };
    let sr_code_final: u8 = if sr_code == 0b1110 && sample_rate_hz <= 65_535 {
        0b1101
    } else if sr_code == 0b1110 {
        0b1100 // kHz
    } else {
        sr_code
    };
    out.push((bs_code << 4) | sr_code_final);

    let ch_assign = (channels.len() as u8) - 1;
    let bps_code: u8 = match bps {
        16 => 0b100,
        24 => 0b110,
        32 => 0b111,
        _ => 0b000,
    };
    out.push((ch_assign << 4) | (bps_code << 1));

    encode_utf8_frame_number(frame_number, out);
    if bs_code == 0b0111 {
        out.extend_from_slice(&((block_size - 1) as u16).to_be_bytes());
    }
    if sr_code_final == 0b1101 {
        out.extend_from_slice(&(sample_rate_hz as u16).to_be_bytes());
    } else if sr_code_final == 0b1100 {
        out.push((sample_rate_hz / 1000) as u8);
    }

    let hdr_crc = crc8_flac(out);
    out.push(hdr_crc);

    let mut bw = BitWriter::new(out);
    for ch in channels {
        let samples = &ch[offset..offset + block_size];
        encode_subframe(&mut bw, samples, bps);
    }
    bw.align_to_byte();
    let frame_crc = crc16_flac(out);
    out.extend_from_slice(&frame_crc.to_be_bytes());
}

fn encode_subframe(bw: &mut BitWriter<'_>, samples: &[i32], bps: u8) {
    let first = samples[0];
    if samples.iter().all(|&s| s == first) {
        // CONSTANT subframe: type 0b000000
        bw.write_bits(0, 8);
        bw.write_signed(first, bps);
        return;
    }

    // Try FIXED order 1 Rice coding if block_size >= 4 and residuals fit comfortably; fallback to VERBATIM
    if samples.len() >= 4 && bps <= 24 {
        let mut max_abs: u32 = 0;
        let mut sum_abs: u64 = 0;
        for i in 1..samples.len() {
            let r = samples[i].wrapping_sub(samples[i - 1]);
            let a = r.unsigned_abs();
            if a > max_abs {
                max_abs = a;
            }
            sum_abs += u64::from(a);
        }
        let mean_abs = sum_abs / (samples.len() as u64 - 1);
        let rice_k: u8 = if mean_abs == 0 {
            0
        } else {
            (63 - mean_abs.leading_zeros()).min(14) as u8
        };
        // Pre-check max Rice quotient so BitWriter u64 accumulator never overflows and compression is guaranteed
        let mut max_q: u32 = 0;
        let est_bits = 8 + usize::from(bps) + 6 + (samples.len() - 1) * (usize::from(rice_k) + 2);
        for i in 1..samples.len() {
            let r = samples[i].wrapping_sub(samples[i - 1]);
            let folded: u32 = if r >= 0 {
                (r as u32) << 1
            } else {
                ((-r) as u32) * 2 - 1
            };
            max_q = max_q.max(folded >> rice_k);
        }
        if max_abs < (1 << 28) && max_q < 32 && est_bits < samples.len() * usize::from(bps) {
            // FIXED order 1: 0 | 001001 (0x09 << 1 = 0x12) | 0
            bw.write_bits(0b0001_0010, 8);
            bw.write_signed(samples[0], bps);
            bw.write_bits(0b00, 2); // Rice method 0 (4-bit param)
            bw.write_bits(0, 4); // partition order 0 (1 partition)
            bw.write_bits(u64::from(rice_k), 4);
            for i in 1..samples.len() {
                let r = samples[i].wrapping_sub(samples[i - 1]);
                let folded: u32 = if r >= 0 {
                    (r as u32) << 1
                } else {
                    ((-r) as u32) * 2 - 1
                };
                let q = folded >> rice_k;
                bw.write_bits(1, (q + 1) as u8);
                bw.write_bits(u64::from(folded), rice_k);
            }
            return;
        }
    }

    // VERBATIM subframe: 0 | 000001 | 0 = 0x02
    bw.write_bits(0b0000_0010, 8);
    for &s in samples {
        bw.write_signed(s, bps);
    }
}

fn verify_output_pcm(
    output_path: &Path,
    expected_fmt: PcmFormat,
    expected_frames: u64,
    expected_md5: &[u8; 16],
    cancel: &AtomicBool,
) -> Result<bool, ConvertError> {
    let mut dec = LocalDecoder::open(output_path, 1)?;
    if dec.format().sample_rate_hz() != expected_fmt.sample_rate_hz()
        || dec.format().channels() != expected_fmt.channels()
        || valid_bits_of(dec.format().encoding()) != valid_bits_of(expected_fmt.encoding())
    {
        return Ok(false);
    }

    let token = dec.token();
    let mut md5 = Md5::default();
    let mut frames: u64 = 0;
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(ConvertError::Cancelled);
        }
        let Some(chunk) = dec.next_pcm(token)? else {
            break;
        };
        md5.process_buf_bytes(chunk);
        frames += (chunk.len() / dec.format().frame_bytes()) as u64;
    }

    Ok(frames == expected_frames && &md5.md5() == expected_md5)
}
