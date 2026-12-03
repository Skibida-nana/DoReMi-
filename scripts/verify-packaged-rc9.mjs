import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..');

const dirFlagIdx = process.argv.indexOf('--dir');
const customRelDir =
  dirFlagIdx >= 0 && process.argv[dirFlagIdx + 1]
    ? process.argv[dirFlagIdx + 1]
    : fs.existsSync(path.join(projectRoot, 'release', 'v1.0.0-rc.9-uat-fix', 'win-unpacked', 'DoReMi.exe'))
      ? path.join('release', 'v1.0.0-rc.9-uat-fix')
      : path.join('release', 'v1.0.0-rc.9');
const releaseBaseDir = path.resolve(projectRoot, customRelDir);
const verifyUatFix = process.argv.includes('--uat-fix') || releaseBaseDir.includes('v1.0.0-rc.9-uat-fix');
const reportFlagIdx = process.argv.indexOf('--report');
const reportOut = reportFlagIdx >= 0
  ? path.resolve(projectRoot, process.argv[reportFlagIdx + 1])
  : path.join(projectRoot, 'qa', 'logs', 'phase65-packaged-rc9-verification.json');

function resolvePackagedExecutable(candidateDir) {
  const unpacked = path.join(candidateDir, 'win-unpacked');
  return ['NỐT.exe', 'DoReMi.exe']
    .map((filename) => path.join(unpacked, filename))
    .find((filename) => fs.existsSync(filename)) ?? path.join(unpacked, 'NỐT.exe');
}

const packagedExe = resolvePackagedExecutable(releaseBaseDir);
const asarPath = path.join(releaseBaseDir, 'win-unpacked', 'resources', 'app.asar');
const unpackedSqliteNode = path.join(
  releaseBaseDir,
  'win-unpacked',
  'resources',
  'app.asar.unpacked',
  'node_modules',
  'better-sqlite3',
  'prebuilds',
  'win32-x64.node',
);

const useDevRuntime = process.argv.includes('--dev');
const fixTwo = process.argv.includes('--fix2');
const fixThree = process.argv.includes('--fix3');
const fixFour = process.argv.includes('--fix4');
const fixFourR2 = process.argv.includes('--fix4r2');
const upgradeFlag = process.argv.indexOf('--upgrade-from');
if (!useDevRuntime) {
  assert.equal(fs.existsSync(packagedExe), true, `Missing packaged executable at ${packagedExe}`);
  assert.equal(fs.existsSync(asarPath), true, `Missing app.asar at ${asarPath}`);
  assert.equal(
    fs.existsSync(unpackedSqliteNode),
    true,
    `Missing unpacked win32-x64.node at ${unpackedSqliteNode}`,
  );

  const asarContent = fs.readFileSync(asarPath, 'latin1');
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).version;
  const requiredTokens = [
    `"version": "${pkgVersion}"`,
    'HostPowerManager',
    'destroyScopedAgents',
    'getPooledSocketCounts',
    'HostResourceSampler',
    'connect:host-set-power-policy',
    'connect:host-get-resource-breakdown',
    'keep-awake-streaming',
    'keep-awake-host-on',
  ];
  if (verifyUatFix) {
    requiredTokens.push(
      'getUtf8ByteLength',
      'verifyPublicEndpointReadiness',
      'upstreamMountBehavior',
      'remoteLastShutdownReason',
    );
  }
  for (const requiredToken of requiredTokens) {
    assert.equal(
      asarContent.includes(requiredToken),
      true,
      `Expected token "${requiredToken}" inside packaged app.asar`,
    );
  }
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-rc9-pkg-verify-'));
const tmpUserData = path.join(tmpRoot, 'userdata');
const tmpMusicDir = path.join(tmpRoot, 'music');
fs.mkdirSync(tmpUserData, { recursive: true });
fs.mkdirSync(tmpMusicDir, { recursive: true });

const ffmpeg =
  process.env.FFMPEG_PATH ||
  (process.env.DOREMI_REAL_FFMPEG_DIR
    ? path.join(process.env.DOREMI_REAL_FFMPEG_DIR, 'ffmpeg.exe')
    : 'ffmpeg');
const sampleFlac = path.join(tmpMusicDir, 'Packaged-RC9-Verify.flac');
const ffRes = spawnSync(
  ffmpeg,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=44100:duration=3',
    '-ac',
    '2',
    '-sample_fmt',
    's16',
    '-c:a',
    'flac',
    sampleFlac,
  ],
  { windowsHide: true, timeout: 20_000 },
);
if (ffRes.status !== 0 || !fs.existsSync(sampleFlac)) {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  const detail = ffRes.error?.message ?? ffRes.stderr?.toString('utf8').trim();
  throw new Error(`FFmpeg could not generate the FLAC smoke-test fixture: ${detail || ffRes.status}`);
}

try {
  // Boot 1: Full functional run inside real packaged DoReMi.exe
  const boot1Json = path.join(tmpRoot, 'boot1.json');
  const env1 = {
    ...process.env,
    DOREMI_SMOKE_TEST: '1',
    DOREMI_SMOKE_EXTENDED: '1',
    DOREMI_SMOKE_PHASE: 'boot1',
    DOREMI_SMOKE_USER_DATA: tmpUserData,
    DOREMI_SMOKE_AUDIO_FILE: sampleFlac,
    DOREMI_SMOKE_OUT: boot1Json,
    ...(fixTwo || fixThree || fixFour || fixFourR2 ? { DOREMI_SMOKE_FIX2: '1' } : {}),
  };
  delete env1.ELECTRON_RUN_AS_NODE;

  const targetBin = useDevRuntime
    ? path.join(projectRoot, 'node_modules', 'electron', 'dist', 'electron.exe')
    : packagedExe;
  const targetArgs = useDevRuntime ? [path.join(projectRoot, 'out', 'main', 'index.js')] : [];

  const r1 = spawnSync(targetBin, targetArgs, {
    cwd: projectRoot,
    env: env1,
    encoding: 'utf8',
    timeout: 45_000,
    windowsHide: true,
  });

  const boot1 = fs.existsSync(boot1Json) ? JSON.parse(fs.readFileSync(boot1Json, 'utf8')) : null;
  if (r1.status !== 0 || !boot1?.ok || !boot1?.extendedReport) {
    throw new Error(
      `Packaged RC.9 Boot 1 failed (status=${r1.status}): ${JSON.stringify(boot1)} stderr=${r1.stderr}`,
    );
  }

  const ext1 = boot1.extendedReport;
  if (!useDevRuntime) {
    assert.equal(boot1.isPackaged, true);
  }
  assert.equal(ext1.localCanPlay, true);
  assert.equal(ext1.defaultPowerPolicy, 'follow-system');
  assert.equal(ext1.blockerDuringHostOnPolicy, true);
  assert.equal(ext1.blockerDuringFollowPolicy, false);
  assert.equal(ext1.blockerDuringStreamGrace, true);
  assert.equal(ext1.remoteCanPlay, true);
  assert.equal(ext1.durationsMatch, true);
  assert.equal(ext1.resourceBreakdownSampled, true);
  assert.equal(ext1.reconnectedState, 'CONNECTED_LAN');
  assert.equal(ext1.disconnectedState, 'disconnected');
  assert.equal(ext1.stoppedState, 'STOPPED');
  assert.equal(ext1.stoppedBlockerActive, false);
  assert.equal(ext1.stoppedActiveStreams, 0);
  if (useDevRuntime || verifyUatFix) {
    assert.equal(ext1.rendererHasGlobalBuffer, false);
    assert.equal(ext1.pairingPreviewValid2048, true);
    assert.equal(ext1.pairingPreviewRejected2049, true);
  }
  if (process.argv.includes('--phase66')) {
    assert.equal(ext1.playbackContextIpcAvailable, true);
    assert.equal(ext1.remoteBuffer?.managedBytes, 0);
    assert.equal(ext1.remoteBuffer?.reservedBytes, 0);
    assert.equal(ext1.remoteBuffer?.policyState, 'SPECULATIVE_NETWORK_DISABLED');
  }
  if (fixTwo || fixThree || fixFour || fixFourR2) {
    assert.equal(ext1.playbackTrace?.sessionRecorded, true);
    assert.equal(ext1.playbackTrace?.redacted, true);
    assert.match(
      ext1.playbackTrace?.build.buildId,
      fixFourR2
        ? /^phase66\.7-uat-fix4-r2-/
        : fixFour
          ? /^phase66\.7-uat-fix4-/
          : fixThree
            ? /^phase66\.7-uat-fix3-/
            : /phase66\.7-uat-fix2/,
    );
    assert.match(ext1.playbackTrace?.build.sourceRevision, /^[0-9a-f]{7,40}$/);
  }

  // Boot 2: Restart packaged DoReMi.exe against same isolated userData to prove SQLite v10 + DPAPI auth + power policy persistence
  const boot2Json = path.join(tmpRoot, 'boot2.json');
  const env2 = {
    ...process.env,
    DOREMI_SMOKE_TEST: '1',
    DOREMI_SMOKE_EXTENDED: '1',
    DOREMI_SMOKE_PHASE: 'boot2_verify_persistence',
    DOREMI_SMOKE_USER_DATA: tmpUserData,
    DOREMI_SMOKE_OUT: boot2Json,
  };
  delete env2.ELECTRON_RUN_AS_NODE;

  const r2 = spawnSync(targetBin, targetArgs, {
    cwd: projectRoot,
    env: env2,
    encoding: 'utf8',
    timeout: 30_000,
    windowsHide: true,
  });
  const boot2 = fs.existsSync(boot2Json) ? JSON.parse(fs.readFileSync(boot2Json, 'utf8')) : null;
  if (r2.status !== 0 || !boot2?.ok || !boot2?.extendedReport) {
    throw new Error(
      `Packaged RC.9 Boot 2 failed (status=${r2.status}): ${JSON.stringify(boot2)} stderr=${r2.stderr}`,
    );
  }

  const ext2 = boot2.extendedReport;
  assert.equal(ext2.persistedTrackCount, 1);
  assert.equal(ext2.persistedPowerPolicy, 'keep-awake-streaming');
  assert.equal(ext2.persistedAuthorizedDevices, 1);
  assert.equal(ext2.persistedRememberedHosts, 1);

  let upgrade = null;
  if (upgradeFlag >= 0) {
    const oldExe = resolvePackagedExecutable(path.resolve(projectRoot, process.argv[upgradeFlag + 1]));
    const oldProfile = path.join(tmpRoot, 'older-profile');
    fs.mkdirSync(oldProfile, { recursive: true });
    const oldResult = path.join(tmpRoot, 'old-result.json');
    const upgradedResult = path.join(tmpRoot, 'upgrade-result.json');
    const fromOld = spawnSync(oldExe, [], {
      cwd: projectRoot, windowsHide: true, timeout: 45_000, encoding: 'utf8',
      env: { ...env1, DOREMI_SMOKE_FIX2: '', DOREMI_SMOKE_USER_DATA: oldProfile, DOREMI_SMOKE_OUT: oldResult },
    });
    assert.equal(fromOld.status, 0, fromOld.stderr);
    assert.equal(JSON.parse(fs.readFileSync(oldResult, 'utf8')).isPackaged, true);
    const fromNew = spawnSync(targetBin, targetArgs, {
      cwd: projectRoot, windowsHide: true, timeout: 30_000, encoding: 'utf8',
      env: { ...env2, DOREMI_SMOKE_USER_DATA: oldProfile, DOREMI_SMOKE_OUT: upgradedResult },
    });
    assert.equal(fromNew.status, 0, fromNew.stderr);
    upgrade = JSON.parse(fs.readFileSync(upgradedResult, 'utf8')).extendedReport;
    assert.deepEqual(upgrade, ext2);
  }

  let search = null;
  if (process.argv.includes('--search')) {
    const searchProfile = path.join(tmpRoot, 'search-profile');
    const searchMusic = path.join(tmpRoot, 'search-music');
    const searchResult = path.join(tmpRoot, 'search-result.json');
    fs.mkdirSync(searchProfile);
    fs.mkdirSync(searchMusic);
    const first = path.join(searchMusic, 'SearchStart.flac');
    fs.copyFileSync(sampleFlac, first);
    const followup = spawnSync(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
      '-i', 'sine=frequency=550:sample_rate=44100:duration=3',
      '-ac', '2', '-sample_fmt', 's16', '-c:a', 'flac', path.join(searchMusic, 'SearchFollowup.flac'),
    ], { windowsHide: true, timeout: 20_000, encoding: 'utf8' });
    assert.equal(followup.status, 0, followup.stderr);
    const run = spawnSync(targetBin, targetArgs, {
      cwd: projectRoot, windowsHide: true, timeout: 45_000, encoding: 'utf8',
      env: {
        ...env1, DOREMI_SMOKE_FIX2: '', DOREMI_SMOKE_SEARCH: '1',
        DOREMI_SMOKE_USER_DATA: searchProfile, DOREMI_SMOKE_AUDIO_FILE: first, DOREMI_SMOKE_OUT: searchResult,
      },
    });
    const result = fs.existsSync(searchResult) ? JSON.parse(fs.readFileSync(searchResult, 'utf8')) : null;
    assert.equal(run.status, 0, JSON.stringify({ result, stderr: run.stderr }));
    assert.equal(result.isPackaged, !useDevRuntime);
    search = result.extendedReport.searchContinuity;
    assert.deepEqual(search.map(({ source }) => source), ['local', 'lan']);
  }

  fs.mkdirSync(path.dirname(reportOut), { recursive: true });
  fs.writeFileSync(
    reportOut,
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        packagedExecutable: useDevRuntime
          ? 'dev:electron'
          : path.relative(projectRoot, packagedExe).replace(/\\/g, '/'),
        ...(useDevRuntime ? {} : {
          packagedExecutableSha256: crypto.createHash('sha256').update(fs.readFileSync(packagedExe)).digest('hex'),
          appAsarSha256: crypto.createHash('sha256').update(fs.readFileSync(asarPath)).digest('hex'),
        }),
        version: '1.0.0-rc.9',
        boot1Functional: ext1,
        boot2Persistence: ext2,
        ...(upgrade ? { upgradeFromPreviousCandidate: upgrade } : {}),
        ...(search ? { searchContinuity: search } : {}),
      },
      null,
      2,
    ),
    'utf8',
  );
  console.log(`PACKAGED_RC9_FUNCTIONAL_VERIFICATION_OK -> ${reportOut}`);
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
