// Hash the PCM payloads of deterministic WAV fixtures from scripts/nrc01/generate-fixtures.mjs.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open, readFile } from 'node:fs/promises';
import path from 'node:path';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/nrc03/hash-reference-pcm.mjs <fixture-dir>');

const { results } = JSON.parse(await readFile(path.join(directory, 'fixtures.json'), 'utf8'));
const hashes = [];

for (const fixture of results) {
  const name = path.basename(fixture.file);
  const filename = path.join(directory, name);
  const file = await open(filename);
  const header = Buffer.alloc(44);
  try {
    const { bytesRead } = await file.read(header);
    const { size } = await file.stat();
    if (bytesRead !== header.length || size !== fixture.bytes) throw new Error(`Truncated fixture: ${name}`);
  } finally {
    await file.close();
  }

  const dataBytes = header.readUInt32LE(40);
  if (header.toString('ascii', 0, 4) !== 'RIFF' ||
      header.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      header.readUInt32LE(16) !== 16 ||
      header.readUInt16LE(20) !== 1 ||
      header.readUInt16LE(22) !== fixture.channels ||
      header.readUInt32LE(24) !== fixture.rate ||
      header.readUInt16LE(34) !== fixture.bits ||
      header.toString('ascii', 36, 40) !== 'data' ||
      dataBytes !== fixture.frames * fixture.channels * fixture.bits / 8 ||
      dataBytes !== fixture.bytes - header.length) {
    throw new Error(`Unexpected NRC-01 fixture layout: ${name}`);
  }

  const hash = createHash('sha256');
  if (dataBytes > 0) {
    for await (const chunk of createReadStream(filename, { start: header.length, end: fixture.bytes - 1 })) {
      hash.update(chunk);
    }
  }
  hashes.push({ name, dataBytes, sha256: hash.digest('hex') });
}
process.stdout.write(JSON.stringify(hashes, null, 2) + '\n');
