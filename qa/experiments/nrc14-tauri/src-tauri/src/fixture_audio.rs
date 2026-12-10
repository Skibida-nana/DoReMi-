use not_audio::LocalDecoder;
use std::{
    fs::File,
    io::{Seek, Write},
};

pub const RATE: u32 = 44_100;
pub const SECONDS: u32 = 2;

fn write_wave(file: &mut File) -> std::io::Result<()> {
    let frames = RATE * SECONDS;
    let bytes = frames * 2;
    let mut data = Vec::with_capacity(44 + bytes as usize);
    data.extend(b"RIFF");
    data.extend((bytes + 36).to_le_bytes());
    data.extend(b"WAVEfmt ");
    data.extend(16u32.to_le_bytes());
    data.extend(1u16.to_le_bytes());
    data.extend(1u16.to_le_bytes());
    data.extend(RATE.to_le_bytes());
    data.extend((RATE * 2).to_le_bytes());
    data.extend(2u16.to_le_bytes());
    data.extend(16u16.to_le_bytes());
    data.extend(b"data");
    data.extend(bytes.to_le_bytes());
    for i in 0..frames {
        let phase = f64::from(i) * 440. * std::f64::consts::TAU / f64::from(RATE);
        data.extend(((phase.sin() * 2048.) as i16).to_le_bytes());
    }
    file.write_all(&data)?;
    file.rewind()?;
    Ok(())
}

pub fn open(mut file: File, generation: u64) -> Result<LocalDecoder, &'static str> {
    write_wave(&mut file).map_err(|_| "SOURCE_IO")?;
    let mut decoder = LocalDecoder::from_file(file, generation).map_err(|_| "CORRUPT_SOURCE")?;
    let token = decoder.token();
    decoder
        .next_pcm(token)
        .map_err(|_| "CORRUPT_SOURCE")?
        .ok_or("CORRUPT_SOURCE")?;
    decoder.seek(token, 0).map_err(|_| "SEEK_FAILED")?;
    Ok(decoder)
}
