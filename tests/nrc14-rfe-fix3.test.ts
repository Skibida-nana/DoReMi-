import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

test('RFE-FIX-03: tauri-preload-shim implements verifyTrack, getTrackLyrics, rescanLibrary, favorites, and session restore contracts', async () => {
  const shim = await fs.readFile(path.resolve('qa/experiments/nrc14-tauri/tauri-preload-shim.ts'), 'utf8');

  assert.ok(!shim.includes("verifyTrack: async () => unsupported"), 'verifyTrack must not be stubbed with unsupported');
  assert.ok(shim.includes("verifyTrack: (trackId: string)"), 'verifyTrack must accept trackId');
  assert.ok(shim.includes("'library_verify_track'"), 'verifyTrack must invoke library_verify_track');

  assert.ok(shim.includes('getTrackLyrics: (trackId: string)'), 'shim must expose getTrackLyrics matching LosslessDesktopApi');
  assert.ok(shim.includes("'library_rescan'"), 'rescanLibrary must invoke library_rescan');
  assert.ok(shim.includes("'library_remove_tracks'"), 'removeTracksFromLibrary must invoke library_remove_tracks');
  assert.ok(shim.includes("'library_clear_all'"), 'clearAllImportedMusic must invoke library_clear_all');
  assert.ok(shim.includes("'favorite_toggle'"), 'toggleFavoriteTrack must invoke favorite_toggle');
  assert.ok(shim.includes("'playlist_get_snapshot'"), 'getPlaylistSnapshot must invoke playlist_get_snapshot');
  assert.ok(shim.includes("'session_restore_load'"), 'sessionRestoreLoad must invoke session_restore_load');
  assert.ok(shim.includes("'session_restore_save'"), 'sessionRestoreSave must invoke session_restore_save');
  assert.ok(shim.includes("'session_restore_clear'"), 'sessionRestoreClear must invoke session_restore_clear');
  assert.ok(shim.includes("qualifiedPlay: false"), 'recordListeningSession must return LosslessDesktopApi shape');
  assert.ok(shim.includes("code: 'DISABLED'"), 'nativeAudioRequest must honestly report DISABLED');
});

test('RFE-FIX-03: Tauri Rust backend isolates FIX3 profile, implements verify_track, artwork protocol, and lossless ALAC->WAV preparation', async () => {
  const [cargoToml, confRaw, libRs, libraryRs, mediaProbeRs] = await Promise.all([
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/Cargo.toml'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/tauri.conf.json'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/lib.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/library.rs'), 'utf8'),
    fs.readFile(path.resolve('qa/experiments/nrc14-tauri/src-tauri/src/media_probe.rs'), 'utf8'),
  ]);

  assert.ok(cargoToml.includes('symphonia'), 'Cargo.toml must include symphonia for metadata/artwork/ALAC');

  const conf = JSON.parse(confRaw) as { productName: string; identifier: string };
  assert.match(conf.productName, /^NOT NRC-14 (?:Tauri UAT FIX[345](?: R[12])?|CCA) Experimental$/);
  assert.match(conf.identifier, /^com\.losslessplayer\.nrc14\.tauri\.(?:fix[345](?:\.r[12])?|cca)$/);

  for (const sym of [
    'library_verify_track',
    'library_rescan',
    'library_remove_tracks',
    'library_clear_all',
    'favorite_toggle',
    'playlist_get_snapshot',
    'session_restore_load',
    'cca-library.db',
    'seed_from_fix2_readonly',
    'parse_lossless_media_route',
    'ensure_alac_pcm_wav',
    'resolve_artwork_file',
  ]) {
    assert.ok(libRs.includes(sym), `lib.rs missing "${sym}"`);
  }

  for (const sym of [
    'artwork_url',
    'artwork_thumb_url',
    'artwork_source',
    'verify_track',
    'rescan_library',
    'SQLITE_OPEN_READ_ONLY',
  ]) {
    assert.ok(libraryRs.includes(sym), `library.rs missing "${sym}"`);
  }

  for (const sym of [
    'probe_audio_metadata',
    'validate_image_bytes',
    'store_artwork_in_cache',
    'ensure_alac_pcm_wav',
    'StandardVisualKey::FrontCover',
  ]) {
    assert.ok(mediaProbeRs.includes(sym), `media_probe.rs missing "${sym}"`);
  }
});
