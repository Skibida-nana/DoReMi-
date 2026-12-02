import type { TrackRecord } from '../types/track';
import { normalizeVietnameseText } from './library-search';

type AlbumEvidence = Pick<TrackRecord, 'id' | 'album' | 'album_artist' | 'artist' | 'original_path'>;
const EDITION = /\b(deluxe|expanded|anniversary|remaster(?:ed)?|reissue|original|special edition|bonus edition)\b/;
const DISC_FOLDER = /^(?:cd|disc|disk|vol(?:ume)?)[\s._-]*\d+$/;

export function artistIdentityKey(credit: string): string {
  return credit.normalize('NFC').trim().toLowerCase();
}

/** Uses stored release tags and named edition directories. Format and year alone never split a release. */
export function albumGrouping(track: AlbumEvidence) {
  const title = track.album?.trim() || 'Không rõ Album';
  const artist = track.album_artist?.trim() || track.artist?.trim() || 'Unknown Artist';
  const parts = track.original_path.split(/[\\/]/);
  parts.pop();
  while (parts.length && DISC_FOLDER.test(normalizeVietnameseText(parts.at(-1)!))) parts.pop();
  if (!track.album?.trim()) {
    const folder = parts.join('/').normalize('NFC').toLowerCase();
    return { title, artist, variant: `untagged:${folder || track.id}` };
  }
  const folder = normalizeVietnameseText(parts.at(-1) ?? '');
  const normalizedTitle = normalizeVietnameseText(title);
  const parent = normalizeVietnameseText(parts.at(-2) ?? '');
  const marker = !EDITION.test(normalizedTitle) && (folder.startsWith(normalizedTitle) || parent === normalizedTitle)
    ? EDITION.exec(folder)?.[0] : undefined;
  const year = marker ? /\b(?:19|20)\d{2}\b/.exec(folder)?.[0] : undefined;
  const edition = marker ? [marker[0].toUpperCase() + marker.slice(1), year].filter(Boolean).join(' ') : undefined;
  return { title, artist, variant: marker ? folder : '', edition };
}
