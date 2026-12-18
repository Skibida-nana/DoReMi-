export type UpdateChannel = 'stable' | 'beta' | 'dev';

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'update-available'
  | 'downloading'
  | 'download-interrupted'
  | 'verifying'
  | 'ready-to-install'
  | 'installing'
  | 'failed';

export type UpdateDownloadMode = 'differential' | 'full' | 'unknown';

export type UpdateFallbackReason =
  | 'none'
  | 'missing-installer-cache'
  | 'missing-blockmap'
  | 'corrupt-blockmap'
  | 'range-not-supported'
  | 'incompatible-version'
  | 'architecture-change'
  | 'differential-failed'
  | 'platform-unsupported';

export interface UpdateReleaseNotes {
  version: string;
  releaseName: string | null;
  releaseDate: string | null;
  markdown: string;
  sanitizedHtml: string;
  sourceUrl: string | null;
}

export interface UpdateProgress {
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
  fullInstallerBytes: number;
  mode: UpdateDownloadMode;
  savingsPercent: number | null;
}

export interface UpdateAvailableInfo {
  version: string;
  channel: UpdateChannel;
  releaseDate: string | null;
  fullInstallerBytes: number;
  differentialAvailable: boolean;
  requiresFullUpdateConfirmation: boolean;
  fallbackReason: UpdateFallbackReason;
  fallbackDetail: string | null;
  sha512: string | null;
  releaseNotes: UpdateReleaseNotes | null;
}

export interface UpdateRecoveryInfo {
  hasPreviousBackup: boolean;
  previousVersion: string | null;
  backupInstallerPath: string | null;
  backupSizeBytes: number;
  startupHealthy: boolean;
  lastFailureReason: string | null;
  lastUpdateAttempt: {
    fromVersion: string;
    toVersion: string;
    timestamp: string;
    outcome: 'pending' | 'succeeded' | 'failed';
  } | null;
}

export interface UpdateWhatsNewAnnouncement {
  version: string;
  previousVersion: string | null;
  releaseDate: string | null;
  title: string;
  groups: {
    features: string[];
    improvements: string[];
    fixes: string[];
  };
  fallbackText: string | null;
  releasePageUrl: string | null;
  manualOpen: boolean;
}

export interface UpdateStateSnapshot {
  platform: 'windows' | 'android' | 'unsupported';
  currentVersion: string;
  channel: UpdateChannel;
  status: UpdateStatus;
  availableUpdate: UpdateAvailableInfo | null;
  progress: UpdateProgress | null;
  downloadedVersion: string | null;
  downloadedFilePath: string | null;
  downloadedSha512Verified: boolean;
  downloadedSignatureStatus: 'unsigned-owner-verified' | 'signed-valid' | 'unverified';
  lastCheckedAt: string | null;
  deferredVersion: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  isAudioPlaying: boolean;
  autoCheckEnabled: boolean;
  recovery: UpdateRecoveryInfo;
  whatsNew: UpdateWhatsNewAnnouncement | null;
}

export interface UpdateStartDownloadOptions {
  confirmFullUpdate?: boolean;
}

export interface UpdateActionResult {
  ok: boolean;
  state: UpdateStateSnapshot;
  message?: string;
}

export const DEFAULT_GITHUB_UPDATE_FEED = {
  provider: 'github' as const,
  owner: 'Skibida-nana',
  repo: 'DoReMi-',
};

export const TRUSTED_UPDATE_HOSTS = [
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
] as const;

export function createInitialUpdateState(
  currentVersion: string,
  channel: UpdateChannel = 'stable',
  platform: 'windows' | 'android' | 'unsupported' = 'windows',
): UpdateStateSnapshot {
  return {
    platform,
    currentVersion,
    channel,
    status: 'idle',
    availableUpdate: null,
    progress: null,
    downloadedVersion: null,
    downloadedFilePath: null,
    downloadedSha512Verified: false,
    downloadedSignatureStatus: 'unverified',
    lastCheckedAt: null,
    deferredVersion: null,
    errorCode: null,
    errorMessage: null,
    isAudioPlaying: false,
    autoCheckEnabled: true,
    recovery: {
      hasPreviousBackup: false,
      previousVersion: null,
      backupInstallerPath: null,
      backupSizeBytes: 0,
      startupHealthy: true,
      lastFailureReason: null,
      lastUpdateAttempt: null,
    },
    whatsNew: null,
  };
}
