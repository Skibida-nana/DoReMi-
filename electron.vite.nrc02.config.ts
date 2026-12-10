import path from 'node:path';
import { defineConfig } from 'electron-vite';
import stable from './electron.vite.config';

export default defineConfig({
  ...stable,
  main: {
    ...stable.main,
    build: {
      ...stable.main?.build,
      rollupOptions: {
        input: {
          index: path.resolve('src/main/index.ts'),
          'nrc02-entry': path.resolve('src/main/native/experimental-entry.ts'),
          'nrc02-worker': path.resolve('src/main/native/worker.ts'),
        },
      },
    },
  },
});
