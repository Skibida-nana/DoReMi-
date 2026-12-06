use not_audio::{
    PcmFormat, SampleEncoding,
    dsp::{Band, Filter, Plan, Processor},
};
use std::{hint::black_box, time::Instant};

const RATE: u32 = 48_000;
const FRAMES: usize = 480;
const BLOCKS: usize = 10_000;

fn eq(frequencies: &[f64], parametric: bool) -> Plan {
    let bands: Vec<_> = frequencies
        .iter()
        .enumerate()
        .map(|(i, &hz)| Band {
            filter: match (parametric, i) {
                (true, 0) => Filter::LowShelf,
                (true, 7) => Filter::HighShelf,
                _ => Filter::Peaking,
            },
            hz,
            db: if i % 2 == 0 { 3.0 } else { -3.0 },
            q: if parametric {
                0.7 + i as f64 * 0.12
            } else {
                1.41
            },
        })
        .collect();
    Plan::new(RATE, &bands, 0., false, 1., 0).unwrap()
}

fn main() {
    let format = PcmFormat::new(RATE, 2, 0, SampleEncoding::Float32).unwrap();
    let source: Vec<_> = (0..FRAMES)
        .flat_map(|frame| {
            let phase = std::f32::consts::TAU * frame as f32 / FRAMES as f32;
            [(phase * 7.).sin() * 0.25, (phase * 11.).cos() * 0.25]
        })
        .flat_map(f32::to_le_bytes)
        .collect();
    let unity = Plan::default();
    let graphic = eq(
        &[
            31., 62., 125., 250., 500., 1000., 2000., 4000., 8000., 16000.,
        ],
        false,
    );
    let parametric = eq(&[60., 140., 310., 630., 1250., 2600., 5300., 10600.], true);
    println!(
        r#"{{"sample_rate_hz":{RATE},"channels":2,"encoding":"Float32","frames_per_block":{FRAMES},"blocks_per_case":{BLOCKS},"audio_seconds_per_case":100,"cases":["#
    );
    for (index, (name, initial, toggle)) in [
        ("pure_unity_bypass", unity, false),
        ("graphic_10_band", graphic, false),
        ("parametric_8_band", parametric, false),
        ("eq_toggle_transition", unity, true),
    ]
    .into_iter()
    .enumerate()
    {
        let mut dsp = Processor::new(format, 0, None, initial);
        let mut block = source.clone();
        let mut timings = Vec::with_capacity(BLOCKS);
        for i in 0..BLOCKS {
            block.copy_from_slice(&source);
            if toggle && i % 2 == 0 {
                dsp.update(if i % 4 == 0 { graphic } else { unity }, false);
            }
            let start = Instant::now();
            black_box(&mut dsp).process(black_box(&mut block), |_| {});
            let elapsed = start.elapsed().as_nanos();
            black_box(&block);
            timings.push(elapsed);
        }
        timings.sort_unstable();
        let total: u128 = timings.iter().sum();
        let p99 = timings[BLOCKS * 99 / 100 - 1];
        let max = timings[BLOCKS - 1];
        let late = timings.iter().filter(|&&ns| ns > 10_000_000).count();
        if index > 0 {
            println!(",");
        }
        print!(
            r#"{{"name":"{name}","total_process_ns":{total},"p99_process_ns":{p99},"max_process_ns":{max},"blocks_over_10ms":{late}}}"#
        );
    }
    println!("]}}");
}
