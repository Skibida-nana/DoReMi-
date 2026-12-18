import fs from 'node:fs';
import path from 'node:path';
import { CancellationToken, type AllPublishOptions } from 'builder-util-runtime';
import type { UpdateInfo } from 'electron-updater';
import {
  DEFAULT_GITHUB_UPDATE_FEED,
  type UpdateAvailableInfo,
  type UpdateChannel,
  type UpdateDownloadMode,
  type UpdateFallbackReason,
} from '../../../shared/types/update';
import {
  ControlledNsisUpdater,
  DifferentialFallbackRequiredError,
} from './controlled-nsis-updater';
import type { UpdatePlatformProvider, UpdateProviderCallbacks } from './update-provider';
import {
  checkAvailableDiskSpace,
  computeDeltaSavingsPercent,
  isNewerVersion,
  isVersionAllowedForChannel,
  normalizeReleaseNotes,
  pruneUpdaterCache,
  resolveFeedChannelName,
  validateTrustedUpdateUrl,
} from './update-policy';

export interface WindowsUpdateProviderOptions {
  currentVersion: string;
  feedOverride?: AllPublishOptions;
  allowLocalhostHttpForTest?: boolean;
  updaterCacheDirOverride?: string;
}

export class WindowsUpdateProvider implements UpdatePlatformProvider {
  readonly platform = 'windows' as const;
  private updater: ControlledNsisUpdater;
  private callbacks: UpdateProviderCallbacks | null = null;
  private channel: UpdateChannel = 'stable';
  private cancellationToken: CancellationToken | null = null;
  private currentAvailableInfo: UpdateAvailableInfo | null = null;
  private lastDownloadProgressBytes = 0;
  private lastTotalBytes = 0;
  private isDownloading = false;

  constructor(private readonly options: WindowsUpdateProviderOptions) {
    const feed: AllPublishOptions = options.feedOverride ?? {
      provider: DEFAULT_GITHUB_UPDATE_FEED.provider,
      owner: DEFAULT_GITHUB_UPDATE_FEED.owner,
      repo: DEFAULT_GITHUB_UPDATE_FEED.repo,
      releaseType: 'release',
    };

    this.updater = new ControlledNsisUpdater(feed, {
      version: options.currentVersion,
      name: 'NỐT',
      isPackaged: true,
      appUpdateConfigPath: path.join(
        options.updaterCacheDirOverride ?? process.cwd(),
        'app-update.yml',
      ),
      userDataPath: options.updaterCacheDirOverride ?? process.cwd(),
      baseCachePath: options.updaterCacheDirOverride ?? process.cwd(),
      whenReady: () => Promise.resolve(),
      quit: () => undefined,
      relaunch: () => undefined,
      onQuit: () => undefined,
    });
  }

  public attachRealApp(): void {
    const feed: AllPublishOptions = this.options.feedOverride ?? {
      provider: DEFAULT_GITHUB_UPDATE_FEED.provider,
      owner: DEFAULT_GITHUB_UPDATE_FEED.owner,
      repo: DEFAULT_GITHUB_UPDATE_FEED.repo,
      releaseType: this.channel === 'stable' ? 'release' : 'prerelease',
    };
    // Pass undefined so electron-updater constructs its official ElectronAppAdapter
    this.updater = new ControlledNsisUpdater(feed, undefined);
    if (this.callbacks) {
      this.wireUpdaterEvents();
    }
  }

  configure(channel: UpdateChannel, callbacks: UpdateProviderCallbacks): void {
    this.channel = channel;
    this.callbacks = callbacks;
    this.wireUpdaterEvents();
    this.applyChannelConfig(channel);
    const cacheDir = this.getUpdaterCacheDir();
    if (cacheDir) {
      pruneUpdaterCache(cacheDir);
    }
  }

  setChannel(channel: UpdateChannel): void {
    this.channel = channel;
    this.applyChannelConfig(channel);
  }

  private applyChannelConfig(channel: UpdateChannel): void {
    const feedChannel = resolveFeedChannelName(channel);
    const isPrerelease = channel !== 'stable';
    this.updater.allowPrerelease = isPrerelease;
    // Set channel then immediately restore allowDowngrade = false (IUR-01)
    this.updater.channel = feedChannel;
    this.updater.allowDowngrade = false;
    this.updater.fullChangelog = false;

    if (!this.options.feedOverride) {
      this.updater.setFeedURL({
        provider: DEFAULT_GITHUB_UPDATE_FEED.provider,
        owner: DEFAULT_GITHUB_UPDATE_FEED.owner,
        repo: DEFAULT_GITHUB_UPDATE_FEED.repo,
        channel: feedChannel,
        releaseType: isPrerelease ? 'prerelease' : 'release',
      });
    } else {
      this.updater.setFeedURL({
        ...(this.options.feedOverride as Record<string, unknown>),
        channel: feedChannel,
      } as AllPublishOptions);
    }
    this.updater.allowDowngrade = false;
  }

  private wireUpdaterEvents(): void {
    this.updater.removeAllListeners();

    this.updater.logger = {
      info: (_msg: unknown) => {},
      warn: (msg: unknown) => {
        this.updater.recordDifferentialLogError(String(msg));
      },
      error: (msg: unknown) => {
        this.updater.recordDifferentialLogError(String(msg));
      },
    };

    this.updater.on('checking-for-update', () => {
      this.callbacks?.onChecking();
    });

    this.updater.on('update-not-available', () => {
      this.currentAvailableInfo = null;
      this.callbacks?.onUpdateNotAvailable(this.options.currentVersion);
    });

    this.updater.on('update-available', (info: UpdateInfo) => {
      void this.handleUpdateAvailable(info);
    });

    this.updater.on('download-progress', (progress) => {
      const transferred = Number(progress.transferred ?? 0);
      const total = Number(progress.total ?? 0);
      this.lastDownloadProgressBytes = transferred;
      this.lastTotalBytes = total;

      const fullBytes = this.currentAvailableInfo?.fullInstallerBytes || total;
      const mode: UpdateDownloadMode = this.updater.allowFullFallback
        ? 'full'
        : this.currentAvailableInfo?.differentialAvailable
          ? 'differential'
          : 'unknown';

      const savingsPercent =
        mode === 'differential' && fullBytes > 0 && total > 0 && total < fullBytes
          ? computeDeltaSavingsPercent(total, fullBytes)
          : null;

      this.callbacks?.onDownloadProgress({
        percent: Number(progress.percent ?? 0),
        transferredBytes: transferred,
        totalBytes: total,
        bytesPerSecond: Number(progress.bytesPerSecond ?? 0),
        fullInstallerBytes: fullBytes,
        mode,
        savingsPercent,
      });
    });

    this.updater.on('update-downloaded', (event) => {
      this.isDownloading = false;
      this.cancellationToken = null;
      const fullBytes =
        this.currentAvailableInfo?.fullInstallerBytes ||
        this.lastTotalBytes ||
        this.lastDownloadProgressBytes;
      const actualBytes = this.lastDownloadProgressBytes || this.lastTotalBytes;
      const mode: UpdateDownloadMode = this.updater.lastAttemptUsedDifferential
        ? 'differential'
        : 'full';

      this.callbacks?.onUpdateDownloaded({
        version: event.version,
        downloadedFile: event.downloadedFile,
        sha512Verified: true,
        signatureStatus: 'unsigned-owner-verified',
        mode,
        actualTransferredBytes: actualBytes,
        fullInstallerBytes: fullBytes,
      });
    });

    this.updater.on('error', (error: Error) => {
      if (!this.isDownloading) {
        const code = (error as { code?: string }).code ?? 'ERR_UPDATE_CHECK';
        this.callbacks?.onError(code, error.message);
      }
    });
  }

  private async handleUpdateAvailable(info: UpdateInfo): Promise<void> {
    if (!isNewerVersion(info.version, this.options.currentVersion)) {
      this.currentAvailableInfo = null;
      this.callbacks?.onUpdateNotAvailable(this.options.currentVersion);
      return;
    }

    if (!isVersionAllowedForChannel(info.version, this.channel)) {
      this.currentAvailableInfo = null;
      this.callbacks?.onUpdateNotAvailable(this.options.currentVersion);
      return;
    }

    const exeFile = info.files?.find((f) => f.url.toLowerCase().endsWith('.exe')) ?? info.files?.[0];
    const fullInstallerBytes = exeFile?.size ?? 0;
    const sha512 = exeFile?.sha512 ?? info.sha512 ?? null;

    if (!sha512) {
      this.callbacks?.onError(
        'ERR_UPDATER_MISSING_CHECKSUM',
        'Metadata bản cập nhật thiếu mã kiểm tra toàn vẹn SHA-512.',
      );
      return;
    }

    if (exeFile?.url && exeFile.url.startsWith('http')) {
      const urlCheck = validateTrustedUpdateUrl(exeFile.url, {
        allowLocalhostHttp: this.options.allowLocalhostHttpForTest,
      });
      if (!urlCheck.ok) {
        this.callbacks?.onError('ERR_UPDATER_UNTRUSTED_SOURCE', urlCheck.reason);
        return;
      }
    }

    const preflight = await this.runDifferentialPreflight(info);
    const sourceUrl = this.options.feedOverride
      ? null
      : `https://github.com/${DEFAULT_GITHUB_UPDATE_FEED.owner}/${DEFAULT_GITHUB_UPDATE_FEED.repo}/releases/tag/v${info.version}`;

    const releaseNotes = normalizeReleaseNotes(
      info.releaseNotes,
      info.version,
      info.releaseName ?? null,
      info.releaseDate ?? null,
      sourceUrl,
    );

    const available: UpdateAvailableInfo = {
      version: info.version,
      channel: this.channel,
      releaseDate: info.releaseDate ?? null,
      fullInstallerBytes,
      differentialAvailable: preflight.differentialAvailable,
      requiresFullUpdateConfirmation: !preflight.differentialAvailable,
      fallbackReason: preflight.reason,
      fallbackDetail: preflight.detail,
      sha512,
      releaseNotes,
    };

    this.currentAvailableInfo = available;
    this.callbacks?.onUpdateAvailable(available);
  }

  private async runDifferentialPreflight(
    info: UpdateInfo,
  ): Promise<{ differentialAvailable: boolean; reason: UpdateFallbackReason; detail: string | null }> {
    const cacheDir = this.getUpdaterCacheDir();
    if (!cacheDir) {
      return {
        differentialAvailable: false,
        reason: 'missing-installer-cache',
        detail: 'Không tìm thấy thư mục cache bộ cài nền để tạo bản cập nhật vi sai.',
      };
    }

    const cachedInstaller = path.join(cacheDir, 'installer.exe');
    if (!fs.existsSync(cachedInstaller)) {
      return {
        differentialAvailable: false,
        reason: 'missing-installer-cache',
        detail: 'Chưa có bộ cài nền (installer.exe) của phiên bản hiện tại trong bộ nhớ đệm.',
      };
    }

    const exeFile = info.files?.find((f) => f.url.toLowerCase().endsWith('.exe')) ?? info.files?.[0];
    if (!exeFile) {
      return {
        differentialAvailable: false,
        reason: 'incompatible-version',
        detail: 'Metadata phát hành không chứa tệp cài đặt Windows (.exe).',
      };
    }

    // Verify blockmap & HTTP Range support if URL is directly resolvable
    const resolvedExeUrl = this.resolveExecutableUrl(info, exeFile.url);
    if (resolvedExeUrl) {
      const urlCheck = validateTrustedUpdateUrl(resolvedExeUrl, {
        allowLocalhostHttp: this.options.allowLocalhostHttpForTest,
      });
      if (!urlCheck.ok) {
        return {
          differentialAvailable: false,
          reason: 'range-not-supported',
          detail: urlCheck.reason,
        };
      }

      const blockmapUrl = `${resolvedExeUrl}.blockmap`;
      try {
        const blockmapResp = await fetch(blockmapUrl, {
          method: 'HEAD',
          signal: AbortSignal.timeout(8_000),
        });
        if (!blockmapResp.ok) {
          return {
            differentialAvailable: false,
            reason: 'missing-blockmap',
            detail: `Không tìm thấy tệp .blockmap cho v${info.version} (HTTP ${blockmapResp.status}).`,
          };
        }
      } catch {
        return {
          differentialAvailable: false,
          reason: 'missing-blockmap',
          detail: 'Không thể kiểm tra tệp .blockmap từ máy chủ phát hành.',
        };
      }

      try {
        const rangeResp = await fetch(resolvedExeUrl, {
          method: 'GET',
          headers: { Range: 'bytes=0-0' },
          signal: AbortSignal.timeout(8_000),
        });
        if (rangeResp.status !== 206) {
          return {
            differentialAvailable: false,
            reason: 'range-not-supported',
            detail: `Máy chủ không hỗ trợ HTTP Range Request (HTTP ${rangeResp.status}).`,
          };
        }
        await rangeResp.body?.cancel();
      } catch {
        return {
          differentialAvailable: false,
          reason: 'range-not-supported',
          detail: 'Không thể xác minh hỗ trợ HTTP Range Request.',
        };
      }
    }

    return {
      differentialAvailable: true,
      reason: 'none',
      detail: null,
    };
  }

  private resolveExecutableUrl(info: UpdateInfo, fileUrl: string): string | null {
    if (fileUrl.startsWith('https://') || fileUrl.startsWith('http://')) {
      return fileUrl;
    }
    if (!this.options.feedOverride) {
      const tag = `v${info.version}`;
      const normalized = fileUrl.replace(/ /g, '-');
      return `https://github.com/${DEFAULT_GITHUB_UPDATE_FEED.owner}/${DEFAULT_GITHUB_UPDATE_FEED.repo}/releases/download/${tag}/${normalized}`;
    }
    const base = (this.options.feedOverride as { url?: string }).url;
    if (base) {
      return new URL(fileUrl, base.endsWith('/') ? base : `${base}/`).toString();
    }
    return null;
  }

  async checkForUpdates(): Promise<void> {
    await this.updater.checkForUpdates();
  }

  async downloadUpdate(options: { confirmFullUpdate: boolean }): Promise<void> {
    if (!this.currentAvailableInfo) {
      throw new Error('Không có bản cập nhật khả dụng để tải.');
    }

    if (this.currentAvailableInfo.requiresFullUpdateConfirmation && !options.confirmFullUpdate) {
      this.callbacks?.onDifferentialFallbackRequired(this.currentAvailableInfo);
      return;
    }

    const cacheDir = this.getUpdaterCacheDir() ?? process.cwd();
    const requiredBytes = (this.currentAvailableInfo.fullInstallerBytes || 200 * 1024 * 1024) + 64 * 1024 * 1024;
    const diskCheck = checkAvailableDiskSpace(cacheDir, requiredBytes);
    if (!diskCheck.ok) {
      const availMb = diskCheck.availableBytes ? Math.round(diskCheck.availableBytes / (1024 * 1024)) : 0;
      const reqMb = Math.round(requiredBytes / (1024 * 1024));
      this.callbacks?.onDownloadInterrupted(
        `Không đủ dung lượng ổ đĩa (cần ~${reqMb} MB, còn ${availMb} MB).`,
        'ERR_INSUFFICIENT_DISK_SPACE',
      );
      return;
    }

    this.updater.resetDownloadTracking(options.confirmFullUpdate);
    this.lastDownloadProgressBytes = 0;
    this.lastTotalBytes = 0;
    this.isDownloading = true;
    this.cancellationToken = new CancellationToken();

    try {
      await this.updater.downloadUpdate(this.cancellationToken);
    } catch (error) {
      this.isDownloading = false;
      this.cancellationToken = null;

      if (error instanceof DifferentialFallbackRequiredError) {
        const updatedInfo: UpdateAvailableInfo = {
          ...this.currentAvailableInfo,
          differentialAvailable: false,
          requiresFullUpdateConfirmation: true,
          fallbackReason: error.fallbackReason,
          fallbackDetail: error.detail,
        };
        this.currentAvailableInfo = updatedInfo;
        this.callbacks?.onDifferentialFallbackRequired(updatedInfo);
        return;
      }

      const code = (error as { code?: string }).code ?? 'ERR_DOWNLOAD_INTERRUPTED';
      const msg = error instanceof Error ? error.message : String(error);
      this.callbacks?.onDownloadInterrupted(msg, code);
    }
  }

  cancelDownload(): void {
    if (this.cancellationToken) {
      this.cancellationToken.cancel();
      this.cancellationToken = null;
    }
    this.isDownloading = false;
  }

  quitAndInstall(): boolean {
    try {
      this.updater.quitAndInstall(true, true);
      return true;
    } catch {
      return false;
    }
  }

  getUpdaterCacheDir(): string | null {
    const active = this.updater.getUpdaterCacheDir();
    if (active) return active;
    if (this.options.updaterCacheDirOverride) {
      return path.join(this.options.updaterCacheDirOverride, 'lossless-player-updater');
    }
    if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
      return path.join(process.env.LOCALAPPDATA, 'lossless-player-updater');
    }
    return null;
  }

  dispose(): void {
    this.cancelDownload();
    this.updater.removeAllListeners();
    this.callbacks = null;
  }
}
