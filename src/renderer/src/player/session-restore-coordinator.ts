import { hostLibraryStatus, trackLibrarySource } from '../../../shared/contracts/library-source';
import {
  SESSION_RESTORE_BOUNDS,
  SESSION_RESTORE_VERSION,
  type DurableSessionSnapshotV1,
} from '../../../shared/types/session-restore';
import type { ConnectClientSnapshot } from '../../../shared/types/connect';
import type { TrackRecord } from '../../../shared/types/track';
import type { AudioEngine } from './audio-engine';

export interface SessionRestoreHostBridge {
  loadSnapshot: () => Promise<import('../../../shared/types/session-restore').SessionRestoreLoadResult>;
  saveSnapshot: (snapshot: DurableSessionSnapshotV1) => Promise<{ ok: boolean; reason?: string }>;
  getLocalTrack: (trackId: string) => TrackRecord | null;
  getConnectSnapshot: () => ConnectClientSnapshot | null;
  getRemoteTrack?: (trackId: string) => TrackRecord | null;
}

export class SessionRestoreCoordinator {
  private sequence = 0;
  private lastSavedAtMs = 0;
  private lastSavedStructureKey = '';
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private restored = false;

  constructor(
    private readonly engine: AudioEngine,
    private readonly bridge: SessionRestoreHostBridge,
    private readonly nowMs: () => number = () => Date.now(),
  ) {}

  buildSnapshot(): DurableSessionSnapshotV1 {
    const q = this.engine.queueController.exportSessionState();
    const playback = this.engine.getCorePlaybackState();
    const currentTrackId = q.currentEntry?.trackId ?? playback.currentTrackId ?? null;
    const currentSource = currentTrackId ? trackLibrarySource(currentTrackId) : null;
    const currentTrack = currentTrackId ? this.bridge.getLocalTrack(currentTrackId) : null;
    const sourceRevision =
      currentTrack && currentTrack.file_size_bytes && currentTrack.modified_at_ms
        ? `${currentTrack.file_size_bytes}:${currentTrack.modified_at_ms}`
        : null;

    const contextTrackIds = q.context?.trackIds ?? [];
    const contextTruncated = contextTrackIds.length > SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW;
    const boundedContext = q.context
      ? {
          ...q.context,
          trackIds: contextTruncated
            ? contextTrackIds.slice(0, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW)
            : contextTrackIds,
        }
      : null;

    let manualCount = 0;
    const boundedUpcoming = q.upcoming.filter((entry) => {
      if (entry.origin === 'manual' || entry.origin === 'play-next') {
        if (manualCount >= SESSION_RESTORE_BOUNDS.MAX_MANUAL_ENTRIES) {
          return false;
        }
        manualCount += 1;
        return true;
      }
      return true;
    });

    this.sequence += 1;
    return {
      version: SESSION_RESTORE_VERSION,
      sequence: this.sequence,
      savedAtMs: this.nowMs(),
      currentEntry: q.currentEntry,
      currentSource,
      sourceRevision,
      positionSeconds:
        Number.isFinite(playback.currentTimeSeconds) && playback.currentTimeSeconds >= 0
          ? playback.currentTimeSeconds
          : 0,
      durationSeconds:
        Number.isFinite(playback.durationSeconds) && playback.durationSeconds >= 0
          ? playback.durationSeconds
          : 0,
      controls: q.controls,
      remainingReplays: q.remainingReplays,
      clearUpcomingSuppressed: q.clearUpcomingSuppressed,
      context: boundedContext,
      ...(contextTruncated ? { contextTruncated: true } : {}),
      upcoming: boundedUpcoming,
      history: q.history.slice(-SESSION_RESTORE_BOUNDS.MAX_HISTORY_ENTRIES),
      removedContextIndices: q.removedContextIndices.slice(0, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW),
      playedIndicesInRound: q.playedIndicesInRound.slice(0, SESSION_RESTORE_BOUNDS.MAX_CONTEXT_WINDOW),
    };
  }

  private computeStructureKey(): string {
    const q = this.engine.queueController.getState();
    const playback = this.engine.getCorePlaybackState();
    return JSON.stringify([
      q.currentEntry?.queueEntryId ?? null,
      q.currentEntry?.trackId ?? null,
      q.upcoming.length,
      q.upcoming[0]?.queueEntryId ?? null,
      q.history.length,
      q.controls.repeatMode,
      q.controls.shuffleEnabled,
      q.controls.autoNextEnabled,
      q.repeatRuntime.remainingReplays,
      playback.status,
    ]);
  }

  async restoreOnStartup(): Promise<{ restored: boolean; message: string | null }> {
    if (this.restored) {
      return { restored: false, message: null };
    }
    this.restored = true;

    const loaded = await this.bridge.loadSnapshot();
    if (loaded.status === 'missing' || loaded.status === 'future-version') {
      return { restored: false, message: null };
    }
    if (loaded.status === 'corrupt') {
      return {
        restored: false,
        message: 'Không thể khôi phục phiên phát trước; đã mở phiên mới.',
      };
    }

    const snap = loaded.snapshot;
    this.sequence = Math.max(this.sequence, snap.sequence);
    const connectSnap = this.bridge.getConnectSnapshot();

    const isSourceAllowed = (trackId: string): 'ok' | 'offline' | 'revoked' => {
      const source = trackLibrarySource(trackId);
      if (source === 'local') {
        const local = this.bridge.getLocalTrack(trackId);
        return local && local.status !== 'missing' ? 'ok' : 'offline';
      }
      const hostId = source.slice('connect:'.length);
      const status = hostLibraryStatus(connectSnap, hostId);
      if (status === 'revoked') return 'revoked';
      if (status === 'ready') return 'ok';
      return 'offline';
    };

    const filterRevoked = (entries: typeof snap.upcoming) =>
      entries.filter((entry) => isSourceAllowed(entry.trackId) !== 'revoked');

    const safeUpcoming = filterRevoked(snap.upcoming);
    const safeHistory = filterRevoked(snap.history);
    let safeCurrent = snap.currentEntry;
    let track: TrackRecord | null = null;
    let unavailableMessage: string | null = null;
    let restoredPosition = snap.positionSeconds;

    if (safeCurrent) {
      const access = isSourceAllowed(safeCurrent.trackId);
      const source = trackLibrarySource(safeCurrent.trackId);
      if (access === 'revoked') {
        safeCurrent = null;
        restoredPosition = 0;
        unavailableMessage = 'Quyền truy cập nguồn phát trước đã bị thu hồi.';
      } else if (source === 'local') {
        track = this.bridge.getLocalTrack(safeCurrent.trackId);
        if (!track || track.status === 'missing') {
          unavailableMessage = 'Bài hát từ phiên trước hiện không còn khả dụng trên máy.';
          restoredPosition = 0;
        } else if (snap.sourceRevision) {
          const currentRevision =
            track.file_size_bytes && track.modified_at_ms
              ? `${track.file_size_bytes}:${track.modified_at_ms}`
              : null;
          if (currentRevision && currentRevision !== snap.sourceRevision) {
            restoredPosition = 0;
            unavailableMessage = 'Tệp nhạc đã thay đổi kể từ phiên trước; đặt lại vị trí về đầu bài.';
          }
        }
      } else {
        track = this.bridge.getRemoteTrack?.(safeCurrent.trackId) ?? null;
        if (access === 'offline') {
          unavailableMessage = 'Máy chủ Host của phiên trước hiện đang ngoại tuyến.';
        }
      }
    }

    const safeContext =
      snap.context &&
      (!snap.context.libraryScope ||
        snap.context.libraryScope.source === 'local' ||
        hostLibraryStatus(connectSnap, snap.context.libraryScope.source.slice('connect:'.length)) !== 'revoked')
        ? snap.context
        : null;

    this.engine.queueController.restoreSessionState({
      currentEntry: safeCurrent,
      history: safeHistory,
      upcoming: safeUpcoming,
      controls: snap.controls,
      context: safeContext,
      remainingReplays: snap.remainingReplays,
      clearUpcomingSuppressed: snap.clearUpcomingSuppressed,
      removedContextIndices: snap.removedContextIndices,
      playedIndicesInRound: snap.playedIndicesInRound,
    });

    this.engine.restorePausedSession({
      track,
      positionSeconds: restoredPosition,
      durationSeconds: snap.durationSeconds,
      unavailableMessage,
    });

    this.lastSavedStructureKey = this.computeStructureKey();
    this.lastSavedAtMs = this.nowMs();

    if (loaded.recoveredFromBackup && !unavailableMessage) {
      return {
        restored: true,
        message: 'Đã khôi phục phiên phát từ bản dự phòng an toàn (đang tạm dừng).',
      };
    }
    return { restored: true, message: unavailableMessage };
  }

  scheduleSave(forceImmediate = false): void {
    const structureKey = this.computeStructureKey();
    const now = this.nowMs();
    const structureChanged = structureKey !== this.lastSavedStructureKey;
    const playback = this.engine.getCorePlaybackState();

    if (!forceImmediate && !structureChanged) {
      if (playback.status !== 'playing' || now - this.lastSavedAtMs < SESSION_RESTORE_BOUNDS.POSITION_COALESCE_MS) {
        return;
      }
    }

    if (forceImmediate) {
      if (this.debounceTimer !== null) {
        clearTimeout(this.debounceTimer);
        this.debounceTimer = null;
      }
      this.commitSave(structureKey);
      return;
    }

    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.commitSave(this.computeStructureKey());
    }, 350);
  }

  private commitSave(structureKey: string): void {
    this.lastSavedStructureKey = structureKey;
    this.lastSavedAtMs = this.nowMs();
    const snapshot = this.buildSnapshot();
    void this.bridge.saveSnapshot(snapshot).catch(() => {});
  }

  dispose(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
  }
}
