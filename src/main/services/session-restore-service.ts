import fs from 'node:fs';
import path from 'node:path';
import {
  SESSION_RESTORE_BOUNDS,
  validateAndSanitizeSessionSnapshot,
  type DurableSessionSnapshotV1,
  type SessionRestoreLoadResult,
} from '../../shared/types/session-restore';

const PRIMARY_FILE = 'session-restore.v1.json';
const BACKUP_FILE = 'session-restore.v1.prev.json';
const STAGING_FILE = 'session-restore.v1.tmp';

/**
 * Single-writer atomic sidecar persistence for Durable Session Restore.
 * Keeps SQLite schema v10 untouched, preserves previous known-good snapshot,
 * and refuses to overwrite snapshots from newer app versions.
 */
export class SessionRestoreService {
  private readonly primaryPath: string;
  private readonly backupPath: string;
  private readonly stagingPath: string;
  private writeChain: Promise<void> = Promise.resolve();
  private lastSavedSequence = -1;

  constructor(private readonly userDataDir: string) {
    this.primaryPath = path.join(userDataDir, PRIMARY_FILE);
    this.backupPath = path.join(userDataDir, BACKUP_FILE);
    this.stagingPath = path.join(userDataDir, STAGING_FILE);
  }

  private readAndValidateFile(filePath: string): SessionRestoreLoadResult {
    if (!fs.existsSync(filePath)) {
      return { status: 'missing' };
    }
    try {
      const stat = fs.lstatSync(filePath);
      if (!stat.isFile() || stat.size <= 0 || stat.size > SESSION_RESTORE_BOUNDS.MAX_SNAPSHOT_BYTES) {
        return { status: 'corrupt', reason: 'Snapshot file missing or out of size bounds' };
      }
      const rawText = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(rawText) as unknown;
      const result = validateAndSanitizeSessionSnapshot(parsed);
      if (!result.ok) {
        if (typeof result.futureVersion === 'number') {
          return { status: 'future-version', version: result.futureVersion };
        }
        return { status: 'corrupt', reason: result.reason };
      }
      this.lastSavedSequence = Math.max(this.lastSavedSequence, result.snapshot.sequence);
      return { status: 'ok', snapshot: result.snapshot, recoveredFromBackup: false };
    } catch (error) {
      return {
        status: 'corrupt',
        reason: error instanceof Error ? error.message : 'Failed to parse session snapshot',
      };
    }
  }

  async load(): Promise<SessionRestoreLoadResult> {
    await this.flush(500);
    const primary = this.readAndValidateFile(this.primaryPath);
    if (primary.status === 'ok' || primary.status === 'future-version') {
      return primary;
    }

    const backup = this.readAndValidateFile(this.backupPath);
    if (backup.status === 'ok') {
      return { ...backup, recoveredFromBackup: true };
    }
    if (backup.status === 'future-version') {
      return backup;
    }

    return primary.status === 'missing' && backup.status === 'missing'
      ? { status: 'missing' }
      : primary.status === 'corrupt'
        ? primary
        : backup;
  }

  save(raw: unknown): Promise<{ ok: boolean; reason?: string }> {
    const validated = validateAndSanitizeSessionSnapshot(raw);
    if (!validated.ok) {
      return Promise.resolve({ ok: false, reason: validated.reason });
    }
    const snapshot = validated.snapshot;
    let outcome: { ok: boolean; reason?: string } = { ok: true };

    this.writeChain = this.writeChain
      .then(() => {
        const existingPrimary = this.readAndValidateFile(this.primaryPath);
        if (existingPrimary.status === 'future-version') {
          outcome = { ok: false, reason: 'Preserving newer-version session snapshot' };
          return;
        }
        if (snapshot.sequence < this.lastSavedSequence) {
          outcome = { ok: false, reason: 'Stale session snapshot sequence ignored' };
          return;
        }
        this.writeAtomic(snapshot);
        this.lastSavedSequence = snapshot.sequence;
      })
      .catch((error) => {
        outcome = {
          ok: false,
          reason: error instanceof Error ? error.message : 'Failed to persist session snapshot',
        };
      });

    return this.writeChain.then(() => outcome);
  }

  clear(): Promise<void> {
    this.writeChain = this.writeChain
      .then(() => {
        const existingPrimary = this.readAndValidateFile(this.primaryPath);
        if (existingPrimary.status === 'future-version') {
          return;
        }
        this.lastSavedSequence = -1;
        for (const target of [this.stagingPath, this.primaryPath, this.backupPath]) {
          try {
            if (fs.existsSync(target)) {
              fs.unlinkSync(target);
            }
          } catch {
            // Best-effort cleanup
          }
        }
      })
      .catch(() => {});
    return this.writeChain;
  }

  async flush(timeoutMs = 1500): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        this.writeChain.catch(() => {}),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, Math.max(50, timeoutMs));
        }),
      ]);
    } finally {
      if (timer !== null) {
        clearTimeout(timer);
      }
    }
  }

  private writeAtomic(snapshot: DurableSessionSnapshotV1): void {
    fs.mkdirSync(this.userDataDir, { recursive: true });
    const payload = JSON.stringify(snapshot);
    const bytes = Buffer.byteLength(payload, 'utf8');
    if (bytes > SESSION_RESTORE_BOUNDS.MAX_SNAPSHOT_BYTES) {
      throw new Error(`Snapshot size ${bytes} exceeds limit`);
    }

    const fd = fs.openSync(this.stagingPath, 'w');
    try {
      fs.writeFileSync(fd, payload, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }

    if (fs.existsSync(this.primaryPath)) {
      const existing = this.readAndValidateFile(this.primaryPath);
      if (existing.status === 'ok') {
        fs.copyFileSync(this.primaryPath, this.backupPath);
      }
    }

    try {
      fs.renameSync(this.stagingPath, this.primaryPath);
    } catch {
      fs.copyFileSync(this.stagingPath, this.primaryPath);
      try {
        fs.unlinkSync(this.stagingPath);
      } catch {
        // Ignore temp cleanup failure after copy
      }
    }
  }
}
