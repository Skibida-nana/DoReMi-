import type { UpdateChannel } from '../../../shared/types/update';
import type { UpdatePlatformProvider, UpdateProviderCallbacks } from './update-provider';

/**
 * Extensible Android Update Provider placeholder (Section 5).
 * Electron NSIS differential updates are Windows-only; Android APK/Play updates
 * will implement this interface independently in a future Android phase.
 */
export class AndroidUpdateProvider implements UpdatePlatformProvider {
  readonly platform = 'android' as const;
  private callbacks: UpdateProviderCallbacks | null = null;

  configure(_channel: UpdateChannel, callbacks: UpdateProviderCallbacks): void {
    this.callbacks = callbacks;
  }

  setChannel(_channel: UpdateChannel): void {
    // Future: Android release channel metadata
  }

  async checkForUpdates(): Promise<void> {
    this.callbacks?.onError(
      'ERR_PLATFORM_UNSUPPORTED',
      'Cập nhật tự động qua NSIS không áp dụng cho nền tảng Android.',
    );
  }

  async downloadUpdate(): Promise<void> {
    this.callbacks?.onError(
      'ERR_PLATFORM_UNSUPPORTED',
      'Cập nhật tự động qua NSIS không áp dụng cho nền tảng Android.',
    );
  }

  cancelDownload(): void {
    // No-op
  }

  quitAndInstall(): boolean {
    return false;
  }

  getUpdaterCacheDir(): string | null {
    return null;
  }

  dispose(): void {
    this.callbacks = null;
  }
}
