use not_audio::{AdaptiveBufferPolicy, PcmFormat, SampleEncoding, pcm_ring};

#[test]
fn sizing_uses_whole_frames_and_respects_budget() {
    let simple = PcmFormat::new(44_100, 2, 3, SampleEncoding::Int16).unwrap();
    let dense = PcmFormat::new(192_000, 8, 255, SampleEncoding::Int24In32).unwrap();
    let a = AdaptiveBufferPolicy::calculate(simple, 320, 512 * 1024).unwrap();
    let b = AdaptiveBufferPolicy::calculate(dense, 320, 512 * 1024).unwrap();
    assert!(a.low_watermark_frames < a.high_watermark_frames);
    assert!(b.high_watermark_frames <= b.capacity_frames);
    assert_eq!(a.capacity_frames, 16_384);
    assert_eq!(b.capacity_frames, 16_384);
    assert!(AdaptiveBufferPolicy::calculate(dense, 320, 31).is_none());
    let mut producer = pcm_ring(b.capacity_frames, dense.frame_bytes()).unwrap().0;
    assert_eq!(producer.write(&[0; 65]), 2);
    assert_eq!(producer.occupancy(), 2);
}
