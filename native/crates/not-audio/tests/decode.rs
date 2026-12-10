use std::{
    fs,
    path::{Path, PathBuf},
    time::Instant,
};

use not_audio::{DecodeError, DecodeState, LocalDecoder, SampleEncoding};
use sha2::{Digest, Sha256};

fn fixtures() -> PathBuf {
    std::env::var_os("NRC03_FIXTURES").map_or_else(
        || Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/nrc03-fixtures"),
        PathBuf::from,
    )
}

#[test]
fn scratch_lifecycle_reuses_capacity_and_isolates_seek_revisions() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target");
    fs::create_dir_all(&dir).unwrap();
    let file = dir.join(format!("iro-staging-{}.wav", std::process::id()));
    let frames = 48_000u32 * 4;
    let mut wav = Vec::new();
    wav.extend(b"RIFF");
    wav.extend((36 + frames * 4).to_le_bytes());
    wav.extend(b"WAVEfmt ");
    wav.extend(16u32.to_le_bytes());
    wav.extend(1u16.to_le_bytes());
    wav.extend(2u16.to_le_bytes());
    wav.extend(48_000u32.to_le_bytes());
    wav.extend(192_000u32.to_le_bytes());
    wav.extend(4u16.to_le_bytes());
    wav.extend(16u16.to_le_bytes());
    wav.extend(b"data");
    wav.extend((frames * 4).to_le_bytes());
    for frame in 0..frames {
        wav.extend(frame.to_le_bytes());
    }
    fs::write(&file, wav).unwrap();
    let mut decoder = LocalDecoder::open(&file, 1).unwrap();
    for revision in 1..=128 {
        let retired = decoder.token();
        let frame = 71 * revision;
        let token = decoder.seek(retired, frame).unwrap();
        assert_eq!(token.revision(), revision);
        assert_eq!(decoder.next_pcm(retired), Err(DecodeError::Cancelled));
        assert_eq!(decoder.current_pcm(retired), Err(DecodeError::Cancelled));
        assert_eq!(
            &decoder.next_pcm(token).unwrap().unwrap()[..4],
            &(frame as u32).to_le_bytes()
        );
        assert!(decoder.scratch_capacity() <= decoder.scratch_limit());
        if revision % 16 == 0 {
            decoder.reclaim_scratch();
            assert_eq!(decoder.scratch_capacity(), 0);
        }
    }
    assert!(decoder.bytes_read() > 0);
    assert!(decoder.bytes_reused() > 0);
    eprintln!(
        "revisions=128 sourceBytes={} reusedPcmBytes={}",
        decoder.bytes_read(),
        decoder.bytes_reused()
    );
    let retired = decoder.token();
    decoder.stop();
    assert_eq!(decoder.scratch_capacity(), 0);
    assert_eq!(decoder.current_pcm(retired), Err(DecodeError::Cancelled));
    drop(decoder);
    fs::remove_file(file).unwrap();
}

#[test]
fn wav_32_bit_and_24_in_32_keep_the_sample_bytes() {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target");
    fs::create_dir_all(&dir).unwrap();
    let file = dir.join(format!("nrc03-formats-{}.wav", std::process::id()));
    for (tag, valid, encoding, words) in [
        (
            1u16,
            32u16,
            SampleEncoding::Int32,
            [0x8000_0000u32, 0x7fff_ffff, 0x1234_5678, 0xffff_ffff],
        ),
        (
            3,
            32,
            SampleEncoding::Float32,
            [0xbf80_0000, 0x3f40_0000, 0x8000_0000, 0x0000_0000],
        ),
        (
            0xfffe,
            24,
            SampleEncoding::Int24In32,
            [0x8000_0000, 0x7fff_ff00, 0x1234_5600, 0xffff_ff00],
        ),
    ] {
        let mut wav = Vec::from(*b"RIFF");
        let fmt_size = if tag == 0xfffe { 40u32 } else { 16u32 };
        wav.extend((20 + fmt_size + 16).to_le_bytes());
        wav.extend(*b"WAVEfmt ");
        wav.extend(fmt_size.to_le_bytes());
        wav.extend(tag.to_le_bytes());
        wav.extend(2u16.to_le_bytes());
        wav.extend(48_000u32.to_le_bytes());
        wav.extend(384_000u32.to_le_bytes());
        wav.extend(8u16.to_le_bytes());
        wav.extend(32u16.to_le_bytes());
        if tag == 0xfffe {
            wav.extend(22u16.to_le_bytes());
            wav.extend(valid.to_le_bytes());
            wav.extend(3u32.to_le_bytes());
            wav.extend([1, 0, 0, 0, 0, 0, 16, 0, 128, 0, 0, 170, 0, 56, 155, 113]);
        }
        let pcm = words
            .into_iter()
            .flat_map(u32::to_le_bytes)
            .collect::<Vec<_>>();
        wav.extend(*b"data");
        wav.extend(16u32.to_le_bytes());
        wav.extend(&pcm);
        fs::write(&file, wav).unwrap();
        let mut decoder = LocalDecoder::open(&file, 1).unwrap();
        assert_eq!(decoder.format().encoding(), encoding);
        assert_eq!(decoder.next_pcm(decoder.token()).unwrap().unwrap(), pcm);
        assert_eq!(decoder.next_pcm(decoder.token()), Ok(None));
    }
    fs::remove_file(file).unwrap();
}

#[test]
#[ignore = "requires deterministic NRC-01 PCM/FLAC/ALAC fixtures"]
fn reference_hash_seek_and_first_pcm() {
    let fixtures = fixtures();
    for (file, reference) in [
        ("wav-16-44100.wav", "wav-16-44100.wav"),
        ("wav-24-96000.wav", "wav-24-96000.wav"),
        ("wav-24-192000.wav", "wav-24-192000.wav"),
        ("flac-16-44100.flac", "wav-16-44100.wav"),
        ("flac-24-96000.flac", "wav-24-96000.wav"),
        ("flac-24-192000.flac", "wav-24-192000.wav"),
        ("alac-16-44100.m4a", "wav-16-44100.wav"),
        ("alac-24-96000.m4a", "wav-24-96000.wav"),
    ] {
        let source = fs::read(fixtures.join(reference)).unwrap();
        let pcm = &source[44..];
        // Windows Media Foundation writes full 4096-frame ALAC packets without
        // an edit list. Include the encoded silent tail in the PCM reference.
        let expected_bytes = if file.ends_with(".m4a") {
            let block = 4096 * usize::from(source[32]);
            pcm.len().div_ceil(block) * block
        } else {
            pcm.len()
        };
        let mut expected = Sha256::new();
        expected.update(pcm);
        expected.update(vec![0; expected_bytes - pcm.len()]);
        let reference_sha = expected.finalize();
        let mut hash = Sha256::new();
        let begin = Instant::now();
        let mut decoder =
            LocalDecoder::open(&fixtures.join(file), 1).unwrap_or_else(|e| panic!("{file}: {e:?}"));
        let open = begin.elapsed();
        assert_eq!(decoder.state(), DecodeState::Ready);
        let token = decoder.token();
        let mut first_pcm = None;
        let mut max_packet = 0;
        let mut bytes = 0;
        loop {
            let next = decoder
                .next_pcm(token)
                .unwrap_or_else(|e| panic!("{file} at byte {bytes}: {e:?}"));
            let Some(packet) = next else { break };
            first_pcm.get_or_insert_with(|| begin.elapsed());
            max_packet = max_packet.max(packet.len());
            bytes += packet.len();
            hash.update(packet);
        }
        let elapsed = begin.elapsed();
        assert_eq!(bytes, expected_bytes, "{file}");
        assert_eq!(hash.finalize(), reference_sha, "{file}");
        assert_eq!(decoder.state(), DecodeState::Eof);
        let frame_bytes = decoder.format().frame_bytes();
        for frame in [50_003u64, 31, 0] {
            let old = decoder.token();
            let token = decoder
                .seek(old, frame)
                .unwrap_or_else(|e| panic!("{file} seek: {e:?}"));
            assert_eq!(decoder.next_pcm(old), Err(DecodeError::Cancelled));
            let start = frame as usize * frame_bytes;
            let packet = decoder.next_pcm(token).unwrap().unwrap();
            assert_eq!(
                packet,
                &pcm[start..start + packet.len()],
                "{file} frame {frame}"
            );
        }
        let token = decoder.token();
        decoder.stop();
        assert_eq!(decoder.next_pcm(token), Err(DecodeError::Cancelled));
        println!(
            "{file}: open={:.3}ms firstPCM={:.3}ms decodeWithSHA256={:.3}ms bytes={bytes} maxPcmPacket={max_packet}",
            open.as_secs_f64() * 1000.0,
            first_pcm.unwrap().as_secs_f64() * 1000.0,
            elapsed.as_secs_f64() * 1000.0,
        );
    }
}

#[test]
#[ignore = "requires deterministic NRC-01 fixtures"]
fn truncated_and_corrupt_inputs_fail_closed() {
    let fixtures = fixtures();
    for (file, cut) in [
        ("wav-16-44100.wav", 1),
        ("flac-16-44100.flac", 1),
        ("alac-16-44100.m4a", 4096),
    ] {
        let mut bytes = fs::read(fixtures.join(file)).unwrap();
        bytes.truncate(bytes.len() - cut);
        let path = fixtures.join(format!("truncated-{file}"));
        fs::write(&path, bytes).unwrap();
        let outcome = LocalDecoder::open(&path, 1).and_then(|mut decoder| {
            let token = decoder.token();
            while decoder.next_pcm(token)?.is_some() {}
            Ok(())
        });
        fs::remove_file(path).unwrap();
        assert!(outcome.is_err(), "{file}");
    }
    let path = fixtures.join("corrupt.wav");
    fs::write(&path, b"RIFF\xff\xff\xff\x7fWAVE invalid").unwrap();
    let failed = LocalDecoder::open(&path, 1).is_err();
    fs::remove_file(path).unwrap();
    assert!(failed);
}
