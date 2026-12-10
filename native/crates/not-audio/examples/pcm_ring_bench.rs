use std::{hint::black_box, time::Instant};

use not_audio::pcm_ring;

fn main() {
    const FRAME_BYTES: usize = 8; // Stereo, 32-bit container.
    const CAPACITY: usize = 8192;
    const FRAMES_PER_PASS: usize = 512;
    const PASSES: usize = 25_000;

    let (mut producer, mut consumer) = pcm_ring(CAPACITY, FRAME_BYTES).expect("valid capacity");
    let input = [0x35; FRAMES_PER_PASS * FRAME_BYTES];
    let mut output = [0; FRAMES_PER_PASS * FRAME_BYTES];
    let start = Instant::now();
    for _ in 0..PASSES {
        assert_eq!(producer.write(black_box(&input)), FRAMES_PER_PASS);
        assert_eq!(consumer.read(black_box(&mut output)), FRAMES_PER_PASS);
        black_box(&output);
    }
    let elapsed = start.elapsed();
    assert_eq!(input, output);
    let frames = PASSES * FRAMES_PER_PASS;
    let mib = (frames * FRAME_BYTES) as f64 / (1024.0 * 1024.0);
    println!(
        "{{\"frames\":{frames},\"bufferBytes\":{},\"elapsedMs\":{:.3},\"mibPerSecond\":{:.2}}}",
        CAPACITY * FRAME_BYTES,
        elapsed.as_secs_f64() * 1000.0,
        mib / elapsed.as_secs_f64()
    );
}
