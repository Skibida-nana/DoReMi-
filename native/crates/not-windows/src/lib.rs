use napi::bindgen_prelude::BufferSlice;
use napi::{Error, Result, Status};
use napi_derive::napi;
use not_core::{MAX_PAYLOAD_BYTES, PROTOCOL_VERSION, VERSION};

#[cfg(windows)]
pub mod analyzer;
#[cfg(windows)]
mod audio;
#[cfg(windows)]
mod resource;

#[napi(object)]
pub struct Capabilities {
    pub protocol_version: u32,
    pub max_payload_bytes: u32,
}

#[napi]
pub fn get_version() -> String {
    VERSION.to_owned()
}

#[napi]
pub fn get_capabilities() -> Capabilities {
    Capabilities {
        protocol_version: PROTOCOL_VERSION,
        max_payload_bytes: MAX_PAYLOAD_BYTES as u32,
    }
}

#[napi]
pub fn ping() -> bool {
    true
}

#[napi]
pub fn checksum(bytes: BufferSlice<'_>) -> Result<u32> {
    not_core::checksum(&bytes).map_err(|_| Error::new(Status::InvalidArg, "Payload exceeds 4 MiB"))
}

#[napi]
pub fn simulate_panic() -> Result<()> {
    // Keep the deliberate test panic on the Rust side of the addon boundary.
    std::panic::catch_unwind(|| panic!("NRC-02 controlled test panic"))
        .map_err(|_| Error::new(Status::GenericFailure, "Controlled Rust panic"))
}
