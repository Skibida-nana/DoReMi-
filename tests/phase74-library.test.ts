import assert from 'node:assert/strict';
import test from 'node:test';
import { openLibraryDatabase } from '../src/main/database/connection';
import { TrackRepository } from '../src/main/database/track-repository';
import { LibraryBrowseMemory } from '../src/renderer/src/stores/library-browse-memory';
import { albumGrouping, artistIdentityKey } from '../src/shared/utils/library-album-identity';
import { normalizeVietnameseText, searchLibraryTracks } from '../src/shared/utils/library-search';

test('Vietnamese and Unicode search ranks exact, prefix, combined credits, partial title, artist and album', () => {
  const tracks = [
    { id: '6', title: 'A different track', album: 'Đường dài' },
    { id: '5', title: 'A different track', artist: 'Đường dài' },
    { id: '4', title: 'Một Đường Dài' },
    { id: '3', title: 'Đường', artist: 'Dài' },
    { id: '2', title: 'Đường Dài (Live)' },
    { id: 's', title: 'Đường Dài' },
    { id: '1', title: 'Đường Dài'.normalize('NFD') },
    { id: '7', title: '夜に駆ける', artist: 'YOASOBI' },
  ];
  assert.deepEqual(searchLibraryTracks(tracks, '  DUONG   DAI ', (track) => track).map(({ id }) => id),
    ['1', 's', '2', '3', '4', '5', '6']);
  assert.equal(searchLibraryTracks(tracks, '夜に', (track) => track)[0].title, '夜に駆ける');
  assert.equal(normalizeVietnameseText('Đường Dài'), 'duong dai');
  assert.notEqual(artistIdentityKey('Đen'), artistIdentityKey('Den'));
  assert.equal(artistIdentityKey(' NGỌT '.normalize('NFD')), artistIdentityKey('Ngọt'));
});

test('Edition folder evidence groups discs, separates releases and preserves credits', () => {
  const track = {
    id: 'stable-track', album: 'Gieo', album_artist: 'Ngọt', artist: 'Guest Artist',
    original_path: 'C:/fixture/Gieo/CD 01/01.wav',
  };
  assert.deepEqual(albumGrouping(track), { title: 'Gieo', artist: 'Ngọt', variant: '', edition: undefined });
  const deluxe = albumGrouping({ ...track, original_path: 'C:/fixture/Gieo Deluxe/CD 1/01.wav' });
  assert.equal(albumGrouping({ ...track, original_path: 'C:/fixture/Gieo Deluxe Private Name/CD 1/01.wav' }).edition, 'Deluxe');
  assert.deepEqual(deluxe, albumGrouping({ ...track, original_path: 'C:/fixture/Gieo Deluxe/Disc 2/02.flac' }));
  assert.notEqual(deluxe.variant, albumGrouping(track).variant);
  assert.notEqual(deluxe.variant, albumGrouping({ ...track, original_path: 'C:/fixture/Gieo/Remastered/CD2/2.wav' }).variant);
  assert.equal(albumGrouping({ ...track, album: 'Gieo Remastered' }).title, 'Gieo Remastered');
  assert.equal(albumGrouping({ ...track, album_artist: 'Various Artists' }).artist, 'Various Artists');
  assert.notEqual(albumGrouping({ ...track, album: null }).variant,
    albumGrouping({ ...track, album: null, original_path: 'C:/other/01.wav' }).variant);
  assert.equal(albumGrouping({ ...track, original_path: 'C:/fixture/Gieo/CD 01/01.alac' }).variant, '');
});

test('Browse memory isolates source/view and persists only durable preferences', () => {
  const saved = new Map<string, string>();
  const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, data: string) => saved.set(key, data) };
  const browse = new LibraryBrowseMemory(storage);
  const host = 'connect:test/library/tracks';
  browse.updateView('local/library/songs', { sort: 'title', descending: true, query: 'local', facetValue: '50' });
  browse.updateView(host, { view: 'tracks', query: 'host data', pageOffset: 200, detail: { kind: 'album', id: 'hidden', name: 'Hidden' } });
  browse.setAnchor(host, { row: 'private-id', offset: 12, top: 500, focus: 'private-id' });
  assert.equal(browse.getView('local/library/albums').query, '');
  assert.equal(browse.getView('local/library/songs').query, 'local');
  assert.equal(browse.getView(host).pageOffset, 200);
  const restarted = new LibraryBrowseMemory(storage);
  assert.equal(restarted.getView('local/library/songs').sort, 'title');
  assert.equal(restarted.getView('local/library/songs').descending, true);
  assert.equal(restarted.getView('local/library/songs').query, '');
  assert.equal(restarted.getAnchor(host), undefined);
  assert.equal(restarted.getView(host).detail, null);
  assert.equal(restarted.getView(host).pageOffset, 0);
  assert.doesNotMatch([...saved.values()].join(), /private-id|host data|Hidden/);
  browse.clearSourceSession('connect:test');
  assert.equal(browse.getAnchor(host), undefined);
  assert.equal(browse.getView(host).query, '');
  assert.equal(browse.getView('local/library/songs').query, 'local');
});

test('Same-path update changes source revision inputs while preserving the catalog ID and references', (t) => {
  const db = openLibraryDatabase(':memory:');
  t.after(() => db.close());
  const tracks = new TrackRepository(db.db);
  const imported = {
    original_path: 'C:/fixture/first.wav', normalized_path: 'c:/fixture/first.wav',
    title: 'A recording', artist: 'Artist', album: 'Album', duration_ms: 5000,
    codec: 'PCM', container: 'WAV', sample_rate_hz: 44100, bit_depth: 16, bitrate_bps: 1411200,
    file_size_bytes: 100, modified_at_ms: 10, status: 'available' as const,
  };
  tracks.upsertBatch([imported, { ...imported, original_path: 'C:/fixture/other.wav', normalized_path: 'c:/fixture/other.wav' }]);
  const track = tracks.findByNormalizedPath(imported.normalized_path)!;
  assert.notEqual(track.id, tracks.findByNormalizedPath('c:/fixture/other.wav')?.id);
  db.db.prepare('INSERT INTO favorites(track_id, added_at) VALUES (?, ?)').run(track.id, '2026-12-02');
  db.db.prepare('INSERT INTO track_metadata_overrides(track_id, title_override, updated_at) VALUES (?, ?, ?)')
    .run(track.id, 'User title', '2026-12-02');
  tracks.upsertBatch([{ ...imported, title: 'Changed recording', file_size_bytes: 250, modified_at_ms: 20 }]);
  const after = tracks.findById(track.id)!;
  assert.equal(after.file_size_bytes, 250);
  assert.equal(after.modified_at_ms, 20);
  assert.equal(after.title, 'User title');
  assert.equal(db.db.prepare('SELECT track_id FROM favorites').pluck().get(), track.id);
});
