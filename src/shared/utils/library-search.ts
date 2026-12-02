const LATIN_SEGMENT_REGEX = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+/g;
const NORMALIZE_CACHE_MAX = 65_536;
const normalizeTextCache = new Map<string, string>();

/**
 * Normalizes text ONLY for search matching (never mutates stored original strings):
 * - Vietnamese / Latin segments have accents folded (đ -> d, á -> a) and lowercased.
 * - CJK (Han/Kanji, Hiragana, Katakana, Hangul) and other Unicode scripts stay intact in NFC!
 * - Uses bounded Map cache so interactive filtering over 5,000–50,000 tracks avoids repeated NFD/regex churn.
 */
export function normalizeVietnameseText(input: string): string {
  if (!input) {
    return '';
  }
  const cached = normalizeTextCache.get(input);
  if (cached !== undefined) {
    return cached;
  }
  const nfc = input.normalize('NFC');
  const folded = nfc.replace(LATIN_SEGMENT_REGEX, (segment) =>
    segment
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase(),
  );
  const result = folded.toLowerCase().replace(/\s+/g, ' ').trim();
  if (input.length <= 240) {
    if (normalizeTextCache.size >= NORMALIZE_CACHE_MAX) {
      normalizeTextCache.clear();
    }
    normalizeTextCache.set(input, result);
  }
  return result;
}

export function matchesNormalizedVietnameseQuery(
  target: string | null | undefined,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) {
    return true;
  }
  if (!target) {
    return false;
  }
  return normalizeVietnameseText(target).includes(normalizedQuery);
}

export function matchesVietnameseQuery(target: string | null | undefined, query: string): boolean {
  return matchesNormalizedVietnameseQuery(target, normalizeVietnameseText(query));
}

export function searchLibraryTracks<T>(
  tracks: readonly T[],
  query: string,
  fields: (track: T) => { id: string; title: string; artist?: string | null; album?: string | null; extra?: string },
): T[] {
  const normalized = normalizeVietnameseText(query);
  if (!normalized) return [...tracks];
  const matches: Array<{ track: T; id: string; rank: number }> = [];
  for (const track of tracks) {
    const { id, title, artist, album, extra } = fields(track);
    const name = normalizeVietnameseText(title);
    const credit = normalizeVietnameseText(artist ?? '');
    let rank: number;
    if (name === normalized) rank = 0;
    else if (name.startsWith(normalized)) rank = 1;
    else if (`${name} ${credit}`.includes(normalized) || `${credit} ${name}`.includes(normalized)) {
      rank = name.includes(normalized) ? 3 : credit.includes(normalized) ? 4 : 2;
    } else if (matchesNormalizedVietnameseQuery(album, normalized)) rank = 5;
    else if (matchesNormalizedVietnameseQuery(extra, normalized)) rank = 6;
    else continue;
    matches.push({ track, id, rank });
  }
  return matches.sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : Number(a.id > b.id)))
    .map(({ track }) => track);
}

