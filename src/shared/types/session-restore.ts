import type { LibrarySourceId } from '../contracts/library-source';
import type {
  PlaybackContextDescriptor,
  PlaybackControlState,
  PlaybackQueueEntry,
  QueueEntryOrigin,
  QueueHistoryStatus,
  RepeatMode,
} from './player';

export const SESSION_RESTORE_VERSION = 1 as const;

export const SESSION_RESTORE_BOUNDS = {
  MAX_SNAPSHOT_BYTES: 2 * 1024 * 1024,
  MAX_MANUAL_ENTRIES: 1000,
  MAX_HISTORY_ENTRIES: 100,
  MAX_CONTEXT_WINDOW: 200,
  POSITION_COALESCE_MS: 30_000,
} as const;

export interface DurableSessionSnapshotV1 {
  version: 1;
  sequence: number;
  savedAtMs: number;
  currentEntry: PlaybackQueueEntry | null;
  currentSource: LibrarySourceId | null;
  sourceRevision?: string | null;
  positionSeconds: number;
  durationSeconds: number;
  controls: PlaybackControlState;
  remainingReplays: number | null;
  clearUpcomingSuppressed: boolean;
  context: PlaybackContextDescriptor | null;
  contextTruncated?: boolean;
  upcoming: PlaybackQueueEntry[];
  history: PlaybackQueueEntry[];
  removedContextIndices: number[];
  playedIndicesInRound: number[];
}

export type SessionRestoreLoadResult =
  | { status: 'ok'; snapshot: DurableSessionSnapshotV1; recoveredFromBackup: boolean }
  | { status: 'missing' }
  | { status: 'corrupt'; reason: string }
  | { status: 'future-version'; version: number };

const VALID_ORIGINS = new Set<QueueEntryOrigin>(['context', 'play-next', 'manual']);
const VALID_HISTORY_STATUSES = new Set<QueueHistoryStatus>(['completed', 'skipped', 'error']);
const VALID_REPEAT_MODES = new Set<RepeatMode>(['off', 'once', 'twice', 'one', 'all']);
const VALID_CONTEXT_KINDS = new Set([
  'library',
  'album',
  'playlist',
  'artist',
  'folder',
  'search',
  'single',
  'custom',
]);

function isSafeSourceId(value: unknown): value is LibrarySourceId {
  return (
    typeof value === 'string' &&
    (value === 'local' || (value.startsWith('connect:') && value.length > 8 && value.length <= 128))
  );
}

function sanitizeQueueEntry(raw: unknown): PlaybackQueueEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.queueEntryId !== 'string' ||
    obj.queueEntryId.length === 0 ||
    obj.queueEntryId.length > 128 ||
    typeof obj.trackId !== 'string' ||
    obj.trackId.length === 0 ||
    obj.trackId.length > 256 ||
    !VALID_ORIGINS.has(obj.origin as QueueEntryOrigin) ||
    typeof obj.insertionOrder !== 'number' ||
    !Number.isFinite(obj.insertionOrder)
  ) {
    return null;
  }
  const entry: PlaybackQueueEntry = {
    queueEntryId: obj.queueEntryId,
    trackId: obj.trackId,
    origin: obj.origin as QueueEntryOrigin,
    insertionOrder: Math.max(0, Math.floor(obj.insertionOrder)),
  };
  if (typeof obj.sourceContextId === 'string' && obj.sourceContextId.length <= 160) {
    entry.sourceContextId = obj.sourceContextId;
  }
  if (typeof obj.contextOrderIndex === 'number' && Number.isInteger(obj.contextOrderIndex) && obj.contextOrderIndex >= 0) {
    entry.contextOrderIndex = obj.contextOrderIndex;
  }
  if (VALID_HISTORY_STATUSES.has(obj.historyStatus as QueueHistoryStatus)) {
    entry.historyStatus = obj.historyStatus as QueueHistoryStatus;
  }
  return entry;
}

function sanitizeContext(raw: unknown): { context: PlaybackContextDescriptor; truncated: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.contextId !== 'string' ||
    obj.contextId.length === 0 ||
    obj.contextId.length > 160 ||
    typeof obj.label !== 'string' ||
    obj.label.length > 240 ||
    !VALID_CONTEXT_KINDS.has(String(obj.kind)) ||
    !Array.isArray(obj.trackIds)
  ) {
    return null;
  }
  const validTrackIds = obj.trackIds.filter(
    (id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 256,
  );
  const truncated = validTrackIds.length > SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW;
  const boundedTrackIds = truncated
    ? validTrackIds.slice(0, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW)
    : validTrackIds;

  const context: PlaybackContextDescriptor = {
    contextId: obj.contextId,
    label: obj.label,
    kind: obj.kind as PlaybackContextDescriptor['kind'],
    trackIds: boundedTrackIds,
  };
  if (obj.libraryScope && typeof obj.libraryScope === 'object') {
    const scope = obj.libraryScope as Record<string, unknown>;
    if (isSafeSourceId(scope.source)) {
      context.libraryScope = {
        source: scope.source,
        closed: scope.closed === true,
      };
    }
  }
  if (obj.autoContinueSuppressed === true) {
    context.autoContinueSuppressed = true;
  }
  return { context, truncated };
}

export type SnapshotValidationResult =
  | { ok: true; snapshot: DurableSessionSnapshotV1 }
  | { ok: false; reason: string; futureVersion?: number };

/**
 * Validates and strictly allowlists a persisted session snapshot.
 * Never trusts or passes through tokens, URLs, credentials, or autoplay flags.
 */
export function validateAndSanitizeSessionSnapshot(raw: unknown): SnapshotValidationResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'Snapshot is not an object' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number' || !Number.isInteger(obj.version)) {
    return { ok: false, reason: 'Missing or invalid snapshot version' };
  }
  if (obj.version > SESSION_RESTORE_VERSION) {
    return { ok: false, reason: `Unsupported future snapshot version ${obj.version}`, futureVersion: obj.version };
  }
  if (obj.version !== SESSION_RESTORE_VERSION) {
    return { ok: false, reason: `Unsupported snapshot version ${obj.version}` };
  }
  if (typeof obj.sequence !== 'number' || !Number.isInteger(obj.sequence) || obj.sequence < 0) {
    return { ok: false, reason: 'Invalid sequence' };
  }
  if (typeof obj.savedAtMs !== 'number' || !Number.isFinite(obj.savedAtMs) || obj.savedAtMs < 0) {
    return { ok: false, reason: 'Invalid savedAtMs' };
  }
  if (typeof obj.positionSeconds !== 'number' || !Number.isFinite(obj.positionSeconds) || obj.positionSeconds < 0) {
    return { ok: false, reason: 'Invalid positionSeconds' };
  }
  if (typeof obj.durationSeconds !== 'number' || !Number.isFinite(obj.durationSeconds) || obj.durationSeconds < 0) {
    return { ok: false, reason: 'Invalid durationSeconds' };
  }

  const controlsRaw = (obj.controls && typeof obj.controls === 'object' ? obj.controls : {}) as Record<string, unknown>;
  const repeatMode = VALID_REPEAT_MODES.has(controlsRaw.repeatMode as RepeatMode)
    ? (controlsRaw.repeatMode as RepeatMode)
    : 'off';
  const controls: PlaybackControlState = {
    shuffleEnabled: controlsRaw.shuffleEnabled === true,
    repeatMode,
    autoNextEnabled: controlsRaw.autoNextEnabled !== false,
  };

  let remainingReplays: number | null = 0;
  if (obj.remainingReplays === null) {
    remainingReplays = repeatMode === 'one' ? null : 0;
  } else if (typeof obj.remainingReplays === 'number' && Number.isInteger(obj.remainingReplays) && obj.remainingReplays >= 0 && obj.remainingReplays <= 2) {
    remainingReplays = obj.remainingReplays;
  }

  const currentEntry = obj.currentEntry === null ? null : sanitizeQueueEntry(obj.currentEntry);
  if (obj.currentEntry !== null && !currentEntry) {
    return { ok: false, reason: 'Invalid currentEntry' };
  }

  const currentSource = obj.currentSource === null || obj.currentSource === undefined
    ? null
    : isSafeSourceId(obj.currentSource)
      ? obj.currentSource
      : null;

  const rawUpcoming = Array.isArray(obj.upcoming) ? obj.upcoming : [];
  const upcoming: PlaybackQueueEntry[] = [];
  let manualCount = 0;
  for (const item of rawUpcoming) {
    const entry = sanitizeQueueEntry(item);
    if (!entry) continue;
    if (entry.origin === 'manual' || entry.origin === 'play-next') {
      if (manualCount >= SESSION_RESTORE_BOUNDS.MAX_MANUAL_ENTRIES) {
        return { ok: false, reason: 'Manual queue exceeds maximum bound' };
      }
      manualCount += 1;
    } else if (upcoming.length >= SESSION_RESTORE_BOUNDS.MAX_MANUAL_ENTRIES + SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW) {
      continue;
    }
    upcoming.push(entry);
  }

  const rawHistory = Array.isArray(obj.history) ? obj.history : [];
  const history = rawHistory
    .map(sanitizeQueueEntry)
    .filter((entry): entry is PlaybackQueueEntry => entry !== null)
    .slice(-SESSION_RESTORE_BOUNDS.MAX_HISTORY_ENTRIES);

  let context: PlaybackContextDescriptor | null = null;
  let contextTruncated = obj.contextTruncated === true;
  if (obj.context !== null && obj.context !== undefined) {
    const sanitized = sanitizeContext(obj.context);
    if (!sanitized) {
      return { ok: false, reason: 'Invalid context descriptor' };
    }
    context = sanitized.context;
    contextTruncated = contextTruncated || sanitized.truncated;
  }

  const sanitizeIndexList = (list: unknown): number[] =>
    Array.isArray(list)
      ? list
          .filter((idx): idx is number => typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx < SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW)
          .slice(0, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW)
      : [];

  const snapshot: DurableSessionSnapshotV1 = {
    version: 1,
    sequence: obj.sequence,
    savedAtMs: obj.savedAtMs,
    currentEntry,
    currentSource,
    sourceRevision:
      typeof obj.sourceRevision === 'string' && obj.sourceRevision.length <= 128
        ? obj.sourceRevision
        : null,
    positionSeconds: obj.durationSeconds > 0
      ? Math.min(obj.positionSeconds, obj.durationSeconds)
      : obj.positionSeconds,
    durationSeconds: obj.durationSeconds,
    controls,
    remainingReplays,
    clearUpcomingSuppressed: obj.clearUpcomingSuppressed === true,
    context,
    ...(contextTruncated ? { contextTruncated: true } : {}),
    upcoming,
    history,
    removedContextIndices: sanitizeIndexList(obj.removedContextIndices),
    playedIndicesInRound: sanitizeIndexList(obj.playedIndicesInRound),
  };

  const serializedBytes = new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
  if (serializedBytes > SESSION_RESTORE_BOUNDS.MAX_SNAPSHOT_BYTES) {
    return { ok: false, reason: `Snapshot exceeds ${SESSION_RESTORE_BOUNDS.MAX_SNAPSHOT_BYTES} bytes` };
  }

  return { ok: true, snapshot };
}
