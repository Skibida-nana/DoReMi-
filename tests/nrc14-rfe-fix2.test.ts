import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

test('RFE-FIX-02: tauri-preload-shim wires real dialog, library snapshot, and lyrics IPC contracts', async () => {
  const shim = await fs.readFile(path.resolve('qa/experiments/nrc14-tauri/tauri-preload-shim.ts'), 'utf8');

  for (const cmd of [
    'library_get_snapshot',
    'library_import_files',
    'library_import_folder',
    'lyrics_get'
  ]) {
    assert.ok(shim.includes(cmd), `tauri-preload-shim.ts must invoke ${cmd}`);
  }

  for (const field of [
    'canceled',
    'scannedCount',
    'addedCount',
    'updatedCount',
    'skippedCount',
    'missingMarkedCount',
    'recoveredCount',
    'errors'
  ]) {
    assert.ok(shim.includes(field), `ImportSummary mapping missing field "${field}"`);
  }

  assert.ok(!shim.includes("return { ok: false }"), 'tauri-preload-shim.ts must not contain stub { ok: false }');
});

test('RFE-FIX-02: Tauri Rust backend configures dialog plugin, isolated FIX2 identifier, persistent SQLite v10, and snake_case TrackRecord', async () => {
  const [cargoToml, capRaw, confRaw, libRs, libraryRs] = await Promise.all([
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/Cargo.toml'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/capabilities/default.json'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/tauri.conf.json'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lib.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/library.rs'), 'utf8')
  ]);

  assert.ok(cargoToml.includes('tauri-plugin-dialog'), 'Cargo.toml must depend on tauri-plugin-dialog');

  const caps = JSON.parse(capRaw) as { permissions: string[] };
  assert.ok(caps.permissions.includes('dialog:allow-open'), 'capabilities/default.json must include dialog:allow-open');
  assert.ok(!caps.permissions.some((p) => p.startsWith('fs:') || p.startsWith('shell:')), 'capabilities must remain least-privilege');

  const conf = JSON.parse(confRaw) as { productName: string; identifier: string };
  assert.match(conf.productName, /^NOT NRC-14 (?:Tauri UAT FIX[2345](?: R[12])?|CCA) Experimental$/);
  assert.match(conf.identifier, /^com\.losslessplayer\.nrc14\.tauri\.(?:fix[2345](?:\.r[12])?|cca)$/);
  assert.notEqual(conf.identifier, 'com.losslessplayer.desktop', 'Must remain isolated from Electron production');

  for (const symbol of [
    'tauri_plugin_dialog::init()',
    'library_get_snapshot',
    'library_import_files',
    'library_import_folder',
    'lyrics_get',
    'blocking_pick_files',
    'blocking_pick_folder',
    '206'
  ]) {
    assert.ok(libRs.includes(symbol), `lib.rs missing "${symbol}"`);
  }
  assert.ok(
    libraryRs.includes('fix2-library.db') ||
      libraryRs.includes('fix3-library.db') ||
      libraryRs.includes('fix4-library.db') ||
      libRs.includes('fix4-library.db') ||
      libRs.includes('fix5-library.db') ||
      libRs.includes('fix5-r1-library.db'),
    'lib.rs must use isolated persistent library db'
  );

  for (const symbol of [
    'user_version=10',
    'original_path',
    'duration_ms',
    'sample_rate_hz',
    'bit_depth',
    'file_size_bytes'
  ]) {
    assert.ok(libraryRs.includes(symbol), `library.rs missing "${symbol}"`);
  }
  assert.ok(
    libraryRs.includes('LocalDecoder') || libraryRs.includes('probe_audio_metadata'),
    'library.rs must probe audio via LocalDecoder/media_probe'
  );
});
