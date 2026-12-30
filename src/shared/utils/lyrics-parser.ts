import type { TimedLyricEntry, TrackLyricsFormat } from '../types/track';

interface TimedLyricWord {
  timeSec: number;
  text: string;
}

interface NormalizedTimedEntry extends TimedLyricEntry {
  words?: TimedLyricWord[];
  voice?: string;
}

export interface ParsedLyricsResult {
  format: TrackLyricsFormat;
  timedLines: NormalizedTimedEntry[];
  plainLines: string[];
  metadata?: Record<string, string>;
}

// Matches [mm:ss], [mm:ss.xx], [mm:ss.xxx], [mm:ss:xx], [hh:mm:ss.xx]
const LRC_TIMESTAMP_GLOBAL = /\[(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
// Matches Enhanced LRC word-level tags <mm:ss.xx>, <mm:ss.xxx>, <hh:mm:ss.xx>
const ENHANCED_WORD_TAG_GLOBAL = /<(?:(\d{1,2}):)?(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
const LRC_OFFSET_TAG = /^\[offset:\s*([+-]?\d+)\s*\]$/i;
const LRC_META_TAG = /^\[([a-zA-Z_-]{2,16}):(.*)\]$/;

function parseFractionToSeconds(rawFraction: string | undefined): number {
  if (!rawFraction) {
    return 0;
  }
  if (rawFraction.length === 1) {
    return Number(rawFraction) / 10;
  }
  if (rawFraction.length === 2) {
    return Number(rawFraction) / 100;
  }
  return Number(rawFraction.slice(0, 3)) / 1000;
}

function computeTimestampSec(
  hoursRaw: string | undefined,
  minRaw: string,
  secRaw: string,
  fracRaw: string | undefined,
): number | null {
  const hours = hoursRaw ? Number(hoursRaw) : 0;
  const minutes = Number(minRaw);
  const seconds = Number(secRaw);
  const fraction = parseFractionToSeconds(fracRaw);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds >= 60) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds + fraction;
}

function extractVoice(body: string): { body: string; voice?: string } {
  // The speaker marker can follow the first word timestamp.
  const lead = /^(?:<(?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.:]\d{1,3})?>\s*)*/.exec(body)![0];
  const rest = body.slice(lead.length);
  const wrapper = /^\[bg:\s*(.*)\]$/i.exec(rest);
  if (wrapper) return { body: lead + wrapper[1], voice: 'bg' };
  const prefix = /^(v1|v2|bg|f|m|duet):\s*/i.exec(rest);
  return prefix
    ? { body: lead + rest.slice(prefix[0].length), voice: prefix[1].toLowerCase() }
    : { body };
}

function parseEnhancedWords(rawLineBody: string): { cleanText: string; words?: TimedLyricWord[] } {
  ENHANCED_WORD_TAG_GLOBAL.lastIndex = 0;
  const matches: Array<{ index: number; length: number; timeSec: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = ENHANCED_WORD_TAG_GLOBAL.exec(rawLineBody)) !== null) {
    const timeSec = computeTimestampSec(m[1], m[2], m[3], m[4]);
    if (timeSec !== null) {
      matches.push({ index: m.index, length: m[0].length, timeSec });
    }
  }
  if (matches.length === 0) {
    return { cleanText: rawLineBody.trim() };
  }
  const words: TimedLyricWord[] = [];
  for (let i = 0; i < matches.length; i += 1) {
    const cur = matches[i];
    const start = cur.index + cur.length;
    const end = i + 1 < matches.length ? matches[i + 1].index : rawLineBody.length;
    const segment = rawLineBody.slice(start, end).replace(/\s+/g, ' ');
    if (segment.trim().length > 0) {
      words.push({ timeSec: cur.timeSec, text: segment });
    }
  }
  const cleanText = rawLineBody.replace(ENHANCED_WORD_TAG_GLOBAL, '').replace(/\s+/g, ' ').trim();
  return { cleanText, words: words.length > 0 ? words : undefined };
}

export interface ParsedLrcResult {
  lines: NormalizedTimedEntry[];
  offsetMs: number;
  metadata: Record<string, string>;
}

/**
 * Parses LRC content with full support for:
 * - Multiple timestamps on a single line: `[00:12.50][01:04.20]Chorus`
 * - Standard LRC timestamp variants: `[mm:ss]`, `[mm:ss.xx]`, `[mm:ss.xxx]`, `[mm:ss:xx]`, `[hh:mm:ss.xx]`
 * - `[offset:±ms]` global shift tag (positive offset displays lyrics earlier per LRC spec)
 * - Chronological sorting while keeping relative order for equal timestamps
 */
export function parseLrcContent(rawContent: string): ParsedLrcResult {
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');

  let offsetMs = 0;
  for (const line of rawLines) {
    const offset = LRC_OFFSET_TAG.exec(line.trim());
    if (offset && Number.isFinite(Number(offset[1]))) offsetMs = Number(offset[1]);
  }
  const offsetSec = offsetMs / 1000;
  const metadata: Record<string, string> = {};
  const entries: Array<NormalizedTimedEntry & { order: number }> = [];
  let orderCounter = 0;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed || LRC_OFFSET_TAG.test(trimmed)) continue;

    const metaMatch = LRC_META_TAG.exec(trimmed);
    if (metaMatch && metaMatch[1].toLowerCase() !== 'bg') {
      const key = metaMatch[1].toLowerCase();
      const val = metaMatch[2].trim();
      if (val) metadata[key] = val;
      continue;
    }

    LRC_TIMESTAMP_GLOBAL.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = LRC_TIMESTAMP_GLOBAL.exec(trimmed)) !== null) {
      const totalSec = computeTimestampSec(match[1], match[2], match[3], match[4]);
      if (totalSec !== null) {
        timestamps.push(totalSec);
      }
    }

    const rawBody = trimmed.replace(LRC_TIMESTAMP_GLOBAL, '').trim();
    const { body, voice } = extractVoice(rawBody);
    const { cleanText, words } = parseEnhancedWords(body);
    if (!timestamps.length && words?.length) timestamps.push(words[0].timeSec);
    if (!cleanText) {
      continue;
    }

    for (const timestamp of timestamps) {
      entries.push({
        timeSec: Number(Math.max(0, timestamp - offsetSec).toFixed(3)),
        text: cleanText,
        ...(voice ? { voice } : {}),
        ...(words ? { words: words.map(word => ({
          ...word,
          timeSec: Number(Math.max(0, word.timeSec + timestamp - timestamps[0] - offsetSec).toFixed(3)),
        })) } : {}),
        order: orderCounter++,
      });
    }
  }

  entries.sort((a, b) => (a.timeSec !== b.timeSec ? a.timeSec - b.timeSec : a.order - b.order));
  return {
    lines: entries.map(({ order, ...entry }) => entry),
    offsetMs,
    metadata,
  };
}

/**
 * Parses static plain-text lyrics (TXT) preserving intentional line breaks,
 * stripping stray LRC metadata/timestamps so raw tags never leak into playback UI,
 * and NEVER fabricating fake timestamps.
 */
export function parsePlainTextLyrics(rawContent: string): string[] {
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) {
    return [];
  }
  const out: string[] = [];
  for (const rawLine of normalized.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    if (LRC_OFFSET_TAG.test(trimmed) || (LRC_META_TAG.test(trimmed) && !/^\[bg:/i.test(trimmed))) {
      continue;
    }
    const body = trimmed.replace(LRC_TIMESTAMP_GLOBAL, '');
    const enhanced = body.search(ENHANCED_WORD_TAG_GLOBAL) >= 0;
    const stripped = (body !== trimmed || enhanced ? extractVoice(body.trim()).body : body)
      .replace(ENHANCED_WORD_TAG_GLOBAL, '')
      .replace(/\s+/g, ' ')
      .trimEnd();
    if (stripped.length > 0) {
      out.push(stripped);
    }
  }
  return out;
}

/**
 * Detects whether raw lyrics text contains valid LRC timestamps and parses
 * accordingly, or forces explicit TXT static mode when requested.
 */
export function parseLyricsAuto(
  rawContent: string,
  preferredFormat?: 'lrc' | 'txt',
): ParsedLyricsResult {
  const normalized = rawContent.replace(/^\uFEFF/, '').trim();
  if (!normalized) {
    return { format: 'none', timedLines: [], plainLines: [] };
  }

  if (preferredFormat === 'txt') {
    const plainLines = parsePlainTextLyrics(normalized);
    return plainLines.length > 0
      ? { format: 'txt', timedLines: [], plainLines }
      : { format: 'none', timedLines: [], plainLines: [] };
  }

  const parsedLrc = parseLrcContent(normalized);
  if (parsedLrc.lines.length > 0) {
    return {
      format: 'lrc',
      timedLines: parsedLrc.lines,
      plainLines: [],
      metadata: parsedLrc.metadata,
    };
  }

  const plainLines = parsePlainTextLyrics(normalized);
  return plainLines.length > 0
    ? { format: 'txt', timedLines: [], plainLines }
    : { format: 'none', timedLines: [], plainLines: [] };
}

export interface TimedLyricGroup {
  timeSec: number;
  lines: string[];
  firstLineIndex: number;
}

/**
 * Groups consecutive timed lyric lines that share the exact same timestamp
 * (e.g. bilingual Japanese + English lines at `[00:10.00]`) while preserving
 * all lines in their original order and NEVER dropping duplicate timestamps.
 */
export function groupTimedLyricLines(
  timedLines: readonly TimedLyricEntry[],
): TimedLyricGroup[] {
  const groups: TimedLyricGroup[] = [];
  for (let i = 0; i < timedLines.length; i += 1) {
    const entry = timedLines[i];
    const prev = groups[groups.length - 1];
    if (prev && Math.abs(prev.timeSec - entry.timeSec) < 0.001) {
      prev.lines.push(entry.text);
    } else {
      groups.push({
        timeSec: entry.timeSec,
        lines: [entry.text],
        firstLineIndex: i,
      });
    }
  }
  return groups;
}

function binarySearchLastTimestampAtOrBefore(
  items: readonly { timeSec: number }[],
  currentTimeSec: number,
): number {
  if (items.length === 0 || !Number.isFinite(currentTimeSec)) {
    return -1;
  }
  const threshold = currentTimeSec + 0.05;
  let lo = 0;
  let hi = items.length - 1;
  let active = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (items[mid].timeSec <= threshold) {
      active = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return active;
}

/**
 * Finds the active timed lyric index for a given playback position in seconds.
 * Returns -1 before the first timestamp.
 */
export function findActiveLyricLineIndex(
  timedLines: readonly TimedLyricEntry[],
  currentTimeSec: number,
): number {
  return binarySearchLastTimestampAtOrBefore(timedLines, currentTimeSec);
}

/**
 * Finds the active timed lyric group index for a given playback position in seconds.
 * Ensures all bilingual lines sharing a timestamp highlight simultaneously.
 */
export function findActiveLyricGroupIndex(
  groups: readonly TimedLyricGroup[],
  currentTimeSec: number,
): number {
  return binarySearchLastTimestampAtOrBefore(groups, currentTimeSec);
}

interface LyricsContext {
  trackId?: string;
  sourceId?: string;
  lyricsVersion?: string | number;
}

export interface NormalizedLyricsContract {
  trackId: string | null;
  sourceId: string | null;
  lyricsVersion: string | number | null;
  metadata: Record<string, string>;
  lines: Array<{
    lineTimestampSec: number | null;
    cleanText: string;
    words?: TimedLyricWord[];
    voice?: string;
  }>;
}

export function normalizeLyricsDocument(raw: string, ctx: LyricsContext = {}): NormalizedLyricsContract {
  const content = typeof raw === 'string' ? raw : '';
  const parsed = parseLrcContent(content);
  return {
    trackId: ctx.trackId ?? null,
    sourceId: ctx.sourceId ?? null,
    lyricsVersion: ctx.lyricsVersion ?? null,
    metadata: parsed.metadata,
    lines: parsed.lines.length
      ? parsed.lines.map(({ timeSec, text, ...rest }) => ({
          ...rest, lineTimestampSec: timeSec, cleanText: text,
        }))
      : parsePlainTextLyrics(content).map(cleanText => ({ lineTimestampSec: null, cleanText })),
  };
}

export { parseLyricsAuto as parseLyrics, groupTimedLyricLines as groupTimedLyrics };
