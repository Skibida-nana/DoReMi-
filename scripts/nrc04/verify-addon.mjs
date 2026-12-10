import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [addonPath, fixturePath, report] = process.argv.slice(2);
if (!addonPath || !fixturePath || !report) {
  throw new Error('Usage: node scripts/nrc04/verify-addon.mjs <addon.node> <fixture.wav> <report.json>');
}
const require = createRequire(import.meta.url);
const addon = require(path.resolve(addonPath));
const fixture = path.resolve(fixturePath);
const checks = [];
const pass = (name, evidence) => checks.push({ name, status: 'pass', evidence });
const physical = (name, evidence) => checks.push({ name, status: 'physical-uat', evidence });
const devices = new addon.AudioDevices();
const endpoints = devices.list();
pass('endpoint enumeration and callback registration', {
  count: endpoints.length, defaultPresent: endpoints.some((endpoint) => endpoint.isDefault),
});
assert.equal(typeof devices.changed(), 'boolean');
assert.equal(addon.ping(), true);
assert.equal(typeof addon.checksum(Buffer.from('nrc04')), 'number');
pass('NRC-02 addon exports');

async function waitFor(track, predicate) {
  const end = performance.now() + 5_000;
  let last;
  while (performance.now() < end) {
    last = track.tick();
    if (predicate(last)) return last;
    await delay(10);
  }
  throw new Error(`Audio progress deadline (position ${last?.positionSeconds})`);
}

if (endpoints.some((endpoint) => endpoint.isDefault)) {
  const track = new addon.AudioTrack(fixture, 1);
  const { durationSeconds, sampleRateHz } = track.info();
  assert.ok(durationSeconds > 2);
  assert.throws(() => track.play('shared', '{invalid-endpoint}', false), { message: 'DEVICE_NOT_FOUND' });
  pass('unknown endpoint rejected');
  const started = performance.now();
  const cpu = process.cpuUsage();
  const shared = track.play('shared', null, false);
  assert.equal(shared.mode, 'shared');
  const start = await waitFor(track, (tick) => tick.positionSeconds > 0);
  const firstClockMs = performance.now() - started;
  assert.ok(track.pause() >= start.positionSeconds);
  assert.ok(Math.abs(track.seek(durationSeconds - 1) - (durationSeconds - 1)) <= 1 / sampleRateHz);
  track.play('shared', null, false);
  const sharedEnd = await waitFor(track, (tick) => tick.ended);
  assert.ok(Math.abs(sharedEnd.positionSeconds - durationSeconds) <= 1 / sampleRateHz);
  const cpuUs = process.cpuUsage(cpu);
  pass('shared render, pause, seek and drain', {
    firstClockMs,
    finalPositionSeconds: sharedEnd.positionSeconds,
    elapsedMs: performance.now() - started,
    cpuMilliseconds: (cpuUs.user + cpuUs.system) / 1_000,
    rssBytes: process.memoryUsage.rss(),
  });
  const exclusive = new addon.AudioTrack(fixture, 2);
  try {
    exclusive.seek(durationSeconds - 1);
    const negotiated = exclusive.play('exclusive', null, false);
    assert.equal(negotiated.mode, 'exclusive');
    const end = await waitFor(exclusive, (tick) => tick.ended);
    assert.ok(Math.abs(end.positionSeconds - durationSeconds) <= 1 / sampleRateHz);
    pass('exclusive exact negotiation, device clock and drain', { finalPositionSeconds: end.positionSeconds });
  } catch (error) {
    exclusive.pause();
    if (!['DEVICE_IN_USE', 'OUTPUT_FORMAT_UNSUPPORTED', 'DEVICE_INVALIDATED'].includes(error.message)) throw error;
    physical('exclusive on the default endpoint', { code: error.message });
    if (error.message !== 'DEVICE_INVALIDATED') {
      const fallback = exclusive.play('exclusive', null, true);
      assert.equal(fallback.mode, 'shared');
      assert.equal(fallback.fallbackReason, error.message);
      await waitFor(exclusive, (tick) => tick.positionSeconds > durationSeconds - 1);
      exclusive.pause();
      pass('exclusive error falls back to shared', { code: fallback.fallbackReason });
    }
  }
} else {
  const track = new addon.AudioTrack(fixture, 1);
  assert.throws(() => track.play('shared', null, false), { message: 'DEVICE_NOT_FOUND' });
  physical('shared and exclusive render', { code: 'DEVICE_NOT_FOUND' });
}

const other = spawnSync(process.execPath, ['-e', 'require(process.argv[1]); process.abort();', path.resolve(addonPath)], {
  stdio: 'ignore', windowsHide: true, timeout: 2_500,
});
assert.ok(!other.error && other.status !== 0);
assert.equal(addon.ping(), true);
pass('separate addon process crash leaves parent usable', { exitCode: other.status, signal: other.signal });
const hang = spawnSync(process.execPath, ['-e', 'require(process.argv[1]); setInterval(() => {}, 1000);', path.resolve(addonPath)], {
  stdio: 'ignore', windowsHide: true, timeout: 400,
});
assert.equal(hang.error?.code, 'ETIMEDOUT');
assert.equal(addon.ping(), true);
pass('separate addon process timeout leaves parent usable');

const result = JSON.stringify({ host: 'Node', checks }, null, 2) + '\n';
writeFileSync(report, result);
process.stdout.write(result);
