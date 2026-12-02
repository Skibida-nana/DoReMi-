import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { ProfileBackupFixture } from '../src/main/database/backup-safety';
import { openLibraryDatabase } from '../src/main/database/connection';

const DATE = '2026-12-02';

function fixture(t: TestContext) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-b0-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const backup = new ProfileBackupFixture(root);
  const dbPath = path.join(backup.profilePath, 'library.db');
  const live = openLibraryDatabase(dbPath);
  t.after(() => live.close());
  const { db } = live;
  db.exec(`
    INSERT INTO tracks(id, original_path, normalized_path, title, added_at, updated_at)
      VALUES ('track', '/fixture/record.flac', '/fixture/record.flac', 'Tựa bài', '${DATE}', '${DATE}');
    INSERT INTO playlists(id, name, created_at, updated_at) VALUES ('list', 'List', '${DATE}', '${DATE}');
    INSERT INTO playlist_tracks VALUES ('entry', 'list', 'track', 0, '${DATE}');
    INSERT INTO favorites VALUES ('track', '${DATE}');
    INSERT INTO track_lyrics(track_id, custom_format, custom_content, updated_at)
      VALUES ('track', 'txt', 'custom lyrics', '${DATE}');
    INSERT INTO track_metadata_overrides(track_id,title_override,updated_at) VALUES ('track','Alias','${DATE}');
    INSERT INTO listening_sessions(id, track_id, track_title_snapshot, started_at_ms, ended_at_ms, listened_ms, updated_at)
      VALUES ('listen', 'track', 'Alias', 0, 10, 10, '${DATE}');
    INSERT INTO connect_authorized_devices(device_id, display_name, platform, token_hash, token_salt, enrolled_at)
      VALUES ('device','Fixture','win','fixture-secret-token','fixture-salt','${DATE}');
    INSERT INTO connect_host_config(id, enabled, auto_start, remote_owned_route_json, updated_at)
      VALUES (1, 1, 1, 'fixture-owned-route', '${DATE}');
  `);
  function asset(file: string, contents: string): string {
    const target = path.join(backup.profilePath, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
    return createHash('sha256').update(contents).digest('hex');
  }
  const coverHash = asset('artwork-custom/cover.png', 'track cover');
  const playlistHash = asset('playlist-media/playlist.png', 'playlist cover');
  const avatarHash = asset('profile-media/avatar.png', 'avatar').slice(0, 16);
  const backgroundHash = asset('profile-media/background.png', 'background').slice(0, 16);
  const fontHash = asset('profile-media/fonts/font.woff', 'font').slice(0, 16);
  asset('connect/secrets.json', 'fixture vault');
  asset('artwork-cache/ignored.png', 'embedded cover cache');
  asset('profile-media/unused.png', 'orphan');

  db.prepare('INSERT INTO track_artwork(track_id, custom_file, custom_hash, updated_at) VALUES (?, ?, ?, ?)')
    .run('track', 'cover.png', coverHash, DATE);
  db.prepare('UPDATE playlists SET custom_artwork_file = ?, custom_artwork_hash = ?').run('playlist.png', playlistHash);
  db.prepare('INSERT INTO user_profile(id, display_name, avatar_file, avatar_hash, updated_at) VALUES (1, ?, ?, ?, ?)')
    .run('Fixture', 'avatar.png', avatarHash, DATE);
  const setPref = db.prepare('INSERT OR REPLACE INTO app_preferences VALUES (?, ?, ?)');
  setPref.run('custom_background_meta', JSON.stringify({ file: 'background.png', hash: backgroundHash }), DATE);
  setPref.run('editorial_fonts_meta', JSON.stringify([{ storedFile: 'font.woff', hash: fontHash }]), DATE);
  setPref.run('personalization', '{"theme":"fixture"}', DATE);
  setPref.run('connect.host.power_policy', '"fixture-connect-pref"', DATE);
  return { backup, root, live, dbPath };
}

test('W11-B0 snapshots live WAL and restores application refs and assets without credentials', async (t) => {
  const { backup, live, dbPath } = fixture(t);
  const bundle = await backup.snapshot('backup-original', '1.0.0-rc.9');
  assert.equal(live.db.prepare('SELECT COUNT(*) FROM connect_authorized_devices').pluck().get(), 1);
  assert.throws(() => backup.restore('backup-original'), /Close and checkpoint/);
  assert.equal(fs.readFileSync(path.join(bundle, 'library.db')).includes('fixture-secret-token'), false);
  assert.equal(fs.existsSync(path.join(bundle, 'connect')), false);
  assert.equal(fs.existsSync(path.join(bundle, 'artwork-cache')), false);
  assert.equal(fs.existsSync(path.join(bundle, 'profile-media/unused.png')), false);

  live.db.exec("UPDATE tracks SET title = 'Edited after backup'");
  live.close();
  const recovery = backup.restore('backup-original');
  assert.ok(fs.existsSync(path.join(recovery, 'connect/secrets.json')));
  assert.ok(!fs.existsSync(path.join(backup.profilePath, 'connect')));

  const restored = openLibraryDatabase(dbPath);
  try {
    assert.ok(restored.integrity.ok);
    assert.equal(restored.db.prepare('SELECT title FROM tracks WHERE id = ?').pluck().get('track'), 'Tựa bài');
    for (const table of ['playlist_tracks', 'favorites', 'track_lyrics', 'track_metadata_overrides', 'listening_sessions']) {
      assert.equal(restored.db.prepare(`SELECT track_id FROM ${table}`).pluck().get(), 'track');
    }
    assert.equal(restored.db.prepare('SELECT COUNT(*) FROM connect_host_config').pluck().get(), 0);
    assert.equal(restored.db.prepare("SELECT value_json FROM app_preferences WHERE key = 'personalization'").pluck().get(), '{"theme":"fixture"}');
  } finally {
    restored.close();
  }
  for (const file of ['artwork-custom/cover.png', 'playlist-media/playlist.png', 'profile-media/avatar.png',
    'profile-media/background.png', 'profile-media/fonts/font.woff']) {
    assert.ok(fs.existsSync(path.join(backup.profilePath, file)));
  }
});

test('W11-B0 rejects tampered paths, checksums, and inconsistent assets before replacing the profile', async (t) => {
  const { backup, live, dbPath, root } = fixture(t);
  const bundle = await backup.snapshot('backup-original', '1.0.0-rc.9');
  await assert.rejects(backup.snapshot('backup-original', '1.0.0-rc.9'), /already exists/);
  fs.writeFileSync(path.join(backup.profilePath, 'artwork-custom/cover.png'), 'changed');
  await assert.rejects(backup.snapshot('backup-inconsistent', '1.0.0-rc.9'), /changed during backup/);
  assert.equal(fs.existsSync(path.join(root, 'backup-inconsistent')), false);
  live.close();
  const current = fs.readFileSync(dbPath);
  const manifestPath = path.join(bundle, 'manifest.json');
  const original = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(original);
  for (const file of ['../profile/library.db', 'ARTWORK-custom/cover.png', 'profile-media/aux.png']) {
    fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, files: [...manifest.files, { ...manifest.files[0], file }] }));
    assert.throws(() => backup.restore('backup-original'), /Invalid backup manifest entry/);
  }
  fs.writeFileSync(manifestPath, original);
  fs.writeFileSync(path.join(bundle, 'artwork-custom/cover.png'), 'wrong cover');
  assert.throws(() => backup.restore('backup-original'), /checksum/);
  assert.deepEqual(fs.readFileSync(dbPath), current);
});

test('W11-B0 rolls back staging, quarantine and installed failures and recovers on fresh start', async (t) => {
  const { backup, root, live, dbPath } = fixture(t);
  await backup.snapshot('backup-original', '1.0.0-rc.9');
  live.close();
  const original = fs.readFileSync(dbPath);
  for (const step of ['staged', 'quarantined', 'installed']) {
    assert.throws(() => backup.restore('backup-original', (current) => {
      if (current === step) throw Object.assign(new Error('disk full fixture'), { code: 'ENOSPC' });
    }), { code: 'ENOSPC' });
    assert.deepEqual(fs.readFileSync(dbPath), original);
    assert.ok(fs.existsSync(path.join(backup.profilePath, 'connect/secrets.json')));
    assert.ok(!fs.existsSync(path.join(root, 'restore-staging')));
    assert.ok(!fs.existsSync(path.join(root, 'restore-rollback')));
  }
  const script = `
    require('tsx/cjs');
    const { ProfileBackupFixture } = require('./src/main/database/backup-safety.ts');
    new ProfileBackupFixture(process.argv[1]).restore('backup-original', (current) => {
      if (current === process.argv[2]) process.exit(77);
    });
  `;
  for (const step of ['staged', 'quarantined', 'installed']) {
    const child = spawnSync(process.execPath, ['-e', script, root, step], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true, timeout: 10_000, encoding: 'utf8',
    });
    assert.equal(child.status, 77, child.stderr);
    new ProfileBackupFixture(root).recover();
    assert.deepEqual(fs.readFileSync(dbPath), original);
    assert.ok(fs.existsSync(path.join(backup.profilePath, 'connect/secrets.json')));
  }
});
