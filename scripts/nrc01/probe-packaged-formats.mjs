import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [exe, fixtures, output] = process.argv.slice(2);
if (!exe || !fixtures || !output) {
  throw new Error('Usage: node scripts/nrc01/probe-packaged-formats.mjs <exe> <fixtureDir> <outputJson>');
}

const inputs = [
  'flac-16-44100.flac',
  'flac-24-96000.flac',
  'flac-24-192000.flac',
  'alac-16-44100.m4a',
  'alac-24-96000.m4a',
  'wav-16-44100.wav',
  'wav-24-96000.wav',
  'wav-24-192000.wav',
];

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const samples = [];
for (const fixture of inputs) {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'not-nrc-format-'));
  try {
    const profile = path.join(temp, 'profile');
    const music = path.join(temp, 'music');
    const raw = path.join(temp, 'result.json');
    const input = path.join(music, fixture);
    mkdirSync(profile);
    mkdirSync(music);
    copyFileSync(path.join(fixtures, fixture), input);
    const processResult = spawnSync(path.resolve(exe), [], {
      env: {
        ...env,
        DOREMI_SMOKE_TEST: '1',
        DOREMI_SMOKE_USER_DATA: profile,
        DOREMI_SMOKE_EXTENDED: '1',
        DOREMI_SMOKE_PHASE: 'boot1',
        DOREMI_SMOKE_SEARCH: '',
        DOREMI_SMOKE_FIX2: '',
        DOREMI_SMOKE_AUDIO_FILE: input,
        DOREMI_SMOKE_OUT: raw,
      },
      timeout: 30_000,
      encoding: 'utf8',
      windowsHide: true,
    });
    if (processResult.error) throw processResult.error;
    if (!existsSync(raw)) {
      throw new Error(`Packaged process exited with status ${processResult.status} without a smoke report`);
    }
    const result = JSON.parse(readFileSync(raw, 'utf8'));
    const probe = result.extendedReport;
    const ok = processResult.status === 0 && result.ok && result.isPackaged
      && probe?.localCanPlay && probe.remoteCanPlay && probe.durationsMatch;
    if (!ok) throw new Error(result.reason ?? 'Packaged media readiness check failed');
    samples.push({
      fixture,
      status: 'PASS',
      electron: result.appInfo.electronVersion,
      localDurationSeconds: probe.localDurationSec,
      loopbackLanDurationSeconds: probe.remoteDurationSec,
      sampledHostResources: probe.resourceBreakdownSampled,
      activeStreamsAfterStop: probe.stoppedActiveStreams,
      powerBlockerAfterStop: probe.stoppedBlockerActive,
    });
  } catch (error) {
    // Raw smoke errors may contain local paths. Keep those in the local console.
    console.error(fixture, error.message);
    samples.push({ fixture, status: error.code === 'ENOENT' ? 'BLOCKED' : 'FAIL' });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

writeFileSync(output, JSON.stringify({
  method: 'Packaged extended smoke, fresh profile and one fixture per boot. Local and pinned LAN loopback HTMLAudioElement canplay only.',
  samples,
}, null, 2) + '\n');
process.exitCode = samples.every(({ status }) => status === 'PASS') ? 0 : 1;
