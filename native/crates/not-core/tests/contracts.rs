use not_core::{MAX_PAYLOAD_BYTES, NativeError, PROTOCOL_VERSION, checksum};

#[test]
fn pins_the_bridge_protocol_and_payload_limit() {
    assert_eq!(PROTOCOL_VERSION, 1);
    assert_eq!(MAX_PAYLOAD_BYTES, 4 * 1024 * 1024);
}

#[test]
fn computes_unsigned_fnv1a_with_known_vectors() {
    assert_eq!(checksum(b""), Ok(0x811c_9dc5));
    assert_eq!(checksum(b"a"), Ok(0xe40c_292c));
    assert_eq!(checksum(b"hello"), Ok(0x4f9f_2cab));
    assert_eq!(checksum(b"foobar"), Ok(0xbf9c_f968));
}

#[test]
fn enforces_the_payload_limit() {
    let bytes = vec![0; MAX_PAYLOAD_BYTES + 1];
    assert!(checksum(&bytes[..MAX_PAYLOAD_BYTES]).is_ok());
    assert_eq!(checksum(&bytes), Err(NativeError::PayloadTooLarge));
}
