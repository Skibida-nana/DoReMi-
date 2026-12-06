import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import { test } from 'node:test';
import { parseFile } from 'music-metadata';
import { readTrackMetadata } from '../src/main/services/metadata-service';
import { extractReplayGainFromMetadata, parseReplayGainDb, parseReplayGainPeak } from '../src/shared/utils/replaygain';

const title = 'N\u1ed1t nh\u1ea1c Vi\u1ec7t';
const artist = 'Nguy\u1ec5n \u00c1nh';
const album = 'M\u00f9a thu H\u00e0 N\u1ed9i';
const cover = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNhkAAAAASUVORK5CYII=', 'base64');
const gains = {
  REPLAYGAIN_TRACK_GAIN: '-6.25 dB', REPLAYGAIN_TRACK_PEAK: '0.98',
  REPLAYGAIN_ALBUM_GAIN: '+2.50 dB', REPLAYGAIN_ALBUM_PEAK: '0.88',
};
const expectedGain = { trackGainDb: -6.25, trackPeak: 0.98, albumGainDb: 2.5, albumPeak: 0.88 };
const fileName = process.env.NALI_METADATA_BENCH;
const source = process.env.NRC03_FIXTURES ?? path.resolve('native/target/nrc03-fixtures');
const sample = (value: string) => Buffer.from(value);
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
const byte = (value: number) => Buffer.from([value]);
const be = (value: number) => { const data = Buffer.alloc(4); data.writeUInt32BE(value); return data; };
const le = (value: number) => { const data = Buffer.alloc(4); data.writeUInt32LE(value); return data; };
const sync = (size: number) => Buffer.from([size >> 21, size >> 14, size >> 7, size].map((n) => n & 127));

function id3Tag() {
  const tagFrame = (key: string, data: Buffer) => Buffer.concat([sample(key), sync(data.length), Buffer.alloc(2), data]);
  const textFrame = (key: string, text: string) => tagFrame(key, Buffer.concat([byte(3), sample(text)]));
  const frames = Buffer.concat([
    textFrame('TIT2', title), textFrame('TPE1', artist), textFrame('TALB', album),
    ...Object.entries(gains).map(([key, value]) => textFrame('TXXX', key + '\0' + value)),
    tagFrame('APIC', Buffer.concat([byte(3), sample('image/png\0\x03\0'), cover])),
  ]);
  return Buffer.concat([sample('ID3'), Buffer.from([4, 0, 0]), sync(frames.length), frames]);
}

function flacFixture(input: Buffer): Buffer {
  const blocks: Buffer[] = [];
  const createBlock = (type: number, payload: Buffer) => Buffer.concat([be(type * 0x1000000 + payload.length), payload]);
  let position = 4;
  for (;;) {
    const header = input.readUInt32BE(position);
    const end = position + 4 + (header & 0xffffff);
    const type = (header >>> 24) & 127;
    if (type !== 4 && type !== 6) blocks.push(createBlock(type, input.subarray(position + 4, end)));
    position = end;
    if (header >>> 31) break;
  }
  const comment = Object.entries({ TITLE: title, ARTIST: artist, ALBUM: album, ...gains })
    .map(([key, value]) => sample(key + '=' + value));
  const vendor = sample('NALI fixture');
  blocks.push(createBlock(4, Buffer.concat([le(vendor.length), vendor, le(comment.length),
    ...comment.flatMap((tag) => [le(tag.length), tag])])));
  blocks.push(createBlock(0x86, Buffer.concat([
    be(3), be(9), sample('image/png'), be(0), be(1), be(1), be(24), be(0), be(cover.length), cover,
  ])));
  return Buffer.concat([input.subarray(0, 4), ...blocks, input.subarray(position)]);
}

function alacFixture(input: Buffer): Buffer {
  const box = (name: string, ...payload: Buffer[]) => Buffer.concat([
    be(8 + payload.reduce((length, data) => length + data.length, 0)), Buffer.from(name, 'latin1'), ...payload,
  ]);
  const data = (type: number, value: Buffer) => box('data', be(type), be(0), value);
  const entries = [
    box('\xa9nam', data(1, sample(title))), box('\xa9ART', data(1, sample(artist))),
    box('\xa9alb', data(1, sample(album))), box('covr', data(14, cover)),
    ...Object.entries(gains).map(([key, value]) => box('----',
      box('mean', be(0), sample('com.apple.iTunes')), box('name', be(0), sample(key)), data(1, sample(value)))),
  ];
  const hdlr = box('hdlr', be(0), be(0), sample('mdir'), sample('appl'), Buffer.alloc(9));
  const metadata = box('udta', box('meta', be(0), hdlr, box('ilst', ...entries)));
  function atoms(bytes: Buffer): Buffer[] {
    const output = [];
    for (let offset = 0; offset < bytes.length;) {
      const length = bytes.readUInt32BE(offset);
      assert.ok(length >= 8 && offset + length <= bytes.length);
      output.push(bytes.subarray(offset, offset + length));
      offset += length;
    }
    return output;
  }
  const name = (atom: Buffer) => atom.toString('latin1', 4, 8);
  const top = atoms(input);
  const moov = top.pop()!;
  assert.equal(name(moov), 'moov', 'fixture requires moov after mdat so chunk offsets stay valid');
  return Buffer.concat([...top, box('moov', ...atoms(moov.subarray(8)).filter((atom) => name(atom) !== 'udta'), metadata)]);
}

function wavFixture(input: Buffer, tags: Buffer): Buffer {
  const size = tags.length + (tags.length % 2);
  return Buffer.concat([sample('RIFF'), le(input.length + size), input.subarray(8),
    sample('id3 '), le(tags.length), tags, Buffer.alloc(size - tags.length)]);
}

interface Metadata {
  rate: number | null;
  bits: number | null;
  duration: number | null;
  tags: Array<string | null>;
  replayGain: ReturnType<typeof extractReplayGainFromMetadata>;
  artwork: string | null;
}

async function parseJs(filename: string): Promise<Metadata | null> {
  try {
    const metadata = await parseFile(filename, { duration: true, skipCovers: false, skipPostHeaders: false });
    const { title, artist, album, picture } = metadata.common;
    return {
      rate: metadata.format.sampleRate ?? null, bits: metadata.format.bitsPerSample ?? null,
      duration: metadata.format.duration ?? null, tags: [title ?? null, artist ?? null, album ?? null],
      replayGain: extractReplayGainFromMetadata(metadata), artwork: picture?.[0] ? hash(picture[0].data) : null,
    };
  } catch {
    return null;
  }
}

function rustRow(line: string | undefined) {
  assert.ok(line);
  const [status, ms, rate, bits, duration, , artwork, ...hex] = line.split('\t');
  const tags = hex.map((tag) => Buffer.from(tag, 'hex').toString('utf8') || null);
  const row: Metadata | null = status === 'ok' ? {
    rate: rate ? Number(rate) : null, bits: bits ? Number(bits) : null, duration: duration ? Number(duration) : null,
    tags: tags.slice(0, 3), artwork: artwork || null,
    replayGain: {
      trackGainDb: parseReplayGainDb(tags[3]), trackPeak: parseReplayGainPeak(tags[4]),
      albumGainDb: parseReplayGainDb(tags[5]), albumPeak: parseReplayGainPeak(tags[6]),
    },
  } : null;
  return { row, ms: Number(ms) };
}

test('NRC-09 records native and existing parser parity on synthetic tagged media', {
  skip: fileName ? false : 'Set NALI_METADATA_BENCH to the offline Rust metadata_bench executable',
  timeout: 30_000,
}, async (context) => {
  const directory = await mkdtemp(path.resolve('native/target/nali-meta-'));
  const iterations = 250;
  try {
    const [flac, alac, wav] = await Promise.all([
      readFile(path.join(source, 'flac-24-96000.flac')),
      readFile(path.join(source, 'alac-24-96000.m4a')),
      readFile(path.join(source, 'wav-16-44100.wav')),
    ]);
    const id3 = id3Tag();
    const mpegFrame = Buffer.alloc(417);
    Buffer.from([0xff, 0xfb, 0x90, 0x64]).copy(mpegFrame);
    const corrupt = Buffer.from(id3.subarray(0, 96));
    sync(4096).copy(corrupt, 6);
    const fixtures = [
      ['FLAC', 'unicode.flac', flacFixture(flac)],
      ['ALAC', 'unicode.m4a', alacFixture(alac)],
      ['WAV', 'unicode.wav', wavFixture(wav, id3)],
      ['MP3', 'unicode.mp3', Buffer.concat([id3, ...Array<Buffer>(80).fill(mpegFrame)])],
      ['Bad ID3', 'truncated.mp3', corrupt],
      ['WAV bad ID3', 'truncated.wav', wavFixture(wav, corrupt)],
    ] as const;
    const filenames = await Promise.all(fixtures.map(async ([, name, bytes]) => {
      const filename = path.join(directory, name);
      await writeFile(filename, bytes);
      return filename;
    }));
    const raw = spawnSync(path.resolve(fileName!), [String(iterations), ...filenames], {
      encoding: 'utf8', windowsHide: true, timeout: 20_000,
    });
    assert.equal(raw.status, 0, raw.error?.message ?? raw.stderr);
    const lines = raw.stdout.split(/\r?\n/);
    for (let index = 0; index < fixtures.length; index++) {
      const [label] = fixtures[index];
      const filename = filenames[index];
      const original = await parseJs(filename);
      const start = performance.now();
      for (let run = 0; run < iterations; run++) await parseJs(filename);
      const jsMs = performance.now() - start;
      const native = rustRow(lines[index]);
      const rates = [jsMs, native.ms].map((ms) => Math.round(iterations * 1000 / ms));
      context.diagnostic(JSON.stringify({ label, iterations, jsMs, rustMs: native.ms,
        filesPerSecondJsRust: rates, js: original, rust: native.row }));
      if (index < 4) {
        assert.deepEqual(original?.tags, [title, artist, album], label);
        assert.deepEqual(original.replayGain, expectedGain, label);
        assert.equal(original.artwork, hash(cover), label);
        assert.ok(original.rate && original.duration && original.duration > 0, label);
      }
      if (label === 'FLAC') {
        assert.deepEqual(native.row, original);
      }
      if (label === 'ALAC') {
        const app = await readTrackMetadata(filename);
        assert.equal(app.sample_rate_hz, 96_000);
        assert.equal(app.bit_depth, 24);
        const appStart = performance.now();
        for (let run = 0; run < iterations; run++) await readTrackMetadata(filename);
        const appMs = performance.now() - appStart;
        context.diagnostic(JSON.stringify({ label: 'ALAC production library scan (covers skipped)',
          iterations, appMs, filesPerSecond: Math.round(iterations * 1000 / appMs),
          rate: app.sample_rate_hz, bits: app.bit_depth, durationMs: app.duration_ms }));
      }
      if (label === 'MP3') {
        assert.equal(native.row?.rate, null);
        assert.deepEqual(native.row?.tags, [title, artist, album]);
      }
      if (label === 'Bad ID3') {
        assert.equal(native.row, null);
        assert.equal(original, null);
      }
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
