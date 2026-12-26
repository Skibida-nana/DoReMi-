use std::{
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::Duration,
};

use not_windows_audio::{
    OutputMode, PlaybackEngine, PlaybackEvent, PlaybackState, compute_waveform_peaks,
    decode_reference_pcm_sha256,
};

fn fixture_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../qa/fixtures/not-2.0-m02-audio")
        .canonicalize()
        .expect("M02 audio fixtures directory must exist")
}

fn fixture(name: &str) -> String {
    let raw = fixture_dir().join(name).to_string_lossy().into_owned();
    // Strip Windows extended-length prefix \\?\ for standard drive-letter path validation
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

#[test]
fn reference_pcm_and_dsp_bypass_verification_across_all_lossless_fixtures() {
    let wav = decode_reference_pcm_sha256(Path::new(&fixture("fixture-wav-16-44100.wav")))
        .expect("WAV decode");
    let flac16 = decode_reference_pcm_sha256(Path::new(&fixture("fixture-flac-16-44100.flac")))
        .expect("FLAC 16/44.1 decode");
    let alac16 = decode_reference_pcm_sha256(Path::new(&fixture("fixture-alac-16-44100.m4a")))
        .expect("ALAC 16/44.1 decode");
    let flac24_96 = decode_reference_pcm_sha256(Path::new(&fixture("fixture-flac-24-96000.flac")))
        .expect("FLAC 24/96 decode");
    let flac24_192 =
        decode_reference_pcm_sha256(Path::new(&fixture("fixture-flac-24-192000.flac")))
            .expect("FLAC 24/192 decode");

    // 1. Bit-exact parity between WAV, FLAC 16/44.1, and ALAC 16/44.1 against FFmpeg raw s16le reference
    let expected_16_441 = "75265CE3417FEF4FFC02830BF503C33B0AC8D82776E093BBA2F7A8D3000C9A58";
    assert_eq!(wav.codec, "WAV_PCM");
    assert_eq!(wav.sample_rate_hz, 44_100);
    assert_eq!(wav.valid_bits, 16);
    assert_eq!(wav.decoded_bytes, 705_600);
    assert_eq!(wav.pcm_sha256, expected_16_441);
    assert!(wav.dsp_bypass_bit_exact);

    assert_eq!(flac16.codec, "FLAC");
    assert_eq!(flac16.pcm_sha256, expected_16_441);
    assert!(flac16.dsp_bypass_bit_exact);

    assert_eq!(alac16.codec, "ALAC");
    assert_eq!(alac16.pcm_sha256, expected_16_441);
    assert!(alac16.dsp_bypass_bit_exact);

    // 2. Hi-Res 24-bit / 96 kHz & 24-bit / 192 kHz (stored as Int24Packed s24le in canonical PCM)
    let expected_24_96 = "CB842FF40D0361AD3C283DF919347684FCDAACA361BA81294BA679C13DECD7FF";
    assert_eq!(flac24_96.codec, "FLAC");
    assert_eq!(flac24_96.sample_rate_hz, 96_000);
    assert_eq!(flac24_96.valid_bits, 24);
    assert_eq!(flac24_96.container_bits, 24);
    assert_eq!(flac24_96.decoded_frames, 384_000);
    assert_eq!(flac24_96.decoded_bytes, 2_304_000);
    assert_eq!(flac24_96.pcm_sha256, expected_24_96);
    assert!(flac24_96.dsp_bypass_bit_exact);

    let expected_24_192 = "48F1BDA7F6798845A7DB27C5EF51D673344CD92B91530E95320CB9BD9AD805D4";
    assert_eq!(flac24_192.codec, "FLAC");
    assert_eq!(flac24_192.sample_rate_hz, 192_000);
    assert_eq!(flac24_192.valid_bits, 24);
    assert_eq!(flac24_192.container_bits, 24);
    assert_eq!(flac24_192.decoded_frames, 768_000);
    assert_eq!(flac24_192.decoded_bytes, 4_608_000);
    assert_eq!(flac24_192.pcm_sha256, expected_24_192);
    assert!(flac24_192.dsp_bypass_bit_exact);

    // 3. Static waveform peaks extraction (zero FFmpeg)
    let peaks = compute_waveform_peaks(Path::new(&fixture("fixture-flac-16-44100.flac")), 128)
        .expect("waveform peaks");
    assert_eq!(peaks.len(), 128);
    assert!(peaks.iter().all(|&p| (0.04..=1.0).contains(&p)));
    assert!(peaks.iter().any(|&p| p > 0.25), "sine fixture must show audible peak");
}

#[test]
fn invalid_corrupt_and_missing_files_fail_closed() {
    let err = decode_reference_pcm_sha256(Path::new(&fixture("fixture-corrupt-invalid.flac")))
        .expect_err("corrupt flac must fail closed");
    assert!(
        matches!(err.code.as_str(), "CORRUPT_SOURCE" | "UNSUPPORTED_FORMAT"),
        "unexpected error code: {}",
        err.code
    );

    let missing = decode_reference_pcm_sha256(Path::new(r"G:\does-not-exist-not-m02.flac"))
        .expect_err("missing file must fail closed");
    assert_eq!(missing.code, "SOURCE_IO");
}

#[test]
fn real_wasapi_playback_seek_transitions_telemetry_and_exclusive_probe() {
    let ended_events = Arc::new(Mutex::new(Vec::<(u64, String)>::new()));
    let ended_clone = Arc::clone(&ended_events);
    let telemetry_count = Arc::new(AtomicUsize::new(0));
    let telemetry_max_peak = Arc::new(Mutex::new(0.0f64));
    let tc = Arc::clone(&telemetry_count);
    let tp = Arc::clone(&telemetry_max_peak);

    let mut engine = PlaybackEngine::spawn(
        Some(Arc::new(move |ev| {
            if let PlaybackEvent::TrackEnded {
                generation,
                track_path,
                ..
            } = ev
            {
                ended_clone.lock().unwrap().push((generation, track_path));
            }
        })),
        Some(Arc::new(move |frame| {
            assert_eq!(frame.spectrum.len(), 32);
            tc.fetch_add(1, Ordering::Relaxed);
            let mut max_p = tp.lock().unwrap();
            if frame.peak > *max_p {
                *max_p = frame.peak;
            }
        })),
    )
    .expect("spawn PlaybackEngine");

    let devices = engine.list_devices().expect("enumerate WASAPI endpoints");
    println!("WASAPI_ACTIVE_DEVICES={}", devices.len());
    for d in &devices {
        println!("  device: default={} name={}", d.is_default, d.name);
    }
    if devices.is_empty() {
        println!("WASAPI_NO_ACTIVE_RENDER_ENDPOINTS: skipping live render assertions");
        engine.shutdown();
        return;
    }

    // Keep volume gentle during automated verification while still exercising non-zero signal
    engine.set_volume(0.15, false).expect("set volume");

    let queue = vec![
        fixture("fixture-wav-16-44100.wav"),
        fixture("fixture-flac-16-44100.flac"),
        fixture("fixture-flac-24-96000.flac"),
        fixture("fixture-flac-24-192000.flac"),
        fixture("fixture-alac-16-44100.m4a"),
    ];

    // 1. Play WAV 16/44.1 in Shared mode
    let snap = engine
        .load_queue(queue.clone(), 0, true)
        .expect("load & play WAV");
    assert_eq!(snap.state, PlaybackState::Playing);
    assert_eq!(snap.output_info.as_ref().unwrap().mode, "shared");
    thread::sleep(Duration::from_millis(350));
    let snap2 = engine.snapshot().expect("snapshot after play");
    assert!(
        snap2.position_seconds > 0.10,
        "expected WAV position to advance, got {}",
        snap2.position_seconds
    );

    // 2. Pause & verify freeze
    let paused = engine.pause().expect("pause");
    assert_eq!(paused.state, PlaybackState::Paused);
    let pos_at_pause = paused.position_seconds;
    thread::sleep(Duration::from_millis(150));
    let still_paused = engine.snapshot().expect("snapshot paused");
    assert!((still_paused.position_seconds - pos_at_pause).abs() < 0.05);

    // 3. Seek while paused then resume
    let seeked = engine.seek(1.5).expect("seek to 1.5s");
    assert!((seeked.position_seconds - 1.5).abs() < 0.1);
    let resumed = engine.resume().expect("resume");
    assert_eq!(resumed.state, PlaybackState::Playing);
    thread::sleep(Duration::from_millis(250));
    let after_resume = engine.snapshot().expect("snapshot resumed");
    assert!(
        after_resume.position_seconds > 1.6,
        "expected resumed position > 1.6, got {}",
        after_resume.position_seconds
    );

    // 4. End-of-track auto-advance from WAV (index 0) -> FLAC 16/44.1 (index 1)
    engine.seek(3.75).expect("seek near EOF");
    thread::sleep(Duration::from_millis(550));
    let after_eof = engine.snapshot().expect("snapshot after EOF");
    assert_eq!(after_eof.queue_index, Some(1), "should auto-advance to FLAC 16/44.1");
    assert_eq!(after_eof.state, PlaybackState::Playing);
    assert!(
        !ended_events.lock().unwrap().is_empty(),
        "TrackEnded event must fire"
    );

    // 5. Next -> FLAC 24/96, Next -> FLAC 24/192, Next -> ALAC 16/44.1
    let flac96 = engine.next().expect("next -> FLAC 24/96");
    assert_eq!(flac96.track_info.as_ref().unwrap().sample_rate_hz, 96_000);
    thread::sleep(Duration::from_millis(200));
    assert!(engine.snapshot().unwrap().position_seconds > 0.05);

    let flac192 = engine.next().expect("next -> FLAC 24/192");
    assert_eq!(flac192.track_info.as_ref().unwrap().sample_rate_hz, 192_000);
    thread::sleep(Duration::from_millis(200));
    assert!(engine.snapshot().unwrap().position_seconds > 0.05);

    let alac = engine.next().expect("next -> ALAC");
    assert_eq!(alac.track_info.as_ref().unwrap().codec, "ALAC");
    thread::sleep(Duration::from_millis(250));
    assert!(engine.snapshot().unwrap().position_seconds > 0.05);

    // 6. Previous -> FLAC 24/192
    let prev = engine.previous().expect("previous -> FLAC 24/192");
    assert_eq!(prev.queue_index, Some(3));

    // 7. WASAPI Exclusive with fallback=true probe on FLAC 16/44.1
    engine.load_queue(queue.clone(), 1, false).expect("load FLAC 16/44.1");
    let excl = engine
        .set_output_config(OutputMode::Exclusive, None, true, false)
        .expect("set exclusive+fallback");
    assert_eq!(excl.requested_mode, OutputMode::Exclusive);
    let excl_play = engine.play().expect("play exclusive or fallback");
    let out_info = excl_play.output_info.as_ref().unwrap();
    println!(
        "WASAPI_EXCLUSIVE_PROBE: actual_mode={} fallback_reason={:?} device={}",
        out_info.mode, out_info.fallback_reason, out_info.device_id
    );
    thread::sleep(Duration::from_millis(200));
    let _ = engine.stop();

    // 8. Verify real native Rust audio telemetry (non-zero peak & frames received)
    let frames = telemetry_count.load(Ordering::Relaxed);
    let max_peak = *telemetry_max_peak.lock().unwrap();
    println!("NATIVE_TELEMETRY: frames={} max_peak={:.4}", frames, max_peak);
    assert!(frames >= 3, "expected live native telemetry frames, got {frames}");
    assert!(max_peak > 0.003, "expected non-zero real audio signal peak at 0.15 vol, got {max_peak}");

    // 9. Corrupt file through controller fails cleanly without crashing engine
    let bad_res = engine.load_queue(vec![fixture("fixture-corrupt-invalid.flac")], 0, true);
    assert!(bad_res.is_err());
    assert!(engine.is_alive(), "engine thread must stay alive after corrupt file error");

    engine.shutdown();
    assert!(!engine.is_alive());
}

#[test]
fn benchmark_native_audio_latency_ipc_overhead_and_telemetry_on_vs_off() {
    use std::time::Instant;

    let flac96 = fixture("fixture-flac-24-96000.flac");
    let flac16 = fixture("fixture-flac-16-44100.flac");

    // 1. Open + first decode + WASAPI start latency (3 trials)
    let mut open_play_ms = Vec::new();
    let telemetry_frames = Arc::new(AtomicUsize::new(0));
    let tf = Arc::clone(&telemetry_frames);
    let mut engine = PlaybackEngine::spawn(
        None,
        Some(Arc::new(move |frame| {
            // Simulate exact JSON IPC serialization overhead per telemetry frame
            let json = serde_json::to_string(&frame).unwrap();
            let _: not_windows_audio::TelemetryFrame = serde_json::from_str(&json).unwrap();
            tf.fetch_add(1, Ordering::Relaxed);
        })),
    )
    .expect("spawn engine");

    let devices = engine.list_devices().expect("list devices");
    if devices.is_empty() {
        engine.shutdown();
        return;
    }
    engine.set_volume(0.10, false).expect("set vol");

    for _ in 0..3 {
        let t0 = Instant::now();
        engine.load_queue(vec![flac16.clone()], 0, true).expect("load+play");
        open_play_ms.push(t0.elapsed().as_secs_f64() * 1000.0);
        let _ = engine.stop();
    }

    // 2. IPC serde roundtrip micro-benchmark (1,000 snapshots)
    let snap = engine.load_queue(vec![flac96.clone()], 0, true).expect("load 24/96");
    let t_ipc = Instant::now();
    for _ in 0..1000 {
        let s = serde_json::to_string(&snap).unwrap();
        let _: not_windows_audio::PlaybackSnapshot = serde_json::from_str(&s).unwrap();
    }
    let ipc_roundtrip_us = (t_ipc.elapsed().as_secs_f64() * 1_000_000.0) / 1000.0;

    // 3. Playback with Telemetry ON (15 Hz) for 1.5s
    telemetry_frames.store(0, Ordering::Relaxed);
    engine.set_telemetry_enabled(true).expect("telemetry on");
    let t_on_wall = Instant::now();
    thread::sleep(Duration::from_millis(1500));
    let frames_on = telemetry_frames.load(Ordering::Relaxed);
    let wall_on = t_on_wall.elapsed().as_secs_f64();

    // 4. Playback with Telemetry OFF (0 Hz) for 1.5s
    engine.set_telemetry_enabled(false).expect("telemetry off");
    thread::sleep(Duration::from_millis(100));
    telemetry_frames.store(0, Ordering::Relaxed);
    let t_off_wall = Instant::now();
    thread::sleep(Duration::from_millis(1500));
    let frames_off = telemetry_frames.load(Ordering::Relaxed);
    let wall_off = t_off_wall.elapsed().as_secs_f64();

    let _ = engine.stop();
    engine.shutdown();

    let avg_start_ms: f64 = open_play_ms.iter().sum::<f64>() / open_play_ms.len() as f64;
    println!(
        "AUDIO_BENCH_RESULT: open_to_wasapi_play_avg_ms={:.2} ipc_serde_roundtrip_us={:.2} telemetry_on_frames={} ({:.1} Hz) telemetry_off_frames={} ({:.1} Hz)",
        avg_start_ms,
        ipc_roundtrip_us,
        frames_on,
        frames_on as f64 / wall_on,
        frames_off,
        frames_off as f64 / wall_off
    );
    assert!(avg_start_ms < 500.0, "native open->play latency too high: {avg_start_ms}ms");
    assert!(frames_on >= 10, "expected >=10 frames with telemetry ON, got {frames_on}");
    assert_eq!(frames_off, 0, "expected 0 telemetry frames when telemetry OFF");
}
