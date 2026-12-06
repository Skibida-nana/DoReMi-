import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [addonPath, reportPath] = process.argv.slice(2);
if (!reportPath) throw Error('Usage: node verify-dsp-output.mjs <addon.node> <report.json>');
const addon = createRequire(import.meta.url)(resolve(addonPath));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const sampleRate = 48000;
const fixture = Buffer.alloc(44 + 4 * sampleRate * 12);
fixture.write('RIFF');
fixture.writeUInt32LE(fixture.length - 8, 4);
fixture.write('WAVEfmt ', 8);
fixture.writeUInt32LE(16, 16);
fixture.writeUInt16LE(1, 20);
fixture.writeUInt16LE(2, 22);
fixture.writeUInt32LE(sampleRate, 24);
fixture.writeUInt32LE(sampleRate * 4, 28);
fixture.writeUInt16LE(4, 32);
fixture.writeUInt16LE(16, 34);
fixture.write('data', 36);
fixture.writeUInt32LE(fixture.length - 44, 40);
for (let i = 44; i < fixture.length; i += 4) {
  const value = Math.round(200 * Math.sin(2 * Math.PI * (i - 44) / (4 * 48)));
  fixture.writeInt16LE(value, i);
  fixture.writeInt16LE(value, i + 2);
}
const dir = mkdtempSync(join(tmpdir(), 'not-fix1-pcm-'));
const source = join(dir, 'tone.wav');
const report = { fixtureSHA256: sha(fixture), addonSHA256: sha(readFileSync(addonPath)), samples: [] };
let track;
try {
  writeFileSync(source, fixture);
  track = new addon.AudioTrack(source, 1);
  report.source = track.info();
  const band = { enabled: false, filter: 'peaking', hz: 1000, db: -6, q: 1.41 };
  const settings = { revision: 0, mode: 'graphic', eqEnabled: true, graphic: Array(10).fill(0),
    parametric: Array.from({length: 8}, () => ({ ...band })), preampDb: 0, autoHeadroom: false,
    replayGainMode: 'off', preventClipping: true, volume: 1, muted: false, fadeSeconds: 0, spectrumEnabled: true };
  const measure = async (name, expectedDb) => {
    const target = track.setDsp({...settings, revision: ++settings.revision});
    if (settings.revision === 1) report.outputMode = track.play('shared', undefined, false, false).mode;
    let frame;
    const start = performance.now();
    do {
      await sleep(6);
      const tick = track.tick();
      assert(!tick.ended);
      frame = track.visualization();
      if (performance.now() - start > 2000) throw Error('No PCM meter after publication');
    } while (!frame || performance.now() - start < 330);
    const reference = report.samples[0]?.rms ?? frame.rms;
    const db = 20 * Math.log10(frame.rms / reference);
    report.samples.push({name, expectedDb, measuredDb: db, rms: frame.rms, peak: frame.peak,
      revision: settings.revision, target, underruns: track.metrics().buffer.underruns});
    assert(Math.abs(db - expectedDb) < 0.12, name);
  };
  await measure('flat', 0);
  settings.graphic[5] = 6;
  await measure('graphic +6 dB', 6);
  settings.mode = 'parametric';
  settings.parametric[7].enabled = true;
  await measure('parametric band 8 -6 dB', -6);
  settings.eqEnabled = false;
  await measure('EQ disabled', 0);
  settings.eqEnabled = true;
  settings.parametric[7].db = 6;
  settings.autoHeadroom = true;
  await measure('auto headroom', 0);
  settings.preampDb = -6;
  await measure('preamp', -6);
  settings.replayGainMode = 'track';
  settings.trackGainDb = -6;
  await measure('ReplayGain & preamp', -12);
  assert(report.samples.every(x => x.underruns === 0));
} catch (error) {
  report.failure = String(error);
  process.exitCode = 1;
} finally {
  track?.close();
  rmSync(source, {force:true});
  rmSync(dir, {recursive:true});
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
}
