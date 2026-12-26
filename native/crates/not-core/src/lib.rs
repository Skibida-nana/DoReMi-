pub mod playback;
pub mod resource;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
pub const PROTOCOL_VERSION: u32 = 1;
pub const MAX_PAYLOAD_BYTES: usize = 4 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NativeError {
    PayloadTooLarge,
}

/// FNV-1a for deterministic bridge benchmarks. It provides no integrity guarantee against tampering.
pub fn checksum(bytes: &[u8]) -> Result<u32, NativeError> {
    if bytes.len() > MAX_PAYLOAD_BYTES {
        return Err(NativeError::PayloadTooLarge);
    }

    let mut hash = 0x811c_9dc5_u32;
    for &byte in bytes {
        hash = (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193);
    }
    Ok(hash)
}
