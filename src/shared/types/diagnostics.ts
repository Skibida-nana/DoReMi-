export type PlaybackDiagnosticScope = 'vinyl' | 'transition' | 'combined';
export type PlaybackDiagnosticRecorderState = 'idle' | 'recording' | 'stopped';

export type VinylPreferenceSource = 'localStorage-v2' | 'localStorage-legacy' | 'default' | 'unavailable';
export type VinylPreferenceHydrationState = 'hydrated' | 'default-fallback' | 'parse-error' | 'ssr';

export interface RuntimeDiagnosticsIdentity {
  appVersion: string;
  buildId: string | null;
  sourceRevision: string | null;
  runtimeMode: string;
  electronVersion: string;
  chromeVersion: string;
  osPlatform: string;
  osRelease: string;
  electronZoomFactor?: number | null;
  hardwareAccelerationEnabled: boolean;
  diagnosticProfileMode: 'normal' | 'isolated';
  gpuDisabledDiagnostic: boolean;
  gpuFeatureStatus: Record<string, string>;
  backgroundThrottlingDisabled: boolean;
  allowlistedSwitches: string[];
}

export interface ExportPlaybackDiagnosticsInput {
  reportJson: string;
  suggestedFileName?: string;
}

export interface ExportPlaybackDiagnosticsResult {
  canceled: boolean;
  savedFilePath?: string;
  bytesWritten?: number;
  error?: string;
}

export const DIAGNOSTICS_CHROMIUM_SWITCHES = [
  'disable-gpu',
  'disable-gpu-compositing',
  'enable-features',
  'force-prefers-reduced-motion',
  'high-dpi-support',
  'disable-background-timer-throttling',
] as const;
