import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { IPC_CHANNELS } from '../../shared/contracts/channels';
import { assertCandidateFeatureEnabled } from '../../shared/contracts/feature-gates';
import { SUPPORTED_AUDIO_EXTENSIONS } from '../../shared/contracts/media-protocol';
import {
  DIAGNOSTICS_CHROMIUM_SWITCHES,
  type ExportPlaybackDiagnosticsResult,
  type RuntimeDiagnosticsIdentity,
} from '../../shared/types/diagnostics';
import {
  DOREMI_ALAC_DECODER_VERSION,
  resolveReleaseChannel,
} from '../../shared/utils/app-metadata';
import type {
  CustomArtworkActionResult,
  CustomLyricsImportResult,
  ProfileMediaActionResult,
} from '../../shared/types/ipc';
import type {
  LibraryIdsQuery,
  LibraryPageQuery,
} from '../../shared/types/nali-library';
import type {
  AppRuntimeInfo,
  ImportSummary,
  OptionalCodecStatusReport,
  RelinkSingleFileResult,
  RemoveWatchedFolderMode,
  ScanProgressEvent,
  TrackStatusChangedEvent,
} from '../../shared/types/library';
import type {
  AddTracksToPlaylistOptions,
  CreatePlaylistInput,
  LegacyCollectionsMigrationInput,
  UpdatePlaylistInput,
} from '../../shared/types/playlist';
import type {
  ListeningSessionInput,
  LyricsEncodingOption,
  PersonalizationPreferences,
  StatisticsQuery,
} from '../../shared/types/stage5';
import type {
  DiagnosticRecordInput,
  RelinkApplySelection,
  RelinkScanResult,
} from '../../shared/types/stage6';
import type { TrackMetadataOverrideInput } from '../../shared/types/track';
import type { TrackRepository } from '../database/track-repository';
import type { ArtworkService } from '../services/artwork-service';
import type { ConnectClientService } from '../services/connect/connect-client';
import type { ConnectHostService } from '../services/connect/host-service';
import type { ConnectWorkBarrier } from '../services/connect/connect-work-barrier';
import type { DiagnosticsService } from '../services/diagnostics-service';
import type { LibraryService } from '../services/library-service';
import type { LyricsService } from '../services/lyrics-service';
import type { PlaylistService } from '../services/playlist-service';
import type { ProfileService } from '../services/profile-service';
import type { SystemAppearanceService } from '../services/system-appearance-service';
import { SessionRestoreService } from '../services/session-restore-service';
import type { StatisticsService } from '../services/statistics-service';
import type { ListeningHistoryService } from '../services/listening-history-service';
import type { RecapService } from '../services/recap-service';
import type { CloudDriveManager } from '../services/cloud/cloud-drive-manager';
import type {
  RecapExportDataFormat,
  RecapExportImageFormat,
  RecapPeriodQuery,
  RecapSmartPlaylistKind,
  RecapSnapshot,
} from '../../shared/contracts/recap';
import type { ListeningEventInput } from '../../shared/types/listening-history';
import {
  INITIAL_MINI_PLAYER_SNAPSHOT,
  validateMiniPlayerAction,
  type MiniPlayerSnapshot,
} from '../../shared/types/mini-player';
import type { MiniPlayerWindowManager } from '../windows/mini-player-window';
import type { UpdateService } from '../services/update/update-service';
import { APP_DISPLAY_NAME } from '../utils/user-data-path';
import { registerNativeAudioIpc } from '../native/audio-ipc';
import { registerAudioAnalyzerIpc } from '../native/analyzer-ipc';
import { assertValidTrackId, assertValidUuid, assertValidUuidList } from './validators';

export interface RegisterIpcOptions {
  libraryService: LibraryService;
  artworkService: ArtworkService;
  lyricsService: LyricsService;
  miniPlayerManager?: MiniPlayerWindowManager;
  updateService?: UpdateService;
  playlistService?: PlaylistService;
  profileService: ProfileService;
  systemAppearanceService?: SystemAppearanceService;
  statisticsService: StatisticsService;
  listeningHistoryService?: ListeningHistoryService;
  recapService?: RecapService;
  cloudDriveManager?: CloudDriveManager;
  diagnosticsService?: DiagnosticsService;
  connectHostService?: ConnectHostService;
  connectClientService?: ConnectClientService;
  connectWork: ConnectWorkBarrier;
  trackRepo?: TrackRepository;
  databasePath: string;
  sqliteVersion?: string;
  userDataDir?: string;
  diagnosticProfileMode?: RuntimeDiagnosticsIdentity['diagnosticProfileMode'];
  gpuDisabledDiagnostic?: boolean;
}

const VALID_LYRICS_ENCODINGS = new Set<LyricsEncodingOption>([
  'auto',
  'utf-8',
  'utf-16le',
  'utf-16be',
  'shift_jis',
  'gb18030',
  'euc-kr',
  'big5',
]);

declare const __DOREMI_TRACE_BUILD__: {
  buildId: string | null;
  sourceRevision: string | null;
};

function readRuntimeDiagnosticsIdentity(
  sender: Electron.WebContents,
  {
    diagnosticProfileMode = 'normal',
    gpuDisabledDiagnostic = false,
  }: Pick<RegisterIpcOptions, 'diagnosticProfileMode' | 'gpuDisabledDiagnostic'>,
): RuntimeDiagnosticsIdentity {
  const build = typeof __DOREMI_TRACE_BUILD__ === 'undefined' ? null : __DOREMI_TRACE_BUILD__;
  const allowlistedSwitches = DIAGNOSTICS_CHROMIUM_SWITCHES.filter((name) => app.commandLine.hasSwitch(name));
  const gpuFeatureStatus = { ...app.getGPUFeatureStatus() };
  const gpuCompositing = gpuFeatureStatus.gpu_compositing;
  const hardwareAccelerationEnabled = !gpuDisabledDiagnostic && !app.commandLine.hasSwitch('disable-gpu') &&
    (gpuCompositing ? !/^(disabled|unavailable)/.test(gpuCompositing) : app.isHardwareAccelerationEnabled());
  return {
    appVersion: app.getVersion(),
    buildId: build?.buildId ?? null,
    sourceRevision: build?.sourceRevision ?? null,
    runtimeMode: app.isPackaged ? 'packaged' : 'development',
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    osPlatform: process.platform,
    osRelease: os.release(),
    electronZoomFactor: Number.isFinite(sender.getZoomFactor()) ? Number(sender.getZoomFactor().toFixed(4)) : 1,
    hardwareAccelerationEnabled,
    diagnosticProfileMode,
    gpuDisabledDiagnostic,
    gpuFeatureStatus,
    backgroundThrottlingDisabled:
      allowlistedSwitches.includes('disable-background-timer-throttling') ||
      !sender.getBackgroundThrottling(),
    allowlistedSwitches,
  };
}

async function savePlaybackDiagnostics(
  sender: Electron.WebContents,
  input: unknown,
): Promise<ExportPlaybackDiagnosticsResult> {
  if (!input || typeof input !== 'object' || !('reportJson' in input) || typeof input.reportJson !== 'string') {
    return { canceled: false, error: 'INVALID_REPORT_JSON' };
  }
  const { reportJson } = input;
  const bytesWritten = Buffer.byteLength(reportJson, 'utf8');
  if (bytesWritten > 8 * 1024 * 1024) return { canceled: false, error: 'REPORT_TOO_LARGE' };

  try {
    const report: unknown = JSON.parse(reportJson);
    if (!report || typeof report !== 'object' || Array.isArray(report) ||
        !('schemaVersion' in report) || typeof report.schemaVersion !== 'number' ||
        !Number.isSafeInteger(report.schemaVersion) || report.schemaVersion < 1) {
      return { canceled: false, error: 'INVALID_REPORT_JSON' };
    }
  } catch {
    return { canceled: false, error: 'INVALID_REPORT_JSON' };
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  const suggested = 'suggestedFileName' in input ? input.suggestedFileName : null;
  const defaultPath = typeof suggested === 'string' &&
    /^[a-zA-Z0-9._-]{1,96}\.json$/.test(suggested) &&
    !/^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\./i.test(suggested)
    ? suggested
    : `doremi-playback-trace-${stamp}.json`;

  try {
    const parent = BrowserWindow.fromWebContents(sender);
    const options = { defaultPath, filters: [{ name: 'JSON Diagnostics', extensions: ['json'] }] };
    const selection = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
    if (selection.canceled || !selection.filePath) return { canceled: true };

    await fs.promises.writeFile(selection.filePath, reportJson, 'utf8');
    return { canceled: false, savedFilePath: selection.filePath, bytesWritten };
  } catch {
    return { canceled: false, error: 'PLAYBACK_DIAGNOSTICS_SAVE_FAILED' };
  }
}

export function broadcastTrackStatusChanged(event: TrackStatusChangedEvent): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.LIBRARY_TRACK_STATUS_CHANGED, event);
    }
  }
}

export function registerIpcHandlers(options: RegisterIpcOptions): void {
  const {
    libraryService,
    artworkService,
    lyricsService,
    playlistService,
    profileService,
    statisticsService,
    listeningHistoryService,
    recapService,
    cloudDriveManager,
    diagnosticsService,
    connectHostService,
    connectClientService,
    trackRepo,
    databasePath,
  } = options;
  const handleConnect: typeof ipcMain.handle = (channel, handler) => {
    ipcMain.handle(channel, (event, ...args) => options.connectWork.run(() => handler(event, ...args)));
  };
  let activeLibraryOperation = false;

  const broadcastProgress = (event: ScanProgressEvent): void => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.LIBRARY_SCAN_PROGRESS, event);
      }
    }
  };

  const runExclusiveLibraryOp = async (
    work: () => Promise<ImportSummary>,
  ): Promise<ImportSummary> => {
    if (activeLibraryOperation) {
      return {
        canceled: false,
        scannedCount: 0,
        addedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        missingMarkedCount: 0,
        recoveredCount: 0,
        errors: [
          {
            path: '',
            reason: 'Đang có một tiến trình import hoặc quét thư viện khác chạy. Vui lòng đợi hoàn tất.',
          },
        ],
      };
    }

    activeLibraryOperation = true;
    try {
      return await work();
    } finally {
      activeLibraryOperation = false;
    }
  };

  ipcMain.handle(IPC_CHANNELS.APP_GET_RUNTIME_DIAGNOSTICS_IDENTITY, (event) =>
    readRuntimeDiagnosticsIdentity(event.sender, options));
  ipcMain.handle(IPC_CHANNELS.APP_EXPORT_PLAYBACK_DIAGNOSTICS_JSON, (event, input: unknown) =>
    savePlaybackDiagnostics(event.sender, input));

  ipcMain.handle(IPC_CHANNELS.APP_GET_INFO, (): AppRuntimeInfo => {
    const appVersion = app.getVersion();
    return {
      appName: APP_DISPLAY_NAME,
      appVersion,
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      nodeVersion: process.versions.node,
      v8Version: process.versions.v8,
      arch: process.arch,
      osRelease: os.release(),
      sqliteVersion: options.sqliteVersion ?? '3.x',
      releaseChannel: resolveReleaseChannel(appVersion),
      alacDecoderVersion: DOREMI_ALAC_DECODER_VERSION,
      operatingMode:
        connectHostService && connectHostService.getState() !== 'STOPPED'
          ? 'Personal Hybrid Server (LAN Direct)'
          : 'Offline Standalone (Host OFF)',
      platform: process.platform,
      databasePath,
    };
  });

  let cachedOptionalCodecProbe: OptionalCodecStatusReport | null = null;
  ipcMain.handle(
    IPC_CHANNELS.APP_PROBE_CODECS,
    async (_event, forceRefresh = false): Promise<OptionalCodecStatusReport> => {
      if (cachedOptionalCodecProbe && !forceRefresh) {
        return cachedOptionalCodecProbe;
      }

      const checkedAt = new Date().toISOString();
      try {
        // Strictly lazy-loaded ONLY when explicitly requested from About -> Technical Info.
        const { CodecManager } = await import('../services/codec/codec-manager');
        const manager = new CodecManager({
          userDataDir: options.userDataDir ?? app.getPath('userData'),
        });
        const snapshot = await manager.getInventory(Boolean(forceRefresh));
        const ffmpegEntry = snapshot.codecs.find((item) => item.id === 'ffmpeg');
        const readyCount = snapshot.summary.ready;
        const missingCount = snapshot.codecs.filter(
          (item) => item.status === 'missing',
        ).length;
        const ffmpegDetected = Boolean(
          snapshot.summary.ffmpegReady ||
            (ffmpegEntry &&
              ffmpegEntry.sourceTier !== 'missing' &&
              ffmpegEntry.status !== 'missing'),
        );

        cachedOptionalCodecProbe = {
          checkedAt,
          isolated: true,
          bundledPackDetected: snapshot.codecs.some((item) => item.sourceTier === 'bundled'),
          ffmpegDetected,
          ffmpegVersion: ffmpegEntry?.version ?? null,
          readyCount,
          missingCount,
          summary: ffmpegDetected
            ? `Phát hiện FFmpeg (${ffmpegEntry?.version ?? 'đã cài'}) ở lớp codec tách biệt; phát nhạc mặc định vẫn chạy bằng Chromium Media Pipeline + ALAC WASM.`
            : 'Không đóng gói FFmpeg ngoài; ứng dụng phát nhạc hoàn toàn bằng Chromium Media Pipeline + @mgz-dev/alac (WASM) nội bộ.',
        };
      } catch {
        cachedOptionalCodecProbe = {
          checkedAt,
          isolated: true,
          bundledPackDetected: false,
          ffmpegDetected: false,
          ffmpegVersion: null,
          readyCount: 0,
          missingCount: 0,
          summary:
            'Codec Engine đang ở trạng thái tách biệt (Isolated). Phát nhạc sử dụng Chromium Media Pipeline + @mgz-dev/alac (WASM) nội bộ.',
        };
      }
      return cachedOptionalCodecProbe;
    },
  );

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_SNAPSHOT, () => {
    return libraryService.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_GET_SUMMARY, () => {
    return libraryService.getLibrarySummary();
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_QUERY_PAGE, (_event, query: LibraryPageQuery) => {
    return libraryService.queryLibraryPage(query);
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_QUERY_IDS, (_event, query: LibraryIdsQuery) => {
    return libraryService.queryLibraryIds(query);
  });

  libraryService?.subscribeDelta?.((delta) => {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_CHANNELS.LIBRARY_DELTA, delta);
      }
    }
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_IMPORT_FILES, async (event) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const extensionsWithoutDot = SUPPORTED_AUDIO_EXTENSIONS.map((ext) => ext.slice(1));
    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Chọn file nhạc để import vào NỐT',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Audio Files (FLAC, MP3, WAV, M4A, AAC, OGG, OPUS)',
          extensions: extensionsWithoutDot,
        },
        {
          name: 'Mandatory Lossless/Core (FLAC, MP3, WAV)',
          extensions: ['flac', 'mp3', 'wav'],
        },
      ],
    };

    const selection = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (selection.canceled || selection.filePaths.length === 0) {
      return {
        canceled: true,
        scannedCount: 0,
        addedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        missingMarkedCount: 0,
        recoveredCount: 0,
        errors: [],
      } satisfies ImportSummary;
    }

    return runExclusiveLibraryOp(() =>
      libraryService.importFiles(selection.filePaths, broadcastProgress),
    );
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_IMPORT_FOLDER, async (event) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    const dialogOptions: Electron.OpenDialogOptions = {
      title: 'Chọn thư mục nhạc để quét vào NỐT',
      properties: ['openDirectory'],
    };

    const selection = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (selection.canceled || selection.filePaths.length === 0) {
      return {
        canceled: true,
        scannedCount: 0,
        addedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        missingMarkedCount: 0,
        recoveredCount: 0,
        errors: [],
      } satisfies ImportSummary;
    }

    return runExclusiveLibraryOp(() =>
      libraryService.importFolder(selection.filePaths[0], broadcastProgress),
    );
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_RESCAN, async () => {
    return runExclusiveLibraryOp(() => libraryService.rescanLibrary(broadcastProgress));
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_VERIFY_TRACK, async (_event, rawTrackId: unknown) => {
    const trackId = assertValidTrackId(rawTrackId);
    const result = await libraryService.verifyTrackAvailability(trackId);
    if (!result.exists) {
      broadcastTrackStatusChanged({
        trackId: result.trackId,
        status: result.status,
        reason: result.reason,
      });
    }
    return result;
  });

  // ---------------------------------------------------------------------------
  // Stage 3: Custom Artwork Management (M3.2)
  // ---------------------------------------------------------------------------
  ipcMain.handle(
    IPC_CHANNELS.ARTWORK_IMPORT_CUSTOM,
    async (event, rawTrackId: unknown): Promise<CustomArtworkActionResult> => {
      const trackId = assertValidTrackId(rawTrackId);
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: Electron.OpenDialogOptions = {
        title: 'Chọn ảnh bìa mới cho bài hát',
        properties: ['openFile'],
        filters: [
          {
            name: 'Ảnh bìa (JPG, PNG, WEBP)',
            extensions: ['jpg', 'jpeg', 'png', 'webp'],
          },
        ],
      };

      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true, track: null };
      }

      try {
        const updatedTrack = await artworkService.importCustomArtworkFromPath(
          trackId,
          selection.filePaths[0],
        );
        return { canceled: false, track: updatedTrack };
      } catch (error) {
        return {
          canceled: false,
          track: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.ARTWORK_REMOVE_CUSTOM,
    async (_event, rawTrackId: unknown): Promise<CustomArtworkActionResult> => {
      const trackId = assertValidTrackId(rawTrackId);
      try {
        const updatedTrack = await artworkService.removeCustomArtwork(trackId);
        return { canceled: false, track: updatedTrack };
      } catch (error) {
        return {
          canceled: false,
          track: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  // ---------------------------------------------------------------------------
  // Stage 3 + Stage 5: Lyrics Detection & Multilingual Management (M3.3 / M5.7)
  // ---------------------------------------------------------------------------
  ipcMain.handle(IPC_CHANNELS.LYRICS_GET, async (_event, rawTrackId: unknown) => {
    const trackId = assertValidTrackId(rawTrackId);
    return lyricsService.resolveTrackLyrics(trackId);
  });

  ipcMain.handle(
    IPC_CHANNELS.LYRICS_IMPORT_FILE,
    async (
      event,
      rawTrackId: unknown,
      rawEncoding?: unknown,
    ): Promise<CustomLyricsImportResult> => {
      const trackId = assertValidTrackId(rawTrackId);
      const encoding: LyricsEncodingOption =
        typeof rawEncoding === 'string' &&
        VALID_LYRICS_ENCODINGS.has(rawEncoding as LyricsEncodingOption)
          ? (rawEncoding as LyricsEncodingOption)
          : 'auto';

      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: Electron.OpenDialogOptions = {
        title: 'Nhập file lời bài hát (.lrc hoặc .txt)',
        properties: ['openFile'],
        filters: [
          {
            name: 'Lời bài hát (LRC, TXT)',
            extensions: ['lrc', 'txt'],
          },
        ],
      };

      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true, lyrics: null };
      }

      try {
        const { detectedEncoding, ...lyrics } = await lyricsService.importCustomLyricsFromFile(
          trackId,
          selection.filePaths[0],
          encoding,
        );
        return { canceled: false, lyrics, detectedEncoding };
      } catch (error) {
        return {
          canceled: false,
          lyrics: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.LYRICS_SAVE_CUSTOM,
    async (_event, rawTrackId: unknown, rawFormat: unknown, rawContent: unknown) => {
      const trackId = assertValidTrackId(rawTrackId);
      const format: 'lrc' | 'txt' = rawFormat === 'lrc' ? 'lrc' : 'txt';
      const content = typeof rawContent === 'string' ? rawContent : '';
      return lyricsService.saveCustomLyrics(trackId, format, content);
    },
  );

  ipcMain.handle(IPC_CHANNELS.LYRICS_REMOVE_CUSTOM, async (_event, rawTrackId: unknown) => {
    const trackId = assertValidTrackId(rawTrackId);
    return lyricsService.removeCustomLyrics(trackId);
  });

  // ---------------------------------------------------------------------------
  // Stage 3: In-App Metadata Overrides (M3.4 — SQLite only)
  // ---------------------------------------------------------------------------
  ipcMain.handle(
    IPC_CHANNELS.METADATA_UPDATE_OVERRIDE,
    async (_event, rawTrackId: unknown, rawInput: unknown) => {
      const trackId = assertValidTrackId(rawTrackId);
      const inputObj =
        rawInput && typeof rawInput === 'object'
          ? (rawInput as Partial<TrackMetadataOverrideInput>)
          : {};
      const numOrNull = (val: unknown): number | null | undefined => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        return typeof val === 'number' && Number.isFinite(val) ? val : null;
      };
      const strOrNull = (val: unknown): string | null | undefined => {
        if (val === undefined) return undefined;
        return typeof val === 'string' ? val : null;
      };

      const updated = await libraryService.updateTrackMetadataOverride(trackId, {
        titleOverride: typeof inputObj.titleOverride === 'string' ? inputObj.titleOverride : null,
        artistOverride: typeof inputObj.artistOverride === 'string' ? inputObj.artistOverride : null,
        albumOverride: typeof inputObj.albumOverride === 'string' ? inputObj.albumOverride : null,
        genreOverride: strOrNull(inputObj.genreOverride),
        yearOverride: numOrNull(inputObj.yearOverride),
        albumArtistOverride: strOrNull(inputObj.albumArtistOverride),
        trackNumberOverride: numOrNull(inputObj.trackNumberOverride),
        trackTotalOverride: numOrNull(inputObj.trackTotalOverride),
        discNumberOverride: numOrNull(inputObj.discNumberOverride),
        discTotalOverride: numOrNull(inputObj.discTotalOverride),
        composerOverride: strOrNull(inputObj.composerOverride),
        lyricistOverride: strOrNull(inputObj.lyricistOverride),
        commentOverride: strOrNull(inputObj.commentOverride),
      });
      connectHostService?.invalidateLibraryCache();
      return updated;
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.METADATA_RESTORE_ORIGINAL,
    async (_event, rawTrackId: unknown) => {
      const trackId = assertValidTrackId(rawTrackId);
      const restored = await libraryService.restoreTrackMetadataOriginal(trackId);
      connectHostService?.invalidateLibraryCache();
      return restored;
    },
  );

  // ---------------------------------------------------------------------------
  // Stage 5: Local User Profile & Personalization Hub (M5.2)
  // ---------------------------------------------------------------------------
  ipcMain.handle(IPC_CHANNELS.PROFILE_GET, () => {
    return profileService.getProfile();
  });

  ipcMain.handle(IPC_CHANNELS.PROFILE_UPDATE_NAME, (_event, rawName: unknown) => {
    const name = typeof rawName === 'string' ? rawName : '';
    return profileService.updateDisplayName(name);
  });

  ipcMain.handle(
    IPC_CHANNELS.PROFILE_IMPORT_AVATAR,
    async (event): Promise<ProfileMediaActionResult> => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: Electron.OpenDialogOptions = {
        title: 'Chọn ảnh đại diện (hỗ trợ JPG, PNG, WEBP, GIF động)',
        properties: ['openFile'],
        filters: [
          {
            name: 'Ảnh đại diện (JPG, PNG, WEBP, GIF)',
            extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
          },
        ],
      };

      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true };
      }

      try {
        const profile = await profileService.importAvatarFromFile(selection.filePaths[0]);
        return { canceled: false, profile };
      } catch (error) {
        return {
          canceled: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  ipcMain.handle(IPC_CHANNELS.PROFILE_REMOVE_AVATAR, async () => {
    return profileService.removeAvatar();
  });

  ipcMain.handle(IPC_CHANNELS.PREFERENCES_GET, () => {
    return profileService.getPreferences();
  });

  ipcMain.handle(IPC_CHANNELS.PREFERENCES_UPDATE, (_event, rawPartial: unknown) => {
    const partial =
      rawPartial && typeof rawPartial === 'object'
        ? (rawPartial as Partial<PersonalizationPreferences>)
        : {};
    const updated = profileService.updatePreferences(partial);
    options.systemAppearanceService?.syncRuntimeIcons(updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_GET_APPEARANCE, () => {
    return (
      options.systemAppearanceService?.getSnapshot() ?? {
        systemTheme: 'dark',
        systemAccentHex: null,
        highContrast: false,
        supported: false,
      }
    );
  });

  ipcMain.handle(
    IPC_CHANNELS.PREFERENCES_IMPORT_BACKGROUND,
    async (event): Promise<ProfileMediaActionResult> => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: Electron.OpenDialogOptions = {
        title: 'Chọn ảnh nền tùy chỉnh cho Home',
        properties: ['openFile'],
        filters: [
          {
            name: 'Ảnh nền (JPG, PNG, WEBP)',
            extensions: ['jpg', 'jpeg', 'png', 'webp'],
          },
        ],
      };

      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true };
      }

      try {
        const preferences = await profileService.importCustomBackgroundFromFile(
          selection.filePaths[0],
        );
        return { canceled: false, preferences };
      } catch (error) {
        return {
          canceled: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  ipcMain.handle(IPC_CHANNELS.PREFERENCES_REMOVE_BACKGROUND, async () => {
    return profileService.removeCustomBackground();
  });

  ipcMain.handle(
    IPC_CHANNELS.PREFERENCES_IMPORT_EDITORIAL_FONT,
    async (event): Promise<ProfileMediaActionResult> => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOptions: Electron.OpenDialogOptions = {
        title: 'Chọn file font chữ nền trang chủ (.ttf, .otf, .woff, .woff2)',
        properties: ['openFile'],
        filters: [
          {
            name: 'Font chữ (TTF, OTF, WOFF, WOFF2)',
            extensions: ['ttf', 'otf', 'woff', 'woff2'],
          },
        ],
      };

      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOptions)
        : await dialog.showOpenDialog(dialogOptions);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true };
      }

      try {
        const { preferences, font } = await profileService.importEditorialFontFromFile(
          selection.filePaths[0],
        );
        return { canceled: false, preferences, font };
      } catch (error) {
        return {
          canceled: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.PREFERENCES_DELETE_EDITORIAL_FONT,
    async (_event, rawFontId: unknown) => {
      const fontId = typeof rawFontId === 'string' ? rawFontId.trim() : '';
      if (!fontId) {
        return profileService.getPreferences();
      }
      return profileService.deleteEditorialFont(fontId);
    },
  );

  // ---------------------------------------------------------------------------
  // Stage 5: Real SQLite Listening Statistics (M5.6)
  // ---------------------------------------------------------------------------
  ipcMain.handle(IPC_CHANNELS.STATISTICS_RECORD_SESSION, (_event, rawInput: unknown) => {
    if (!rawInput || typeof rawInput !== 'object') {
      throw new Error('Dữ liệu phiên nghe không hợp lệ.');
    }
    return statisticsService.recordListeningSession(rawInput as ListeningSessionInput);
  });

  ipcMain.handle(IPC_CHANNELS.STATISTICS_GET_DASHBOARD, (_event, rawQuery: unknown) => {
    const query: StatisticsQuery =
      rawQuery && typeof rawQuery === 'object'
        ? (rawQuery as StatisticsQuery)
        : { range: 'week', periodOffset: 0 };
    return statisticsService.getDashboard(query);
  });

  ipcMain.handle(IPC_CHANNELS.LISTENING_RECORD_EVENT, (_event, rawInput: unknown) => {
    if (!listeningHistoryService) {
      return {
        recorded: false,
        qualifiedPlay: false,
        suppressedByPrivacy: false,
        ignoredStale: false,
      };
    }
    if (!rawInput || typeof rawInput !== 'object') {
      throw new Error('Dữ liệu sự kiện nghe không hợp lệ.');
    }
    const candidate = rawInput as ListeningEventInput;
    const validIntervals =
      candidate.activeIntervals === undefined ||
      (Array.isArray(candidate.activeIntervals) &&
        candidate.activeIntervals.length <= 500 &&
        candidate.activeIntervals.every(
          (seg) =>
            seg &&
            typeof seg.startMs === 'number' &&
            typeof seg.endMs === 'number' &&
            Number.isFinite(seg.startMs) &&
            Number.isFinite(seg.endMs) &&
            seg.endMs >= seg.startMs &&
            seg.startMs >= candidate.startedAtMs &&
            seg.endMs <= candidate.endedAtMs &&
            seg.endMs - seg.startMs <= 86_400_000,
        ));
    if (
      typeof candidate.eventId !== 'string' ||
      candidate.eventId.length === 0 ||
      candidate.eventId.length > 128 ||
      typeof candidate.trackTitle !== 'string' ||
      candidate.trackTitle.length > 512 ||
      typeof candidate.startedAtMs !== 'number' ||
      typeof candidate.endedAtMs !== 'number' ||
      !Number.isFinite(candidate.startedAtMs) ||
      !Number.isFinite(candidate.endedAtMs) ||
      candidate.endedAtMs < candidate.startedAtMs ||
      candidate.endedAtMs - candidate.startedAtMs > 7 * 86_400_000 ||
      typeof candidate.actualListenedMs !== 'number' ||
      !Number.isFinite(candidate.actualListenedMs) ||
      candidate.actualListenedMs < 0 ||
      candidate.actualListenedMs > 86_400_000 ||
      !validIntervals
    ) {
      throw new Error('Dữ liệu sự kiện nghe vượt quá giới hạn cho phép.');
    }
    const res = listeningHistoryService.recordEvent(candidate);
    recapService?.invalidateCache();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.LISTENING_GET_PRIVACY, () => {
    return listeningHistoryService
      ? listeningHistoryService.getPrivacyState()
      : { privateListeningEnabled: false, updatedAt: null };
  });

  ipcMain.handle(IPC_CHANNELS.LISTENING_SET_PRIVACY, (_event, enabled: unknown) => {
    if (!listeningHistoryService) {
      return { privateListeningEnabled: Boolean(enabled), updatedAt: null };
    }
    const res = listeningHistoryService.setPrivateListeningEnabled(Boolean(enabled));
    recapService?.invalidateCache();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.LISTENING_GET_DIAGNOSTICS, (_event, limit: unknown) => {
    if (!listeningHistoryService) {
      return {
        privateListeningEnabled: false,
        totalEventsCount: 0,
        ecuV11EventsCount: 0,
        legacyBackfillCount: 0,
        earliestEventAtMs: null,
        latestEventAtMs: null,
        recentEvents: [],
      };
    }
    const safeLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : 25;
    return listeningHistoryService.getDiagnosticsSnapshot(safeLimit);
  });

  ipcMain.handle(IPC_CHANNELS.LISTENING_CLEAR_HISTORY, (_event, rawScope: unknown) => {
    if (!listeningHistoryService) {
      return { deletedEvents: 0, invalidatedArchives: 0 };
    }
    if (rawScope === 'all') {
      const res = listeningHistoryService.clearHistory('all');
      recapService?.invalidateCache();
      return res;
    }
    if (
      rawScope &&
      typeof rawScope === 'object' &&
      typeof (rawScope as { startMs?: unknown }).startMs === 'number' &&
      typeof (rawScope as { endMs?: unknown }).endMs === 'number'
    ) {
      const res = listeningHistoryService.clearHistory(
        rawScope as { startMs: number; endMs: number },
      );
      recapService?.invalidateCache();
      return res;
    }
    throw new Error('Phạm vi xóa lịch sử không hợp lệ.');
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_GET_SNAPSHOT, (_event, rawQuery: unknown) => {
    assertCandidateFeatureEnabled('recap');
    if (!recapService) throw new Error('RecapService chưa được khởi tạo.');
    const query = (rawQuery && typeof rawQuery === 'object' ? rawQuery : { type: 'yearly' }) as RecapPeriodQuery;
    return recapService.getRecapSnapshot(query);
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_LIST_ARCHIVES, () => {
    return recapService ? recapService.listArchives() : [];
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_SAVE_ARCHIVE, (_event, rawSnapshot: unknown) => {
    assertCandidateFeatureEnabled('recap');
    if (!recapService || !rawSnapshot || typeof rawSnapshot !== 'object') {
      throw new Error('Snapshot Recap không hợp lệ.');
    }
    return recapService.saveArchive(rawSnapshot as RecapSnapshot);
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_GET_ARCHIVE, (_event, rawId: unknown) => {
    if (!recapService || typeof rawId !== 'string' || !rawId.trim()) return null;
    return recapService.getArchive(rawId.trim());
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_DELETE_ARCHIVE, (_event, rawId: unknown) => {
    if (!recapService || typeof rawId !== 'string' || !rawId.trim()) return { deleted: false };
    return { deleted: recapService.deleteArchive(rawId.trim()) };
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_CREATE_PLAYLIST, (_event, rawInput: unknown) => {
    if (!recapService || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Tham số tạo playlist Recap không hợp lệ.');
    }
    const obj = rawInput as { snapshot: RecapSnapshot; kind: RecapSmartPlaylistKind; customName?: string };
    return recapService.createSmartPlaylist(obj);
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_EXPORT_IMAGE, (event, rawInput: unknown) => {
    if (!recapService || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Tham số xuất ảnh Recap không hợp lệ.');
    }
    const obj = rawInput as {
      snapshot: RecapSnapshot;
      storyId: string;
      format: RecapExportImageFormat;
      targetPath?: string;
    };
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    return recapService.exportImage({ ...obj, parentWindow });
  });

  ipcMain.handle(IPC_CHANNELS.RECAP_EXPORT_DATA, (event, rawInput: unknown) => {
    if (!recapService || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Tham số xuất dữ liệu Recap không hợp lệ.');
    }
    const obj = rawInput as {
      snapshot: RecapSnapshot;
      format: RecapExportDataFormat;
      targetPath?: string;
    };
    const parentWindow = BrowserWindow.fromWebContents(event.sender);
    return recapService.exportData({ ...obj, parentWindow });
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_GET_SNAPSHOT, async () => {
    if (!cloudDriveManager) {
      throw new Error('CloudDriveManager chưa được khởi tạo.');
    }
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_IMPORT_OAUTH_CLIENT, async (event) => {
    assertCandidateFeatureEnabled('googleDrive');
    if (!cloudDriveManager) throw new Error('CloudDriveManager chưa được khởi tạo.');
    const win = BrowserWindow.fromWebContents(event.sender);
    const opts: Electron.OpenDialogOptions = {
      title: 'Chọn tệp OAuth Client JSON từ Google Cloud',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) {
      return { canceled: true };
    }
    const raw = await fs.promises.readFile(res.filePaths[0], 'utf8');
    const imported = await cloudDriveManager.auth.importClientConfig(raw);
    return { canceled: false, ...imported };
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_CONNECT, async () => {
    assertCandidateFeatureEnabled('googleDrive');
    if (!cloudDriveManager) throw new Error('CloudDriveManager chưa được khởi tạo.');
    return cloudDriveManager.auth.startLoopbackAuthorization();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_CANCEL_AUTH, () => {
    cloudDriveManager?.auth.cancelOngoingAuthorization();
    return { canceled: true };
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_DISCONNECT, async (_event, accountId: unknown) => {
    if (!cloudDriveManager || typeof accountId !== 'string' || !accountId.trim()) {
      throw new Error('Account ID không hợp lệ.');
    }
    return cloudDriveManager.disconnectAccount(accountId.trim());
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_ADD_FOLDER, async (_event, rawInput: unknown) => {
    assertCandidateFeatureEnabled('googleDrive');
    if (!cloudDriveManager || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Tham số thư mục Google Drive không hợp lệ.');
    }
    const { accountId, folderId, folderName } = rawInput as {
      accountId: string;
      folderId: string;
      folderName: string;
    };
    cloudDriveManager.library.addFolder(accountId, folderId, folderName);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_REMOVE_FOLDER, async (_event, rawInput: unknown) => {
    if (!cloudDriveManager || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Tham số gỡ thư mục Google Drive không hợp lệ.');
    }
    const { accountId, folderId } = rawInput as { accountId: string; folderId: string };
    cloudDriveManager.library.removeFolder(accountId, folderId);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_SCAN_FOLDERS, async (_event, accountId: unknown) => {
    if (!cloudDriveManager || typeof accountId !== 'string' || !accountId.trim()) {
      throw new Error('Account ID không hợp lệ.');
    }
    return cloudDriveManager.scanFolders(accountId.trim());
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_SYNC_CHANGES, async (_event, accountId: unknown) => {
    if (!cloudDriveManager || typeof accountId !== 'string' || !accountId.trim()) {
      throw new Error('Account ID không hợp lệ.');
    }
    return cloudDriveManager.syncChanges(accountId.trim());
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_DOWNLOAD_OFFLINE, async (_event, trackId: unknown) => {
    if (!cloudDriveManager || typeof trackId !== 'string') {
      throw new Error('Track ID không hợp lệ.');
    }
    return cloudDriveManager.downloadTrackOffline(trackId);
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_REMOVE_OFFLINE, async (_event, trackId: unknown) => {
    if (!cloudDriveManager || typeof trackId !== 'string') {
      throw new Error('Track ID không hợp lệ.');
    }
    return cloudDriveManager.removeOfflineTrack(trackId);
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_CLEAR_TEMP_CACHE, async (_event, accountId: unknown) => {
    if (!cloudDriveManager) throw new Error('CloudDriveManager chưa được khởi tạo.');
    cloudDriveManager.cache.clearTempCache(typeof accountId === 'string' ? accountId : undefined);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_SET_CACHE_LIMIT, async (_event, bytes: unknown) => {
    if (!cloudDriveManager || typeof bytes !== 'number' || !Number.isFinite(bytes)) {
      throw new Error('Giới hạn dung lượng cache không hợp lệ.');
    }
    cloudDriveManager.cache.setMaxTempCacheBytes(bytes);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_GET_TRACK_LYRICS, async (_event, rawTrackId: unknown) => {
    if (!cloudDriveManager || typeof rawTrackId !== 'string' || !rawTrackId.trim()) {
      return {
        trackId: typeof rawTrackId === 'string' ? rawTrackId : '',
        source: 'none',
        synced: false,
        text: '',
        lines: [],
        filePath: null,
        error: 'CloudDriveManager chưa sẵn sàng hoặc trackId không hợp lệ.',
      };
    }
    return cloudDriveManager.library.getCloudTrackLyrics(rawTrackId.trim());
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_GET_DIAGNOSTICS, () => {
    if (!cloudDriveManager) return [];
    return cloudDriveManager.media.getDiagnostics();
  });

  if (cloudDriveManager) {
    cloudDriveManager.downloads.onProgress((job) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.CLOUD_ON_DOWNLOAD_PROGRESS, job);
        }
      }
    });
  }

  ipcMain.handle(IPC_CHANNELS.CLOUD_START_DOWNLOAD, (_event, rawInput: unknown) => {
    assertCandidateFeatureEnabled('googleDrive');
    if (!cloudDriveManager || !rawInput || typeof rawInput !== 'object') {
      throw new Error('Dữ liệu tải xuống không hợp lệ.');
    }
    const candidate = rawInput as import('../../shared/contracts/cloud-drive').StartCloudDownloadInput;
    return cloudDriveManager.downloads.enqueueDownload(candidate);
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_CANCEL_DOWNLOAD, (_event, jobId: unknown) => {
    if (!cloudDriveManager || typeof jobId !== 'string') {
      throw new Error('Job ID không hợp lệ.');
    }
    cloudDriveManager.downloads.cancelJob(jobId);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_RETRY_DOWNLOAD, (_event, jobId: unknown) => {
    if (!cloudDriveManager || typeof jobId !== 'string') {
      throw new Error('Job ID không hợp lệ.');
    }
    cloudDriveManager.downloads.retryJob(jobId);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_REMOVE_DOWNLOAD_JOB, (_event, jobId: unknown) => {
    if (!cloudDriveManager || typeof jobId !== 'string') {
      throw new Error('Job ID không hợp lệ.');
    }
    cloudDriveManager.downloads.removeJobHistory(jobId);
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_OPEN_EXPORT_FOLDER, (_event, filePath: unknown) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false };
    }
    const resolved = path.resolve(filePath);
    if (fs.existsSync(resolved)) {
      shell.showItemInFolder(resolved);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_PICK_FOLDER, async (event, rawTitle: unknown) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const opts: Electron.OpenDialogOptions = {
      title: typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : 'Chọn thư mục lưu nhạc',
      properties: ['openDirectory', 'createDirectory'],
    };
    const res = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
    if (res.canceled || res.filePaths.length === 0) {
      return { canceled: true };
    }
    return { canceled: false, folderPath: res.filePaths[0] };
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_UPDATE_DOWNLOAD_PREFS, (_event, rawPatch: unknown) => {
    if (!cloudDriveManager || !rawPatch || typeof rawPatch !== 'object') {
      throw new Error('Cấu hình tải xuống không hợp lệ.');
    }
    cloudDriveManager.downloads.updatePreferences(
      rawPatch as Partial<import('../../shared/contracts/cloud-drive').CloudDownloadPreferences>,
    );
    return cloudDriveManager.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.CLOUD_MIGRATE_OFFLINE_STORAGE, async (_event, targetDir: unknown) => {
    if (!cloudDriveManager || typeof targetDir !== 'string' || !targetDir.trim()) {
      throw new Error('Thư mục đích không hợp lệ.');
    }
    return cloudDriveManager.migrateOfflineStorage(targetDir.trim());
  });

  // ---------------------------------------------------------------------------
  // Phase 1C: Structured Offline Diagnostics
  // ---------------------------------------------------------------------------
  ipcMain.handle(IPC_CHANNELS.APP_GET_DIAGNOSTICS, () => {
    return diagnosticsService ? diagnosticsService.getRecentEntries(100) : [];
  });

  ipcMain.handle(IPC_CHANNELS.APP_RECORD_DIAGNOSTIC, (_event, rawInput: unknown) => {
    if (!diagnosticsService || !rawInput || typeof rawInput !== 'object') {
      return { recorded: false };
    }
    const candidate = rawInput as Partial<DiagnosticRecordInput>;
    if (typeof candidate.message !== 'string' || typeof candidate.scope !== 'string') {
      return { recorded: false };
    }
    diagnosticsService.record({
      level:
        candidate.level === 'error' || candidate.level === 'warn' || candidate.level === 'info'
          ? candidate.level
          : 'info',
      scope: candidate.scope,
      message: candidate.message,
      code: typeof candidate.code === 'string' ? candidate.code : undefined,
      stage: typeof candidate.stage === 'string' ? candidate.stage : undefined,
      attemptId: typeof candidate.attemptId === 'string' ? candidate.attemptId : undefined,
      detail: typeof candidate.detail === 'string' ? candidate.detail : undefined,
    });
    return { recorded: true };
  });

  // ---------------------------------------------------------------------------
  // Phase 3 / Phase 8: Library Track Removal, Exclusions, Sources, Relink & Explorer
  // ---------------------------------------------------------------------------
  ipcMain.handle(IPC_CHANNELS.LIBRARY_CANCEL_RESCAN, () => {
    return { canceled: libraryService.cancelActiveScan() };
  });

  ipcMain.handle(
    IPC_CHANNELS.LIBRARY_REMOVE_TRACKS,
    (_event, rawTrackIds: unknown, rawOptions?: unknown) => {
      const trackIds = assertValidUuidList(rawTrackIds, 'trackIds');
      const addExclusion =
        rawOptions && typeof rawOptions === 'object'
          ? (rawOptions as { addExclusion?: boolean }).addExclusion !== false
          : true;
      return libraryService.removeTracks(trackIds, { addExclusion });
    },
  );

  ipcMain.handle(IPC_CHANNELS.LIBRARY_SHOW_IN_FOLDER, (_event, rawTrackId: unknown) => {
    const trackId = assertValidTrackId(rawTrackId);
    const track = trackRepo?.findById(trackId) ?? libraryService.getSnapshot().tracks.find((t) => t.id === trackId);
    if (!track) {
      return { shown: false, error: 'Không tìm thấy bài hát trong cơ sở dữ liệu.' };
    }
    try {
      if (fs.existsSync(track.original_path)) {
        shell.showItemInFolder(track.original_path);
        return { shown: true };
      }
      return { shown: false, error: 'File gốc hiện không còn tồn tại tại vị trí đã lưu.' };
    } catch (error) {
      return {
        shown: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_LIST_FOLDERS, () => {
    return libraryService.listWatchedFolders();
  });

  ipcMain.handle(
    IPC_CHANNELS.LIBRARY_UPDATE_ROOT_SETTINGS,
    (_event, rawRootId: unknown, rawPatch: unknown) => {
      const rootId = assertValidUuid(rawRootId, 'rootId');
      const patchObj = rawPatch && typeof rawPatch === 'object' ? (rawPatch as Record<string, unknown>) : {};
      return libraryService.updateLibraryRootSettings(rootId, {
        recursive: typeof patchObj.recursive === 'boolean' ? patchObj.recursive : undefined,
        enabled: typeof patchObj.enabled === 'boolean' ? patchObj.enabled : undefined,
        auto_watch: typeof patchObj.auto_watch === 'boolean' ? patchObj.auto_watch : undefined,
      });
    },
  );

  ipcMain.handle(IPC_CHANNELS.LIBRARY_RESCAN_FOLDER, (_event, rawRootId: unknown) => {
    const rootId = assertValidUuid(rawRootId, 'rootId');
    return runExclusiveLibraryOp(() =>
      libraryService.rescanLibrary(broadcastProgress, { targetRootId: rootId }),
    );
  });

  ipcMain.handle(
    IPC_CHANNELS.LIBRARY_REMOVE_FOLDER,
    (_event, rawRootId: unknown, rawMode?: unknown) => {
      const rootId = assertValidUuid(rawRootId, 'rootId');
      const mode: RemoveWatchedFolderMode =
        rawMode === 'remove-tracks' ? 'remove-tracks' : 'stop-watching';
      return libraryService.removeWatchedFolder(rootId, mode);
    },
  );

  ipcMain.handle(IPC_CHANNELS.LIBRARY_REMOVE_ROOT, (_event, rawRootId: unknown) => {
    const rootId = assertValidUuid(rawRootId, 'rootId');
    return { removed: libraryService.removeLibraryRoot(rootId) };
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_CLEAR_ALL, () => {
    return libraryService.clearAllImportedMusic();
  });

  ipcMain.handle(IPC_CHANNELS.LIBRARY_LIST_EXCLUSIONS, () => {
    return libraryService.listExcludedTracks();
  });

  ipcMain.handle(
    IPC_CHANNELS.LIBRARY_REIMPORT_EXCLUSIONS,
    async (_event, rawExclusionIds?: unknown) => {
      const ids =
        Array.isArray(rawExclusionIds) && rawExclusionIds.length > 0
          ? assertValidUuidList(rawExclusionIds, 'exclusionIds')
          : undefined;
      return libraryService.reimportExcludedTracks(ids, broadcastProgress);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.LIBRARY_CLEAR_EXCLUSIONS,
    (_event, rawExclusionIds?: unknown) => {
      const ids =
        Array.isArray(rawExclusionIds) && rawExclusionIds.length > 0
          ? assertValidUuidList(rawExclusionIds, 'exclusionIds')
          : undefined;
      return { clearedCount: libraryService.clearExclusions(ids) };
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.RELINK_SINGLE_TRACK_DIALOG,
    async (event, rawTrackId: unknown): Promise<RelinkSingleFileResult> => {
      const trackId = assertValidTrackId(rawTrackId);
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const extWithoutDot = SUPPORTED_AUDIO_EXTENSIONS.map((e) => e.slice(1));
      const dialogOpts: Electron.OpenDialogOptions = {
        title: 'Chọn file nhạc thay thế để liên kết lại',
        properties: ['openFile'],
        filters: [
          { name: 'Audio Files', extensions: extWithoutDot },
        ],
      };
      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);

      if (selection.canceled || selection.filePaths.length === 0) {
        return { canceled: true, success: false, track: null };
      }

      return libraryService.relinkSingleTrack(trackId, selection.filePaths[0]);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.RELINK_SCAN_FOLDER,
    async (event): Promise<RelinkScanResult> => {
      const parentWindow = BrowserWindow.fromWebContents(event.sender);
      const dialogOpts: Electron.OpenDialogOptions = {
        title: 'Chọn thư mục mới để quét và liên kết lại các bài thiếu file',
        properties: ['openDirectory'],
      };
      const selection = parentWindow
        ? await dialog.showOpenDialog(parentWindow, dialogOpts)
        : await dialog.showOpenDialog(dialogOpts);

      if (selection.canceled || selection.filePaths.length === 0) {
        return {
          canceled: true,
          totalMissingTracks: 0,
          matchedCount: 0,
          ambiguousCount: 0,
          unmatchedCount: 0,
          conflictCount: 0,
          proposals: [],
        };
      }

      return libraryService.scanRelinkFolder(selection.filePaths[0]);
    },
  );

  ipcMain.handle(IPC_CHANNELS.RELINK_APPLY, async (_event, rawSelections: unknown) => {
    if (!Array.isArray(rawSelections)) {
      throw new Error('Danh sách relink không hợp lệ.');
    }
    const cleanSelections: RelinkApplySelection[] = rawSelections
      .filter((item): item is RelinkApplySelection =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as RelinkApplySelection).trackId === 'string' &&
            typeof (item as RelinkApplySelection).newFilePath === 'string',
        ),
      )
      .map((item) => ({
        trackId: assertValidTrackId(item.trackId),
        newFilePath: item.newFilePath,
      }));
    return libraryService.applyRelink(cleanSelections);
  });

  // ---------------------------------------------------------------------------
  // Phase 3C & 3F: SQLite Playlists & Favorites
  // ---------------------------------------------------------------------------
  if (playlistService) {
    ipcMain.handle(IPC_CHANNELS.PLAYLIST_GET_SNAPSHOT, () => {
      return playlistService.getSnapshot();
    });

    ipcMain.handle(IPC_CHANNELS.PLAYLIST_CREATE, (_event, rawInput: unknown) => {
      const obj = rawInput && typeof rawInput === 'object' ? (rawInput as CreatePlaylistInput) : { name: '' };
      return playlistService.createPlaylist(obj);
    });

    ipcMain.handle(IPC_CHANNELS.PLAYLIST_UPDATE, (_event, rawPlaylistId: unknown, rawInput: unknown) => {
      const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
      const obj = rawInput && typeof rawInput === 'object' ? (rawInput as UpdatePlaylistInput) : {};
      return playlistService.updatePlaylist(playlistId, obj);
    });

    ipcMain.handle(IPC_CHANNELS.PLAYLIST_DELETE, (_event, rawPlaylistId: unknown) => {
      const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
      return playlistService.deletePlaylist(playlistId);
    });

    ipcMain.handle(
      IPC_CHANNELS.PLAYLIST_ADD_TRACKS,
      (_event, rawPlaylistId: unknown, rawTrackIds: unknown, rawOptions?: unknown) => {
        const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
        const trackIds = assertValidUuidList(rawTrackIds, 'trackIds');
        const opts =
          rawOptions && typeof rawOptions === 'object'
            ? (rawOptions as AddTracksToPlaylistOptions)
            : undefined;
        return playlistService.addTracksToPlaylist(playlistId, trackIds, opts);
      },
    );

    ipcMain.handle(
      IPC_CHANNELS.PLAYLIST_REMOVE_ENTRIES,
      (_event, rawPlaylistId: unknown, rawEntryIds: unknown) => {
        const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
        const entryIds = assertValidUuidList(rawEntryIds, 'entryIds');
        return playlistService.removeEntriesFromPlaylist(playlistId, entryIds);
      },
    );

    ipcMain.handle(
      IPC_CHANNELS.PLAYLIST_REORDER_ENTRIES,
      (_event, rawPlaylistId: unknown, rawOrderedIds: unknown) => {
        const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
        const orderedIds = assertValidUuidList(rawOrderedIds, 'orderedEntryIds');
        return playlistService.reorderPlaylistEntries(playlistId, orderedIds);
      },
    );

    ipcMain.handle(
      IPC_CHANNELS.PLAYLIST_IMPORT_ARTWORK,
      async (event, rawPlaylistId: unknown) => {
        const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
        const parentWindow = BrowserWindow.fromWebContents(event.sender);
        return playlistService.importArtworkFromDialog(playlistId, parentWindow);
      },
    );

    ipcMain.handle(IPC_CHANNELS.PLAYLIST_REMOVE_ARTWORK, async (_event, rawPlaylistId: unknown) => {
      const playlistId = assertValidUuid(rawPlaylistId, 'playlistId');
      try {
        const playlist = await playlistService.removeCustomArtwork(playlistId);
        return { canceled: false, playlist };
      } catch (error) {
        return {
          canceled: false,
          playlist: null,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    });

    ipcMain.handle(IPC_CHANNELS.PLAYLIST_MIGRATE_LEGACY, (_event, rawLegacy: unknown) => {
      const obj =
        rawLegacy && typeof rawLegacy === 'object'
          ? (rawLegacy as LegacyCollectionsMigrationInput)
          : { playlists: [], favoriteIds: [] };
      return playlistService.migrateLegacyCollections(obj);
    });

    ipcMain.handle(IPC_CHANNELS.FAVORITE_TOGGLE, (_event, rawTrackId: unknown) => {
      const trackId = assertValidTrackId(rawTrackId);
      return playlistService.toggleFavorite(trackId);
    });

    ipcMain.handle(
      IPC_CHANNELS.FAVORITE_SET_MANY,
      (_event, rawTrackIds: unknown, rawFavorite: unknown) => {
        const trackIds = assertValidUuidList(rawTrackIds, 'trackIds');
        return playlistService.setFavorites(trackIds, Boolean(rawFavorite));
      },
    );

    ipcMain.handle(IPC_CHANNELS.CLIENT_EXCLUSIONS_LIST, () => {
      return playlistService.listClientRemoteExclusions();
    });

    ipcMain.handle(IPC_CHANNELS.CLIENT_EXCLUSIONS_ADD, (_event, rawRecord: unknown) => {
      if (!rawRecord || typeof rawRecord !== 'object') return playlistService.listClientRemoteExclusions();
      const obj = rawRecord as Record<string, unknown>;
      if (typeof obj.trackId !== 'string' || typeof obj.hostId !== 'string' || typeof obj.remoteTrackId !== 'string') {
        return playlistService.listClientRemoteExclusions();
      }
      return playlistService.addClientRemoteExclusion({
        trackId: obj.trackId,
        hostId: obj.hostId,
        remoteTrackId: obj.remoteTrackId,
        title: typeof obj.title === 'string' ? obj.title : '',
        artist: typeof obj.artist === 'string' ? obj.artist : '',
        album: typeof obj.album === 'string' ? obj.album : null,
        excludedAtMs: typeof obj.excludedAtMs === 'number' ? obj.excludedAtMs : Date.now(),
      });
    });

    ipcMain.handle(IPC_CHANNELS.CLIENT_EXCLUSIONS_REMOVE, (_event, rawTrackId: unknown) => {
      if (typeof rawTrackId !== 'string') return playlistService.listClientRemoteExclusions();
      return playlistService.removeClientRemoteExclusion(rawTrackId);
    });

    ipcMain.handle(IPC_CHANNELS.CLIENT_EXCLUSIONS_CLEAR, () => {
      return playlistService.clearClientRemoteExclusions();
    });
  }

  // ---------------------------------------------------------------------------
  // Phase 6.1: DoReMi Connect (Personal Hybrid Server Host + LAN Direct Client)
  // ---------------------------------------------------------------------------
  if (connectHostService) {
    connectHostService.subscribe((snapshot) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.CONNECT_HOST_STATE_CHANGED, snapshot);
        }
      }
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_GET_SNAPSHOT, () => {
      return connectHostService.getSnapshot();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_START, () => {
      return connectHostService.start();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_STOP, () => {
      return connectHostService.stop();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_UPDATE_CONFIG, (_event, rawPatch: unknown) => {
      const obj = rawPatch && typeof rawPatch === 'object' ? (rawPatch as Record<string, unknown>) : {};
      const rawPolicy = obj.powerPolicy;
      const powerPolicy =
        rawPolicy === 'follow-system' ||
        rawPolicy === 'keep-awake-streaming' ||
        rawPolicy === 'keep-awake-host-on'
          ? rawPolicy
          : undefined;
      return connectHostService.updateConfig({
        displayName: typeof obj.displayName === 'string' ? obj.displayName : undefined,
        port: typeof obj.port === 'number' ? obj.port : undefined,
        bindAddress: typeof obj.bindAddress === 'string' ? obj.bindAddress : undefined,
        autoStart: typeof obj.autoStart === 'boolean' ? obj.autoStart : undefined,
        maxActiveClients:
          typeof obj.maxActiveClients === 'number' ? obj.maxActiveClients : undefined,
        powerPolicy,
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_SET_POWER_POLICY, (_event, rawPolicy: unknown) => {
      const policy =
        rawPolicy === 'keep-awake-streaming' || rawPolicy === 'keep-awake-host-on'
          ? rawPolicy
          : 'follow-system';
      return connectHostService.setPowerPolicy(policy);
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_HOST_GET_RESOURCE_BREAKDOWN,
      (_event, rawOpts?: unknown) => {
        const obj =
          rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
        return connectHostService.getResourceBreakdown({
          includeTailscaleProcesses: Boolean(obj.includeTailscaleProcesses),
        });
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_HOST_ADD_SHARED_SOURCE, (_event, rawRootId: unknown) => {
      const rootId = assertValidUuid(rawRootId, 'rootId');
      return connectHostService.addSharedSource(rootId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_REMOVE_SHARED_SOURCE, (_event, rawRootId: unknown) => {
      const rootId = assertValidUuid(rawRootId, 'rootId');
      return connectHostService.removeSharedSource(rootId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_CREATE_INVITATION, (_event, rawOpts?: unknown) => {
      const obj = rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
      return connectHostService.createInvitation({
        autoApproveSingleUse:
          typeof obj.autoApproveSingleUse === 'boolean' ? obj.autoApproveSingleUse : false,
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_REVOKE_INVITATION, () => {
      return connectHostService.revokeInvitation();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_APPROVE_ENROLLMENT, (_event, rawReqId: unknown) => {
      const requestId = assertValidUuid(rawReqId, 'requestId');
      return connectHostService.approveEnrollment(requestId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_REJECT_ENROLLMENT, (_event, rawReqId: unknown) => {
      const requestId = assertValidUuid(rawReqId, 'requestId');
      return connectHostService.rejectEnrollment(requestId);
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_HOST_RENAME_DEVICE,
      (_event, rawDeviceId: unknown, rawName: unknown) => {
        const deviceId = assertValidUuid(rawDeviceId, 'deviceId');
        const name = typeof rawName === 'string' ? rawName : '';
        return connectHostService.renameDevice(deviceId, name);
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_HOST_DISCONNECT_DEVICE, (_event, rawDeviceId: unknown) => {
      const deviceId = assertValidUuid(rawDeviceId, 'deviceId');
      return connectHostService.disconnectDevice(deviceId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_REVOKE_DEVICE, (_event, rawDeviceId: unknown) => {
      const deviceId = assertValidUuid(rawDeviceId, 'deviceId');
      return connectHostService.revokeDevice(deviceId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_REMOVE_DEVICE, (_event, rawDeviceId: unknown) => {
      const deviceId = assertValidUuid(rawDeviceId, 'deviceId');
      return connectHostService.removeDevice(deviceId);
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_HOST_SET_DEVICE_REMOTE_ACCESS,
      (_event, rawDeviceId: unknown, rawEnabled: unknown) => {
        const deviceId = assertValidUuid(rawDeviceId, 'deviceId');
        return connectHostService.setDeviceRemoteAccess(deviceId, Boolean(rawEnabled));
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_HOST_CHECK_REMOTE_PROVIDER, () => {
      return connectHostService.checkRemoteProvider();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_ENABLE_REMOTE_ACCESS, (_event, rawOpts?: unknown) => {
      assertCandidateFeatureEnabled('remoteInternet');
      const obj = rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
      const rawPort = obj.preferredPublicPort;
      const preferredPublicPort =
        rawPort === 443 || rawPort === 8443 || rawPort === 10000 ? rawPort : undefined;
      return connectHostService.enableRemoteAccess({
        confirmPublicExposure: obj.confirmPublicExposure === true,
        preferredPublicPort,
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_DISABLE_REMOTE_ACCESS, () => {
      return connectHostService.disableRemoteAccess();
    });

    handleConnect(IPC_CHANNELS.CONNECT_HOST_ROTATE_IDENTITY, () => {
      return connectHostService.rotateIdentity();
    });
  }

  if (connectClientService) {
    connectClientService.subscribe((snapshot) => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.send(IPC_CHANNELS.CONNECT_CLIENT_STATE_CHANGED, snapshot);
        }
      }
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_GET_SNAPSHOT, () => {
      return connectClientService.getSnapshot();
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_DISCOVER, (_event, rawTimeoutMs?: unknown) => {
      const timeoutMs =
        typeof rawTimeoutMs === 'number' && Number.isFinite(rawTimeoutMs) ? rawTimeoutMs : 1500;
      return connectClientService.discoverHosts(timeoutMs);
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_PROBE_HOST,
      (_event, rawAddress: unknown, rawPort: unknown) => {
        const address = typeof rawAddress === 'string' ? rawAddress : '';
        const port = typeof rawPort === 'number' ? rawPort : Number(rawPort);
        return connectClientService.probeHost(address, port);
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_ENROLL, (_event, rawInput: unknown) => {
      if (!rawInput || typeof rawInput !== 'object') {
        throw new Error('Thông tin ghép nối không hợp lệ.');
      }
      const obj = rawInput as Record<string, unknown>;
      return connectClientService.enrollWithHost({
        address: typeof obj.address === 'string' ? obj.address : '',
        port: typeof obj.port === 'number' ? obj.port : Number(obj.port),
        expectedFingerprintSha256:
          typeof obj.expectedFingerprintSha256 === 'string' ? obj.expectedFingerprintSha256 : '',
        inviteCode: typeof obj.inviteCode === 'string' ? obj.inviteCode : '',
        deviceName: typeof obj.deviceName === 'string' ? obj.deviceName : 'DoReMi Windows Client',
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_ENROLL_PAYLOAD, (_event, rawInput: unknown) => {
      if (!rawInput || typeof rawInput !== 'object') {
        throw new Error('Dữ liệu mã ghép nối không hợp lệ.');
      }
      const obj = rawInput as Record<string, unknown>;
      return connectClientService.enrollFromPairingPayload({
        rawPayload: typeof obj.rawPayload === 'string' ? obj.rawPayload : '',
        deviceName: typeof obj.deviceName === 'string' ? obj.deviceName : 'DoReMi Windows Client',
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_ROTATE_TOKEN, () => {
      return connectClientService.rotateActiveHostCredential();
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_CONNECT,
      (
        _event,
        rawHostId: unknown,
        rawAddress?: unknown,
        rawPort?: unknown,
        rawExplicitMode?: unknown,
      ) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        const addr = typeof rawAddress === 'string' ? rawAddress : undefined;
        const port =
          typeof rawPort === 'number' && Number.isInteger(rawPort) ? rawPort : undefined;
        const explicitMode =
          rawExplicitMode === 'remote-https'
            ? 'remote-https'
            : rawExplicitMode === 'lan-direct'
              ? 'lan-direct'
              : undefined;
        return connectClientService.connectToRememberedHost(hostId, addr, port, explicitMode);
      },
    );

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_SYNC_REMOTE_ACCESS,
      (_event, rawHostId: unknown) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        return connectClientService.syncRemoteAccessOverLan(hostId);
      },
    );

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_SET_PREFERRED_TRANSPORT,
      (_event, rawHostId: unknown, rawMode: unknown) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        const mode = rawMode === 'remote-https' ? 'remote-https' : 'lan-direct';
        return connectClientService.setPreferredTransport(hostId, mode);
      },
    );

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_SET_CONNECTION_MODE,
      (_event, rawHostId: unknown, rawMode: unknown) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        const mode =
          rawMode === 'automatic' || rawMode === 'remote-only' ? rawMode : 'lan-only';
        return connectClientService.setConnectionMode(hostId, mode);
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_MANUAL_RECONNECT, () => {
      return connectClientService.manualReconnect();
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_NOTIFY_NETWORK_HINT, (_event, rawHint: unknown) => {
      const hint = rawHint === 'online' || rawHint === 'offline' ? rawHint : 'recheck';
      connectClientService.notifyNetworkHint(hint);
      return { ok: true };
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_PLAYBACK_CONTEXT, (event, raw: unknown) => {
      const frame = event.senderFrame;
      if (!frame || frame.parent !== null || !raw || typeof raw !== 'object') return;
      const context = raw as Record<string, unknown>;
      const { connectionGeneration, playbackGeneration, state } = context;
      if (typeof connectionGeneration !== 'number' || !Number.isSafeInteger(connectionGeneration)
          || typeof playbackGeneration !== 'number' || !Number.isSafeInteger(playbackGeneration)
          || connectionGeneration < 0 || playbackGeneration < 0
          || (state !== 'active' && state !== 'paused' && state !== 'inactive')) return;
      const activity = context.activity;
      const remaining = context.remainingSeconds;
      const queueGeneration = context.queueGeneration;
      connectClientService.setPlaybackContext({
        connectionGeneration, playbackGeneration, state,
        activity: activity === 'playing' || activity === 'seeking' || activity === 'buffering' ||
          activity === 'recovering' || activity === 'ended' || activity === 'stopped' ? activity : undefined,
        intendsToPlay: context.intendsToPlay === true,
        remainingSeconds: typeof remaining === 'number' && Number.isFinite(remaining) && remaining >= 0 && remaining <= 18
          ? remaining : null,
        nextTrackId: typeof context.nextTrackId === 'string' ? assertValidTrackId(context.nextTrackId) : null,
        queueGeneration: typeof queueGeneration === 'number' && Number.isSafeInteger(queueGeneration) && queueGeneration >= 0
          ? queueGeneration : undefined,
        hostId: assertValidUuid(context.hostId, 'hostId'),
        trackId: assertValidTrackId(context.trackId),
      }, [event.sender.id, frame.processId, frame.routingId].join(':'));
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_VERIFY_TRACK_SOURCE, (_event, rawParams: unknown) => {
      const obj = rawParams && typeof rawParams === 'object' ? (rawParams as Record<string, unknown>) : {};
      const hostId = assertValidUuid(obj.hostId, 'hostId');
      const trackId = assertValidTrackId(obj.trackId);
      return connectClientService.verifyTrackSourceConsistency({
        hostId,
        trackId,
        expectedFileSize: typeof obj.expectedFileSize === 'number' ? obj.expectedFileSize : null,
        expectedSourceRevision:
          typeof obj.expectedSourceRevision === 'string' ? obj.expectedSourceRevision : null,
      });
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_RECORD_HANDOVER_OUTCOME,
      (_event, rawParams: unknown) => {
        const obj =
          rawParams && typeof rawParams === 'object'
            ? (rawParams as Record<string, unknown>)
            : {};
        if (typeof obj.handoverSeq === 'number' && Number.isSafeInteger(obj.handoverSeq)) {
          connectClientService.recordHandoverPlaybackOutcome({
            handoverSeq: obj.handoverSeq,
            positionBeforeSec:
              typeof obj.positionBeforeSec === 'number' ? obj.positionBeforeSec : null,
            positionAfterSec:
              typeof obj.positionAfterSec === 'number' ? obj.positionAfterSec : null,
          });
        }
        return { ok: true };
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_DISCONNECT, () => {
      return connectClientService.disconnect();
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_REMOVE_REMEMBERED, (_event, rawHostId: unknown) => {
      const hostId = assertValidUuid(rawHostId, 'hostId');
      return connectClientService.removeRememberedHost(hostId);
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_LIST_TRACKS, (_event, rawOpts?: unknown) => {
      const obj = rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
      return connectClientService.listRemoteTracks({
        expectedHostId: obj.expectedHostId === undefined ? undefined : assertValidUuid(obj.expectedHostId, 'hostId'),
        offset: typeof obj.offset === 'number' ? obj.offset : undefined,
        limit: typeof obj.limit === 'number' ? obj.limit : undefined,
        query: typeof obj.query === 'string' ? obj.query : undefined,
        albumKey: typeof obj.albumKey === 'string' ? obj.albumKey : undefined,
        artist: typeof obj.artist === 'string' ? obj.artist : undefined,
        sort: obj.sort === 'title' || obj.sort === 'artist' || obj.sort === 'album' || obj.sort === 'track_number'
          ? obj.sort : undefined,
        descending: obj.descending === true,
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_GET_CACHED_CATALOG, (_event, rawHostId: unknown) => {
      const hostId = assertValidUuid(rawHostId, 'hostId');
      return connectClientService.getCachedCatalog(hostId);
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_SAVE_CACHED_CATALOG,
      (_event, rawHostId: unknown, rawUpdatedAt: unknown, rawTracks: unknown) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        const summaryUpdatedAt = typeof rawUpdatedAt === 'string' ? rawUpdatedAt : null;
        const tracks = Array.isArray(rawTracks) ? (rawTracks as import('../../shared/types/connect').RemoteTrackDto[]) : [];
        return connectClientService.saveCachedCatalog(hostId, summaryUpdatedAt, tracks);
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_LIST_ALBUMS, (_event, rawOpts?: unknown) => {
      const obj = rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
      return connectClientService.listRemoteAlbums({
        expectedHostId: obj.expectedHostId === undefined ? undefined : assertValidUuid(obj.expectedHostId, 'hostId'),
        offset: typeof obj.offset === 'number' ? obj.offset : undefined,
        limit: typeof obj.limit === 'number' ? obj.limit : undefined,
        query: typeof obj.query === 'string' ? obj.query : undefined,
      });
    });

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_LIST_ARTISTS, (_event, rawOpts?: unknown) => {
      const obj = rawOpts && typeof rawOpts === 'object' ? (rawOpts as Record<string, unknown>) : {};
      return connectClientService.listRemoteArtists({
        expectedHostId: obj.expectedHostId === undefined ? undefined : assertValidUuid(obj.expectedHostId, 'hostId'),
        offset: typeof obj.offset === 'number' ? obj.offset : undefined,
        limit: typeof obj.limit === 'number' ? obj.limit : undefined,
        query: typeof obj.query === 'string' ? obj.query : undefined,
      });
    });

    handleConnect(
      IPC_CHANNELS.CONNECT_CLIENT_GET_LYRICS,
      (_event, rawHostId: unknown, rawTrackId: unknown) => {
        const hostId = assertValidUuid(rawHostId, 'hostId');
        const trackId = assertValidTrackId(rawTrackId);
        return connectClientService.getRemoteLyrics(hostId, trackId);
      },
    );

    handleConnect(IPC_CHANNELS.CONNECT_CLIENT_GET_DIAGNOSTICS, () => {
      return connectClientService.getClientDiagnosticsSnapshot();
    });
  }

  const sessionRestoreDir =
    options.userDataDir ?? (typeof app.getPath === 'function' ? app.getPath('userData') : undefined);
  if (sessionRestoreDir) {
    const sessionRestoreService = new SessionRestoreService(sessionRestoreDir);
    ipcMain.handle(IPC_CHANNELS.SESSION_RESTORE_LOAD, () => sessionRestoreService.load());
    ipcMain.handle(IPC_CHANNELS.SESSION_RESTORE_SAVE, (_event, rawSnapshot: unknown) =>
      sessionRestoreService.save(rawSnapshot),
    );
    ipcMain.handle(IPC_CHANNELS.SESSION_RESTORE_CLEAR, () => sessionRestoreService.clear());
  }

  // Phase 7.10: NỐT Mini (allowlisted, sender-validated IPC)
  const miniPlayer = options.miniPlayerManager;
  const isAuthorizedMiniSender = (event: Electron.IpcMainInvokeEvent): boolean => {
    const miniWin = miniPlayer?.getWindow();
    const mainWin = BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && w.id !== miniWin?.id,
    );
    if (miniWin && !miniWin.isDestroyed() && event.sender.id === miniWin.webContents.id) {
      return event.senderFrame === miniWin.webContents.mainFrame;
    }
    if (mainWin && !mainWin.isDestroyed() && event.sender.id === mainWin.webContents.id) {
      return event.senderFrame === mainWin.webContents.mainFrame;
    }
    return false;
  };
  const isMainRendererSender = (event: Electron.IpcMainInvokeEvent): boolean => {
    const miniWin = miniPlayer?.getWindow();
    const mainWin = BrowserWindow.getAllWindows().find(
      (w) => !w.isDestroyed() && w.id !== miniWin?.id,
    );
    return Boolean(
      mainWin &&
        event.sender.id === mainWin.webContents.id &&
        event.senderFrame === mainWin.webContents.mainFrame,
    );
  };
  registerNativeAudioIpc(trackRepo, isMainRendererSender);
  if (typeof app.getPath === 'function') {
    registerAudioAnalyzerIpc(trackRepo, app.getPath('userData'), isMainRendererSender);
  }

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_GET_STATE, (event) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { ...INITIAL_MINI_PLAYER_SNAPSHOT };
    }
    return miniPlayer.getSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_PUBLISH_STATE, (event, rawSnapshot: unknown) => {
    if (!miniPlayer || !isMainRendererSender(event)) {
      return;
    }
    if (!rawSnapshot || typeof rawSnapshot !== 'object') {
      return;
    }
    const s = rawSnapshot as Partial<MiniPlayerSnapshot>;
    miniPlayer.publishSnapshot({
      ...INITIAL_MINI_PLAYER_SNAPSHOT,
      trackId: typeof s.trackId === 'string' ? s.trackId : null,
      title: typeof s.title === 'string' ? s.title.slice(0, 300) : 'Chưa phát bài hát',
      artist: typeof s.artist === 'string' ? s.artist.slice(0, 200) : 'Chọn nhạc từ Thư viện',
      artworkUrl: typeof s.artworkUrl === 'string' ? s.artworkUrl : null,
      positionSec: typeof s.positionSec === 'number' && Number.isFinite(s.positionSec) ? Math.max(0, s.positionSec) : 0,
      durationSec: typeof s.durationSec === 'number' && Number.isFinite(s.durationSec) ? Math.max(0, s.durationSec) : 0,
      waveformBars: Array.isArray(s.waveformBars) ? s.waveformBars.slice(0, 256).filter(Number.isFinite) : undefined,
      liveEnergy: typeof s.liveEnergy === 'number' && Number.isFinite(s.liveEnergy) ? Math.max(0, Math.min(1, s.liveEnergy)) : 0,
      liveBands: Array.isArray(s.liveBands)
        ? s.liveBands.slice(0, 32).map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0))
        : null,
      pureAudioRequested: Boolean(s.pureAudioRequested),
      isPlaying: Boolean(s.isPlaying),
      activity:
        s.activity === 'loading' || s.activity === 'playing' || s.activity === 'paused' || s.activity === 'error'
          ? s.activity
          : 'idle',
      intendsToPlay: Boolean(s.intendsToPlay),
      volume: typeof s.volume === 'number' && Number.isFinite(s.volume) ? Math.max(0, Math.min(1, s.volume)) : 0.85,
      isMuted: Boolean(s.isMuted),
      repeatMode:
        s.repeatMode === 'once' || s.repeatMode === 'twice' || s.repeatMode === 'one' || s.repeatMode === 'all'
          ? s.repeatMode
          : 'off',
      isShuffled: Boolean(s.isShuffled),
      sleepTimerRemainingSec:
        typeof s.sleepTimerRemainingSec === 'number' && Number.isFinite(s.sleepTimerRemainingSec)
          ? Math.max(0, s.sleepTimerRemainingSec)
          : null,
      sleepTimerMode:
        s.sleepTimerMode === 'duration' || s.sleepTimerMode === 'end-of-track'
          ? s.sleepTimerMode
          : 'off',
      sourceType:
        s.sourceType === 'lan' || s.sourceType === 'remote' || s.sourceType === 'local'
          ? s.sourceType
          : 'unknown',
      sourceAvailable: s.sourceAvailable !== false,
      theme: s.theme === 'light' ? 'light' : 'dark',
      accentHex: typeof s.accentHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(s.accentHex) ? s.accentHex : INITIAL_MINI_PLAYER_SNAPSHOT.accentHex,
      secondaryHex: typeof s.secondaryHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(s.secondaryHex) ? s.secondaryHex : INITIAL_MINI_PLAYER_SNAPSHOT.secondaryHex,
      glowRgb: typeof s.glowRgb === 'string' && /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/.test(s.glowRgb) ? s.glowRgb : INITIAL_MINI_PLAYER_SNAPSHOT.glowRgb,
      dynamicColorsEnabled: typeof s.dynamicColorsEnabled === 'boolean' ? s.dynamicColorsEnabled : true,
      mode: s.mode === 'compact' ? 'compact' : 'standard',
      alwaysOnTop: Boolean(s.alwaysOnTop),
      visible: Boolean(s.visible),
      generation: typeof s.generation === 'number' && Number.isFinite(s.generation) ? s.generation : 0,
    });
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_DISPATCH_ACTION, (event, rawAction: unknown) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { ok: false };
    }
    const validated = validateMiniPlayerAction(rawAction);
    if (!validated) {
      return { ok: false };
    }
    return { ok: miniPlayer.forwardActionToMain(validated) };
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_ENTER, (event, rawOptions?: unknown) => {
    if (!miniPlayer || !isMainRendererSender(event)) {
      return { visible: false, mode: 'standard', alwaysOnTop: true };
    }
    const opts = rawOptions && typeof rawOptions === 'object' ? (rawOptions as Record<string, unknown>) : {};
    const mode = opts.mode === 'compact' || opts.mode === 'standard' ? opts.mode : undefined;
    const minimizeMain = opts.minimizeMain === true;
    return miniPlayer.enter({ mode, minimizeMain });
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_RESTORE, (event) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { visible: false, mode: 'standard', alwaysOnTop: true };
    }
    return miniPlayer.restoreMain();
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_HIDE, (event) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { visible: false, mode: 'standard', alwaysOnTop: true };
    }
    return miniPlayer.hide();
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_SET_MODE, (event, rawMode: unknown) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { visible: false, mode: 'standard', alwaysOnTop: true };
    }
    if (rawMode !== 'standard' && rawMode !== 'compact') {
      return miniPlayer.getWindowState();
    }
    return miniPlayer.setMode(rawMode);
  });

  ipcMain.handle(IPC_CHANNELS.MINI_PLAYER_SET_PIN, (event, rawPin: unknown) => {
    if (!miniPlayer || !isAuthorizedMiniSender(event)) {
      return { visible: false, mode: 'standard', alwaysOnTop: true };
    }
    return miniPlayer.setPin(Boolean(rawPin));
  });

  // IUR-01..15: Intelligent Update & Release Management (strict main-renderer sender guard)
  ipcMain.handle(IPC_CHANNELS.UPDATE_GET_STATE, (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return null;
    }
    return options.updateService.getState();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, async (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    return options.updateService.checkForUpdates({ silent: false });
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_SET_CHANNEL, (event, rawChannel: unknown) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    const channel =
      rawChannel === 'beta' || rawChannel === 'dev' || rawChannel === 'stable'
        ? rawChannel
        : null;
    if (!channel) {
      return { ok: false, state: options.updateService.getState(), message: 'Kênh cập nhật không hợp lệ.' };
    }
    return options.updateService.setChannel(channel);
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_START_DOWNLOAD, async (event, rawOptions?: unknown) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    const opts =
      rawOptions && typeof rawOptions === 'object'
        ? (rawOptions as Record<string, unknown>)
        : {};
    return options.updateService.startDownload({
      confirmFullUpdate: opts.confirmFullUpdate === true,
    });
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_CANCEL_DOWNLOAD, (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    return options.updateService.cancelDownload();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_DEFER, (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    return options.updateService.deferUpdate();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL_NOW, async (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    return options.updateService.installUpdate();
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_SET_PLAYBACK_ACTIVE, (event, rawPlaying: unknown) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false };
    }
    options.updateService.setAudioPlaying(Boolean(rawPlaying));
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_DISMISS_WHATS_NEW, (event, rawVersion?: unknown) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    const ver = typeof rawVersion === 'string' ? rawVersion : undefined;
    return options.updateService.dismissWhatsNew(ver);
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_OPEN_WHATS_NEW, (event) => {
    if (!options.updateService || !isMainRendererSender(event)) {
      return { ok: false, state: null, message: 'Update service unavailable' };
    }
    return options.updateService.openWhatsNew();
  });
}
