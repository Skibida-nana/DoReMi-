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
          'nrc15b-stable-entry': path.resolve('src/main/native/stable-entry.ts'),
          'nrc04-worker': path.resolve('src/main/native/audio-worker.ts'),
          'nrc15b-analyzer-worker': path.resolve('src/main/native/analyzer-worker.ts'),
          'nrc02-worker': path.resolve('src/main/native/worker.ts'),
        },
      },
    },
  },
});
