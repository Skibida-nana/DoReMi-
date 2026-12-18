import type {
  UpdateAvailableInfo,
  UpdateChannel,
  UpdateDownloadMode,
  UpdateProgress,
} from '../../../shared/types/update';

export interface UpdateProviderCallbacks {
  onChecking: () => void;
  onUpdateAvailable: (info: UpdateAvailableInfo) => void;
  onUpdateNotAvailable: (currentVersion: string) => void;
  onDownloadProgress: (progress: UpdateProgress) => void;
  onVerifying: () => void;
  onUpdateDownloaded: (info: {
    version: string;
    downloadedFile: string;
    sha512Verified: boolean;
    signatureStatus: 'unsigned-owner-verified' | 'signed-valid' | 'unverified';
    mode: UpdateDownloadMode;
    actualTransferredBytes: number;
    fullInstallerBytes: number;
  }) => void;
  onDownloadInterrupted: (reason: string, errorCode?: string) => void;
  onDifferentialFallbackRequired: (info: UpdateAvailableInfo) => void;
  onError: (errorCode: string, message: string) => void;
}

export interface UpdatePlatformProvider {
  readonly platform: 'windows' | 'android' | 'unsupported';
  configure(channel: UpdateChannel, callbacks: UpdateProviderCallbacks): void;
  setChannel(channel: UpdateChannel): void;
  checkForUpdates(): Promise<void>;
  downloadUpdate(options: { confirmFullUpdate: boolean }): Promise<void>;
  cancelDownload(): void;
  quitAndInstall(): boolean;
  getUpdaterCacheDir(): string | null;
  dispose(): void;
}
