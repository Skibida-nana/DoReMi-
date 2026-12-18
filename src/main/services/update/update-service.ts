import fs from 'node:fs';
import path from 'node:path';
import {
  createInitialUpdateState,
  type UpdateActionResult,
  type UpdateChannel,
  type UpdateStartDownloadOptions,
  type UpdateStateSnapshot,
} from '../../../shared/types/update';
import type { UpdatePlatformProvider } from './update-provider';
import { UpdateRecoveryService } from './update-recovery-service';
import { UpdateWhatsNewService } from './update-whats-new';

const SETTINGS_FILE = 'update-settings.json';
const INITIAL_AUTO_CHECK_DELAY_MS = 15_000;
const PERIODIC_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const PROGRESS_THROTTLE_MS = 250;

interface PersistedUpdateSettings {
  channel: UpdateChannel;
  autoCheckEnabled: boolean;
  deferredVersion: string | null;
}

export interface UpdateServiceOptions {
  currentVersion: string;
  userDataDir: string;
  provider: UpdatePlatformProvider;
  skipWhatsNew?: boolean;
  isOnline?: () => boolean;
  onStateChanged?: (snapshot: UpdateStateSnapshot) => void;
  onPrepareForInstall?: () => Promise<void>;
  onLog?: (level: 'info' | 'warn' | 'error', message: string, detail?: string) => void;
}

export class UpdateService {
  private readonly settingsPath: string;
  private readonly recovery: UpdateRecoveryService;
  private readonly whatsNew: UpdateWhatsNewService;
  private state: UpdateStateSnapshot;
  private initialTimer: ReturnType<typeof setTimeout> | null = null;
  private periodicTimer: ReturnType<typeof setInterval> | null = null;
  private lastProgressEmitMs = 0;
  private currentCheckSilent = false;
  private checkInFlight: Promise<UpdateActionResult> | null = null;
  private disposed = false;

  constructor(private readonly options: UpdateServiceOptions) {
    this.settingsPath = path.join(options.userDataDir, SETTINGS_FILE);
    this.recovery = new UpdateRecoveryService(options.userDataDir);
    this.whatsNew = new UpdateWhatsNewService(options.userDataDir);

    const persisted = this.loadSettings();
    const recoveryInfo = this.recovery.verifyStartupHealth(options.currentVersion);
    const activeWhatsNew = this.whatsNew.evaluateOnStartup(options.currentVersion, {
      skipAnnouncement: options.skipWhatsNew,
    });

    this.state = {
      ...createInitialUpdateState(
        options.currentVersion,
        persisted.channel,
        options.provider.platform,
      ),
      autoCheckEnabled: persisted.autoCheckEnabled,
      deferredVersion: persisted.deferredVersion,
      recovery: recoveryInfo,
      whatsNew: activeWhatsNew,
    };

    this.options.provider.configure(persisted.channel, {
      onChecking: () => {
        this.updateState({
          status: 'checking',
          errorCode: null,
          errorMessage: null,
        });
      },
      onUpdateAvailable: (info) => {
        this.updateState({
          status: 'update-available',
          availableUpdate: info,
          lastCheckedAt: new Date().toISOString(),
          errorCode: null,
          errorMessage: null,
        });
        this.options.onLog?.(
          'info',
          `Phát hiện bản cập nhật mới v${info.version} (${info.channel})`,
          info.differentialAvailable
            ? 'Sẵn sàng tải vi sai (Differential Download)'
            : `Yêu cầu xác nhận tải bản đầy đủ (${info.fallbackReason})`,
        );
      },
      onUpdateNotAvailable: () => {
        this.updateState({
          status: 'up-to-date',
          availableUpdate: null,
          progress: null,
          lastCheckedAt: new Date().toISOString(),
          errorCode: null,
          errorMessage: null,
        });
      },
      onDownloadProgress: (progress) => {
        const now = Date.now();
        if (now - this.lastProgressEmitMs < PROGRESS_THROTTLE_MS && progress.percent < 100) {
          this.state = {
            ...this.state,
            status: 'downloading',
            progress,
          };
          return;
        }
        this.lastProgressEmitMs = now;
        this.updateState({
          status: 'downloading',
          progress,
          errorCode: null,
          errorMessage: null,
        });
      },
      onVerifying: () => {
        this.updateState({ status: 'verifying' });
      },
      onUpdateDownloaded: (info) => {
        this.updateState({
          status: 'ready-to-install',
          downloadedVersion: info.version,
          downloadedFilePath: info.downloadedFile,
          downloadedSha512Verified: info.sha512Verified,
          downloadedSignatureStatus: info.signatureStatus,
          progress: {
            percent: 100,
            transferredBytes: info.actualTransferredBytes,
            totalBytes: info.actualTransferredBytes || info.fullInstallerBytes,
            bytesPerSecond: 0,
            fullInstallerBytes: info.fullInstallerBytes,
            mode: info.mode,
            savingsPercent:
              info.mode === 'differential' && info.fullInstallerBytes > 0
                ? Number(
                    Math.max(
                      0,
                      (1 - info.actualTransferredBytes / info.fullInstallerBytes) * 100,
                    ).toFixed(1),
                  )
                : null,
          },
          errorCode: null,
          errorMessage: null,
        });
        this.options.onLog?.(
          'info',
          `Đã tải và xác minh SHA-512 cho v${info.version}`,
          `mode=${info.mode}, transferred=${info.actualTransferredBytes}, full=${info.fullInstallerBytes}`,
        );
      },
      onDownloadInterrupted: (reason, errorCode) => {
        this.updateState({
          status: 'download-interrupted',
          errorCode: errorCode ?? 'ERR_DOWNLOAD_INTERRUPTED',
          errorMessage: reason,
        });
        this.options.onLog?.('warn', 'Quá trình tải bản cập nhật bị gián đoạn', reason);
      },
      onDifferentialFallbackRequired: (info) => {
        this.updateState({
          status: 'update-available',
          availableUpdate: info,
          progress: null,
          errorCode: 'ERR_DIFFERENTIAL_FALLBACK_CONFIRMATION_REQUIRED',
          errorMessage: info.fallbackDetail ?? 'Cần xác nhận tải bản cài đặt đầy đủ.',
        });
        this.options.onLog?.(
          'warn',
          `Differential Download không khả dụng (${info.fallbackReason})`,
          info.fallbackDetail ?? undefined,
        );
      },
      onError: (errorCode, message) => {
        if (this.currentCheckSilent) {
          this.updateState({
            status: 'idle',
            lastCheckedAt: new Date().toISOString(),
            errorCode: null,
            errorMessage: null,
          });
          return;
        }
        this.updateState({
          status: 'failed',
          errorCode,
          errorMessage: message,
        });
        this.options.onLog?.('error', `Lỗi kiểm tra cập nhật (${errorCode})`, message);
      },
    });
  }

  private loadSettings(): PersistedUpdateSettings {
    try {
      if (!fs.existsSync(this.settingsPath)) {
        return { channel: 'stable', autoCheckEnabled: true, deferredVersion: null };
      }
      const raw = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8')) as Partial<PersistedUpdateSettings>;
      const channel: UpdateChannel =
        raw.channel === 'beta' || raw.channel === 'dev' ? raw.channel : 'stable';
      return {
        channel,
        autoCheckEnabled: typeof raw.autoCheckEnabled === 'boolean' ? raw.autoCheckEnabled : true,
        deferredVersion: typeof raw.deferredVersion === 'string' ? raw.deferredVersion : null,
      };
    } catch {
      return { channel: 'stable', autoCheckEnabled: true, deferredVersion: null };
    }
  }

  private saveSettings(): void {
    try {
      fs.mkdirSync(this.options.userDataDir, { recursive: true });
      const payload: PersistedUpdateSettings = {
        channel: this.state.channel,
        autoCheckEnabled: this.state.autoCheckEnabled,
        deferredVersion: this.state.deferredVersion,
      };
      const tmp = `${this.settingsPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmp, this.settingsPath);
    } catch {
      // Non-fatal
    }
  }

  private updateState(patch: Partial<UpdateStateSnapshot>): void {
    this.state = { ...this.state, ...patch };
    this.options.onStateChanged?.(this.getState());
  }

  public getState(): UpdateStateSnapshot {
    return { ...this.state };
  }

  public scheduleAutoCheck(): void {
    if (this.disposed || !this.state.autoCheckEnabled) return;
    if (this.initialTimer) clearTimeout(this.initialTimer);
    if (this.periodicTimer) clearInterval(this.periodicTimer);

    this.initialTimer = setTimeout(() => {
      if (!this.disposed && this.state.autoCheckEnabled) {
        void this.checkForUpdates({ silent: true });
      }
    }, INITIAL_AUTO_CHECK_DELAY_MS);
    this.initialTimer.unref?.();

    this.periodicTimer = setInterval(() => {
      if (!this.disposed && this.state.autoCheckEnabled) {
        void this.checkForUpdates({ silent: true });
      }
    }, PERIODIC_CHECK_INTERVAL_MS);
    this.periodicTimer.unref?.();
  }

  public setAudioPlaying(playing: boolean): void {
    if (this.state.isAudioPlaying === playing) return;
    this.updateState({ isAudioPlaying: playing });
  }

  public setChannel(channel: UpdateChannel): UpdateActionResult {
    if (this.state.status === 'downloading' || this.state.status === 'installing') {
      return {
        ok: false,
        state: this.getState(),
        message: 'Không thể đổi kênh cập nhật khi đang tải hoặc cài đặt.',
      };
    }
    this.options.provider.setChannel(channel);
    this.updateState({
      channel,
      status: 'idle',
      availableUpdate: null,
      progress: null,
      errorCode: null,
      errorMessage: null,
    });
    this.saveSettings();
    return { ok: true, state: this.getState() };
  }

  public async checkForUpdates(opts?: { silent?: boolean }): Promise<UpdateActionResult> {
    if (this.checkInFlight) {
      return this.checkInFlight;
    }

    const silent = Boolean(opts?.silent);
    if (this.options.isOnline && !this.options.isOnline()) {
      if (!silent) {
        this.updateState({
          status: 'failed',
          errorCode: 'ERR_OFFLINE',
          errorMessage: 'Không có kết nối Internet để kiểm tra cập nhật.',
        });
      }
      return {
        ok: false,
        state: this.getState(),
        message: 'Không có kết nối Internet.',
      };
    }

    this.currentCheckSilent = silent;
    this.checkInFlight = (async () => {
      const maxAttempts = silent ? 1 : 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
          await this.options.provider.checkForUpdates();
          return { ok: true, state: this.getState() };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 1500 * attempt));
            continue;
          }
          if (silent) {
            this.updateState({
              status: 'idle',
              lastCheckedAt: new Date().toISOString(),
              errorCode: null,
              errorMessage: null,
            });
          } else {
            this.updateState({
              status: 'failed',
              errorCode: (error as { code?: string }).code ?? 'ERR_UPDATE_CHECK',
              errorMessage: message,
            });
          }
          return { ok: false, state: this.getState(), message };
        }
      }
      return { ok: false, state: this.getState() };
    })().finally(() => {
      this.checkInFlight = null;
      this.currentCheckSilent = false;
    });

    return this.checkInFlight;
  }

  public async startDownload(
    options: UpdateStartDownloadOptions = {},
  ): Promise<UpdateActionResult> {
    if (this.state.status === 'downloading') {
      return { ok: true, state: this.getState() };
    }
    if (!this.state.availableUpdate) {
      return {
        ok: false,
        state: this.getState(),
        message: 'Không có bản cập nhật khả dụng.',
      };
    }
    if (this.options.isOnline && !this.options.isOnline()) {
      this.updateState({
        status: 'download-interrupted',
        errorCode: 'ERR_OFFLINE',
        errorMessage: 'Không có kết nối Internet để tải bản cập nhật.',
      });
      return { ok: false, state: this.getState(), message: 'Đang ngoại tuyến.' };
    }

    this.updateState({
      status: 'downloading',
      errorCode: null,
      errorMessage: null,
    });

    await this.options.provider.downloadUpdate({
      confirmFullUpdate: Boolean(options.confirmFullUpdate),
    });

    return { ok: true, state: this.getState() };
  }

  public cancelDownload(): UpdateActionResult {
    this.options.provider.cancelDownload();
    this.updateState({
      status: this.state.availableUpdate ? 'update-available' : 'idle',
      progress: null,
      errorCode: null,
      errorMessage: null,
    });
    return { ok: true, state: this.getState() };
  }

  public deferUpdate(): UpdateActionResult {
    const version = this.state.availableUpdate?.version ?? this.state.downloadedVersion;
    if (version) {
      this.updateState({ deferredVersion: version });
      this.saveSettings();
    }
    return { ok: true, state: this.getState() };
  }

  public async installUpdate(): Promise<UpdateActionResult> {
    if (
      this.state.status !== 'ready-to-install' ||
      !this.state.downloadedVersion ||
      !this.state.downloadedSha512Verified
    ) {
      return {
        ok: false,
        state: this.getState(),
        message: 'Bản cập nhật chưa sẵn sàng hoặc chưa vượt qua xác minh toàn vẹn.',
      };
    }

    this.updateState({ status: 'installing', errorCode: null, errorMessage: null });

    try {
      this.recovery.recordPendingInstall(
        this.state.currentVersion,
        this.state.downloadedVersion,
        this.options.provider.getUpdaterCacheDir(),
      );
      this.whatsNew.recordPendingUpgrade(
        this.state.currentVersion,
        this.state.downloadedVersion,
        this.state.availableUpdate?.releaseNotes ?? null,
      );

      if (this.options.onPrepareForInstall) {
        await this.options.onPrepareForInstall();
      }

      const launched = this.options.provider.quitAndInstall();
      if (!launched) {
        throw new Error('Không thể khởi chạy trình cài đặt cập nhật.');
      }

      return { ok: true, state: this.getState() };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.recovery.recordFailure(msg);
      this.updateState({
        status: 'failed',
        errorCode: 'ERR_INSTALL_FAILED',
        errorMessage: msg,
        recovery: this.recovery.getInfo(),
      });
      return { ok: false, state: this.getState(), message: msg };
    }
  }

  public dismissWhatsNew(version?: string): UpdateActionResult {
    this.whatsNew.acknowledge(version);
    this.updateState({ whatsNew: null });
    return { ok: true, state: this.getState() };
  }

  public openWhatsNew(): UpdateActionResult {
    const notice = this.whatsNew.openManual(this.state.currentVersion);
    this.updateState({ whatsNew: notice });
    return { ok: true, state: this.getState() };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.periodicTimer) {
      clearInterval(this.periodicTimer);
      this.periodicTimer = null;
    }
    this.options.provider.dispose();
  }
}
