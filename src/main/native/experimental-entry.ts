import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerQuitCleanup } from '../utils/quit-cleanup';
import { enableExperimentalAudio, stopExperimentalAudio } from './audio-ipc';
import { stopAudioAnalyzer } from './analyzer-ipc';
import { NativeAudioService } from './audio-service';

const enabled = process.argv.includes('--nrc02-native-core');
const runVerification = process.argv.includes('--nrc02-verify');
const nrc04Build = path.basename(fileURLToPath(import.meta.url)) === 'nrc04-entry.js';
const nrc15aEnabled =
  process.argv.includes('--nrc15a') ||
  process.argv.includes('--nrc15b') ||
  process.env.DOREMI_ENABLE_NRC15A === '1' ||
  process.env.DOREMI_ENABLE_NRC15B === '1';
const enableAudio =
  nrc04Build && (process.argv.includes('--nrc04-native-audio') || nrc15aEnabled);
const verifyAudio = nrc04Build && process.argv.includes('--nrc04-verify');
const directory = path.dirname(fileURLToPath(import.meta.url));
const nativeResource = nrc04Build ? 'nrc04' : 'nrc02';
const addonDirectory = app.isPackaged
  ? path.join(process.resourcesPath, nativeResource)
  : path.resolve(directory, '../../native/target', nativeResource);
const audioOptions = { worker: path.join(directory, 'nrc04-worker.js'), addonDirectory };
const smokeProfile = process.env.DOREMI_SMOKE_TEST === '1' && process.env.DOREMI_SMOKE_USER_DATA;
const hasExplicitUserData = process.argv.some((a) => a.startsWith('--user-data-dir='));
if (!smokeProfile && !hasExplicitUserData && !process.argv.includes('--diagnostic-profile')) process.argv.push('--diagnostic-profile');

if (enableAudio) {
  enableExperimentalAudio(
    (emit) => new NativeAudioService(audioOptions, emit),
    () => {
      const addonExists = fs.existsSync(path.join(audioOptions.addonDirectory, 'addon.node'));
      return {
        protocolVersion: 1,
        enabled: addonExists,
        codecs: {
          FLAC: addonExists ? 'verified' : 'unsupported',
          ALAC: addonExists ? 'verified' : 'unsupported',
          WAV_PCM: addonExists ? 'verified' : 'unsupported',
        },
        outputModes: {
          shared: addonExists ? 'implemented' : 'unsupported',
          exclusive: addonExists ? 'implemented' : 'unsupported',
        },
        pureAudio: addonExists ? 'implemented' : 'unsupported',
        dsp: addonExists ? 'implemented' : 'unsupported',
      };
    },
  );
  registerQuitCleanup(app, stopExperimentalAudio);
}
registerQuitCleanup(app, stopAudioAnalyzer);

if (verifyAudio) {
  const { verifyNativeAudio } = await import('./verify-audio');
  void verifyNativeAudio(audioOptions);
} else {
  await import('../index');
}

async function startExperimental(): Promise<void> {
  const worker = path.join(directory, 'nrc02-worker.js');
  const { NativeService } = await import('./service');
  const native = new NativeService({ enabled, worker, addonDirectory });
  if (enabled) registerQuitCleanup(app, () => native.stop());
  await app.whenReady();
  if (runVerification) {
    const { runNativeVerification } = await import('./verify');
    await runNativeVerification({ worker, addonDirectory, native });
  } else {
    const start = performance.now();
    try {
      const capabilities = await native.start();
      console.info('[NRC-02] READY', JSON.stringify({ ...capabilities, handshakeMs: performance.now() - start }));
    } catch (error) {
      console.error('[NRC-02] FAILED', error instanceof Error ? error.message : 'UNEXPECTED');
    }
  }
}

if (!verifyAudio && (enabled || runVerification)) {
  // Electron can deliver ready only after evaluation of the ESM app entry completes.
  void startExperimental().catch((error: unknown) => {
    console.error('[NRC-02] FAILED', error instanceof Error ? error.message : 'UNEXPECTED');
    if (runVerification) app.quit();
  });
}
