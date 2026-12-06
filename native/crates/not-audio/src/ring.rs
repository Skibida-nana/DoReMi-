use std::sync::Arc;
use std::sync::atomic::{AtomicU8, AtomicUsize, Ordering};

pub(crate) const MAX_BYTES: usize = 4 * 1024 * 1024;

#[repr(align(64))]
struct Cursor(AtomicUsize);

struct Ring {
    bytes: Box<[AtomicU8]>,
    frame_bytes: usize,
    capacity: usize,
    read: Cursor,
    written: Cursor,
}

pub struct PcmProducer(Arc<Ring>);
pub struct PcmConsumer(Arc<Ring>);

/// Allocate a single-producer, single-consumer ring. Each endpoint has one owner
/// and transfers complete frames. The render thread only needs the consumer.
pub fn pcm_ring(capacity_frames: usize, frame_bytes: usize) -> Option<(PcmProducer, PcmConsumer)> {
    let size = capacity_frames.checked_mul(frame_bytes)?;
    if !capacity_frames.is_power_of_two() || !(1..=MAX_BYTES).contains(&size) {
        return None;
    }
    let mut bytes = Vec::new();
    bytes.try_reserve_exact(size).ok()?;
    bytes.resize_with(size, || AtomicU8::new(0));
    let ring = Arc::new(Ring {
        bytes: bytes.into_boxed_slice(),
        frame_bytes,
        capacity: capacity_frames,
        read: Cursor(AtomicUsize::new(0)),
        written: Cursor(AtomicUsize::new(0)),
    });
    Some((PcmProducer(Arc::clone(&ring)), PcmConsumer(ring)))
}

impl Ring {
    fn span(&self, position: usize, frames: usize) -> impl Iterator<Item = &AtomicU8> {
        let start = position & (self.capacity - 1);
        let tail = frames.min(self.capacity - start);
        self.bytes[start * self.frame_bytes..(start + tail) * self.frame_bytes]
            .iter()
            .chain(&self.bytes[..(frames - tail) * self.frame_bytes])
    }
}

impl PcmProducer {
    pub fn occupancy(&self) -> usize {
        self.0
            .written
            .0
            .load(Ordering::Relaxed)
            .wrapping_sub(self.0.read.0.load(Ordering::Acquire))
    }

    /// Returns the accepted frame count. The caller retains any remainder.
    pub fn write(&mut self, source: &[u8]) -> usize {
        let ring = &self.0;
        let written = ring.written.0.load(Ordering::Relaxed);
        let read = ring.read.0.load(Ordering::Acquire);
        let free = ring.capacity - written.wrapping_sub(read);
        let frames = free.min(source.len() / ring.frame_bytes);
        for (slot, byte) in ring.span(written, frames).zip(source) {
            slot.store(*byte, Ordering::Relaxed);
        }
        ring.written
            .0
            .store(written.wrapping_add(frames), Ordering::Release);
        frames
    }
}

impl PcmConsumer {
    pub fn available(&self) -> usize {
        let ring = &self.0;
        ring.written
            .0
            .load(Ordering::Acquire)
            .wrapping_sub(ring.read.0.load(Ordering::Relaxed))
    }

    /// Returns the copied frame count. Bytes after the copied frames are untouched.
    pub fn read(&mut self, destination: &mut [u8]) -> usize {
        let ring = &self.0;
        let read = ring.read.0.load(Ordering::Relaxed);
        let written = ring.written.0.load(Ordering::Acquire);
        let frames = written
            .wrapping_sub(read)
            .min(destination.len() / ring.frame_bytes);
        for (byte, slot) in destination.iter_mut().zip(ring.span(read, frames)) {
            *byte = slot.load(Ordering::Relaxed);
        }
        ring.read
            .0
            .store(read.wrapping_add(frames), Ordering::Release);
        frames
    }
}
