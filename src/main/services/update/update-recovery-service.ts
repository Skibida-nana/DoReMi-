import fs from 'node:fs';
import path from 'node:path';
import type { UpdateRecoveryInfo } from '../../../shared/types/update';

const RECOVERY_STATE_FILE = 'update-recovery.json';
const RECOVERY_DIR_NAME = 'update-recovery';
const MAX_BACKUP_BYTES = 512 * 1024 * 1024; // 512 MiB safety cap

interface PersistedRecoveryState {
  previousVersion: string | null;
  backupInstallerFileName: string | null;
  backupSizeBytes: number;
  lastUpdateAttempt: UpdateRecoveryInfo['lastUpdateAttempt'];
  lastFailureReason: string | null;
}

const DEFAULT_PERSISTED_STATE: PersistedRecoveryState = {
  previousVersion: null,
  backupInstallerFileName: null,
  backupSizeBytes: 0,
  lastUpdateAttempt: null,
  lastFailureReason: null,
};

export class UpdateRecoveryService {
  private readonly statePath: string;
  private readonly recoveryDir: string;
  private state: PersistedRecoveryState;
  private startupHealthy = true;

  constructor(private readonly userDataDir: string) {
    this.statePath = path.join(userDataDir, RECOVERY_STATE_FILE);
    this.recoveryDir = path.join(userDataDir, RECOVERY_DIR_NAME);
    this.state = this.loadState();
  }

  private loadState(): PersistedRecoveryState {
    try {
      if (!fs.existsSync(this.statePath)) {
        return { ...DEFAULT_PERSISTED_STATE };
      }
      const raw = fs.readFileSync(this.statePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedRecoveryState>;
      return {
        previousVersion: typeof parsed.previousVersion === 'string' ? parsed.previousVersion : null,
        backupInstallerFileName:
          typeof parsed.backupInstallerFileName === 'string' ? parsed.backupInstallerFileName : null,
        backupSizeBytes: typeof parsed.backupSizeBytes === 'number' ? parsed.backupSizeBytes : 0,
        lastUpdateAttempt: parsed.lastUpdateAttempt ?? null,
        lastFailureReason:
          typeof parsed.lastFailureReason === 'string' ? parsed.lastFailureReason : null,
      };
    } catch {
      return { ...DEFAULT_PERSISTED_STATE };
    }
  }

  private saveState(): void {
    try {
      fs.mkdirSync(this.userDataDir, { recursive: true });
      const tmpPath = `${this.statePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.statePath);
    } catch {
      // Non-fatal
    }
  }

  public verifyStartupHealth(currentVersion: string): UpdateRecoveryInfo {
    const attempt = this.state.lastUpdateAttempt;
    if (attempt && attempt.outcome === 'pending') {
      if (attempt.toVersion === currentVersion) {
        this.state.lastUpdateAttempt = { ...attempt, outcome: 'succeeded' };
        this.state.lastFailureReason = null;
        this.startupHealthy = true;
        this.saveState();
      } else if (attempt.fromVersion === currentVersion) {
        this.state.lastUpdateAttempt = { ...attempt, outcome: 'failed' };
        this.state.lastFailureReason =
          `Cập nhật từ v${attempt.fromVersion} lên v${attempt.toVersion} chưa hoàn tất khi khởi động lại.`;
        this.startupHealthy = false;
        this.saveState();
      }
    }
    return this.getInfo();
  }

  public recordPendingInstall(
    fromVersion: string,
    toVersion: string,
    updaterCacheDir: string | null,
  ): void {
    if (updaterCacheDir) {
      this.preservePreviousInstaller(updaterCacheDir, fromVersion);
    }
    this.state.lastUpdateAttempt = {
      fromVersion,
      toVersion,
      timestamp: new Date().toISOString(),
      outcome: 'pending',
    };
    this.state.lastFailureReason = null;
    this.saveState();
  }

  public recordFailure(reason: string): void {
    if (this.state.lastUpdateAttempt && this.state.lastUpdateAttempt.outcome === 'pending') {
      this.state.lastUpdateAttempt = {
        ...this.state.lastUpdateAttempt,
        outcome: 'failed',
      };
    }
    this.state.lastFailureReason = reason;
    this.saveState();
  }

  private preservePreviousInstaller(updaterCacheDir: string, previousVersion: string): void {
    try {
      const cachedInstaller = path.join(updaterCacheDir, 'installer.exe');
      if (!fs.existsSync(cachedInstaller)) return;
      const stat = fs.statSync(cachedInstaller);
      if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BACKUP_BYTES) return;

      fs.mkdirSync(this.recoveryDir, { recursive: true });
      const safeVer = previousVersion.replace(/[^0-9A-Za-z._-]/g, '_');
      const targetName = `NOT-${safeVer}-recovery-setup.exe`;
      const targetPath = path.join(this.recoveryDir, targetName);

      // Prune older recovery installers (keep at most 1 previous version)
      for (const entry of fs.readdirSync(this.recoveryDir)) {
        if (entry !== targetName) {
          fs.rmSync(path.join(this.recoveryDir, entry), { force: true, recursive: true });
        }
      }

      if (!fs.existsSync(targetPath) || fs.statSync(targetPath).size !== stat.size) {
        fs.copyFileSync(cachedInstaller, targetPath);
      }

      this.state.previousVersion = previousVersion;
      this.state.backupInstallerFileName = targetName;
      this.state.backupSizeBytes = stat.size;
    } catch {
      // Best-effort backup; never block update installation
    }
  }

  public getInfo(): UpdateRecoveryInfo {
    const backupPath = this.state.backupInstallerFileName
      ? path.join(this.recoveryDir, this.state.backupInstallerFileName)
      : null;
    const exists = Boolean(backupPath && fs.existsSync(backupPath));
    return {
      hasPreviousBackup: exists,
      previousVersion: exists ? this.state.previousVersion : null,
      backupInstallerPath: exists ? backupPath : null,
      backupSizeBytes: exists ? this.state.backupSizeBytes : 0,
      startupHealthy: this.startupHealthy,
      lastFailureReason: this.state.lastFailureReason,
      lastUpdateAttempt: this.state.lastUpdateAttempt,
    };
  }
}
