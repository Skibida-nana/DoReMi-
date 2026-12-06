use super::*;
use sha2::{Digest, Sha256};
use std::{env, fs, io::Cursor, path::PathBuf, sync::Mutex};

const BLOCK: usize = 256 * 1024;

// Numeric events are [0, offset, requested, returned], [1, old, new, whence],
// or [2, aligned offset, supplied bytes, 0]. Whence: start/current/end = 0/1/2.
type Events = Arc<Mutex<Vec<[u64; 4]>>>;

struct RangeSource {
    origin: Cursor<Vec<u8>>,
    length: u64,
    pos: u64,
    block_start: Option<u64>,
    block: Vec<u8>,
    events: Events,
}

impl Read for RangeSource {
    fn read(&mut self, out: &mut [u8]) -> io::Result<usize> {
        let start = self.pos;
        let mut copied = 0;
        while copied < out.len() && self.pos < self.length {
            let aligned = self.pos / BLOCK as u64 * BLOCK as u64;
            if self.block_start != Some(aligned) {
                self.origin.set_position(aligned);
                self.block
                    .resize((self.length - aligned).min(BLOCK as u64) as usize, 0);
                self.origin.read_exact(&mut self.block)?;
                self.block_start = Some(aligned);
                self.events
                    .lock()
                    .unwrap()
                    .push([2, aligned, self.block.len() as u64, 0]);
            }
            let available = &self.block[(self.pos - aligned) as usize..];
            let n = available.len().min(out.len() - copied);
            out[copied..copied + n].copy_from_slice(&available[..n]);
            copied += n;
            self.pos += n as u64;
        }
        self.events
            .lock()
            .unwrap()
            .push([0, start, out.len() as u64, copied as u64]);
        Ok(copied)
    }
}

impl Seek for RangeSource {
    fn seek(&mut self, from: SeekFrom) -> io::Result<u64> {
        // Cursor implements the same absolute/relative seek arithmetic as the fixture file.
        self.origin.set_position(self.pos);
        let new = self.origin.seek(from)?;
        let kind = match from {
            SeekFrom::Start(_) => 0,
            SeekFrom::Current(_) => 1,
            SeekFrom::End(_) => 2,
        };
        self.events.lock().unwrap().push([1, self.pos, new, kind]);
        self.pos = new;
        Ok(new)
    }
}
impl MediaSource for RangeSource {
    fn is_seekable(&self) -> bool {
        true
    }
    fn byte_len(&self) -> Option<u64> {
        Some(self.length)
    }
}

fn be32(bytes: &[u8]) -> u32 {
    u32::from_be_bytes(bytes[..4].try_into().unwrap())
}

// The NRC-03 encoder produces conventional 32-bit boxes and one audio track.
fn atom(data: &[u8], name: &[u8; 4]) -> (usize, usize) {
    let mut offset = 0;
    while offset + 8 <= data.len() {
        let size = be32(&data[offset..]) as usize;
        assert!((8..=data.len() - offset).contains(&size));
        if &data[offset + 4..offset + 8] == name {
            return (offset, size);
        }
        offset += size;
    }
    panic!("missing fixture atom {name:?}")
}

fn front_moov(data: &[u8]) -> Vec<u8> {
    let (media, media_size) = atom(data, b"mdat");
    let (movie, size) = atom(data, b"moov");
    assert_eq!(media + media_size, movie);
    assert_eq!(movie + size, data.len());
    let mut moov = data[movie..].to_vec();
    let mut children = &mut moov[8..];
    for name in [b"trak", b"mdia", b"minf", b"stbl", b"stco"] {
        let (offset, len) = atom(children, name);
        children = &mut children[offset + 8..offset + len];
    }
    assert_eq!(children.len(), 8 + be32(&children[4..]) as usize * 4);
    for offset in children[8..].as_chunks_mut::<4>().0 {
        let old = be32(offset);
        assert!((media + 8..movie).contains(&(old as usize)));
        offset.copy_from_slice(&(old + size as u32).to_be_bytes());
    }
    [&data[..media], &moov, &data[media..movie]].concat()
}

fn flac_audio(data: &[u8]) -> (usize, usize) {
    assert_eq!(&data[..4], b"fLaC");
    let mut start = 4;
    loop {
        let next = start + 4 + (be32(&data[start..]) & 0xffffff) as usize;
        if data[start] & 0x80 != 0 {
            return (start, next);
        }
        start = next;
    }
}

fn with_picture(data: &[u8]) -> Vec<u8> {
    // Valid uncompressed black 320x320 24-bit BMP. Each row is DWORD-aligned.
    let pixels = 320 * 320 * 3u32;
    let mut bmp = b"BM".to_vec();
    for value in [54 + pixels, 0, 54, 40, 320, 320] {
        bmp.extend(value.to_le_bytes());
    }
    bmp.extend(1u16.to_le_bytes());
    bmp.extend(24u16.to_le_bytes());
    for value in [0, pixels, 0, 0, 0, 0] {
        bmp.extend(value.to_le_bytes());
    }
    bmp.resize(54 + pixels as usize, 0);
    let mut picture = Vec::new();
    for value in [3u32, 9] {
        picture.extend(value.to_be_bytes());
    }
    picture.extend(b"image/bmp");
    for value in [0, 320, 320, 24, 0, bmp.len() as u32] {
        picture.extend(value.to_be_bytes());
    }
    picture.extend(bmp);
    let (last, audio) = flac_audio(data);
    let mut result = data[..audio].to_vec();
    result[last] &= 0x7f;
    result.extend((0x86000000 | picture.len() as u32).to_be_bytes());
    result.extend(picture);
    result.extend(&data[audio..]);
    result
}

fn phase(name: &str, events: &Events, pcm_bytes: usize) -> String {
    let events = std::mem::take(&mut *events.lock().unwrap());
    let reads = events.iter().filter(|e| e[0] == 0);
    let blocks = events.iter().filter(|e| e[0] == 2);
    format!(
        r#"{{"phase":"{name}","pcmBytes":{pcm_bytes},"reads":{},"readBytes":{},"fills":{},"fillBytes":{},"events":{events:?}}}"#,
        reads.clone().count(),
        reads.map(|e| e[3]).sum::<u64>(),
        blocks.clone().count(),
        blocks.map(|e| e[2]).sum::<u64>()
    )
}

fn evaluate(name: &str, rate: u32, bits: u32, bytes: Vec<u8>, reference: &[u8]) -> String {
    let length = bytes.len() as u64;
    let hash = format!("{:x}", Sha256::digest(&bytes));
    let layout = if bytes.starts_with(b"fLaC") {
        let (last, audio) = flac_audio(&bytes);
        format!(r#""lastMetadata":{last},"firstAudio":{audio}"#)
    } else if bytes.starts_with(b"RIFF") {
        assert_eq!(&bytes[12..16], b"fmt ");
        assert_eq!(&bytes[36..40], b"data");
        r#""RIFF":0,"fmt":12,"data":36,"firstAudio":44"#.to_owned()
    } else {
        let (ftyp, _) = atom(&bytes, b"ftyp");
        let (moov, _) = atom(&bytes, b"moov");
        let (mdat, _) = atom(&bytes, b"mdat");
        format!(r#""ftyp":{ftyp},"moov":{moov},"mdat":{mdat}"#)
    };
    let events = Events::default();
    let source = RangeSource {
        origin: Cursor::new(bytes),
        length,
        pos: 0,
        block_start: None,
        block: Vec::new(),
        events: events.clone(),
    };
    let mut decoder = LocalDecoder::from_source(Box::new(source), 1, Default::default()).unwrap();
    let mut phases = vec![phase("open", &events, 0)];
    let stride = decoder.format().frame_bytes();
    assert_eq!(decoder.format().sample_rate_hz(), rate);
    assert_eq!(stride, (bits / 8 * 2) as usize);
    for (label, seconds) in [("firstPCM", 0), ("seek3s", 3), ("seek1s", 1)] {
        let frame = u64::from(seconds * rate);
        let mut token = decoder.token();
        if seconds != 0 {
            token = decoder.seek(token, frame).unwrap();
        }
        let pcm = decoder.next_pcm(token).unwrap().unwrap();
        assert!(!pcm.is_empty());
        let offset = frame as usize * stride;
        assert_eq!(pcm, &reference[offset..offset + pcm.len()]);
        phases.push(phase(label, &events, pcm.len()));
    }
    format!(
        r#"{{"layout":"{name}","rate":{rate},"bits":{bits},"size":{length},"sha256":"{hash}","offsets":{{{layout}}},"phases":[{}]}}"#,
        phases.join(",\n")
    )
}

#[test]
#[ignore = "requires four-second synthetic NRC-03 fixtures"]
fn source_access_matrix() {
    let root = env::var_os("NRC03_FIXTURES")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/nrc03-fixtures")
        });
    let mut cases = Vec::new();
    for (bits, rate) in [(16, 44100), (24, 96000)] {
        let wav = fs::read(root.join(format!("wav-{bits}-{rate}.wav"))).unwrap();
        let flac = fs::read(root.join(format!("flac-{bits}-{rate}.flac"))).unwrap();
        let alac = fs::read(root.join(format!("alac-{bits}-{rate}.m4a"))).unwrap();
        for (layout, data) in [
            ("wav", wav.clone()),
            ("flac-picture", with_picture(&flac)),
            ("flac", flac),
            ("alac-front", front_moov(&alac)),
            ("alac-tail", alac),
        ] {
            cases.push(evaluate(layout, rate, bits, data, &wav[44..]));
        }
    }
    if let Some(path) = env::var_os("ISDE_EVAL_JSON") {
        let report = format!(
            r#"{{"symphonia":"0.5.5","blockBytes":{BLOCK},"streamBufferBytes":{SOURCE_CACHE_BYTES},"eventSchema":["0,offset,requested,returned","1,old,new,whence(0=start 1=current 2=end)","2,blockOffset,bytes,0"],"cases":[
{}
]}}
"#,
            cases.join(",\n")
        );
        fs::write(path, report).unwrap();
    }
}
