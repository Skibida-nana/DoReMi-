import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const targetDir = path.resolve(
  process.argv[2] || 'release/not-v1.2.0-unified-uat-r10/win-unpacked',
);
const exePath = path.join(targetDir, 'NOT-UNIFIED-UAT.exe');
const asarPath = path.join(targetDir, 'resources', 'app.asar');
const unpackedSqliteCandidates = [
  path.join(
    targetDir,
    'resources',
    'app.asar.unpacked',
    'node_modules',
    'better-sqlite3',
    'prebuilds',
    'win32-x64.node',
  ),
  path.join(
    targetDir,
    'resources',
    'app.asar.unpacked',
    'node_modules',
    'better-sqlite3',
    'build',
    'Release',
    'better_sqlite3.node',
  ),
];
const unpackedSqlite = unpackedSqliteCandidates.find((p) => fs.existsSync(p));

assert.ok(fs.existsSync(exePath), `Missing executable: ${exePath}`);
assert.ok(fs.existsSync(asarPath), `Missing app.asar: ${asarPath}`);
assert.ok(unpackedSqlite, `Missing unpacked native SQLite in: ${unpackedSqliteCandidates.join(' | ')}`);

const probeScript = `
const path = require('node:path');
const fs = require('node:fs');
const asar = ${JSON.stringify(asarPath)};
for (const rel of [
  'out/main/index.js',
  'out/preload/index.cjs',
  'out/renderer/index.html',
  'node_modules/qrcode/package.json',
  'node_modules/dijkstrajs/package.json',
  'node_modules/pngjs/package.json',
  'node_modules/music-metadata/package.json',
  'node_modules/better-sqlite3/package.json',
  'node_modules/@mgz-dev/alac/package.json'
]) {
  const full = path.join(asar, rel);
  if (!fs.existsSync(full)) throw new Error('Missing inside app.asar: ' + rel);
}
const QRCode = require(path.join(asar, 'node_modules/qrcode'));
const Database = require(path.join(asar, 'node_modules/better-sqlite3'));
const db = new Database(':memory:');
db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY); INSERT INTO t VALUES (1);');
const row = db.prepare('SELECT id FROM t').get();
db.close();
if (!row || row.id !== 1) throw new Error('SQLite in-memory check failed');
QRCode.toDataURL('NOT-UNIFIED-R10-CHECK').then((url) => {
  if (!url || !url.startsWith('data:image/png;base64,')) throw new Error('QRCode output invalid');
  console.log('PACKAGED_DEPS_OK qrLen=' + url.length);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
`;

const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' };
const out = execFileSync(exePath, ['-e', probeScript], {
  cwd: process.env.SystemRoot || 'C:\\Windows',
  env,
  encoding: 'utf8',
});
console.log(out.trim());
