import path from 'node:path';
import { defineConfig } from 'electron-vite';
import nrc02 from './electron.vite.nrc02.config';

export default defineConfig({
  ...nrc02,
  main: {
    ...nrc02.main,
    build: {
      ...nrc02.main?.build,
      rollupOptions: {
        input: {
          index: path.resolve('src/main/index.ts'),
          'nrc04-entry': path.resolve('src/main/native/experimental-entry.ts'),
          'nrc04-worker': path.resolve('src/main/native/audio-worker.ts'),
          'nrc02-worker': path.resolve('src/main/native/worker.ts'),
        },
      },
    },
  },
});
