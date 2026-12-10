use not_audio::{PcmFormat, SampleEncoding, pcm_ring};

#[test]
fn canonical_formats_report_frame_size_and_reject_inconsistent_layouts() {
    assert_eq!(
        PcmFormat::new(44_100, 2, 3, SampleEncoding::Int16)
            .unwrap()
            .frame_bytes(),
        4
    );
    assert_eq!(
        PcmFormat::new(96_000, 2, 3, SampleEncoding::Int24Packed)
            .unwrap()
            .frame_bytes(),
        6
    );
    for encoding in [
        SampleEncoding::Int24In32,
        SampleEncoding::Int32,
        SampleEncoding::Float32,
    ] {
        assert_eq!(
            PcmFormat::new(192_000, 2, 3, encoding)
                .unwrap()
                .frame_bytes(),
            8
        );
    }
    assert!(PcmFormat::new(0, 2, 3, SampleEncoding::Int16).is_none());
    assert!(PcmFormat::new(44_100, 1, 3, SampleEncoding::Int16).is_none());
}

#[test]
fn ring_transfers_complete_frames_and_preserves_bytes_across_wrap() {
    let (mut producer, mut consumer) = pcm_ring(4, 6).unwrap();
    let source = std::array::from_fn::<_, 42, _>(|index| index as u8);
    assert_eq!(producer.write(&source[..25]), 4);
    assert_eq!(producer.write(&source[24..]), 0);
    let mut first = [0xaa; 19];
    assert_eq!(consumer.read(&mut first), 3);
    assert_eq!(&first[..18], &source[..18]);
    assert_eq!(first[18], 0xaa);
    assert_eq!(producer.write(&source[24..]), 3);
    let mut second = [0; 24];
    assert_eq!(consumer.read(&mut second), 4);
    assert_eq!(second, source[18..]);
    assert_eq!(consumer.read(&mut second), 0);
}

#[test]
fn handoff_between_threads_preserves_frame_order() {
    let (mut producer, mut consumer) = pcm_ring(16, 4).unwrap();
    let writer = std::thread::spawn(move || {
        for frame in 0u32..50_000 {
            while producer.write(&frame.to_le_bytes()) == 0 {
                std::thread::yield_now();
            }
        }
    });
    for frame in 0..50_000 {
        let mut bytes = [0; 4];
        while consumer.read(&mut bytes) == 0 {
            std::thread::yield_now();
        }
        assert_eq!(u32::from_le_bytes(bytes), frame);
    }
    writer.join().unwrap();
}

#[test]
fn invalid_and_excessive_capacity_is_rejected_before_allocation() {
    assert!(pcm_ring(0, 4).is_none());
    assert!(pcm_ring(4, 0).is_none());
    assert!(pcm_ring(3, 6).is_none());
    assert!(pcm_ring(usize::MAX, 4).is_none());
    assert!(pcm_ring(1 << 24, 4).is_none());
}
