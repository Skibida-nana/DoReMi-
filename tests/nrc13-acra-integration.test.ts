import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { IroResourceCoordinator } from '../src/main/services/resource/iro-resource-coordinator';
import {
  scheduleAcraOfflineJob,
  validateAcraOfflinePaths,
} from '../qa/experiments/nrc13-acra/acra-iro-scheduler';

test('NRC-13 ACRA: reuses IroResourceCoordinator & ADPO to defer speculative work and bound concurrency', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-acra-iro-'));
  try {
    const inputFile = path.join(tempRoot, 'tone.wav');
    const outputFile = path.join(tempRoot, 'tone.flac');
    await fs.writeFile(inputFile, Buffer.from('RIFF0000WAVE'));

    const coordinator = new IroResourceCoordinator(() => Date.now(), 0, 0);
    // Simulate battery-saver + active remote playback -> speculative work blocked, concurrency = 1
    const policy = coordinator.evaluate({
      playbackActivity: 'playing-remote',
      rendererVisible: false,
      networkRttMs: 120,
      networkThroughputBps: 512_000,
      activeScanRunning: false,
      visibilityState: 'minimized',
      powerState: 'battery-saver',
      hostState: 'disabled',
      lifecycleState: 'running',
    });

    const specRes = scheduleAcraOfflineJob(
      coordinator,
      {
        jobId: 'spec-1',
        kind: 'analyze',
        speculative: true,
        inputPath: inputFile,
        authorizedRoots: [tempRoot],
        execute: async () => {},
      },
      policy.allowSpeculativeWork,
    );
    assert.equal(specRes.accepted, false);
    assert.equal(specRes.reason, 'IRO_ADPO_SPECULATIVE_DEFERRED');

    let executed = false;
    let done!: () => void;
    const finished = new Promise<void>((resolve) => {
      done = resolve;
    });
    const userRes = scheduleAcraOfflineJob(coordinator, {
      jobId: 'user-conv-1',
      kind: 'convert',
      speculative: false,
      inputPath: inputFile,
      outputPath: outputFile,
      authorizedRoots: [tempRoot],
      execute: async () => {
        executed = true;
        done();
      },
    });
    assert.equal(userRes.accepted, true);
    await finished;
    assert.equal(executed, true);
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('NRC-13 ACRA: trust boundary rejects remote URLs, outside-root paths, and input==output aliasing', async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'doremi-acra-sec-'));
  const outsideFile = path.join(os.tmpdir(), 'outside-acra.wav');
  try {
    const insideFile = path.join(tempRoot, 'inside.wav');
    await fs.writeFile(insideFile, Buffer.from('RIFF'));
    await fs.writeFile(outsideFile, Buffer.from('RIFF'));

    await assert.rejects(
      () => validateAcraOfflinePaths('https://example.com/a.flac', undefined, [tempRoot]),
      /ACRA_REMOTE_STREAM_UNSUPPORTED/,
    );
    await assert.rejects(
      () => validateAcraOfflinePaths(outsideFile, undefined, [tempRoot]),
      /ACRA_UNAUTHORIZED_INPUT/,
    );
    await assert.rejects(
      () => validateAcraOfflinePaths(insideFile, insideFile, [tempRoot]),
      /ACRA_SAME_FILE_FORBIDDEN/,
    );
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true });
    await fs.rm(outsideFile, { force: true });
  }
});
