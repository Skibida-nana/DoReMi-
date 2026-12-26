import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const M02_DIR = path.join(ROOT, 'qa', 'fixtures', 'not-2.0-m02-audio');
const OUT_DIR = path.join(ROOT, 'qa', 'fixtures', 'not-2.0-m03-codecs');

function findFfmpeg() {
  const candidates = [
    process.env.DOREMI_REAL_FFMPEG_DIR
      ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe')
      : '',
    'D:\\ffmpeg-2026-11-23-git-05c674c913-full_build\\bin\\ffmpeg.exe',
    'ffmpeg',
  ].filter(Boolean);

  for (const bin of candidates) {
    try {
      execFileSync(bin, ['-version'], { stdio: 'ignore' });
      return bin;
    } catch {
      // continue
    }
  }
  throw new Error('FFmpeg binary not found on dev machine for offline fixture synthesis.');
}

function runFfmpeg(ffmpeg, args) {
  execFileSync(ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', ...args], {
    stdio: 'pipe',
  });
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').toUpperCase();
}

function main() {
  const ffmpeg = findFfmpeg();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Synthesize deterministic 2.0-second multi-tone test masters (440 Hz + 1000 Hz at -12 dBFS)
  // so frequency content, RMS (~0.25), and duration are mathematically verifiable across all codecs.
  const filterStereo44k =
    'aevalsrc=0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t)|0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t):s=44100:d=2.0';
  const filterStereo48k =
    'aevalsrc=0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t)|0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t):s=48000:d=2.0';
  const filterStereo96k =
    'aevalsrc=0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t)|0.175*sin(2*PI*440*t)+0.175*sin(2*PI*1000*t):s=96000:d=2.0';
  const filterMono48k =
    'aevalsrc=0.22*sin(2*PI*523.25*t):s=48000:c=mono:d=1.5';
  const filterMono22k =
    'aevalsrc=0.22*sin(2*PI*523.25*t):s=22050:c=mono:d=1.5';

  const specs = [
    // Lossless extra variants (complementing M02 5 canonical lossless fixtures)
    {
      name: 'wav-f32-48000-stereo.wav',
      expectedCodec: 'WAV_PCM',
      lossless: true,
      args: ['-f', 'lavfi', '-i', filterStereo48k, '-c:a', 'pcm_f32le', 'wav-f32-48000-stereo.wav'],
    },
    {
      name: 'wav-s24-48000-mono.wav',
      expectedCodec: 'WAV_PCM',
      lossless: true,
      args: ['-f', 'lavfi', '-i', filterMono48k, '-c:a', 'pcm_s24le', 'wav-s24-48000-mono.wav'],
    },
    {
      name: 'flac-16-48000-mono.flac',
      expectedCodec: 'FLAC',
      lossless: true,
      args: ['-f', 'lavfi', '-i', filterMono48k, '-sample_fmt', 's16', '-c:a', 'flac', 'flac-16-48000-mono.flac'],
    },
    {
      name: 'alac-24-96000-stereo.m4a',
      expectedCodec: 'ALAC',
      lossless: true,
      args: ['-f', 'lavfi', '-i', filterStereo96k, '-sample_fmt', 's32p', '-c:a', 'alac', 'alac-24-96000-stereo.m4a'],
    },
    // MP3 (CBR, VBR, Mono)
    {
      name: 'mp3-cbr320-44100-stereo.mp3',
      expectedCodec: 'MP3',
      lossless: false,
      args: [
        '-f', 'lavfi', '-i', filterStereo44k,
        '-metadata', 'title=M03 Synthetic MP3 CBR',
        '-metadata', 'artist=NỐT Audio Lab',
        '-c:a', 'libmp3lame', '-b:a', '320k',
        'mp3-cbr320-44100-stereo.mp3',
      ],
    },
    {
      name: 'mp3-vbr2-48000-stereo.mp3',
      expectedCodec: 'MP3',
      lossless: false,
      args: [
        '-f', 'lavfi', '-i', filterStereo48k,
        '-metadata', 'title=M03 Synthetic MP3 VBR',
        '-c:a', 'libmp3lame', '-q:a', '2',
        'mp3-vbr2-48000-stereo.mp3',
      ],
    },
    {
      name: 'mp3-mono-22050.mp3',
      expectedCodec: 'MP3',
      lossless: false,
      args: ['-f', 'lavfi', '-i', filterMono22k, '-c:a', 'libmp3lame', '-b:a', '128k', 'mp3-mono-22050.mp3'],
    },
    // AAC-LC (M4A container + raw ADTS .aac)
    {
      name: 'aac-lc-256k-44100-stereo.m4a',
      expectedCodec: 'AAC',
      lossless: false,
      args: [
        '-f', 'lavfi', '-i', filterStereo44k,
        '-metadata', 'title=M03 Synthetic AAC M4A',
        '-c:a', 'aac', '-b:a', '256k',
        'aac-lc-256k-44100-stereo.m4a',
      ],
    },
    {
      name: 'aac-adts-192k-48000-stereo.aac',
      expectedCodec: 'AAC',
      lossless: false,
      args: ['-f', 'lavfi', '-i', filterStereo48k, '-f', 'adts', '-c:a', 'aac', '-b:a', '192k', 'aac-adts-192k-48000-stereo.aac'],
    },
    // OGG Vorbis (VBR stereo + mono)
    {
      name: 'vorbis-q6-44100-stereo.ogg',
      expectedCodec: 'VORBIS',
      lossless: false,
      args: [
        '-f', 'lavfi', '-i', filterStereo44k,
        '-metadata', 'title=M03 Synthetic OGG Vorbis',
        '-c:a', 'libvorbis', '-q:a', '6',
        'vorbis-q6-44100-stereo.ogg',
      ],
    },
    {
      name: 'vorbis-mono-48000.ogg',
      expectedCodec: 'VORBIS',
      lossless: false,
      args: ['-f', 'lavfi', '-i', filterMono48k, '-c:a', 'libvorbis', '-q:a', '5', 'vorbis-mono-48000.ogg'],
    },
    // Opus (Ogg .opus stereo, Ogg .opus mono, WebM/Matroska .webm stereo)
    {
      name: 'opus-128k-48000-stereo.opus',
      expectedCodec: 'OPUS',
      lossless: false,
      args: [
        '-f', 'lavfi', '-i', filterStereo48k,
        '-metadata', 'title=M03 Synthetic Opus Stereo',
        '-c:a', 'libopus', '-b:a', '128k',
        'opus-128k-48000-stereo.opus',
      ],
    },
    {
      name: 'opus-mono-48000.opus',
      expectedCodec: 'OPUS',
      lossless: false,
      args: ['-f', 'lavfi', '-i', filterMono48k, '-c:a', 'libopus', '-b:a', '64k', 'opus-mono-48000.opus'],
    },
    {
      name: 'opus-webm-128k-48000-stereo.webm',
      expectedCodec: 'OPUS',
      lossless: false,
      args: ['-f', 'lavfi', '-i', filterStereo48k, '-c:a', 'libopus', '-b:a', '128k', 'opus-webm-128k-48000-stereo.webm'],
    },
  ];

  const manifest = {
    generatedAt: new Date().toISOString(),
    generator: 'scripts/m03/generate-m03-codec-fixtures.mjs',
    m02LosslessDir: M02_DIR,
    fixtures: [],
    negativeFixtures: [],
  };

  for (const spec of specs) {
    const outPath = path.join(OUT_DIR, spec.name);
    const args = spec.args.map((a) => (a === spec.name ? outPath : a));
    runFfmpeg(ffmpeg, args);
    const stat = fs.statSync(outPath);
    manifest.fixtures.push({
      name: spec.name,
      expectedCodec: spec.expectedCodec,
      lossless: spec.lossless,
      bytes: stat.size,
      sha256: sha256File(outPath),
    });
  }

  // Misleading extension fixture: AAC M4A bytes saved with .flac extension (must still decode as AAC!)
  const aacM4aBytes = fs.readFileSync(path.join(OUT_DIR, 'aac-lc-256k-44100-stereo.m4a'));
  const misleadingPath = path.join(OUT_DIR, 'misleading-aac-named-as-flac.flac');
  fs.writeFileSync(misleadingPath, aacM4aBytes);
  manifest.fixtures.push({
    name: 'misleading-aac-named-as-flac.flac',
    expectedCodec: 'AAC',
    lossless: false,
    bytes: aacM4aBytes.length,
    sha256: sha256File(misleadingPath),
  });

  // Malformed ID3v2 header prepended to valid MP3 (unterminated/odd non-UTF8 comment frame)
  const validMp3 = fs.readFileSync(path.join(OUT_DIR, 'mp3-cbr320-44100-stereo.mp3'));
  const malformedId3 = Buffer.concat([
    Buffer.from('ID3\x03\x00\x00\x00\x00\x00\x15COMM\x00\x00\x00\x0b\x00\x00\xff\xfe\x80\x81BADTAG!', 'binary'),
    validMp3,
  ]);
  const malformedMetaPath = path.join(OUT_DIR, 'mp3-malformed-id3-metadata.mp3');
  fs.writeFileSync(malformedMetaPath, malformedId3);
  manifest.fixtures.push({
    name: 'mp3-malformed-id3-metadata.mp3',
    expectedCodec: 'MP3',
    lossless: false,
    bytes: malformedId3.length,
    sha256: sha256File(malformedMetaPath),
  });

  // Negative fixtures: Truncated FLAC, Truncated Opus, Zero-byte MP3, Corrupt random bytes, Unsupported AC-3 in MP4, Fake DSD .dsf
  const m02Flac = fs.readFileSync(path.join(M02_DIR, 'fixture-flac-16-44100.flac'));
  const truncFlacPath = path.join(OUT_DIR, 'neg-truncated-midstream.flac');
  fs.writeFileSync(truncFlacPath, m02Flac.subarray(0, Math.floor(m02Flac.length * 0.45)));
  manifest.negativeFixtures.push({ name: 'neg-truncated-midstream.flac', expectedError: 'Corrupt' });

  const zeroMp3Path = path.join(OUT_DIR, 'neg-empty-zero.mp3');
  fs.writeFileSync(zeroMp3Path, Buffer.alloc(0));
  manifest.negativeFixtures.push({ name: 'neg-empty-zero.mp3', expectedError: 'Corrupt' });

  const garbageOpusPath = path.join(OUT_DIR, 'neg-corrupt-garbage.opus');
  fs.writeFileSync(garbageOpusPath, Buffer.from('OggS\x00\x02corrupt-not-valid-ogg-crc-or-opushead-payload!!'));
  manifest.negativeFixtures.push({ name: 'neg-corrupt-garbage.opus', expectedError: 'Corrupt' });

  const fakeDsdPath = path.join(OUT_DIR, 'neg-unsupported-dsd.dsf');
  fs.writeFileSync(fakeDsdPath, Buffer.from('DSD \x1c\x00\x00\x00\x00\x00\x00\x00\x40\x00\x00\x00\x00\x00\x00\x00fmt '));
  manifest.negativeFixtures.push({ name: 'neg-unsupported-dsd.dsf', expectedError: 'UnsupportedOrCorrupt' });

  // Unsupported codec inside valid MP4 container (AC-3 audio inside .mp4)
  const ac3Mp4Path = path.join(OUT_DIR, 'neg-unsupported-ac3-in-mp4.m4a');
  runFfmpeg(ffmpeg, ['-f', 'lavfi', '-i', filterStereo48k, '-c:a', 'ac3', '-b:a', '192k', ac3Mp4Path]);
  manifest.negativeFixtures.push({ name: 'neg-unsupported-ac3-in-mp4.m4a', expectedError: 'Unsupported' });

  // Silent reference fixture for A10 / R06 Silence Telemetry test
  const silenceWavPath = path.join(OUT_DIR, 'silence-16-44100-stereo.wav');
  runFfmpeg(ffmpeg, ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '1.5', '-c:a', 'pcm_s16le', silenceWavPath]);
  manifest.fixtures.push({
    name: 'silence-16-44100-stereo.wav',
    expectedCodec: 'WAV_PCM',
    lossless: true,
    bytes: fs.statSync(silenceWavPath).size,
    sha256: sha256File(silenceWavPath),
  });

  // Synthetic EQ frequency-response test fixture (100 Hz low tone + 8000 Hz high tone) for R05 DSP tests
  const eqTestWavPath = path.join(OUT_DIR, 'eq-dual-tone-100hz-8khz-48000.wav');
  runFfmpeg(ffmpeg, [
    '-f', 'lavfi',
    '-i', 'aevalsrc=0.20*sin(2*PI*100*t)+0.20*sin(2*PI*8000*t)|0.20*sin(2*PI*100*t)+0.20*sin(2*PI*8000*t):s=48000:d=1.5',
    '-c:a', 'pcm_s16le',
    eqTestWavPath,
  ]);
  manifest.fixtures.push({
    name: 'eq-dual-tone-100hz-8khz-48000.wav',
    expectedCodec: 'WAV_PCM',
    lossless: true,
    bytes: fs.statSync(eqTestWavPath).size,
    sha256: sha256File(eqTestWavPath),
  });

  fs.writeFileSync(path.join(OUT_DIR, 'm03-codec-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Generated ${manifest.fixtures.length} valid fixtures and ${manifest.negativeFixtures.length} negative fixtures in ${OUT_DIR}`);
}

main();
