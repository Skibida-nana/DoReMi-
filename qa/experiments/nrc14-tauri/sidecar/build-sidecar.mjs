import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(dir, '../../..');
const outFile = path.join(dir, '../src-tauri/resources/connect-sidecar.cjs');

fs.mkdirSync(path.dirname(outFile), { recursive: true });

const electronStubPlugin = {
  name: 'electron-stub',
  setup(buildApi) {
    buildApi.onResolve({ filter: /^electron$/ }, () => ({
      path: 'electron-stub',
      namespace: 'electron-stub',
    }));
    buildApi.onLoad({ filter: /.*/, namespace: 'electron-stub' }, () => ({
      contents: 'module.exports = {};',
      loader: 'js',
    }));
  },
};

await build({
  entryPoints: [path.join(dir, 'connect-sidecar.ts')],
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  outfile: outFile,
  external: ['better-sqlite3', '@mgz-dev/alac', 'qrcode'],
  plugins: [electronStubPlugin],
  sourcemap: false,
  minify: false,
  logLevel: 'info',
});

console.log(`[build-sidecar] Built ${outFile} (${fs.statSync(outFile).size} bytes)`);
