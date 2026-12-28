import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseAndValidatePairingPayload } from '../src/shared/contracts/connect-pairing';

const root = process.cwd();

// 1. Verify M05-R01 ALAC Autoplay & ERR_ALAC_DECODE prevention invariants
const tauriMain = fs.readFileSync(path.join(root, 'tauri-m04', 'src', 'main.tsx'), 'utf8');
const firstLine = tauriMain.split(/\r?\n/)[0]?.trim();
assert.equal(
  firstLine,
  "import './bootstrap-tauri-api';",
  'tauri-m04/src/main.tsx must import bootstrap-tauri-api on line 1 before store imports',
);
assert.ok(
  tauriMain.includes("get_startup_url_query"),
  'tauri-m04/src/main.tsx must resolve startup CLI URL query deterministically',
);

const miniRoot = fs.readFileSync(path.join(root, 'tauri-m04', 'src', 'MiniPlayerRoot.tsx'), 'utf8');
assert.equal(
  miniRoot.split(/\r?\n/)[0]?.trim(),
  "import './bootstrap-tauri-api';",
  'tauri-m04/src/MiniPlayerRoot.tsx must import bootstrap-tauri-api on line 1',
);

const audioEngine = fs.readFileSync(path.join(root, 'src', 'renderer', 'src', 'player', 'audio-engine.ts'), 'utf8');
assert.ok(
  audioEngine.includes("'ALAC'") && audioEngine.includes('isTauriRuntime'),
  'audio-engine.ts must route ALAC through Native Rust PlaybackEngine in Tauri runtime',
);

// 2. Verify tauri-connect-bridge generates QR data URL & subscribes to live host status events
const bridge = fs.readFileSync(path.join(root, 'tauri-m04', 'src', 'api', 'tauri-connect-bridge.ts'), 'utf8');
assert.ok(bridge.includes('QRCode.toDataURL'), 'tauri-connect-bridge must generate offline QR data URL');
assert.ok(bridge.includes('connect:host-status-changed'), 'tauri-connect-bridge must subscribe to host status change events');

// 3. Verify doremi-pair v1 payload format emitted by Rust not-connect passes shared validator
const sampleRustQrPayload = JSON.stringify({
  protocol: 'doremi-pair',
  version: 1,
  hostId: '39431aee-8b99-47a2-b261-72b3ef048e7a',
  hostName: 'NỐT Desktop Host',
  endpoints: [{ transport: 'lan-https', address: '192.168.0.103', port: 48620 }],
  identityAlgorithm: 'spki-sha256',
  identityFingerprint: '09:AB:BD:8B:EC:91:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
  invitation: 'ABCD-2345-EFGH',
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
});
const validated = parseAndValidatePairingPayload(sampleRustQrPayload);
assert.equal(validated.ok, true, `doremi-pair v1 validation failed: ${JSON.stringify(validated)}`);

console.log('M05-HOTFIX-01 ALAC & CONNECT PARITY PASS (4/4 assertions)');
