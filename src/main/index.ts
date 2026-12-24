import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, powerMonitor, session, Tray } from 'electron';
import { IPC_CHANNELS } from '../shared/contracts/channels';
import type { AppVisibilityState } from '../shared/types/ipc';
import { ArtworkRepository } from './database/artwork-repository';
import { openLibraryDatabase, type DatabaseConnection } from './database/connection';
import { ExclusionRepository } from './database/exclusion-repository';
import { LibraryRootRepository } from './database/library-root-repository';
import { LyricsRepository } from './database/lyrics-repository';
import { MetadataOverrideRepository } from './database/metadata-override-repository';
import { PlaylistRepository } from './database/playlist-repository';
import { TrackRepository } from './database/track-repository';
import { broadcastTrackStatusChanged, registerIpcHandlers } from './ipc/register-ipc';
import { disposeSharedAlacStreamManager } from './services/alac-decoder';
import { ArtworkService } from './services/artwork-service';
import {
  registerAudioProtocolHandler,
  registerPrivilegedAudioScheme,
} from './services/audio-protocol';
import { DiagnosticsService } from './services/diagnostics-service';
import { LibraryService } from './services/library-service';
import { LyricsService } from './services/lyrics-service';
import { PlaylistService } from './services/playlist-service';
import { ProfileService } from './services/profile-service';
import { SystemAppearanceService } from './services/system-appearance-service';
import { StatisticsService } from './services/statistics-service';
import { ListeningHistoryService } from './services/listening-history-service';
import { RecapService } from './services/recap-service';
import { CloudDriveManager } from './services/cloud/cloud-drive-manager';
import { ConnectClientService } from './services/connect/connect-client';
import { ConnectWorkBarrier } from './services/connect/connect-work-barrier';
import { ConnectRepository } from './services/connect/connect-repository';
import { ConnectHostService } from './services/connect/host-service';
import { ConnectSecretStorage } from './services/connect/secret-storage';
import {
  createCrashRecoveryLimiter,
  formatUnexpectedErrorDetail,
  isIgnorableAbortError,
  writeBoundedCrashDumpSync,
} from './utils/runtime-resilience';
import {
  assertIsolatedFromStableUserData,
  resolveEcuIsolatedUserDataPath,
  resolveSafeUserDataPath,
} from './utils/user-data-path';
import { registerQuitCleanup } from './utils/quit-cleanup';
import { DEFAULT_MINI_PLAYER_PREFERENCES } from '../shared/types/mini-player';
import { IroResourceCoordinator } from './services/resource/iro-resource-coordinator';
import {
  getNativeAudioResourceMetrics,
  updateNativeAudioResourcePolicy,
} from './native/audio-ipc';
import { setAnalyzerCacheBudgetBytes } from './native/analyzer-ipc';
import { createMainWindow } from './windows/main-window';
import { MiniPlayerWindowManager } from './windows/mini-player-window';
import { UpdateService } from './services/update/update-service';
import { WindowsUpdateProvider } from './services/update/windows-update-provider';
import { AndroidUpdateProvider } from './services/update/android-update-provider';
import { stopExperimentalAudio } from './native/audio-ipc';
import { stopAudioAnalyzer } from './native/analyzer-ipc';

// Preserve legacy userData path (library.db + localStorage) BEFORE single-instance lock & app.whenReady()
// so renaming the packaged display/productName to "DoReMi" never creates an empty data directory.
const isolatedDiagnosticProfile = process.argv.includes('--diagnostic-profile');
const gpuDisabledDiagnostic = process.argv.includes('--diagnostic-disable-gpu');
const nrc15aEnabled =
  process.argv.includes('--nrc15a') ||
  process.argv.includes('--nrc15b') ||
  process.env.DOREMI_ENABLE_NRC15A === '1' ||
  process.env.DOREMI_ENABLE_NRC15B === '1';
const isdeEnabled =
  nrc15aEnabled || process.argv.includes('--nrc12-isde') || process.env.DOREMI_ENABLE_ISDE === '1';
const adpoEnabled =
  isdeEnabled || process.argv.includes('--nrc11-adpo') || process.env.DOREMI_ENABLE_ADPO === '1';
const iroEnabled =
  adpoEnabled ||
  process.argv.includes('--nrc07-iro') ||
  process.argv.includes('--nrc04-native-audio');
let activeIroConcurrency = 4;
let currentAdpoState: AppVisibilityState = {
  mainVisible: true,
  minimized: false,
  miniPlayerVisible: false,
  onBattery: null,
  policyMode: 'balanced',
};
let applyAdpoPolicy: ((lifecycle?: 'running' | 'suspending' | 'resuming' | 'shutting-down') => void) | null = null;
let cleanupAdpoListeners: (() => void) | null = null;
const diagnosticUserDataDir = isolatedDiagnosticProfile
  ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'doremi-diag-profile-')))
  : null;
const isSmokeTest = !isolatedDiagnosticProfile && process.env.DOREMI_SMOKE_TEST === '1';
const smokeUserDataOverride =
  isSmokeTest && process.env.DOREMI_SMOKE_USER_DATA
    ? path.resolve(process.env.DOREMI_SMOKE_USER_DATA)
    : null;

const isEcuQaFlag =
  process.argv.includes('--ecu-qa') ||
  app.getName().toLowerCase().includes('ecu') ||
  path.basename(process.execPath).toLowerCase().includes('ecu');
const isEcuDevFlag = process.argv.includes('--ecu-dev');
const isHostV2UatMode =
  process.argv.includes('--host-v2-uat') ||
  Boolean(process.env.NOT_UAT_USER_DATA?.trim()) ||
  path.basename(process.execPath).toLowerCase().includes('host-v2-uat') ||
  app.getName().toLowerCase().includes('host v2 uat');
const ecuUserDataOverride =
  (isHostV2UatMode ? process.env.NOT_UAT_USER_DATA?.trim() : null) ||
  process.env.NOT_ECU_USER_DATA?.trim() ||
  null;
const isEcuIsolatedMode =
  Boolean(ecuUserDataOverride) || isHostV2UatMode || isEcuQaFlag || isEcuDevFlag || !app.isPackaged;

if (diagnosticUserDataDir) {
  app.setPath('userData', diagnosticUserDataDir);
  app.setPath('sessionData', diagnosticUserDataDir);
} else if (smokeUserDataOverride) {
  app.setPath('userData', smokeUserDataOverride);
} else if (isEcuIsolatedMode) {
  const ecuIsolated = resolveEcuIsolatedUserDataPath({
    mode: isHostV2UatMode ? 'host-v2-uat' : isEcuQaFlag ? 'qa' : 'dev',
    appDataPath: app.getPath('appData'),
    explicitOverridePath: ecuUserDataOverride,
  });
  app.setPath('userData', ecuIsolated.targetUserDataPath);
  app.setPath('sessionData', ecuIsolated.targetUserDataPath);
} else {
  const safeUserData = resolveSafeUserDataPath({
    isPackaged: app.isPackaged,
    appDataPath: app.getPath('appData'),
    currentUserDataPath: app.getPath('userData'),
  });
  if (safeUserData.shouldOverride) {
    app.setPath('userData', safeUserData.targetUserDataPath);
  }
}
if (gpuDisabledDiagnostic) {
  app.disableHardwareAcceleration();
}

// Must be called synchronously before app.whenReady()
registerPrivilegedAudioScheme();

let dbConnection: DatabaseConnection | null = null;
let diagnosticsService: DiagnosticsService | null = null;
let activeLibraryService: LibraryService | null = null;
let activeSystemAppearanceService: SystemAppearanceService | null = null;
let activeConnectHostService: ConnectHostService | null = null;
let activeConnectClientService: ConnectClientService | null = null;
let activeUpdateService: UpdateService | null = null;
const connectWork = new ConnectWorkBarrier();
let mainWindow: BrowserWindow | null = null;
let miniPlayerManager: MiniPlayerWindowManager | null = null;
let appTray: Tray | null = null;
const rendererRecoveryLimiter = createCrashRecoveryLimiter(15_000);

function registerGlobalMainSafetyHandlers(): void {
  process.on('uncaughtException', (error) => {
    const detail = formatUnexpectedErrorDetail(error);
    console.error('[DoReMi Main uncaughtException]', detail.message);
    try {
      const userDataDir = app.getPath('userData');
      writeBoundedCrashDumpSync(userDataDir, {
        kind: 'uncaughtException',
        timestamp: new Date().toISOString(),
        detail,
      });
    } catch {
      // Ignore crash log failure
    }
    diagnosticsService?.record({
      level: 'error',
      scope: 'main-process',
      code: 'UNCAUGHT_EXCEPTION',
      message: detail.message,
      detail: detail.stack,
    });
  });

  process.on('unhandledRejection', (reason) => {
    if (isIgnorableAbortError(reason)) {
      return;
    }
    const detail = formatUnexpectedErrorDetail(reason);
    console.error('[DoReMi Main unhandledRejection]', detail.message);
    try {
      const userDataDir = app.getPath('userData');
      writeBoundedCrashDumpSync(userDataDir, {
        kind: 'unhandledRejection',
        timestamp: new Date().toISOString(),
        detail,
      });
    } catch {
      // Ignore crash log failure
    }
    diagnosticsService?.record({
      level: 'warn',
      scope: 'main-process',
      code: 'UNHANDLED_REJECTION',
      message: detail.message,
      detail: detail.stack,
    });
  });

  app.on('child-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') {
      return;
    }
    try {
      const userDataDir = app.getPath('userData');
      writeBoundedCrashDumpSync(userDataDir, {
        kind: 'child-process-gone',
        timestamp: new Date().toISOString(),
        detail: {
          name: 'ChildProcessGone',
          message: `${details.type} terminated (${details.reason}, exitCode=${details.exitCode})`,
        },
        extra: { type: details.type, reason: details.reason, exitCode: details.exitCode },
      });
    } catch {
      // Ignore crash log failure
    }
    diagnosticsService?.record({
      level: 'error',
      scope: 'main-process',
      code: 'CHILD_PROCESS_GONE',
      message: `Tiến trình phụ (${details.type}) dừng bất thường: ${details.reason}`,
      detail: `exitCode=${details.exitCode}`,
    });
  });
}

registerGlobalMainSafetyHandlers();

// Prevent multiple instances writing concurrently to library.db
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}

function initializeApplication(): void {
  // Store library.db exclusively inside Electron's userData directory (never inside ASAR or EXE dir)
  const userDataDir = app.getPath('userData');
  const databasePath = path.join(userDataDir, 'library.db');
  if (isEcuIsolatedMode && !diagnosticUserDataDir && !smokeUserDataOverride) {
    assertIsolatedFromStableUserData(userDataDir, app.getPath('appData'));
    if (fs.lstatSync(databasePath, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error('ECU isolated database path cannot be a symbolic link.');
    }
  }
  if (diagnosticUserDataDir) {
    const databaseDir = fs.realpathSync(path.dirname(databasePath));
    if (databaseDir !== fs.realpathSync(userDataDir) || databaseDir !== diagnosticUserDataDir ||
        fs.lstatSync(databasePath, { throwIfNoEntry: false })?.isSymbolicLink()) {
      throw new Error('The diagnostic database must be inside the app-created profile.');
    }
  }
  dbConnection = openLibraryDatabase(databasePath);
  diagnosticsService = new DiagnosticsService({ userDataDir });
  diagnosticsService.record({
    level: 'info',
    scope: 'app',
    message: `Khởi tạo NỐT v${app.getVersion()} (Electron ${process.versions.electron}, ${process.platform} ${process.arch})`,
  });
  if (!dbConnection.integrity.ok) {
    diagnosticsService.record({
      level: 'error',
      scope: 'database',
      code: 'SQLITE_INTEGRITY_WARNING',
      message: 'Phát hiện cảnh báo toàn vẹn SQLite khi khởi động.',
      detail:
        dbConnection.integrity.error ??
        `integrity=${dbConnection.integrity.integrityMessages.join('; ')}; fkViolations=${dbConnection.integrity.foreignKeyViolations}`,
    });
  }

  const trackRepo = new TrackRepository(dbConnection.db);
  const rootRepo = new LibraryRootRepository(dbConnection.db);
  const artworkRepo = new ArtworkRepository(dbConnection.db);
  const lyricsRepo = new LyricsRepository(dbConnection.db);
  const metadataOverrideRepo = new MetadataOverrideRepository(dbConnection.db);
  const exclusionRepo = new ExclusionRepository(dbConnection.db);
  const playlistRepo = new PlaylistRepository(dbConnection.db);

  const artworkService = new ArtworkService({
    trackRepo,
    artworkRepo,
    userDataDir,
  });

  const lyricsService = new LyricsService({
    trackRepo,
    lyricsRepo,
  });

  const playlistService = new PlaylistService({
    playlistRepo,
    userDataDir,
  });

  const profileService = new ProfileService({
    db: dbConnection.db,
    userDataDir,
  });

  const statisticsService = new StatisticsService({
    db: dbConnection.db,
    trackRepo,
    artworkService,
  });
  const listeningHistoryService = new ListeningHistoryService({
    db: dbConnection.db,
  });
  const recapService = new RecapService({
    db: dbConnection.db,
    playlistService,
    artworkService,
  });
  const cloudDriveManager = new CloudDriveManager({
    db: dbConnection.db,
    userDataDir,
    onExportCompleted: (job) => {
      if (job.finalPath && activeLibraryService) {
        void activeLibraryService.importFiles([job.finalPath]);
      }
    },
  });

  const libraryService = new LibraryService({
    trackRepo,
    rootRepo,
    databasePath,
    artworkService,
    lyricsRepo,
    metadataOverrideRepo,
    exclusionRepo,
    getBackgroundConcurrency: iroEnabled ? () => activeIroConcurrency : undefined,
    isManagedCloudPath: (candidate) => {
      const resolved = path.resolve(candidate);
      const offlineDir = path.resolve(cloudDriveManager.downloads.getPreferences().offlineStorageDir);
      const tempDir = path.resolve(cloudDriveManager.cache.getTempCacheRoot());
      return (
        resolved.startsWith(offlineDir + path.sep) ||
        resolved.startsWith(tempDir + path.sep)
      );
    },
  });
  activeLibraryService = libraryService;

  const connectRepo = new ConnectRepository(dbConnection.db);
  const connectSecrets = new ConnectSecretStorage({ userDataDir });
  const connectHostService = new ConnectHostService({
    appVersion: app.getVersion(),
    userDataDir,
    connectRepo,
    trackRepo,
    artworkService,
    lyricsService,
    secrets: connectSecrets,
  });
  const connectClientService = new ConnectClientService({
    connectRepo,
    secrets: connectSecrets,
    catalogCacheDir: path.join(userDataDir, 'connect-catalog-cache'),
  });
  activeConnectHostService = connectHostService;
  activeConnectClientService = connectClientService;

  ipcMain.removeHandler(IPC_CHANNELS.ADPO_GET_STATE);
  ipcMain.handle(IPC_CHANNELS.ADPO_GET_STATE, () => currentAdpoState);

  if (iroEnabled) {
    const iro = new IroResourceCoordinator();
    iro.registerMemoryOwner(
      {
        owner: 'artwork-thumb-cache',
        priority: 2,
        allocatedBytes: { kind: 'measured', value: artworkService.getThumbCacheStats().bytes },
        reclaimPolicy: 'on-pressure',
        reason: 'bounded-thumbnail-lru',
      },
      (targetBytes) => artworkService.reclaimThumbCache(targetBytes),
    );
    iro.registerMemoryOwner(
      {
        owner: 'remote-playback-buffer',
        priority: 1,
        allocatedBytes: {
          kind: 'measured',
          value: connectClientService.getRemoteBufferSnapshot().managedBytes,
        },
        reclaimPolicy: 'on-idle',
        reason: 'connect-demand-buffer',
      },
      (targetBytes) => connectClientService.reclaimBufferOnPressure(targetBytes),
    );
    iro.registerMemoryOwner({
      owner: 'native-audio-pcm-ring',
      priority: 0,
      allocatedBytes: (() => {
        const snap = getNativeAudioResourceMetrics();
        if (!snap || snap.buffer.kind === 'unknown') {
          return { kind: 'unknown', value: null };
        }
        return {
          kind: 'measured',
          value: snap.buffer.value.occupancyFrames * 8,
        };
      })(),
      reclaimPolicy: 'protected',
      reason: 'foreground-native-playback',
    });
    const evaluatePolicy = (
      lifecycle: 'running' | 'suspending' | 'resuming' | 'shutting-down' = 'running',
    ) => {
      const minimized = mainWindow ? mainWindow.isMinimized() : false;
      const visible = mainWindow ? mainWindow.isVisible() && !minimized : true;
      const miniVisible = Boolean(miniPlayerManager?.getWindowState().visible);
      const onBattery = typeof powerMonitor.isOnBatteryPower === 'function'
        ? powerMonitor.isOnBatteryPower()
        : null;
      const hostSnap = activeConnectHostService?.getSnapshot();
      const hostState = !hostSnap || !hostSnap.config.enabled
        ? 'disabled'
        : hostSnap.activeSessions.length > 0
          ? 'active-client-streams'
          : hostSnap.state === 'ACTIVE'
            ? 'active'
            : 'standby';
      const visibilityState = !visible
        ? miniVisible
          ? 'mini-player-visible'
          : minimized
            ? 'minimized'
            : 'hidden'
        : miniVisible
          ? 'multiple-windows-visible'
          : 'foreground';
      const res = iro.evaluate(
        {
          playbackActivity: 'idle',
          rendererVisible: visible,
          networkRttMs: null,
          networkThroughputBps: null,
          activeScanRunning: false,
          visibilityState,
          powerState: onBattery === true ? 'battery' : onBattery === false ? 'ac' : 'unknown',
          hostState,
          lifecycleState: lifecycle,
        },
        onBattery,
      );
      activeIroConcurrency = res.backgroundConcurrency;
      artworkService.setThumbCacheBudget(res.artworkThumbCacheBytes);
      setAnalyzerCacheBudgetBytes(
        res.mode === 'conservative' || res.mode === 'pressure-recovery'
          ? 16 * 1024 * 1024
          : 64 * 1024 * 1024,
      );
      connectClientService.applyResourceBudgets(res.remoteRawBudgetBytes, res.remoteWorkBudgetBytes);
      updateNativeAudioResourcePolicy({
        pressure: { kind: 'measured', value: res.pressure },
      });
      currentAdpoState = {
        mainVisible: visible,
        minimized,
        miniPlayerVisible: miniVisible,
        onBattery,
        policyMode: res.mode,
        allowNonessentialVisuals: res.allowNonessentialVisuals,
        pressure: res.pressure,
      };
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.APP_VISIBILITY_CHANGED, currentAdpoState);
      }
    };
    applyAdpoPolicy = evaluatePolicy;
    const onPowerChange = () => evaluatePolicy('running');
    const onPowerResume = () => evaluatePolicy('resuming');
    const unsubscribeHost = connectHostService.subscribe(() => evaluatePolicy('running'));
    evaluatePolicy('running');
    powerMonitor.on('on-ac', onPowerChange);
    powerMonitor.on('on-battery', onPowerChange);
    powerMonitor.on('resume', onPowerResume);
    cleanupAdpoListeners = () => {
      unsubscribeHost();
      powerMonitor.removeListener('on-ac', onPowerChange);
      powerMonitor.removeListener('on-battery', onPowerChange);
      powerMonitor.removeListener('resume', onPowerResume);
    };
  }

  const onSuspend = () => {
    applyAdpoPolicy?.('suspending');
    activeConnectClientService?.handleSystemSuspend();
  };
  const onResume = () => {
    applyAdpoPolicy?.('resuming');
    activeConnectClientService?.handleSystemResume();
    miniPlayerManager?.revalidateBounds();
  };
  powerMonitor.on('suspend', onSuspend);
  powerMonitor.on('resume', onResume);

  // Enforce strict offline CSP header on all loaded renderer documents
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType === 'mainFrame') {
      const isDev = Boolean(process.env.ELECTRON_RENDERER_URL);
      const csp = isDev
        ? "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; media-src 'self' lossless-media:; img-src 'self' data: blob: lossless-media:; font-src 'self'; connect-src 'self' lossless-media: ws://localhost:* http://localhost:*; object-src 'none'; base-uri 'none';"
        : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' lossless-media:; img-src 'self' data: blob: lossless-media:; font-src 'self'; connect-src 'self' lossless-media:; object-src 'none'; base-uri 'none';";

      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp],
        },
      });
      return;
    }

    callback({ responseHeaders: details.responseHeaders });
  });

  registerAudioProtocolHandler({
    trackRepo,
    artworkService,
    playlistService,
    profileService,
    connectClientService,
    cloudMediaService: cloudDriveManager.media,
    onDiagnostic: (entry) => {
      diagnosticsService?.record(entry);
    },
    onTrackMissing: (trackId) => {
      broadcastTrackStatusChanged({
        trackId,
        status: 'missing',
        reason: 'File âm thanh gốc không còn tồn tại trên ổ đĩa.',
      });
    },
  });

  miniPlayerManager = new MiniPlayerWindowManager({
    getMainWindow: () => mainWindow,
    getPreferences: () => ({
      ...DEFAULT_MINI_PLAYER_PREFERENCES,
      ...(profileService.getPreferences().miniPlayer ?? {}),
    }),
    savePreferences: (patch) => {
      const current = profileService.getPreferences().miniPlayer ?? DEFAULT_MINI_PLAYER_PREFERENCES;
      profileService.updatePreferences({
        miniPlayer: {
          ...DEFAULT_MINI_PLAYER_PREFERENCES,
          ...current,
          ...patch,
        },
      });
    },
  });

  const systemAppearanceService = new SystemAppearanceService();
  activeSystemAppearanceService = systemAppearanceService;

  const updateProvider =
    process.platform === 'android'
      ? new AndroidUpdateProvider()
      : (() => {
          const winProvider = new WindowsUpdateProvider({
            currentVersion: app.getVersion(),
          });
          winProvider.attachRealApp();
          return winProvider;
        })();

  const updateService = new UpdateService({
    currentVersion: app.getVersion(),
    userDataDir,
    provider: updateProvider,
    skipWhatsNew: isSmokeTest || isolatedDiagnosticProfile,
    isOnline: () => net.isOnline(),
    onStateChanged: (snapshot) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_CHANNELS.UPDATE_STATE_CHANGED, snapshot);
      }
    },
    onPrepareForInstall: async () => {
      activeLibraryService?.cancelActiveScan();
      await Promise.allSettled([
        stopExperimentalAudio().catch(() => {}),
        stopAudioAnalyzer().catch(() => {}),
        diagnosticsService?.flush().catch(() => {}) ?? Promise.resolve(),
      ]);
      try {
        dbConnection?.db.pragma('wal_checkpoint(TRUNCATE)');
      } catch {
        // Non-fatal
      }
    },
    onLog: (level, message, detail) => {
      diagnosticsService?.record({
        level,
        scope: 'app',
        message,
        detail,
      });
    },
  });
  activeUpdateService = updateService;

  registerIpcHandlers({
    libraryService,
    artworkService,
    lyricsService,
    playlistService,
    profileService,
    systemAppearanceService,
    statisticsService,
    listeningHistoryService,
    recapService,
    cloudDriveManager,
    diagnosticsService,
    connectHostService,
    connectClientService,
    connectWork,
    trackRepo,
    databasePath,
    sqliteVersion: dbConnection.sqliteVersion,
    userDataDir,
    diagnosticProfileMode: isolatedDiagnosticProfile ? 'isolated' : 'normal',
    gpuDisabledDiagnostic,
    miniPlayerManager,
    updateService,
  });

  if (process.platform === 'win32') {
    const appUserModelId = isEcuQaFlag
      ? 'com.notmusic.desktop.ecu-qa'
      : isEcuIsolatedMode
        ? 'com.notmusic.desktop.ecu-dev'
        : 'com.notmusic.desktop';
    app.setAppUserModelId(appUserModelId);
  }

  mainWindow = createMainWindow();
  if (!isSmokeTest && !isolatedDiagnosticProfile) {
    updateService.scheduleAutoCheck();
  }
  mainWindow.on('minimize', () => {
    miniPlayerManager?.handleMainWindowMinimize();
    applyAdpoPolicy?.('running');
  });
  mainWindow.on('restore', () => {
    miniPlayerManager?.handleMainWindowRestore();
    applyAdpoPolicy?.('running');
  });
  mainWindow.on('hide', () => {
    applyAdpoPolicy?.('running');
  });
  mainWindow.on('show', () => {
    applyAdpoPolicy?.('running');
  });
  mainWindow.on('closed', () => {
    miniPlayerManager?.destroyOnQuit();
    mainWindow = null;
  });

  if (!isSmokeTest && !isolatedDiagnosticProfile) {
    try {
      const trayCandidates = [
        path.join(process.resourcesPath, 'tray', 'tray.ico'),
        path.join(process.resourcesPath, 'tray', 'tray.png'),
        path.resolve(process.cwd(), 'build/tray.ico'),
        path.resolve(process.cwd(), 'build/tray.png'),
      ];
      const trayPath = trayCandidates.find((p) => fs.existsSync(p));
      if (trayPath) {
        const trayImg = nativeImage.createFromPath(trayPath);
        if (!trayImg.isEmpty()) {
          appTray = new Tray(trayImg);
          appTray.setToolTip('NỐT — Chạm vào từng nốt nhạc.');
          appTray.setContextMenu(
            Menu.buildFromTemplate([
              {
                label: 'Mở NỐT',
                click: () => {
                  miniPlayerManager?.restoreMain();
                },
              },
              {
                label: 'Mở NỐT Mini',
                click: () => {
                  void miniPlayerManager?.enter({ minimizeMain: true });
                },
              },
              {
                label: 'Phát / Tạm dừng',
                click: () => {
                  miniPlayerManager?.forwardActionToMain({ type: 'toggle-play' });
                },
              },
              { type: 'separator' },
              {
                label: 'Thoát NỐT',
                click: () => {
                  app.quit();
                },
              },
            ]),
          );
          appTray.on('double-click', () => {
            miniPlayerManager?.restoreMain();
          });
        }
      }
    } catch {
      // Ignore tray creation failure in headless/restricted environments
    }
  }
  systemAppearanceService.attach(mainWindow, appTray, (snapshot) => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
      mainWindow.webContents.send('system:appearance-changed', snapshot);
    }
    try {
      systemAppearanceService.syncRuntimeIcons(profileService.getPreferences());
    } catch {
      // Ignore if profile DB is closed
    }
  });
  systemAppearanceService.syncRuntimeIcons(profileService.getPreferences());
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') {
      return;
    }
    try {
      writeBoundedCrashDumpSync(userDataDir, {
        kind: 'render-process-gone',
        timestamp: new Date().toISOString(),
        detail: {
          name: 'RenderProcessGone',
          message: `Renderer terminated (${details.reason}, exitCode=${details.exitCode})`,
        },
        extra: { reason: details.reason, exitCode: details.exitCode },
      });
    } catch {
      // Ignore crash log failure
    }
    diagnosticsService?.record({
      level: 'error',
      scope: 'renderer-process',
      code: 'RENDER_PROCESS_GONE',
      message: `Tiến trình giao diện dừng bất thường (${details.reason}).`,
      detail: `exitCode=${details.exitCode}`,
    });

    if (isSmokeTest || !mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    if (rendererRecoveryLimiter.canAutoRecover()) {
      mainWindow.webContents.reload();
      return;
    }
    void dialog.showMessageBox(mainWindow, {
      type: 'error',
      title: 'NỐT - Khôi phục giao diện',
      message: 'Giao diện ứng dụng vừa gặp sự cố bất ngờ nhiều lần liên tiếp.',
      detail: `Nguyên nhân: ${details.reason} (exit=${details.exitCode}). Dữ liệu thư viện SQLite vẫn được bảo toàn an toàn.`,
      buttons: ['Thử tải lại', 'Đóng'],
      defaultId: 0,
    }).then(({ response }) => {
      if (response === 0 && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.reload();
      }
    });
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (!isSmokeTest && !isolatedDiagnosticProfile) {
    // Non-blocking background recovery for legacy M4A/ALAC tracks imported prior to Phase 4.5.1.
    // Touches ONLY stale `metadata_version < 2` tracks via header-only probe; skips immediately if none exist.
    setTimeout(() => {
      if (!dbConnection) return;
      void libraryService.revalidateLegacyMetadata().catch(() => {});
    }, 1500).unref();
  }

  if (isSmokeTest && mainWindow) {
    const smokeOutPath = process.env.DOREMI_SMOKE_OUT;
    const writeSmokeResult = (payload: Record<string, unknown>) => {
      if (!smokeOutPath) return;
      try {
        fs.mkdirSync(path.dirname(smokeOutPath), { recursive: true });
        fs.writeFileSync(smokeOutPath, JSON.stringify(payload, null, 2), 'utf8');
      } catch {
        // Ignore report write failures during teardown
      }
    };

    const failSmoke = (reason: string) => {
      writeSmokeResult({ ok: false, reason });
      console.error(`[DOREMI_SMOKE_FAIL] ${reason}`);
      void diagnosticsService?.flush().finally(() => {
        disposeSharedAlacStreamManager();
        dbConnection?.close();
        dbConnection = null;
        app.exit(1);
      });
    };

    const smokeTimer = setTimeout(() => {
      failSmoke('Timed out waiting for DoReMi renderer startup smoke verification.');
    }, 20_000);

    mainWindow.webContents.once('did-fail-load', (_event, errorCode, errorDescription) => {
      clearTimeout(smokeTimer);
      failSmoke(`did-fail-load (${errorCode}): ${errorDescription}`);
    });

    mainWindow.webContents.once('did-finish-load', () => {
      void (async () => {
        try {
          // Allow React root mount microtasks to settle
          await new Promise((r) => setTimeout(r, 300));
          if (!mainWindow || mainWindow.isDestroyed()) {
            throw new Error('MainWindow destroyed before smoke probe.');
          }
          const probe = (await mainWindow.webContents.executeJavaScript(`
            (async () => {
              const hasApi = Boolean(window.losslessApi && typeof window.losslessApi.getAppInfo === 'function');
              const root = document.getElementById('root');
              const rootChildCount = root ? root.childElementCount : 0;
              const appInfo = hasApi ? await window.losslessApi.getAppInfo() : null;
              const diagLogs = hasApi && window.losslessApi.getDiagnosticLogs ? await window.losslessApi.getDiagnosticLogs() : [];
              return { hasApi, rootChildCount, appInfo, diagCount: Array.isArray(diagLogs) ? diagLogs.length : -1 };
            })()
          `)) as {
            hasApi: boolean;
            rootChildCount: number;
            appInfo: { appName?: string; electronVersion?: string; databasePath?: string } | null;
            diagCount: number;
          };

          if (!probe.hasApi || probe.rootChildCount <= 0 || !probe.appInfo?.databasePath) {
            throw new Error(`Invalid smoke probe state: ${JSON.stringify(probe)}`);
          }

          let extendedReport: Record<string, unknown> | null = null;
          if (process.env.DOREMI_SMOKE_EXTENDED === '1') {
            const sampleAudioFile = process.env.DOREMI_SMOKE_AUDIO_FILE || '';
            const phaseMode = process.env.DOREMI_SMOKE_PHASE || 'boot1';
            if (phaseMode === 'boot1' && sampleAudioFile && activeLibraryService) {
              await activeLibraryService.importFolder(path.dirname(sampleAudioFile));
              if (process.env.DOREMI_SMOKE_SEARCH === '1') {
                const loaded = new Promise<void>((resolve) => mainWindow!.webContents.once('did-finish-load', () => resolve()));
                mainWindow.webContents.reload();
                await loaded;
              }
            }
            const smokeTrace = phaseMode !== 'boot2_verify_persistence' && process.env.DOREMI_SMOKE_FIX2 === '1';
            const traceDirectory = smokeTrace
              ? await fs.promises.mkdtemp(path.join(app.getPath('userData'), 'smoke-trace-'))
              : null;
            const tracePath = traceDirectory ? path.join(traceDirectory, 'playback.json') : null;
            const showSaveDialog = dialog.showSaveDialog;
            if (tracePath) dialog.showSaveDialog = async () => ({ canceled: false, filePath: tracePath });
            try {
              extendedReport = (await mainWindow.webContents.executeJavaScript(`
              (async () => {
                const api = window.losslessApi;
                const mode = ${JSON.stringify(phaseMode)};

                if (mode === 'boot2_verify_persistence') {
                  const libSnap = await api.getLibrarySnapshot();
                  const hostSnap = await api.connectGetHostSnapshot();
                  const clientSnap = await api.connectGetClientSnapshot();
                  return {
                    mode,
                    persistedTrackCount: libSnap.tracks.length,
                    persistedPowerPolicy: hostSnap.power.policy,
                    persistedAuthorizedDevices: hostSnap.authorizedDevices.length,
                    persistedRememberedHosts: clientSnap.rememberedHosts.length,
                  };
                }

                const verifyAudioCanPlay = (src) =>
                  new Promise((resolve, reject) => {
                    const el = new Audio();
                    el.preload = 'auto';
                    el.muted = true;
                    const t = setTimeout(() => {
                      el.removeAttribute('src');
                      el.load();
                      reject(new Error('Audio canplay timeout for ' + src));
                    }, 8000);
                    el.addEventListener(
                      'canplay',
                      () => {
                        clearTimeout(t);
                        const info = { duration: el.duration, readyState: el.readyState };
                        el.pause();
                        el.removeAttribute('src');
                        el.load();
                        resolve(info);
                      },
                      { once: true },
                    );
                    el.addEventListener(
                      'error',
                      () => {
                        clearTimeout(t);
                        const code = el.error ? el.error.code : -1;
                        el.removeAttribute('src');
                        el.load();
                        reject(new Error('Audio element error code=' + code + ' for ' + src));
                      },
                      { once: true },
                    );
                    el.src = src;
                    el.load();
                  });

                // 1. Local import + local lossless-media:// real Chromium <audio> playback verification
                const libSnap = await api.getLibrarySnapshot();
                const tracks = libSnap.tracks;
                if (!tracks.length) {
                  throw new Error('Expected imported local track in packaged smoke verification.');
                }
                const localTrack = tracks[0];
                const localAudio = await verifyAudioCanPlay(
                  'lossless-media://track/' + encodeURIComponent(localTrack.id),
                );

                // 2. Power policies + Host start/stop + real Electron powerSaveBlocker verification
                const initHost = await api.connectGetHostSnapshot();
                await api.connectUpdateHostConfig({ bindAddress: '127.0.0.1', port: 0 });
                await api.connectStartHost();
                const polHostOn = await api.connectSetHostPowerPolicy('keep-awake-host-on');
                const polFollow = await api.connectSetHostPowerPolicy('follow-system');
                await api.connectSetHostPowerPolicy('keep-awake-streaming');

                // 3. Shared source + LAN Direct pairing + ServerPage DOM Pairing Payload Preview (BUG-UAT-003) + Remote Track <audio>
                const roots = libSnap.roots;
                if (roots.length > 0) {
                  await api.connectAddSharedSource(roots[0].id);
                }
                await api.connectUpdateHostConfig({ displayName: 'Phòng Nghe 東京 🎵' });
                const hostAfterSource = await api.connectGetHostSnapshot();
                const port = hostAfterSource.listeningPort;
                const hostId = hostAfterSource.identity.hostId;
                const probed = await api.connectProbeHost('127.0.0.1', port);
                const inv = await api.connectCreateInvitation({ autoApproveSingleUse: true });

                // Verify real packaged/dev sandboxed Renderer (window.Buffer === undefined) renders ServerPage pairing preview without crashing
                const waitFor = async (read, description, timeoutMs = 6000) => {
                  const t0 = Date.now();
                  while (Date.now() - t0 < timeoutMs) {
                    const value = read();
                    if (value) return value;
                    await new Promise((r) => setTimeout(r, 40));
                  }
                  throw new Error('Timed out waiting for ' + description);
                };
                const waitForSelector = (sel) => waitFor(() => document.querySelector(sel), sel);
                const setTextareaReactValue = (el, val) => {
                  const setter = Object.getOwnPropertyDescriptor(
                    window.HTMLTextAreaElement.prototype,
                    'value',
                  ).set;
                  setter.call(el, val);
                  el.dispatchEvent(new Event('input', { bubbles: true }));
                };

                const navServerBtn = await waitForSelector('[data-testid="sidebar-nav-server"]');
                navServerBtn.click();
                await waitForSelector('[data-testid="server-page"]');
                const connectTabBtn = await waitForSelector('[data-testid="server-tab-connect"]');
                connectTabBtn.click();
                const payloadTextarea = await waitForSelector('[data-testid="client-pairing-payload-input"]');

                const utf8Bytes = new TextEncoder().encode(inv.pairingPayload).byteLength;
                const padTo2048 = 2048 - utf8Bytes;
                const exact2048Payload =
                  padTo2048 > 0
                    ? inv.pairingPayload.replace('"protocol":', ' '.repeat(padTo2048) + '"protocol":')
                    : inv.pairingPayload;
                const over2049Payload = inv.pairingPayload.replace(
                  '"protocol":',
                  ' '.repeat(Math.max(1, padTo2048 + 1)) + '"protocol":',
                );

                setTextareaReactValue(payloadTextarea, exact2048Payload);
                const previewEl = await waitForSelector('[data-testid="pairing-payload-preview"]');
                const validPreviewText = previewEl.textContent || '';

                setTextareaReactValue(payloadTextarea, over2049Payload);
                await new Promise((r) => setTimeout(r, 60));
                const overLimitPreviewText =
                  (document.querySelector('[data-testid="pairing-payload-preview"]')?.textContent) || '';
                setTextareaReactValue(payloadTextarea, '');

                await api.connectEnrollFromPairingPayload({
                  rawPayload: inv.pairingPayload,
                  deviceName: 'Packaged RC9 Verifier',
                });
                const remoteLib = await api.connectListRemoteTracks({ offset: 0, limit: 10 });
                if (!remoteLib.items.length) {
                  throw new Error('Expected shared remote track from packaged Host.');
                }
                const rTrack = remoteLib.items[0];
                const remoteUrl =
                  'lossless-media://remote-track/' +
                  String(hostId).toLowerCase() +
                  '/' +
                  String(rTrack.trackId).toLowerCase();
                const remoteAudio = await verifyAudioCanPlay(remoteUrl);
                const hostDuringGrace = await api.connectGetHostSnapshot();
                const breakdown = await api.connectGetHostResourceBreakdown({ includeTailscaleProcesses: false });
                let searchContinuity = null;
                if (${process.env.DOREMI_SMOKE_SEARCH === '1'}) {
                  const first = tracks.find((item) => item.title.includes('SearchStart'));
                  const second = tracks.find((item) => item.title.includes('SearchFollowup'));
                  if (!first || !second || tracks.length !== 2) throw new Error('Expected two Search fixtures');
                  const setQuery = (el) => {
                    el.focus();
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, first.title);
                    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: first.title }));
                  };
                  const titleIs = (title) => document.querySelector('[data-testid="mini-player-title"]')?.textContent?.trim() === title;
                  const playAndWait = async (button, source) => {
                    const started = performance.now();
                    button.click();
                    await waitFor(() => titleIs(first.title) &&
                      document.querySelector('[data-testid="mini-player-play-pause-btn"]')?.getAttribute('aria-label') === 'Tạm dừng', source + ' Search playing');
                    await waitFor(() => titleIs(second.title), source + ' natural continuation');
                    const elapsedMs = Math.round(performance.now() - started);
                    if (elapsedMs < 2500) throw new Error(source + ' did not wait for the fixture to end');
                    return { source, elapsedMs };
                  };

                  (await waitForSelector('[data-testid="sidebar-nav-search"]')).click();
                  const local = await waitFor(() => {
                    const input = document.querySelector('input[placeholder^="Tìm bài hát"]');
                    if (input && input.value !== first.title) {
                      input.focus();
                      input.select();
                      document.execCommand('insertText', false, first.title);
                    }
                    return [...document.querySelectorAll('button')].find((row) => row.textContent.includes(first.title));
                  }, 'Local Search result');
                  const localEnding = await playAndWait(local, 'local');
                  (await waitForSelector('[role="combobox"][aria-label="Nguồn nhạc"]')).click();
                  const hostOption = await waitForSelector('[role="listbox"] [role="option"]:nth-child(2)');
                  hostOption.click();
                  setQuery(await waitForSelector('[data-testid="remote-search-input"]'));
                  const lan = await waitFor(() => {
                    const row = [...document.querySelectorAll('[data-testid^="remote-track-row-"]')]
                      .find((item) => item.textContent.includes(first.title));
                    return [...(row?.querySelectorAll('button') ?? [])]
                      .find((button) => button.getAttribute('aria-label') === 'Phát');
                  }, 'LAN Search result');
                  searchContinuity = [localEnding, await playAndWait(lan, 'lan')];
                }

                // 4. Connection recovery + clean disconnect + Host stop releases blocker & streams
                await api.connectToRememberedHost(hostId);
                const clientReconnected = await api.connectGetClientSnapshot();
                await api.connectDisconnectClient();
                const clientDisconnected = await api.connectGetClientSnapshot();
                const remoteBuffer = (await api.connectGetClientDiagnostics()).remoteBuffer;
                const stoppedHost = await api.connectStopHost();
                if (${smokeTrace}) {
                  (await waitForSelector('[data-testid="server-tab-diagnostics"]')).click();
                  const toggle = await waitForSelector('[data-testid="playback-trace-toggle"]');
                  const exportButton = await waitForSelector('[data-testid="playback-trace-export"]');
                  toggle.click();
                  toggle.click();
                  const initialLabel = exportButton.textContent;
                  exportButton.click();
                  await waitFor(() => exportButton.textContent !== initialLabel, 'native trace export');
                }

                return {
                  mode,
                  localCanPlay: localAudio.readyState >= 3 && localAudio.duration > 2,
                  localDurationSec: Number(localAudio.duration.toFixed(2)),
                  defaultPowerPolicy: initHost.power.policy,
                  blockerDuringHostOnPolicy: polHostOn.power.blockerActive,
                  blockerDuringFollowPolicy: polFollow.power.blockerActive,
                  blockerDuringStreamGrace: hostDuringGrace.power.blockerActive || hostDuringGrace.power.gracePeriodActive,
                  remoteCanPlay: remoteAudio.readyState >= 3 && remoteAudio.duration > 2,
                  remoteDurationSec: Number(remoteAudio.duration.toFixed(2)),
                  durationsMatch: Math.abs(localAudio.duration - remoteAudio.duration) < 0.05,
                  resourceBreakdownSampled: breakdown.mainProcess.rssBytes > 0,
                  reconnectedState: clientReconnected.smartState || clientReconnected.status,
                  disconnectedState: clientDisconnected.status,
                  stoppedState: stoppedHost.state,
                  stoppedBlockerActive: stoppedHost.power.blockerActive,
                  stoppedActiveStreams: stoppedHost.activeSessions.length,
                  playbackContextIpcAvailable: typeof api.connectSetPlaybackContext === 'function',
                  remoteBuffer: remoteBuffer ?? null,
                  playbackTrace: null,
                  searchContinuity,
                  rendererHasGlobalBuffer: typeof window.Buffer !== 'undefined',
                  pairingPreviewValid2048: validPreviewText.includes('Payload hợp lệ'),
                  pairingPreviewRejected2049: overLimitPreviewText.includes('PAYLOAD_TOO_LARGE'),
                };
              })()
            `)) as Record<string, unknown>;
              if (tracePath) {
                const raw = await fs.promises.readFile(tracePath, 'utf8');
                const trace = JSON.parse(raw);
                extendedReport.playbackTrace = {
                  sessionRecorded: typeof trace.session?.sessionId === 'string',
                  build: trace.build,
                  redacted: !raw.includes('127.0.0.1') && !raw.includes('activeHostAddress') &&
                    !raw.includes('deviceId') && !raw.includes('rawPayload'),
                };
              }
            } finally {
              if (tracePath && traceDirectory) {
                dialog.showSaveDialog = showSaveDialog;
                await fs.promises.unlink(tracePath).catch(() => {});
                await fs.promises.rmdir(traceDirectory);
              }
            }
          }

          clearTimeout(smokeTimer);
          writeSmokeResult({ ok: true, isPackaged: app.isPackaged, ...probe, extendedReport });
          console.log('DOREMI_SMOKE_OK');
          app.quit();
        } catch (err) {
          clearTimeout(smokeTimer);
          failSmoke(err instanceof Error ? err.message : String(err));
        }
      })();
    });
  }
}

app.whenReady().then(() => {
  if (!hasSingleInstanceLock) {
    return;
  }

  initializeApplication();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

registerQuitCleanup(app, async () => {
  applyAdpoPolicy?.('shutting-down');
  cleanupAdpoListeners?.();
  cleanupAdpoListeners = null;
  applyAdpoPolicy = null;
  activeSystemAppearanceService?.dispose();
  activeSystemAppearanceService = null;
  activeUpdateService?.dispose();
  activeUpdateService = null;
  miniPlayerManager?.destroyOnQuit();
  miniPlayerManager = null;
  if (appTray) {
    appTray.destroy();
    appTray = null;
  }
  connectWork.close();
  activeLibraryService?.cancelActiveScan();
  activeLibraryService = null;
  const hostSvc = activeConnectHostService;
  const clientSvc = activeConnectClientService;
  activeConnectHostService = null;
  activeConnectClientService = null;

  hostSvc?.beginShutdown();
  clientSvc?.beginShutdown();
  await connectWork.drain();
  await Promise.allSettled([
    hostSvc?.dispose() ?? Promise.resolve(),
    clientSvc?.shutdown() ?? Promise.resolve(),
  ]);

  await diagnosticsService?.flush().catch(() => {});
  disposeSharedAlacStreamManager();
  try {
    dbConnection?.close();
  } catch {
    // Ignore already-closed database
  }
  dbConnection = null;
});
