// NRC-01 benchmark fixture generator (no FFmpeg required).
// Writes deterministic PCM WAV files (pseudo-music: tones + filtered noise so that
// lossless encoders cannot trivially compress them) into an output directory.
// FLAC / ALAC variants are produced afterwards by scripts/nrc01/transcode-fixtures.ps1
// through the documented Windows.Media.Transcoding (Media Foundation) API.
//
// Usage: node scripts/nrc01/generate-fixtures.mjs <outDir> [durationSeconds]
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve(process.argv[2] ?? 'qa/nrc01-fixtures');
const durationSeconds = Number(process.argv[3] ?? 120);
fs.mkdirSync(outDir, { recursive: true });

const specs = [
  { name: 'wav-16-44100', bits: 16, rate: 44100 },
  { name: 'wav-24-96000', bits: 24, rate: 96000 },
  { name: 'wav-24-192000', bits: 24, rate: 192000 },
  { name: 'wav-16-48000', bits: 16, rate: 48000 },
];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 0xffffffff;
  };
}

function writeWav(file, bits, rate, seconds, seed) {
  const channels = 2;
  const frames = Math.round(rate * seconds);
  const bytesPerSample = bits / 8;
  const dataBytes = frames * channels * bytesPerSample;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bytesPerSample, 28);
  header.writeUInt16LE(channels * bytesPerSample, 32);
  header.writeUInt16LE(bits, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  const fd = fs.openSync(file, 'w');
  fs.writeSync(fd, header);
  const rng = makeRng(seed);
  const chunkFrames = 65536;
  const max = bits === 16 ? 32767 : 8388607;
  let lpL = 0;
  let lpR = 0;
  for (let start = 0; start < frames; start += chunkFrames) {
    const n = Math.min(chunkFrames, frames - start);
    const buf = Buffer.alloc(n * channels * bytesPerSample);
    for (let i = 0; i < n; i += 1) {
      const t = (start + i) / rate;
      // slow "melody" + harmonics + low-passed noise floor (~ -30 dBFS)
      const f0 = 220 * Math.pow(2, Math.floor(t * 2) % 12 / 12);
      const tone = 0.35 * Math.sin(2 * Math.PI * f0 * t) + 0.15 * Math.sin(2 * Math.PI * f0 * 2.01 * t)
        + 0.08 * Math.sin(2 * Math.PI * f0 * 3.02 * t);
      lpL = lpL * 0.85 + (rng() * 2 - 1) * 0.15;
      lpR = lpR * 0.85 + (rng() * 2 - 1) * 0.15;
      const l = Math.max(-1, Math.min(1, tone + lpL * 0.35));
      const r = Math.max(-1, Math.min(1, tone * 0.9 + lpR * 0.35));
      const off = i * channels * bytesPerSample;
      if (bits === 16) {
        buf.writeInt16LE(Math.round(l * max), off);
        buf.writeInt16LE(Math.round(r * max), off + 2);
      } else {
        buf.writeIntLE(Math.round(l * max), off, 3);
        buf.writeIntLE(Math.round(r * max), off + 3, 3);
      }
    }
    fs.writeSync(fd, buf);
  }
  fs.closeSync(fd);
  return { file, bits, rate, channels, frames, bytes: 44 + dataBytes };
}

const results = specs.map((spec, index) =>
  writeWav(path.join(outDir, `${spec.name}.wav`), spec.bits, spec.rate, durationSeconds, 0x9e3779b9 + index));
fs.writeFileSync(path.join(outDir, 'fixtures.json'), JSON.stringify({ durationSeconds, results }, null, 2));
console.log(JSON.stringify(results, null, 2));
