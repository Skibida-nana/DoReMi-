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
    EqSlotId, OutputMode, PlaybackEngine, PlaybackEvent, PlaybackState, RepeatMode,
    SleepTimerMode, TelemetryFrame, TransportQueueItem, builtin_eq_presets,
};

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .canonicalize()
        .expect("repo root")
}

fn clean_win_path(p: PathBuf) -> String {
    let raw = p.to_string_lossy().into_owned();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn m02_fixture(name: &str) -> String {
    clean_win_path(repo_root().join("qa/fixtures/not-2.0-m02-audio").join(name))
}

fn m03_fixture(name: &str) -> String {
    clean_win_path(repo_root().join("qa/fixtures/not-2.0-m03-codecs").join(name))
}

#[test]
fn all_7_codecs_wasapi_fallback_dsp_quick_eq_ab_signal_path_and_silence_telemetry() {
    let frames_collected = Arc::new(Mutex::new(Vec::<TelemetryFrame>::new()));
    let fc = Arc::clone(&frames_collected);
    let sleep_triggered = Arc::new(AtomicUsize::new(0));
    let st = Arc::clone(&sleep_triggered);

    let mut engine = PlaybackEngine::spawn(
        Some(Arc::new(move |ev| {
            if matches!(ev, PlaybackEvent::SleepTimerTriggered { .. }) {
                st.fetch_add(1, Ordering::SeqCst);
            }
        })),
        Some(Arc::new(move |frame| {
            assert_eq!(frame.spectrum.len(), 32);
            assert_eq!(frame.spectrum_64.len(), 64);
            assert_eq!(frame.live_waveform.len(), 24);
            fc.lock().unwrap().push(frame);
        })),
    )
    .expect("spawn engine");

    let devices = engine.list_devices().expect("list WASAPI devices");
    if devices.is_empty() {
        engine.shutdown();
        return;
    }

    // Verify endpoint mix format reporting
    let default_dev = devices.iter().find(|d| d.is_default).unwrap_or(&devices[0]);
    assert!(default_dev.mix_sample_rate_hz.unwrap_or(0) >= 44_100);
    assert!(default_dev.mix_channels.unwrap_or(0) >= 1);

    // 1. Unity bypass Signal Path honesty check (volume=1.0, EQ=off, ReplayGain=off => true unity bypass)
    // Wait: keep silence fixture at volume 1.0 first to test unity DSP bypass AND strict zero-silence telemetry!
    engine.set_volume(1.0, false).expect("vol 1.0");
    let silence_item = TransportQueueItem {
        track_id: "track-silence-001".into(),
        path: m03_fixture("silence-16-44100-stereo.wav"),
        title: Some("Silence Test".into()),
        artist: Some("NỐT QA".into()),
        album: None,
        artwork_url: None,
    };
    let snap_silence = engine
        .load_transport_queue(vec![silence_item], 0, true, Some(10))
        .expect("play silence");
    assert_eq!(snap_silence.last_request_id, 10);
    assert_eq!(snap_silence.track_id.as_deref(), Some("track-silence-001"));

    // Out-of-order stale request_id (< 10) must be rejected fail-closed!
    let stale_err = engine
        .seek_with_request(0.2, Some(5))
        .expect_err("stale request_id must fail");
    assert_eq!(stale_err.code, "STALE_REQUEST");

    thread::sleep(Duration::from_millis(260));
    let silence_snap_live = engine.snapshot().expect("silence live snap");
    let sp = silence_snap_live
        .signal_path
        .as_ref()
        .expect("signal path present");
    assert!(!sp.hardware_bit_perfect_verified);
    assert!(sp.dsp_stage.bypassed, "Volume 1.0 + flat EQ off must be true unity DSP bypass");
    assert_eq!(sp.source_stage.codec, "WAV_PCM");
    assert_eq!(sp.output_stage.actual_mode, "shared");

    // Verify silence produces STRICT 0.0 across peak, rms, 64-band FFT spectrum, and 24-bar live waveform!
    {
        let frames = frames_collected.lock().unwrap();
        let silence_frames: Vec<_> = frames
            .iter()
            .filter(|f| f.track_id.as_deref() == Some("track-silence-001"))
            .collect();
        assert!(
            !silence_frames.is_empty(),
            "expected telemetry frames during silence playback"
        );
        for f in silence_frames {
            assert_eq!(f.peak, 0.0, "silence peak must be 0.0");
            assert_eq!(f.rms, 0.0, "silence rms must be 0.0");
            assert!(
                f.spectrum_64.iter().all(|&b| b == 0.0),
                "silence 64-band FFT must have zero fake bars"
            );
            assert!(
                f.live_waveform.iter().all(|&b| b == 0.0),
                "silence live waveform must settle to 0.0"
            );
        }
    }

    // 2. Gentle volume (0.12) + Play ALL 7 Codec Families live through WASAPI
    engine.set_volume(0.12, false).expect("gentle volume");
    let seven_codecs_queue = vec![
        m02_fixture("fixture-flac-16-44100.flac"),
        m02_fixture("fixture-alac-16-44100.m4a"),
        m03_fixture("wav-f32-48000-stereo.wav"),
        m03_fixture("mp3-vbr2-48000-stereo.mp3"),
        m03_fixture("aac-lc-256k-44100-stereo.m4a"),
        m03_fixture("vorbis-q6-44100-stereo.ogg"),
        m03_fixture("opus-128k-48000-stereo.opus"),
    ];
    let expected_names = ["FLAC", "ALAC", "WAV_PCM", "MP3", "AAC", "VORBIS", "OPUS"];
    engine
        .load_queue(seven_codecs_queue, 0, true)
        .expect("load 7-codec queue");

    for (idx, expected_codec) in expected_names.iter().enumerate() {
        if idx > 0 {
            engine.next().expect("advance to next codec");
        }
        thread::sleep(Duration::from_millis(140));
        let s = engine.snapshot().expect("codec snapshot");
        assert_eq!(s.state, PlaybackState::Playing);
        assert_eq!(
            s.track_info.as_ref().unwrap().codec,
            *expected_codec,
            "codec mismatch at queue index {idx}"
        );
        assert!(
            s.position_seconds > 0.02,
            "{expected_codec} did not advance WASAPI clock"
        );
    }

    // 3. Quick EQ Slot A/B, Presets, ReplayGain, Fade & Persistence Across Volume / Track Switch
    assert!(builtin_eq_presets().len() >= 7);
    frames_collected.lock().unwrap().clear();

    engine
        .load_queue(
            vec![
                m03_fixture("eq-dual-tone-100hz-8khz-48000.wav"),
                m03_fixture("opus-128k-48000-stereo.opus"),
            ],
            0,
            true,
        )
        .expect("load dual-tone EQ fixture");

    engine.set_eq_enabled(true).expect("enable EQ");
    engine.set_active_eq_slot(EqSlotId::A).expect("slot A");
    let slot_a_snap = engine.apply_eq_preset("bass-boost").expect("bass-boost");
    assert!(!slot_a_snap.dsp_bypassed);
    assert_eq!(
        slot_a_snap.dsp_state.slot_a.active_preset_id.as_deref(),
        Some("bass-boost")
    );

    engine.set_active_eq_slot(EqSlotId::B).expect("slot B");
    let slot_b_snap = engine.apply_eq_preset("treble-air").expect("treble-air");
    assert_eq!(slot_b_snap.dsp_state.active_slot, EqSlotId::B);
    assert_eq!(
        slot_b_snap.dsp_state.slot_b.active_preset_id.as_deref(),
        Some("treble-air")
    );

    // Changing volume & ReplayGain & Fade must NOT erase active EQ Slot B!
    engine.set_volume(0.14, false).expect("change vol with EQ on");
    engine
        .set_replay_gain("track", true, Some(-3.5), Some(0.95), None, None)
        .expect("set replaygain");
    engine.set_fade_seconds(0.5).expect("set fade 0.5s");

    // Switching to next track must ALSO preserve active EQ Slot B & ReplayGain!
    let after_next_dsp = engine.next().expect("next track preserves DSP");
    assert!(after_next_dsp.dsp_state.eq_enabled);
    assert_eq!(after_next_dsp.dsp_state.active_slot, EqSlotId::B);
    assert_eq!(after_next_dsp.dsp_state.replay_gain_mode, "track");
    assert!(!after_next_dsp.dsp_bypassed);

    thread::sleep(Duration::from_millis(220));
    {
        let frames = frames_collected.lock().unwrap();
        assert!(
            frames.iter().any(|f| f.spectrum_64.iter().any(|&b| b > 0.01)),
            "expected real non-zero 64-band FFT spectrum on audible track"
        );
        assert!(
            frames.iter().any(|f| f.live_waveform.iter().any(|&b| b > 0.01)),
            "expected real non-zero 24-bar live waveform on audible track"
        );
    }

    // 4. WASAPI Exclusive Unsupported Sample Rate (22,050 Hz mono MP3) -> Safe Fallback to Shared!
    engine.set_eq_enabled(false).expect("disable eq");
    engine
        .set_replay_gain("off", true, None, None, None, None)
        .expect("disable rg");
    engine.set_fade_seconds(0.0).expect("disable fade");
    engine
        .load_queue(vec![m03_fixture("mp3-mono-22050.mp3")], 0, false)
        .expect("load 22.05k mono mp3");
    engine
        .set_output_config(OutputMode::Exclusive, None, true, false)
        .expect("exclusive with fallback=true");
    let fb_snap = engine.play().expect("play 22.05k with fallback");
    let fb_out = fb_snap.output_info.as_ref().unwrap();
    if fb_out.mode == "shared" {
        assert!(
            fb_out.fallback_reason.is_some(),
            "fallback to shared must record honest fallback_reason"
        );
    }
    engine.stop().expect("stop");

    // Non-existent device ID fails closed without crashing engine
    engine
        .set_output_config(
            OutputMode::Shared,
            Some("{0.0.0.00000000}.{deadbeef-0000-0000-0000-000000000000}".into()),
            false,
            false,
        )
        .expect("set invalid device");
    engine
        .load_queue(vec![m02_fixture("fixture-wav-16-44100.wav")], 0, false)
        .expect("load wav");
    let bad_dev = engine.play();
    assert!(bad_dev.is_err(), "nonexistent device must return error");
    assert!(engine.is_alive(), "engine must remain alive after device error");

    // Restore default Shared output and verify Duration Sleep Timer (1s)
    engine
        .set_output_config(OutputMode::Shared, None, true, false)
        .expect("restore default shared");
    engine.play().expect("play for sleep timer");
    engine
        .set_sleep_timer(SleepTimerMode::Duration, Some(1))
        .expect("set 1s sleep timer");
    thread::sleep(Duration::from_millis(1250));
    let post_sleep = engine.snapshot().expect("post-sleep snapshot");
    assert_eq!(post_sleep.state, PlaybackState::Paused);
    assert_eq!(post_sleep.sleep_timer.mode, SleepTimerMode::Off);
    assert!(sleep_triggered.load(Ordering::SeqCst) >= 1);

    engine.shutdown();
}

#[test]
fn stress_120_rapid_playback_seek_transition_eq_and_telemetry_toggle_operations() {
    let telemetry_frames = Arc::new(AtomicUsize::new(0));
    let tf = Arc::clone(&telemetry_frames);

    let mut engine = PlaybackEngine::spawn(
        None,
        Some(Arc::new(move |_frame| {
            tf.fetch_add(1, Ordering::Relaxed);
        })),
    )
    .expect("spawn stress engine");

    let devices = engine.list_devices().unwrap_or_default();
    if devices.is_empty() {
        engine.shutdown();
        return;
    }

    engine.set_volume(0.08, false).expect("quiet stress vol");
    engine
        .set_repeat_mode(RepeatMode::All)
        .expect("repeat all for wrap stress");

    let queue = vec![
        m02_fixture("fixture-flac-16-44100.flac"),
        m03_fixture("mp3-cbr320-44100-stereo.mp3"),
        m03_fixture("aac-lc-256k-44100-stereo.m4a"),
        m03_fixture("vorbis-q6-44100-stereo.ogg"),
        m03_fixture("opus-128k-48000-stereo.opus"),
    ];
    engine
        .load_queue(queue, 0, true)
        .expect("load stress queue");

    let mut req_id: u64 = 100;
    let mut prev_gen: u64 = 0;

    // Execute 120 rapid mixed operations (>= 100 required by M03-R03 & M03-R12)
    for step in 0..120u64 {
        req_id += 1;
        match step % 6 {
            0 => {
                let target_sec = ((step % 15) as f64) * 0.1;
                let s = engine
                    .seek_with_request(target_sec, Some(req_id))
                    .expect("stress seek");
                assert_eq!(s.last_request_id, req_id);
                assert!(s.generation >= prev_gen);
                prev_gen = s.generation;
            }
            1 => {
                let s = engine
                    .next_with_request(Some(req_id))
                    .expect("stress next");
                assert!(s.generation > prev_gen, "next must bump generation");
                prev_gen = s.generation;
            }
            2 => {
                let s = engine.pause_with_request(Some(req_id)).expect("stress pause");
                assert_eq!(s.state, PlaybackState::Paused);
                let r = engine
                    .resume_with_request(Some(req_id + 1))
                    .expect("stress resume");
                req_id += 1;
                assert_eq!(r.state, PlaybackState::Playing);
            }
            3 => {
                let slot = if (step / 6).is_multiple_of(2) {
                    EqSlotId::A
                } else {
                    EqSlotId::B
                };
                engine.set_eq_enabled(true).expect("stress eq on");
                engine.set_active_eq_slot(slot).expect("stress slot toggle");
            }
            4 => {
                // Rapid telemetry ON/OFF toggle (100+ subscription lifecycle check)
                let on = (step / 6).is_multiple_of(2);
                engine
                    .set_telemetry_enabled(on)
                    .expect("stress telemetry toggle");
            }
            _ => {
                let s = engine
                    .previous_with_request(Some(req_id))
                    .expect("stress previous");
                assert!(s.generation >= prev_gen);
                prev_gen = s.generation;
            }
        }
    }

    // Verify telemetry OFF strictly emits 0 frames
    engine
        .set_telemetry_enabled(false)
        .expect("telemetry strict off");
    thread::sleep(Duration::from_millis(80));
    let count_before = telemetry_frames.load(Ordering::Acquire);
    thread::sleep(Duration::from_millis(220));
    let count_after = telemetry_frames.load(Ordering::Acquire);
    assert_eq!(
        count_before, count_after,
        "telemetry OFF must emit 0 frames"
    );

    let final_snap = engine.snapshot().expect("final stress snapshot");
    assert_eq!(final_snap.state, PlaybackState::Playing);
    assert!(engine.is_alive());

    engine.shutdown();
    assert!(!engine.is_alive());
}
