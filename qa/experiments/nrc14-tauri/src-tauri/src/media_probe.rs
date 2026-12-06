use not_audio::LocalDecoder;
use std::fs::{self, File};
use std::io::{BufWriter, Read, Write};
use std::path::{Path, PathBuf};
use symphonia::core::audio::{AudioBufferRef, Signal};
use symphonia::core::codecs::{CODEC_TYPE_ALAC, CODEC_TYPE_FLAC, DecoderOptions};
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::{MetadataOptions, MetadataRevision, StandardTagKey, StandardVisualKey};
use symphonia::core::probe::Hint;

const MAX_ARTWORK_BYTES: usize = 16 * 1024 * 1024;
const MAX_ALAC_CACHE_BYTES: u64 = 512 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct ProbedTrackInfo {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub track_number: Option<u32>,
    pub disc_number: Option<u32>,
    pub year: Option<u32>,
    pub genre: Option<String>,
    pub duration_ms: u64,
    pub codec: String,
    pub container: String,
    pub sample_rate_hz: u32,
    pub bit_depth: u32,
    pub channels: u32,
    pub artwork_bytes: Option<Vec<u8>>,
    pub artwork_ext: Option<&'static str>,
    pub artwork_source: &'static str,
}

pub fn validate_image_bytes(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.is_empty() || bytes.len() > MAX_ARTWORK_BYTES {
        return None;
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("jpg", "image/jpeg"));
    }
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(("png", "image/png"));
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("webp", "image/webp"));
    }
    None
}

pub fn fnv1a_hex(data: &[u8]) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in data {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

fn parse_leading_u32(raw: &str) -> Option<u32> {
    let digits: String = raw
        .trim()
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    if digits.is_empty() {
        None
    } else {
        digits.parse::<u32>().ok()
    }
}

fn apply_revision(rev: &MetadataRevision, info: &mut ProbedTrackInfo) {
    for tag in rev.tags() {
        let val = tag.value.to_string();
        let trimmed = val.trim();
        if trimmed.is_empty() {
            continue;
        }
        match tag.std_key {
            Some(StandardTagKey::TrackTitle) if info.title.is_none() => {
                info.title = Some(trimmed.to_string());
            }
            Some(StandardTagKey::Artist) if info.artist.is_none() => {
                info.artist = Some(trimmed.to_string());
            }
            Some(StandardTagKey::Album) if info.album.is_none() => {
                info.album = Some(trimmed.to_string());
            }
            Some(StandardTagKey::AlbumArtist) if info.album_artist.is_none() => {
                info.album_artist = Some(trimmed.to_string());
            }
            Some(StandardTagKey::TrackNumber) if info.track_number.is_none() => {
                info.track_number = parse_leading_u32(trimmed);
            }
            Some(StandardTagKey::DiscNumber) if info.disc_number.is_none() => {
                info.disc_number = parse_leading_u32(trimmed);
            }
            Some(StandardTagKey::Date) if info.year.is_none() => {
                info.year = parse_leading_u32(trimmed);
            }
            Some(StandardTagKey::Genre) if info.genre.is_none() => {
                info.genre = Some(trimmed.to_string());
            }
            _ => {}
        }
    }

    if info.artwork_bytes.is_none() && !rev.visuals().is_empty() {
        let front = rev
            .visuals()
            .iter()
            .find(|v| v.usage == Some(StandardVisualKey::FrontCover))
            .or_else(|| rev.visuals().first());
        if let Some(vis) = front {
            if let Some((ext, _mime)) = validate_image_bytes(&vis.data) {
                info.artwork_bytes = Some(vis.data.to_vec());
                info.artwork_ext = Some(ext);
                info.artwork_source = "embedded";
            }
        }
    }
}

fn probe_folder_artwork(track_path: &Path) -> Option<(Vec<u8>, &'static str)> {
    let dir = track_path.parent()?;
    for name in [
        "folder.jpg",
        "cover.jpg",
        "front.jpg",
        "folder.png",
        "cover.png",
        "front.png",
        "folder.webp",
        "cover.webp",
    ] {
        let candidate = dir.join(name);
        if let Ok(meta) = fs::metadata(&candidate) {
            if meta.is_file() && meta.len() > 0 && meta.len() <= MAX_ARTWORK_BYTES as u64 {
                if let Ok(bytes) = fs::read(&candidate) {
                    if let Some((ext, _)) = validate_image_bytes(&bytes) {
                        return Some((bytes, ext));
                    }
                }
            }
        }
    }
    None
}

pub fn probe_audio_metadata(path: &Path) -> Result<ProbedTrackInfo, String> {
    let mut decoder = LocalDecoder::open(path, 1)
        .map_err(|_| "Corrupt or unsupported lossless audio file".to_string())?;
    let token = decoder.token();
    let _ = decoder
        .next_pcm(token)
        .map_err(|_| "Failed to decode initial PCM frame".to_string())?;

    let fmt = decoder.format();
    let spec_rate = fmt.sample_rate_hz();
    let spec_channels = u32::from(fmt.channels());
    let spec_bits = match fmt.encoding() {
        not_audio::SampleEncoding::Int16 => 16u32,
        not_audio::SampleEncoding::Int24Packed | not_audio::SampleEncoding::Int24In32 => 24u32,
        not_audio::SampleEncoding::Int32 | not_audio::SampleEncoding::Float32 => 32u32,
    };
    let container = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_else(|| "wav".to_string());
    let codec = match decoder.codec() {
        not_audio::Codec::Flac => "FLAC",
        not_audio::Codec::Alac => "ALAC",
        not_audio::Codec::WavPcm => "WAV_PCM",
    }
    .to_string();

    let mut info = ProbedTrackInfo {
        title: None,
        artist: None,
        album: None,
        album_artist: None,
        track_number: None,
        disc_number: None,
        year: None,
        genre: None,
        duration_ms: 0,
        codec,
        container: container.clone(),
        sample_rate_hz: spec_rate,
        bit_depth: spec_bits,
        channels: spec_channels,
        artwork_bytes: None,
        artwork_ext: None,
        artwork_source: "default",
    };

    if let Ok(file) = File::open(path) {
        let mss = MediaSourceStream::new(Box::new(file), Default::default());
        let mut hint = Hint::new();
        hint.with_extension(&container);
        if let Ok(mut probed) = symphonia::default::get_probe().format(
            &hint,
            mss,
            &FormatOptions {
                enable_gapless: false,
                ..Default::default()
            },
            &MetadataOptions::default(),
        ) {
            if let Some(track) = probed.format.default_track() {
                if let Some(rate) = track.codec_params.sample_rate {
                    info.sample_rate_hz = rate;
                    if let Some(frames) = track.codec_params.n_frames {
                        info.duration_ms = frames.saturating_mul(1000) / u64::from(rate.max(1));
                    }
                }
                if let Some(bits) = track.codec_params.bits_per_sample {
                    if bits > 0 {
                        info.bit_depth = bits;
                    }
                }
                if let Some(ch) = track.codec_params.channels {
                    info.channels = ch.count() as u32;
                }
                if track.codec_params.codec == CODEC_TYPE_ALAC {
                    info.codec = "ALAC".to_string();
                } else if track.codec_params.codec == CODEC_TYPE_FLAC {
                    info.codec = "FLAC".to_string();
                }
            }
            if let Some(rev) = probed.format.metadata().current() {
                apply_revision(rev, &mut info);
            }
            if let Some(meta) = probed.metadata.get() {
                if let Some(rev) = meta.current() {
                    apply_revision(rev, &mut info);
                }
            }
        }
    }

    if info.duration_ms == 0 {
        if let Some(frames) = decoder.total_frames() {
            info.duration_ms = frames.saturating_mul(1000) / u64::from(info.sample_rate_hz.max(1));
        }
    }

    if info.artwork_bytes.is_none() {
        if let Some((bytes, ext)) = probe_folder_artwork(path) {
            info.artwork_bytes = Some(bytes);
            info.artwork_ext = Some(ext);
            info.artwork_source = "folder";
        }
    }

    Ok(info)
}

pub fn store_artwork_in_cache(
    cache_dir: &Path,
    bytes: &[u8],
    ext: &str,
) -> Result<(String, PathBuf), String> {
    fs::create_dir_all(cache_dir).map_err(|e| format!("Failed to create artwork cache: {e}"))?;
    let hash = fnv1a_hex(bytes);
    let filename = format!("{hash}.{ext}");
    let dest = cache_dir.join(&filename);
    if !dest.exists() {
        let tmp = cache_dir.join(format!("{hash}.{ext}.tmp"));
        fs::write(&tmp, bytes).map_err(|e| format!("Failed to write artwork cache: {e}"))?;
        let _ = fs::rename(&tmp, &dest);
    }
    Ok((hash, dest))
}

fn prune_alac_cache(cache_dir: &Path) {
    let Ok(entries) = fs::read_dir(cache_dir) else {
        return;
    };
    let mut files: Vec<(PathBuf, u64, std::time::SystemTime)> = Vec::new();
    let mut total = 0u64;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|s| s.to_str()) == Some("tmp") {
            let _ = fs::remove_file(&p);
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                let len = meta.len();
                let mtime = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
                total = total.saturating_add(len);
                files.push((p, len, mtime));
            }
        }
    }
    if total <= MAX_ALAC_CACHE_BYTES {
        return;
    }
    files.sort_by_key(|item| item.2);
    for (p, len, _) in files {
        if total <= MAX_ALAC_CACHE_BYTES * 3 / 4 {
            break;
        }
        if fs::remove_file(&p).is_ok() {
            total = total.saturating_sub(len);
        }
    }
}

/// Losslessly decodes an ALAC/M4A file into a standard PCM WAV in `cache_dir`
/// preserving exact sample rate, bit depth (16/24/32), and channel count.
/// WebView2 on Windows lacks native ALAC decoding, matching Electron's AlacStreamManager.
pub fn ensure_alac_pcm_wav(
    source_path: &Path,
    track_id: &str,
    cache_dir: &Path,
) -> Result<PathBuf, String> {
    let meta = fs::metadata(source_path).map_err(|e| format!("Missing ALAC source: {e}"))?;
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let size = meta.len();

    fs::create_dir_all(cache_dir).map_err(|e| format!("Failed to create ALAC cache: {e}"))?;
    let dest = cache_dir.join(format!("{track_id}-{mtime_ms}-{size}.wav"));
    if let Ok(existing) = fs::metadata(&dest) {
        if existing.is_file() && existing.len() > 44 {
            return Ok(dest);
        }
    }

    let file = File::open(source_path).map_err(|e| format!("Cannot open ALAC source: {e}"))?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = source_path.extension().and_then(|s| s.to_str()) {
        hint.with_extension(ext);
    }

    let mut probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| format!("ALAC probe failed: {e}"))?;

    let track = probed
        .format
        .default_track()
        .ok_or_else(|| "No audio track in ALAC container".to_string())?;
    let track_id_num = track.id;
    let sample_rate = track.codec_params.sample_rate.unwrap_or(44_100);
    let channels = track
        .codec_params
        .channels
        .map(|c| c.count() as u16)
        .unwrap_or(2);
    let bits_per_sample = track
        .codec_params
        .bits_per_sample
        .map(|b| if b <= 16 { 16u16 } else if b <= 24 { 24u16 } else { 32u16 })
        .unwrap_or(16);

    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| format!("ALAC decoder init failed: {e}"))?;

    let tmp_path = cache_dir.join(format!("{track_id}-{mtime_ms}-{size}.wav.tmp"));
    let tmp_file = File::create(&tmp_path).map_err(|e| format!("Temp WAV create failed: {e}"))?;
    let mut writer = BufWriter::new(tmp_file);
    writer
        .write_all(&[0u8; 44])
        .map_err(|e| format!("WAV header reserve failed: {e}"))?;

    let mut data_bytes: u64 = 0;
    loop {
        let packet = match probed.format.next_packet() {
            Ok(p) => p,
            Err(symphonia::core::errors::Error::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(symphonia::core::errors::Error::ResetRequired) => continue,
            Err(e) => {
                let _ = fs::remove_file(&tmp_path);
                return Err(format!("ALAC packet read failed: {e}"));
            }
        };
        if packet.track_id() != track_id_num {
            continue;
        }
        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(symphonia::core::errors::Error::DecodeError(_)) => continue,
            Err(e) => {
                let _ = fs::remove_file(&tmp_path);
                return Err(format!("ALAC decode failed: {e}"));
            }
        };

        let frames = decoded.frames();
        let ch_count = decoded.spec().channels.count().min(channels as usize);
        match decoded {
            AudioBufferRef::S16(buf) => {
                for f in 0..frames {
                    for ch in 0..ch_count {
                        let s = buf.chan(ch)[f];
                        if bits_per_sample == 16 {
                            writer.write_all(&s.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 2;
                        } else if bits_per_sample == 24 {
                            let v = i32::from(s) << 8;
                            let b = v.to_le_bytes();
                            writer.write_all(&b[0..3]).map_err(|e| e.to_string())?;
                            data_bytes += 3;
                        } else {
                            let v = i32::from(s) << 16;
                            writer.write_all(&v.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 4;
                        }
                    }
                }
            }
            AudioBufferRef::S24(buf) => {
                for f in 0..frames {
                    for ch in 0..ch_count {
                        let s = buf.chan(ch)[f].inner();
                        if bits_per_sample == 16 {
                            let v = (s >> 8) as i16;
                            writer.write_all(&v.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 2;
                        } else if bits_per_sample == 24 {
                            let b = s.to_le_bytes();
                            writer.write_all(&b[0..3]).map_err(|e| e.to_string())?;
                            data_bytes += 3;
                        } else {
                            let v = s << 8;
                            writer.write_all(&v.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 4;
                        }
                    }
                }
            }
            AudioBufferRef::S32(buf) => {
                for f in 0..frames {
                    for ch in 0..ch_count {
                        let s = buf.chan(ch)[f];
                        if bits_per_sample == 16 {
                            let v = (s >> 16) as i16;
                            writer.write_all(&v.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 2;
                        } else if bits_per_sample == 24 {
                            let b = (s >> 8).to_le_bytes();
                            writer.write_all(&b[0..3]).map_err(|e| e.to_string())?;
                            data_bytes += 3;
                        } else {
                            writer.write_all(&s.to_le_bytes()).map_err(|e| e.to_string())?;
                            data_bytes += 4;
                        }
                    }
                }
            }
            AudioBufferRef::F32(buf) => {
                for f in 0..frames {
                    for ch in 0..ch_count {
                        let s = (buf.chan(ch)[f].clamp(-1.0, 1.0) * 32767.0) as i16;
                        writer.write_all(&s.to_le_bytes()).map_err(|e| e.to_string())?;
                        data_bytes += 2;
                    }
                }
            }
            AudioBufferRef::U8(buf) => {
                for f in 0..frames {
                    for ch in 0..ch_count {
                        let s = (i16::from(buf.chan(ch)[f]) - 128) << 8;
                        writer.write_all(&s.to_le_bytes()).map_err(|e| e.to_string())?;
                        data_bytes += 2;
                    }
                }
            }
            _ => {
                let _ = fs::remove_file(&tmp_path);
                return Err("Unsupported ALAC sample format".to_string());
            }
        }
    }

    writer.flush().map_err(|e| e.to_string())?;
    drop(writer);

    let mut header = Vec::with_capacity(44);
    let block_align = channels * (bits_per_sample / 8);
    let byte_rate = sample_rate * u32::from(block_align);
    let riff_size = (data_bytes.min(u64::from(u32::MAX - 36)) as u32) + 36;
    let data_u32 = data_bytes.min(u64::from(u32::MAX)) as u32;
    header.extend_from_slice(b"RIFF");
    header.extend_from_slice(&riff_size.to_le_bytes());
    header.extend_from_slice(b"WAVEfmt ");
    header.extend_from_slice(&16u32.to_le_bytes());
    header.extend_from_slice(&1u16.to_le_bytes());
    header.extend_from_slice(&channels.to_le_bytes());
    header.extend_from_slice(&sample_rate.to_le_bytes());
    header.extend_from_slice(&byte_rate.to_le_bytes());
    header.extend_from_slice(&block_align.to_le_bytes());
    header.extend_from_slice(&bits_per_sample.to_le_bytes());
    header.extend_from_slice(b"data");
    header.extend_from_slice(&data_u32.to_le_bytes());

    {
        use std::io::{Seek, SeekFrom};
        let mut f = fs::OpenOptions::new()
            .write(true)
            .open(&tmp_path)
            .map_err(|e| e.to_string())?;
        f.seek(SeekFrom::Start(0)).map_err(|e| e.to_string())?;
        f.write_all(&header).map_err(|e| e.to_string())?;
        f.flush().map_err(|e| e.to_string())?;
    }

    fs::rename(&tmp_path, &dest).map_err(|e| format!("Failed to finalize ALAC WAV cache: {e}"))?;
    prune_alac_cache(cache_dir);
    Ok(dest)
}

#[allow(dead_code)]
pub fn read_file_header(path: &Path) -> Option<[u8; 12]> {
    let mut f = File::open(path).ok()?;
    let mut buf = [0u8; 12];
    f.read_exact(&mut buf).ok()?;
    Some(buf)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library;
    use std::process::Command;

    fn write_wav(path: &Path, rate: u32, bits: u16, channels: u16) {
        let frames = rate / 2;
        let bytes_per_sample = u32::from(bits / 8);
        let block_align = u32::from(channels) * bytes_per_sample;
        let data_bytes = frames * block_align;
        let mut data = Vec::with_capacity(44 + data_bytes as usize);
        data.extend_from_slice(b"RIFF");
        data.extend_from_slice(&(data_bytes + 36).to_le_bytes());
        data.extend_from_slice(b"WAVEfmt ");
        data.extend_from_slice(&16u32.to_le_bytes());
        data.extend_from_slice(&1u16.to_le_bytes());
        data.extend_from_slice(&channels.to_le_bytes());
        data.extend_from_slice(&rate.to_le_bytes());
        data.extend_from_slice(&(rate * block_align).to_le_bytes());
        data.extend_from_slice(&(block_align as u16).to_le_bytes());
        data.extend_from_slice(&bits.to_le_bytes());
        data.extend_from_slice(b"data");
        data.extend_from_slice(&data_bytes.to_le_bytes());
        data.resize(44 + data_bytes as usize, 0);
        fs::write(path, data).unwrap();
    }

    fn find_ffmpeg() -> Option<PathBuf> {
        let candidate = PathBuf::from(
            r"C:\Users\Admin\AppData\Local\Temp\not-final-audit-ffmpeg\ffmpeg-9.1-essentials_build\bin\ffmpeg.exe",
        );
        if candidate.is_file() {
            return Some(candidate);
        }
        None
    }

    #[test]
    fn windows_path_unicode_matrix_and_file_verification() {
        let temp = tempfile::tempdir().unwrap();
        let sub = temp.path().join("Nhạc Việt (2026)");
        fs::create_dir_all(&sub).unwrap();
        let db_path = temp.path().join("fix3.db");
        let art_dir = temp.path().join("art-cache");

        let names = [
            "test-track.wav",
            "Track With Spaces.wav",
            "xương rồng (intro).wav",
            "Bài hát #1 % & +.wav",
        ];
        let mut paths = Vec::new();
        for n in &names {
            let p = sub.join(n);
            write_wav(&p, 44_100, 16, 2);
            paths.push(p);
        }

        let mut db = library::open_persistent_db(&db_path).unwrap();
        let sum = library::import_local_files(&mut db, &paths, &art_dir).unwrap();
        assert_eq!(sum.added_count, 4);
        assert!(sum.errors.is_empty());

        let snap = library::snapshot(&db, &db_path).unwrap();
        assert_eq!(snap.tracks.len(), 4);
        for tr in &snap.tracks {
            let v = library::verify_track(&db, &tr.id).unwrap();
            assert!(v.exists, "Expected exists=true for {}", tr.original_path);
            assert_eq!(v.status, "available");
        }

        // Remove one file -> ERR_FILE_MISSING equivalent
        fs::remove_file(&paths[2]).unwrap();
        let missing_track = snap
            .tracks
            .iter()
            .find(|t| t.original_path.contains("xương rồng"))
            .unwrap();
        let v_missing = library::verify_track(&db, &missing_track.id).unwrap();
        assert!(!v_missing.exists);
        assert_eq!(v_missing.status, "missing");

        // Invalid UUID must fail closed
        let v_bad = library::verify_track(&db, "not-a-uuid").unwrap();
        assert!(!v_bad.exists);
    }

    #[test]
    fn image_validation_and_artwork_cache_security() {
        assert_eq!(
            validate_image_bytes(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(("jpg", "image/jpeg"))
        );
        assert_eq!(
            validate_image_bytes(b"\x89PNG\r\n\x1a\nxxxx"),
            Some(("png", "image/png"))
        );
        assert_eq!(
            validate_image_bytes(b"RIFF1234WEBPxxxx"),
            Some(("webp", "image/webp"))
        );
        assert_eq!(validate_image_bytes(b"not-an-image"), None);
        assert_eq!(validate_image_bytes(&[]), None);
    }

    #[test]
    fn flac_and_alac_metadata_embedded_artwork_and_pcm_wav_parity() {
        let Some(ffmpeg) = find_ffmpeg() else {
            return;
        };
        let temp = tempfile::tempdir().unwrap();
        let sub = temp.path().join("Nhạc");
        fs::create_dir_all(&sub).unwrap();

        let src_wav = temp.path().join("src.wav");
        write_wav(&src_wav, 44_100, 16, 2);

        // Minimal 1x1 PNG cover generated by ffmpeg
        let cover_jpg = temp.path().join("cover.jpg");
        let st_img = Command::new(&ffmpeg)
            .args([
                "-y",
                "-f",
                "lavfi",
                "-i",
                "color=c=purple:s=64x64:d=1",
                "-frames:v",
                "1",
                cover_jpg.to_str().unwrap(),
            ])
            .status()
            .unwrap();
        assert!(st_img.success());

        let flac_path = sub.join("Bài hát FLAC (24-96).flac");
        let alac_path = sub.join("xương rồng (intro).m4a");

        // Build FLAC with embedded JPEG + Vietnamese metadata
        let st_flac = Command::new(&ffmpeg)
            .args([
                "-y",
                "-i",
                src_wav.to_str().unwrap(),
                "-i",
                cover_jpg.to_str().unwrap(),
                "-map",
                "0:a",
                "-map",
                "1:v",
                "-c:a",
                "flac",
                "-c:v",
                "mjpeg",
                "-disposition:v",
                "attached_pic",
                "-metadata",
                "title=Đêm Nhạc Việt",
                "-metadata",
                "artist=Nghệ Sĩ Thử Nghiệm",
                "-metadata",
                "album=Album Số 1",
                flac_path.to_str().unwrap(),
            ])
            .status()
            .unwrap();
        assert!(st_flac.success());

        // Build ALAC M4A with embedded JPEG + Vietnamese metadata
        let st_alac = Command::new(&ffmpeg)
            .args([
                "-y",
                "-i",
                src_wav.to_str().unwrap(),
                "-i",
                cover_jpg.to_str().unwrap(),
                "-map",
                "0:a",
                "-map",
                "1:v",
                "-c:a",
                "alac",
                "-c:v",
                "mjpeg",
                "-disposition:v",
                "attached_pic",
                "-metadata",
                "title=Xương Rồng (Intro)",
                "-metadata",
                "artist=Danrangto",
                "-metadata",
                "album=Đĩa Thử Nghiệm",
                alac_path.to_str().unwrap(),
            ])
            .status()
            .unwrap();
        assert!(st_alac.success());

        let db_path = temp.path().join("fix3.db");
        let art_dir = temp.path().join("art-cache");
        let alac_cache = temp.path().join("alac-cache");
        let mut db = library::open_persistent_db(&db_path).unwrap();
        let sum = library::import_local_files(
            &mut db,
            &[flac_path.clone(), alac_path.clone()],
            &art_dir,
        )
        .unwrap();
        assert_eq!(sum.added_count, 2);

        let snap = library::snapshot(&db, &db_path).unwrap();
        assert_eq!(snap.tracks.len(), 2);

        let flac_tr = snap.tracks.iter().find(|t| t.codec.as_deref() == Some("FLAC")).unwrap();
        assert_eq!(flac_tr.title, "Đêm Nhạc Việt");
        assert_eq!(flac_tr.artist, "Nghệ Sĩ Thử Nghiệm");
        assert_eq!(flac_tr.artwork_source, "embedded");
        assert!(flac_tr.artwork_url.is_some());
        let flac_art = library::resolve_artwork_file(&db, &flac_tr.id, &art_dir).unwrap();
        assert!(flac_art.is_some());

        let alac_tr = snap.tracks.iter().find(|t| t.codec.as_deref() == Some("ALAC")).unwrap();
        assert_eq!(alac_tr.title, "Xương Rồng (Intro)");
        assert_eq!(alac_tr.artist, "Danrangto");
        assert_eq!(alac_tr.artwork_source, "embedded");
        assert!(alac_tr.artwork_url.is_some());
        let alac_art = library::resolve_artwork_file(&db, &alac_tr.id, &art_dir).unwrap();
        assert!(alac_art.is_some());

        // Verify ALAC -> lossless PCM WAV preparation
        let wav_out = ensure_alac_pcm_wav(&alac_path, &alac_tr.id, &alac_cache).unwrap();
        let hdr = read_file_header(&wav_out).unwrap();
        assert_eq!(&hdr[0..4], b"RIFF");
        assert_eq!(&hdr[8..12], b"WAVE");
        assert!(fs::metadata(&wav_out).unwrap().len() > 44);

        // Independent PCM parity via FFmpeg reference decoder (16-bit s16le)
        let ref_pcm = temp.path().join("ref_alac.pcm");
        let prep_pcm = temp.path().join("prep_alac.pcm");
        assert!(Command::new(&ffmpeg)
            .args(["-y", "-i", alac_path.to_str().unwrap(), "-f", "s16le", "-acodec", "pcm_s16le", ref_pcm.to_str().unwrap()])
            .status()
            .unwrap()
            .success());
        assert!(Command::new(&ffmpeg)
            .args(["-y", "-i", wav_out.to_str().unwrap(), "-f", "s16le", "-acodec", "pcm_s16le", prep_pcm.to_str().unwrap()])
            .status()
            .unwrap()
            .success());
        assert_eq!(fs::read(&ref_pcm).unwrap(), fs::read(&prep_pcm).unwrap(), "ALAC->WAV PCM must match FFmpeg reference bit-for-bit");
    }
}
