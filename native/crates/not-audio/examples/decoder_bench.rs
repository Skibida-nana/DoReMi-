use std::{env, hint::black_box, path::PathBuf, time::Instant};

use not_audio::LocalDecoder;

fn main() {
    let mut args = env::args_os().skip(1);
    let source = PathBuf::from(args.next().expect("fixture path"));
    let runs = args
        .next()
        .and_then(|value| value.to_str()?.parse::<u64>().ok())
        .unwrap_or(100);
    assert!((1..=10_000).contains(&runs));
    let mut first_pcm = Vec::with_capacity(runs as usize);
    let mut bytes = 0;
    let mut max_packet = 0;
    let start = Instant::now();
    for generation in 1..=runs {
        let opened = Instant::now();
        let mut decoder = LocalDecoder::open(&source, generation).expect("open fixture");
        let token = decoder.token();
        let first = decoder
            .next_pcm(token)
            .expect("decode first packet")
            .expect("non-empty fixture");
        first_pcm.push(opened.elapsed());
        bytes += black_box(first).len();
        max_packet = max_packet.max(first.len());
        while let Some(packet) = decoder.next_pcm(token).expect("decode packet") {
            bytes += black_box(packet).len();
            max_packet = max_packet.max(packet.len());
        }
    }
    let elapsed = start.elapsed();
    first_pcm.sort_unstable();
    let percentile_ms =
        |p: usize| first_pcm[(first_pcm.len() * p).div_ceil(100) - 1].as_secs_f64() * 1000.0;
    println!(
        "{{\"runs\":{runs},\"elapsedMs\":{:.3},\"firstPcmP50Ms\":{:.3},\"firstPcmP95Ms\":{:.3},\"decodedBytes\":{bytes},\"maxPcmPacketBytes\":{max_packet},\"mibPerSecond\":{:.2}}}",
        elapsed.as_secs_f64() * 1000.0,
        percentile_ms(50),
        percentile_ms(95),
        bytes as f64 / (1024.0 * 1024.0) / elapsed.as_secs_f64(),
    );
}
