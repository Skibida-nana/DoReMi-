use std::{env, fs::File, path::Path, time::Instant};

use sha2::{Digest, Sha256};
use symphonia::core::{
    formats::FormatOptions,
    io::MediaSourceStream,
    meta::{MetadataOptions, MetadataRevision, StandardTagKey as Key},
    probe::Instantiate,
};

#[derive(Default)]
struct Snapshot {
    rate: Option<u32>,
    bits: Option<u32>,
    duration: Option<f64>,
    tags: [Option<String>; 7],
    artwork: Option<(usize, String)>,
}

impl Snapshot {
    fn merge(&mut self, metadata: &MetadataRevision) {
        for tag in metadata.tags() {
            let index = match tag.std_key {
                Some(Key::TrackTitle) => 0,
                Some(Key::Artist) => 1,
                Some(Key::Album) => 2,
                Some(Key::ReplayGainTrackGain) => 3,
                Some(Key::ReplayGainTrackPeak) => 4,
                Some(Key::ReplayGainAlbumGain) => 5,
                Some(Key::ReplayGainAlbumPeak) => 6,
                _ => continue,
            };
            self.tags[index].get_or_insert_with(|| tag.value.to_string());
        }
        if self.artwork.is_none() {
            self.artwork = metadata.visuals().first().map(|cover| {
                (
                    cover.data.len(),
                    format!("{:x}", Sha256::digest(&cover.data)),
                )
            });
        }
    }
}

fn parse(path: &Path) -> Result<Snapshot, Box<dyn std::error::Error>> {
    let mut stream = MediaSourceStream::new(Box::new(File::open(path)?), Default::default());
    let mut result = Snapshot::default();
    let probe = symphonia::default::get_probe();
    let options = MetadataOptions::default();
    loop {
        match probe.next(&mut stream)? {
            Instantiate::Metadata(make) => {
                result.merge(&make(&options).read_all(&mut stream)?);
                // The locked features expose ID3v2 independently of the absent MPEG demuxer.
                if path
                    .extension()
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("mp3"))
                {
                    return Ok(result);
                }
            }
            Instantiate::Format(make) => {
                let mut format = make(stream, &FormatOptions::default())?;
                if let Some(track) = format.default_track() {
                    let codec = &track.codec_params;
                    result.rate = codec.sample_rate;
                    result.bits = codec.bits_per_sample;
                    result.duration = codec.n_frames.and_then(|frames| {
                        if let Some(base) = codec.time_base {
                            let time = base.calc_time(frames);
                            Some(time.seconds as f64 + time.frac)
                        } else {
                            codec
                                .sample_rate
                                .map(|rate| frames as f64 / f64::from(rate))
                        }
                    });
                }
                if let Some(meta) = format.metadata().skip_to_latest() {
                    result.merge(meta);
                }
                return Ok(result);
            }
        }
    }
}

fn field<T: ToString>(value: Option<T>) -> String {
    value.map_or_else(String::new, |value| value.to_string())
}

fn main() {
    let mut args = env::args_os().skip(1);
    let repeats = args
        .next()
        .expect("iterations")
        .to_str()
        .unwrap()
        .parse::<u32>()
        .unwrap();
    assert!(repeats > 0);
    for filename in args {
        let path = Path::new(&filename);
        let initial = parse(path);
        let start = Instant::now();
        for _ in 0..repeats {
            let _ = std::hint::black_box(parse(path));
        }
        let elapsed = start.elapsed().as_secs_f64() * 1000.;
        match initial {
            Ok(row) => {
                let (bytes, hash) = row.artwork.unwrap_or_default();
                let tags: Vec<_> = row
                    .tags
                    .into_iter()
                    .map(|tag| {
                        tag.unwrap_or_default()
                            .bytes()
                            .map(|byte| format!("{byte:02x}"))
                            .collect::<String>()
                    })
                    .collect();
                println!(
                    "ok\t{elapsed:.6}\t{}\t{}\t{}\t{bytes}\t{hash}\t{}",
                    field(row.rate),
                    field(row.bits),
                    field(row.duration),
                    tags.join("\t")
                );
            }
            Err(_) => println!("error\t{elapsed:.6}"),
        }
    }
}
