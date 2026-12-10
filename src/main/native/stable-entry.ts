import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerQuitCleanup } from '../utils/quit-cleanup';
import { stopAudioAnalyzer } from './analyzer-ipc';
import { enableExperimentalAudio, stopExperimentalAudio } from './audio-ipc';
import { NativeAudioService } from './audio-service';

if (!process.env.DOREMI_ENABLE_NRC15B) {
  process.env.DOREMI_ENABLE_NRC15B = '1';
}
if (!process.env.DOREMI_ENABLE_NRC15A) {
  process.env.DOREMI_ENABLE_NRC15A = '1';
}

const directory = path.dirname(fileURLToPath(import.meta.url));
const addonDirectory = app.isPackaged
  ? path.join(process.resourcesPath, 'nrc04')
  : path.resolve(directory, '../../native/target/nrc04');
const audioOptions = { worker: path.join(directory, 'nrc04-worker.js'), addonDirectory };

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
registerQuitCleanup(app, stopAudioAnalyzer);

await import('../index');
