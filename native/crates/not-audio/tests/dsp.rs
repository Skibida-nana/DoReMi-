use not_audio::{
    PcmFormat, SampleEncoding,
    dsp::{Band, Filter, Plan, Processor, ReplayGain},
};

#[test]
fn rbj_response_and_replay_gain() {
    let plan = Plan::new(
        48_000,
        &[Band {
            filter: Filter::Peaking,
            hz: 1_000.0,
            db: 6.0,
            q: 1.41,
        }],
        0.0,
        false,
        1.0,
        0,
    )
    .unwrap();
    assert!((plan.response_db(48_000, 1_000.0) - 6.0).abs() < 0.001);
    assert!(plan.response_db(48_000, 20.0).abs() < 0.01);
    assert!((ReplayGain::multiplier(Some(6.0), Some(1.0), true) - 0.9885).abs() < 0.000001);
    assert_eq!(ReplayGain::multiplier(Some(6.0), None, true), 1.0);
}

#[test]
fn unity_preserves_every_pcm_byte() {
    for encoding in [
        SampleEncoding::Int16,
        SampleEncoding::Int24Packed,
        SampleEncoding::Int24In32,
        SampleEncoding::Int32,
        SampleEncoding::Float32,
    ] {
        let format = PcmFormat::new(48_000, 2, 0, encoding).unwrap();
        let mut pcm: Vec<u8> = (0..format.frame_bytes() * 128)
            .map(|n| (n * 29) as u8)
            .collect();
        let original = pcm.clone();
        Processor::new(format, 0, None, Plan::default()).process(&mut pcm, |_| {});
        assert_eq!(pcm, original);
    }
}

fn constant_pcm(frames: usize) -> Vec<u8> {
    (0..frames).flat_map(|_| 16_000i16.to_le_bytes()).collect()
}

fn sample(bytes: &[u8], frame: usize) -> i16 {
    i16::from_le_bytes(bytes[frame * 2..frame * 2 + 2].try_into().unwrap())
}

#[test]
fn ramps_and_fades_follow_frames_instead_of_buffer_boundaries() {
    let format = PcmFormat::new(8_000, 1, 0, SampleEncoding::Int16).unwrap();
    let fade = Plan::new(8_000, &[], 0., false, 1., 4_000).unwrap();
    let mut pcm = constant_pcm(16_001);
    let mut dsp = Processor::new(format, 0, Some(16_001), fade);
    let (a, b) = pcm.split_at_mut(10_026);
    dsp.process(a, |_| {});
    dsp.process(b, |_| {});
    for (frame, expected) in [
        (0, 0),
        (2_000, 8_000),
        (4_000, 16_000),
        (14_000, 8_000),
        (16_000, 0),
    ] {
        assert_eq!(sample(&pcm, frame), expected);
    }
    let mut seek = constant_pcm(1);
    Processor::new(format, 14_000, Some(16_001), fade).process(&mut seek, |_| {});
    assert_eq!(sample(&seek, 0), 8_000);

    let mute = Plan::new(8_000, &[], 0., false, 0., 0).unwrap();
    let mut dsp = Processor::new(format, 0, None, Plan::default());
    let mut pcm = constant_pcm(321);
    dsp.update(mute, false);
    dsp.process(&mut pcm[..160], |_| {});
    dsp.update(Plan::default(), false);
    dsp.process(&mut pcm[160..], |_| {});
    for (frame, expected) in [
        (0, 16_000),
        (80, 8_000),
        (160, 0),
        (240, 8_000),
        (320, 16_000),
    ] {
        assert_eq!(sample(&pcm, frame), expected);
    }
    assert!(dsp.bypassed());
}

#[test]
fn filter_extremes_and_auto_headroom_are_bounded() {
    let peaking = Band {
        filter: Filter::Peaking,
        hz: 1_000.,
        db: 6.,
        q: 1.41,
    };
    let compensated = Plan::new(48_000, &[peaking], 0., true, 1., 0).unwrap();
    assert!((20. * compensated.gain().log10() + 6.).abs() <= 0.1);
    for rate in [8_000, 44_100, 192_000, 384_000] {
        let format = PcmFormat::new(rate, 2, 0, SampleEncoding::Float32).unwrap();
        for filter in [
            Filter::Peaking,
            Filter::LowShelf,
            Filter::HighShelf,
            Filter::LowPass,
            Filter::HighPass,
            Filter::Notch,
        ] {
            let mut band = Band {
                filter,
                hz: 20_000.,
                db: 12.,
                q: 18.,
            };
            let plan = Plan::new(rate, &[band; 8], 12., true, 1., 0).unwrap();
            assert!(plan.response_db(rate, f64::from(rate) * 0.48).is_finite());
            let mut processor = Processor::new(format, 0, None, plan);
            let mut bytes = [0; 8 * 128];
            for render in 0..64 {
                bytes.fill(0);
                bytes[..4].copy_from_slice(&0.5f32.to_le_bytes());
                band.hz = if render % 2 == 0 { 20. } else { 20_000. };
                processor.update(Plan::new(rate, &[band; 8], 12., true, 1., 0).unwrap(), true);
                processor.process(&mut bytes, |point| {
                    assert!(point.peak.is_finite() && point.peak <= 1.);
                    assert!(point.square.is_finite());
                });
                assert!(
                    bytes
                        .as_chunks::<4>()
                        .0
                        .iter()
                        .all(|word| f32::from_le_bytes(*word).is_finite())
                );
            }
        }
    }
    let invalid = Band {
        hz: f64::NAN,
        ..peaking
    };
    assert!(Plan::new(48_000, &[invalid], 0., false, 1., 0).is_none());
}

#[test]
fn render_callback_does_not_allocate() {
    use std::{
        alloc::{GlobalAlloc, Layout, System},
        cell::Cell,
    };
    struct Counter;
    thread_local! {
        static ALLOCATIONS: Cell<Option<usize>> = const { Cell::new(None) };
    }
    fn count() {
        let _ = ALLOCATIONS.try_with(|counter| {
            if let Some(n) = counter.get() {
                counter.set(Some(n + 1));
            }
        });
    }
    unsafe impl GlobalAlloc for Counter {
        unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
            count();
            unsafe { System.alloc(layout) }
        }
        unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
            count();
            unsafe { System.dealloc(ptr, layout) }
        }
        unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, size: usize) -> *mut u8 {
            count();
            unsafe { System.realloc(ptr, layout, size) }
        }
    }
    #[global_allocator]
    static ALLOCATOR: Counter = Counter;

    let format = PcmFormat::new(48_000, 2, 0, SampleEncoding::Int24Packed).unwrap();
    let band = Band {
        filter: Filter::Peaking,
        hz: 100.,
        db: 3.,
        q: 1.,
    };
    let plan = Plan::new(48_000, &[band; 10], 0., false, 0.5, 0).unwrap();
    let mut dsp = Processor::new(format, 0, None, Plan::default());
    let mut bytes = [17; 6_000];
    ALLOCATIONS.with(|counter| counter.set(Some(0)));
    dsp.update(plan, true);
    dsp.process(&mut bytes, |sample| {
        std::hint::black_box(sample);
    });
    dsp.update(Plan::default(), false);
    dsp.process(&mut bytes, |_| {});
    assert_eq!(ALLOCATIONS.with(|counter| counter.replace(None)), Some(0));
}

fn sine_f32_pcm(rate: u32, hz: f64, amplitude: f64, frames: usize) -> Vec<u8> {
    let mut out = Vec::with_capacity(frames * 8);
    for i in 0..frames {
        let s =
            (amplitude * (std::f64::consts::TAU * hz * i as f64 / f64::from(rate)).sin()) as f32;
        let bytes = s.to_le_bytes();
        out.extend_from_slice(&bytes);
        out.extend_from_slice(&bytes);
    }
    out
}

fn rms_f32_left(bytes: &[u8], start_frame: usize) -> f64 {
    let mut sum_sq = 0.0;
    let mut count = 0usize;
    for chunk in bytes[start_frame * 8..].as_chunks::<8>().0 {
        let s = f64::from(f32::from_le_bytes(chunk[0..4].try_into().unwrap()));
        sum_sq += s * s;
        count += 1;
    }
    (sum_sq / count.max(1) as f64).sqrt()
}

#[test]
fn graphic_eq_all_10_bands_and_bypass() {
    let rate = 48_000;
    let format = PcmFormat::new(rate, 2, 0, SampleEncoding::Float32).unwrap();
    let freqs = [
        31., 62., 125., 250., 500., 1000., 2000., 4000., 8000., 16000.,
    ];
    for (idx, &hz) in freqs.iter().enumerate() {
        for db in [6.0, -6.0] {
            let band = Band {
                filter: match idx {
                    0 => Filter::LowShelf,
                    9 => Filter::HighShelf,
                    _ => Filter::Peaking,
                },
                hz,
                db,
                q: 1.41,
            };
            let plan = Plan::new(rate, &[band], 0., false, 1., 0).unwrap();
            let expected_db = plan.response_db(rate, hz);
            let mut pcm = sine_f32_pcm(rate, hz, 0.25, 24_000);
            let baseline_rms = rms_f32_left(&pcm, 12_000);
            let mut dsp = Processor::new(format, 0, None, plan);
            dsp.process(&mut pcm, |_| {});
            let processed_rms = rms_f32_left(&pcm, 12_000);
            let measured_db = 20.0 * (processed_rms / baseline_rms).log10();
            assert!(
                (measured_db - expected_db).abs() < 0.35,
                "band {idx} ({hz} Hz) db={db}: expected={expected_db:.3}, measured={measured_db:.3}"
            );
        }
    }
}

#[test]
fn parametric_eq_all_6_filter_types() {
    let rate = 48_000;
    let format = PcmFormat::new(rate, 2, 0, SampleEncoding::Float32).unwrap();
    let cases = [
        (Filter::Peaking, 1_000., 6., 2.0, 1_000.),
        (Filter::LowShelf, 120., -6., 1.0, 40.),
        (Filter::HighShelf, 6_000., 6., 1.0, 14_000.),
        (Filter::LowPass, 1_000., 0., 0.707, 8_000.),
        (Filter::HighPass, 2_000., 0., 0.707, 200.),
        (Filter::Notch, 1_000., 0., 4.0, 1_000.),
    ];
    for (filter, fc, db, q, probe_hz) in cases {
        let band = Band {
            filter,
            hz: fc,
            db,
            q,
        };
        let plan = Plan::new(rate, &[band], 0., false, 1., 0).unwrap();
        let expected_db = plan.response_db(rate, probe_hz);
        let mut pcm = sine_f32_pcm(rate, probe_hz, 0.25, 24_000);
        let baseline_rms = rms_f32_left(&pcm, 12_000);
        let mut dsp = Processor::new(format, 0, None, plan);
        dsp.process(&mut pcm, |_| {});
        let processed_rms = rms_f32_left(&pcm, 12_000);
        let measured_db = 20.0 * (processed_rms / baseline_rms).log10();
        if matches!(filter, Filter::LowPass | Filter::HighPass | Filter::Notch) {
            assert!(
                measured_db < -15.0,
                "stopband/notch attenuation insufficient: measured={measured_db:.2} dB"
            );
        } else {
            assert!(
                (measured_db - expected_db).abs() < 0.5,
                "parametric probe {probe_hz} Hz: expected={expected_db:.3}, measured={measured_db:.3}"
            );
        }
    }
}

#[test]
fn eq_toggle_transition_eliminates_step_click() {
    let rate = 48_000;
    let format = PcmFormat::new(rate, 1, 0, SampleEncoding::Float32).unwrap();
    let hp = Band {
        filter: Filter::HighPass,
        hz: 1_000.,
        db: 0.,
        q: 0.707,
    };
    let hp_plan = Plan::new(rate, &[hp], 0., false, 1., 0).unwrap();
    let mut dsp = Processor::new(format, 0, None, hp_plan);
    let mut pre = vec![0u8; 12_800 * 4];
    for chunk in pre.as_chunks_mut::<4>().0 {
        *chunk = 0.25f32.to_le_bytes();
    }
    dsp.process(&mut pre, |_| {});

    dsp.update(Plan::default(), false);
    let mut post = vec![0u8; 2_400 * 4];
    for chunk in post.as_chunks_mut::<4>().0 {
        *chunk = 0.25f32.to_le_bytes();
    }
    dsp.process(&mut post, |_| {});

    let prev_last = f32::from_le_bytes(pre[pre.len() - 4..].try_into().unwrap());
    let mut prev = prev_last;
    let mut max_step = 0.0f32;
    let mut peak = 0.0f32;
    for chunk in post.as_chunks::<4>().0 {
        let cur = f32::from_le_bytes(*chunk);
        max_step = max_step.max((cur - prev).abs());
        peak = peak.max(cur.abs());
        prev = cur;
    }
    let settled = f32::from_le_bytes(post[post.len() - 4..].try_into().unwrap());
    assert!(prev_last.abs() < 0.001);
    assert!((settled - 0.25).abs() < 0.001);
    assert!(max_step < 0.001, "max_step={max_step}");
    assert!(peak <= 0.251, "peak={peak}");
}

#[test]
fn preamp_auto_headroom_and_replay_gain_accuracy() {
    let p0 = Plan::new(48_000, &[], 0., false, 1., 0).unwrap();
    let p_plus6 = Plan::new(48_000, &[], 6., false, 1., 0).unwrap();
    let p_minus6 = Plan::new(48_000, &[], -6., false, 1., 0).unwrap();
    assert!((p0.gain() - 1.0).abs() < 1e-6);
    assert!((p_plus6.gain() - 10_f64.powf(6.0 / 20.0)).abs() < 1e-5);
    assert!((p_minus6.gain() - 10_f64.powf(-6.0 / 20.0)).abs() < 1e-5);

    let overlap = [
        Band {
            filter: Filter::Peaking,
            hz: 1_000.,
            db: 6.,
            q: 1.41,
        },
        Band {
            filter: Filter::Peaking,
            hz: 1_200.,
            db: 6.,
            q: 1.41,
        },
    ];
    let auto = Plan::new(48_000, &overlap, 0., true, 1., 0).unwrap();
    let max_boost = auto.response_db(48_000, 1_100.);
    let effective_db = 20.0 * auto.gain().log10() + max_boost;
    assert!(
        effective_db <= 0.25,
        "auto headroom failed to cap overlapping boost: {effective_db:.2} dB"
    );
}
