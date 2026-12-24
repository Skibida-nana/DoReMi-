import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(moduleDir, '..', '..');
const exePath = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'win-unpacked', 'NOT-Host-v2-UAT.exe');
const asarPath = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'win-unpacked', 'resources', 'app.asar');
const addonPath = path.join(projectRoot, 'release', 'windows-host-v2-uat', 'win-unpacked', 'resources', 'nrc04', 'addon.node');
const ffmpegExe = 'D:\\ffmpeg-2026-11-23-git-05c674c913-full_build\\bin\\ffmpeg.exe';

assert.ok(fs.existsSync(exePath), `Missing packaged exe: ${exePath}`);
assert.ok(fs.existsSync(asarPath), `Missing app.asar: ${asarPath}`);
assert.ok(fs.existsSync(addonPath), `Missing addon.node: ${addonPath}`);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'not-pkg-v2-verify-'));
const flacPath = path.join(tmpRoot, 'analyzer-test.flac');
const dbPath = path.join(tmpRoot, 'test-migration.db');

try {
  if (fs.existsSync(ffmpegExe)) {
    execFileSync(
      ffmpegExe,
      ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-ar', '44100', '-sample_fmt', 's16', flacPath],
      { stdio: 'pipe', windowsHide: true },
    );
  }

  const probeScript = `
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const asar = ${JSON.stringify(asarPath)};
const addonPath = ${JSON.stringify(addonPath)};
const flacPath = ${JSON.stringify(flacPath)};
const dbPath = ${JSON.stringify(dbPath)};

// 1. Verify app.asar contents
for (const rel of [
  'out/main/index.js',
  'out/preload/index.cjs',
  'out/renderer/index.html',
  'node_modules/qrcode/package.json',
  'node_modules/music-metadata/package.json',
  'node_modules/better-sqlite3/package.json',
  'node_modules/@mgz-dev/alac/package.json',
]) {
  assert.ok(fs.existsSync(path.join(asar, rel)), 'Missing inside app.asar: ' + rel);
}

// 2. Verify better-sqlite3 native ABI inside packaged Electron + migration & rollback safety
const Database = require(path.join(asar, 'node_modules/better-sqlite3'));
const QRCode = require(path.join(asar, 'node_modules/qrcode'));
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.exec('CREATE TABLE IF NOT EXISTS connect_authorized_devices (device_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, platform TEXT NOT NULL, auth_state TEXT NOT NULL, token_hash TEXT NOT NULL, token_salt TEXT NOT NULL, enrolled_at TEXT NOT NULL, last_activity_at TEXT, last_ip TEXT, revoked_at TEXT);');
db.prepare("INSERT INTO connect_authorized_devices VALUES ('dev-legacy-1','Old Phone','android','authorized','h','s','2026-12-01T00:00:00Z',NULL,NULL,NULL)").run();
db.exec('ALTER TABLE connect_authorized_devices ADD COLUMN client_installation_id TEXT; CREATE UNIQUE INDEX idx_connect_installation_id ON connect_authorized_devices(client_installation_id);');
const legacyRow = db.prepare("SELECT device_id, client_installation_id FROM connect_authorized_devices WHERE device_id = 'dev-legacy-1'").get();
assert.equal(legacyRow.device_id, 'dev-legacy-1');
assert.equal(legacyRow.client_installation_id, null);

// Rollback test on failed transaction
let rolledBack = false;
try {
  db.exec('BEGIN; INSERT INTO connect_authorized_devices (device_id, display_name, platform, auth_state, token_hash, token_salt, enrolled_at) VALUES ("dev-fail","X","android","authorized","h","s","2026-12-01"); INVALID_SQL_SYNTAX; COMMIT;');
} catch {
  db.exec('ROLLBACK;');
  rolledBack = true;
}
assert.equal(rolledBack, true);
assert.equal(db.prepare('SELECT COUNT(*) AS c FROM connect_authorized_devices').get().c, 1);
db.close();

// 3. Verify packaged Rust Native Core (nrc04/addon.node) + Native Analyzer
const addon = require(addonPath);
assert.equal(addon.ping(), true);
const rawCaps = addon.getCapabilities();
const caps = typeof rawCaps === 'string' ? JSON.parse(rawCaps) : rawCaps;
assert.ok(caps);
(async () => {
  let analyzerResult = null;
  if (fs.existsSync(flacPath)) {
    const raw = await addon.analyzeTrackSpectrum('00000000-0000-4000-8000-000000000001', flacPath, 2048, 'combined');
    analyzerResult = typeof raw === 'string' ? JSON.parse(raw) : raw;
    assert.ok(analyzerResult);
  }
  const qr = await QRCode.toDataURL('doremi-pair://v1?test=1');
  assert.ok(qr.startsWith('data:image/png;base64,'));
  console.log(JSON.stringify({
    ok: true,
    asarVerified: true,
    sqliteAbiVerified: true,
    migrationPreservedLegacy: true,
    rollbackVerified: true,
    addonPing: addon.ping(),
    addonCapabilities: caps,
    analyzerVerified: Boolean(analyzerResult),
    analyzerSampleRate: analyzerResult?.sampleRateHz ?? analyzerResult?.sample_rate_hz ?? null,
    qrLen: qr.length,
  }));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
`;

  const out = execFileSync(exePath, ['-e', probeScript], {
    cwd: path.dirname(exePath),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    windowsHide: true,
  });
  console.log(out.trim());
} finally {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
}
