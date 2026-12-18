import electronUpdater from 'electron-updater';
import type { NsisUpdater as NsisUpdaterType } from 'electron-updater';
import type { AllPublishOptions } from 'builder-util-runtime';
import { createRequire } from 'node:module';
import type { UpdateFallbackReason } from '../../../shared/types/update';

const { NsisUpdater } = electronUpdater;
const cjsRequire = createRequire(import.meta.url);

export class DifferentialFallbackRequiredError extends Error {
  readonly code = 'ERR_DIFFERENTIAL_FALLBACK_CONFIRMATION_REQUIRED';
  readonly fallbackReason: UpdateFallbackReason;
  readonly detail: string | null;

  constructor(fallbackReason: UpdateFallbackReason, detail: string | null = null) {
    super(
      detail
        ? `Không thể cập nhật vi sai (${fallbackReason}): ${detail}`
        : `Không thể cập nhật vi sai (${fallbackReason}). Cần xác nhận tải bản đầy đủ.`,
    );
    this.name = 'DifferentialFallbackRequiredError';
    this.fallbackReason = fallbackReason;
    this.detail = detail;
  }
}

export function classifyDifferentialFailure(message: string): UpdateFallbackReason {
  const lower = message.toLowerCase();
  if (lower.includes('enoent') && lower.includes('installer.exe')) {
    return 'missing-installer-cache';
  }
  if (lower.includes('blockmap') && (lower.includes('404') || lower.includes('empty') || lower.includes('cannot find'))) {
    return 'missing-blockmap';
  }
  if (lower.includes('cannot parse blockmap') || lower.includes('incorrect header check')) {
    return 'corrupt-blockmap';
  }
  if (lower.includes('range') || lower.includes('206') || lower.includes('416')) {
    return 'range-not-supported';
  }
  if (lower.includes('version is different')) {
    return 'incompatible-version';
  }
  return 'differential-failed';
}

/**
 * Wraps electron-updater's NsisUpdater to enforce:
 * 1. Explicit user confirmation before falling back from Differential Download to Full Setup.exe (IUR-14).
 * 2. Accurate tracking of whether differential download was actually used (IUR-02).
 * 3. No auto-download or auto-install-on-quit without user confirmation (IUR-09).
 */
export class ControlledNsisUpdater extends NsisUpdater {
  public allowFullFallback = false;
  public lastAttemptUsedDifferential = false;
  public lastDifferentialFallbackReason: UpdateFallbackReason = 'none';
  public lastDifferentialErrorDetail: string | null = null;
  private capturedDifferentialFailureDetail: string | null = null;

  constructor(options?: AllPublishOptions | null, app?: unknown) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    super(options ?? null, app as any);
    this.autoDownload = false;
    this.allowDowngrade = false;
    this.autoInstallOnAppQuit = false;
    this.disableWebInstaller = true;

    const mutableSelf = this as unknown as { httpExecutor?: unknown };
    if (mutableSelf.httpExecutor == null && process.versions.electron) {
      try {
        const { ElectronHttpExecutor } = cjsRequire('electron-updater/out/electronHttpExecutor');
        mutableSelf.httpExecutor = new ElectronHttpExecutor(
          (authInfo: never, callback: never) => this.emit('login', authInfo, callback),
        );
      } catch {
        // Non-fatal in non-Electron unit test environments
      }
    }
  }

  public resetDownloadTracking(allowFullFallback: boolean): void {
    this.allowFullFallback = allowFullFallback;
    this.lastAttemptUsedDifferential = false;
    this.lastDifferentialFallbackReason = 'none';
    this.lastDifferentialErrorDetail = null;
    this.capturedDifferentialFailureDetail = null;
  }

  public recordDifferentialLogError(message: string): void {
    if (message.includes('Cannot download differentially, fallback to full download:')) {
      this.capturedDifferentialFailureDetail = message
        .replace('Cannot download differentially, fallback to full download:', '')
        .trim();
    }
  }

  public getUpdaterCacheDir(): string | null {
    // Access protected downloadedUpdateHelper safely at runtime
    const helper = (this as unknown as { downloadedUpdateHelper?: { cacheDir?: string } })
      .downloadedUpdateHelper;
    return typeof helper?.cacheDir === 'string' ? helper.cacheDir : null;
  }

  protected override async differentialDownloadInstaller(
    fileInfo: Parameters<NsisUpdaterType['differentialDownloadInstaller']>[0],
    downloadUpdateOptions: Parameters<NsisUpdaterType['differentialDownloadInstaller']>[1],
    installerPath: Parameters<NsisUpdaterType['differentialDownloadInstaller']>[2],
    provider: Parameters<NsisUpdaterType['differentialDownloadInstaller']>[3],
    oldInstallerFileName: Parameters<NsisUpdaterType['differentialDownloadInstaller']>[4],
  ): Promise<boolean> {
    this.capturedDifferentialFailureDetail = null;
    const needsFullDownload = await super.differentialDownloadInstaller(
      fileInfo,
      downloadUpdateOptions,
      installerPath,
      provider,
      oldInstallerFileName,
    );

    if (!needsFullDownload) {
      this.lastAttemptUsedDifferential = true;
      this.lastDifferentialFallbackReason = 'none';
      this.lastDifferentialErrorDetail = null;
      return false;
    }

    const detail = this.capturedDifferentialFailureDetail;
    const reason = detail ? classifyDifferentialFailure(detail) : 'differential-failed';
    this.lastAttemptUsedDifferential = false;
    this.lastDifferentialFallbackReason = reason;
    this.lastDifferentialErrorDetail = detail;

    if (!this.allowFullFallback) {
      throw new DifferentialFallbackRequiredError(reason, detail);
    }

    return true;
  }
}
